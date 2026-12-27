// Проверяет записи о прогрессе перед сохранением. Незнакомое не сохраняем.
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const inRange = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const isTime = (v) => inRange(v, 0, 1e14);
const isScore = (v) => inRange(v, 0, 100);

export function createValidator(course) {
  const levels = new Set(course.levels.map((l) => l.id));
  const lessons = new Set(course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons.map((x) => x.id))));

  const isStep = (v) => {
    const [, type, id] = String(v).match(/^(lesson|exam)-(.+)$/) ?? [];
    return type === 'lesson' ? lessons.has(id) : type === 'exam' && levels.has(id);
  };

  const rules = {
    lesson: (key, v) => lessons.has(key) && isScore(v.best) && isScore(v.last) && isTime(v.at),
    exam: (key, v) => levels.has(key) && isScore(v.best) && isTime(v.at),
    placement: (key, v) =>
      key === 'last' && isTime(v.at) && (v.passed === null || levels.has(v.passed)) &&
      Array.isArray(v.blocks) && v.blocks.length <= levels.size,
    words: (key, v) =>
      lessons.has(key) &&
      Object.values(v).every((w) => Array.isArray(w) && w.length === 2 && w.every((n) => inRange(n, 0, 1e6))),
    note: (key, v) => lessons.has(key) && typeof v.text === 'string' && v.text.length <= 10_000,
    day: (key, v) => /^\d{4}-\d{2}-\d{2}$/.test(key) && inRange(v.count, 0, 1e5) &&
      (v.words === undefined || inRange(v.words, 0, 1e5)) &&
      (v.done === undefined || (Array.isArray(v.done) && v.done.length <= 200 && v.done.every((d) => isStep(d)))),
    plan: (key, v) => key === 'next' && (v.next === null || isStep(v.next)) && isObject(v.due),
  };

  return (kind, key, value) =>
    Object.hasOwn(rules, kind) && isObject(value) && rules[kind](key, value);
}
