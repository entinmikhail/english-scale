// Чистые правила курса: что пройдено, что дальше, когда повторять слова.
export const PASS_LESSON = 70;
export const PASS_EXAM = 80;
export const BLOCK_PASS = 6; // сколько верных ответов в блоке теста засчитывает уровень
const BLOCK = { grammar: 4, vocab: 3, reading: 1, listening: 1 };
const INTERVALS = [0, 1, 3, 7, 16, 35, 90]; // дни до повторения для каждой ступени

export const lessonsOf = (level) => level.units.flatMap((u) => u.lessons);
export const percent = (part, total) => (total ? Math.round((part / total) * 100) : 0);

export function dayKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
// Номер местного календарного дня, чтобы слово становилось «на сегодня» с полуночи.
export const dayNumber = (date = new Date()) =>
  Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);

// Вступительный тест засчитывает уровни до сданного включительно.
export function overview(course, records) {
  const passed = records.placement?.last?.passed ?? null;
  const creditedTo = course.levels.findIndex((l) => l.id === passed);
  let next = null;
  const levels = course.levels.map((level, i) => {
    const credited = i <= creditedTo;
    const exam = records.exam?.[level.id];
    const examPassed = (exam?.best ?? 0) >= PASS_EXAM;
    const status = {};
    for (const { id } of lessonsOf(level)) {
      if ((records.lesson?.[id]?.best ?? 0) >= PASS_LESSON) status[id] = 'done';
      else if (credited || examPassed) status[id] = 'credited';
      else status[id] = 'todo';
      if (status[id] === 'todo' && !next) {
        next = { type: 'lesson', id };
        status[id] = 'next';
      }
    }
    const closed = Object.values(status).filter((s) => s === 'done' || s === 'credited').length;
    const total = Object.keys(status).length;
    if (closed === total && !credited && !examPassed && !next) next = { type: 'exam', id: level.id };
    return { level, status, credited, exam, examPassed, closed, total, complete: credited || examPassed };
  });
  const closed = levels.reduce((n, l) => n + l.closed, 0);
  const total = levels.reduce((n, l) => n + l.total, 0);
  const current = levels.find((l) => !l.complete) ?? levels.at(-1);
  const reached = levels.findLast((l, i) => levels.slice(0, i + 1).every((x) => x.complete)) ?? null;
  return { levels, next, closed, total, current, reached };
}

export function streak(days = {}, today = new Date()) {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (!days[dayKey(date)]) date.setDate(date.getDate() - 1); // сегодня ещё не занимались
  let count = 0;
  while (days[dayKey(date)]) {
    count += 1;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

export const lessonRecord = (old, score, at) => ({
  best: Math.max(old?.best ?? 0, score), last: score, tries: (old?.tries ?? 0) + 1, at,
});

/* Слова. Запись урока: { слово: [ступень, день следующего повторения] } */
export function addWords(old, lesson, today) {
  const map = { ...old };
  for (const { en } of lesson.words) map[en] ??= [0, today];
  return map;
}

export function reviewWord([box], remembered, today) {
  const next = remembered ? Math.min(box + 1, INTERVALS.length - 1) : 0;
  return [next, today + INTERVALS[next]];
}

export function dueWords(course, records, today) {
  const due = [];
  for (const lesson of course.levels.flatMap(lessonsOf)) {
    const saved = records.words?.[lesson.id] ?? {};
    for (const word of lesson.words) {
      const card = saved[word.en];
      if (card && card[1] <= today) due.push({ ...word, lesson: lesson.id, card });
    }
  }
  return due.sort((a, b) => a.card[1] - b.card[1]);
}

export function wordStats(records) {
  const cards = Object.values(records.words ?? {}).flatMap((m) => Object.values(m));
  return { total: cards.length, strong: cards.filter(([box]) => box >= 4).length };
}

/* Случайность с зерном: после перезагрузки страницы вопросы стоят в том же порядке. */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* Вступительный тест идёт блоками от A1 вверх, пока блок сдан. */
export function placementBlock(bank, seed, sound) {
  const random = seeded(seed);
  // Без звука аудирование заменяем ещё одним вопросом по грамматике.
  const plan = sound ? BLOCK : { ...BLOCK, grammar: BLOCK.grammar + BLOCK.listening, listening: 0 };
  return Object.entries(plan).flatMap(([skill, count]) =>
    shuffle(bank.filter((q) => q.skill === skill), random).slice(0, count));
}

export function placementResult(blocks) {
  let passed = null;
  for (const block of blocks) {
    if (block.right < BLOCK_PASS) break;
    passed = block.level;
  }
  return passed;
}

/* Экзамен уровня: поровну вопросов из каждого урока, без диктантов. */
export function examQuestions(level, seed, size = 24) {
  const random = seeded(seed);
  const pools = shuffle(lessonsOf(level), random).map((lesson) =>
    shuffle(lesson.practice.filter((e) => e.type !== 'dictation'), random).map((e) => ({ ...e, lesson: lesson.title })));
  const picked = [];
  const rounds = Math.max(...pools.map((pool) => pool.length));
  for (let round = 0; round < rounds; round += 1) {
    for (const pool of pools) if (pool[round] && picked.length < size) picked.push(pool[round]);
  }
  return shuffle(picked, random);
}
