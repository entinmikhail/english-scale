// Разбирает учебные файлы content/*.md. Формат описан в content/README.md.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1'];

const split = (text, separator) => text.split(separator).map((part) => part.trim());

export function parseExercise(line, where) {
  const type = { '?': 'choice', _: 'gap', '=': 'order', '>': 'translate', '~': 'dictation' }[line[0]];
  if (!type || line[1] !== ' ') throw new Error(`${where}: не понимаю строку «${line}»`);
  const [prompt, answers, note] = split(line.slice(2), ' :: ');
  if (type === 'dictation') return { type, prompt: '', answers: [prompt] };
  if (!answers) throw new Error(`${where}: нет ответа в «${line}»`);
  const list = split(answers, ' | ');
  const exercise = { type, prompt };
  if (type === 'choice') {
    if (list.length < 3 || new Set(list).size !== list.length) {
      throw new Error(`${where}: нужно минимум три разных варианта в «${line}»`);
    }
    exercise.options = list; // первый вариант правильный, интерфейс перемешивает
    exercise.answers = [list[0]];
  } else {
    if (type === 'gap' && !prompt.includes('___')) throw new Error(`${where}: нет пропуска в «${line}»`);
    exercise.answers = list;
  }
  if (note) exercise.note = note;
  return exercise;
}

function parseWord(line, where) {
  const [head, example] = split(line, ' | ');
  const [en, ru] = split(head, ' — ');
  if (!en || !ru || !example) throw new Error(`${where}: слово без перевода или примера: «${line}»`);
  return { en, ru, example };
}

function parseText(name, lines, where) {
  const questions = lines.filter((l) => l.startsWith('? ')).map((l) => parseExercise(l, where));
  const paragraphs = lines.filter((l) => l && !l.startsWith('? '));
  if (!questions.length || !paragraphs.length) throw new Error(`${where}: в тексте нет абзацев или вопросов`);
  return { title: name, paragraphs, questions };
}

function parseLesson(block) {
  const lines = block.split('\n').map((l) => l.trimEnd());
  const [id, title] = split(lines.shift(), ' | ');
  const lesson = { id, title, goal: '', theory: '', words: [], text: null, practice: [], task: '' };
  let section = 'theory';
  const parts = { theory: [], words: [], text: [], practice: [], task: [] };
  let textTitle = '';
  for (const line of lines) {
    const head = line.match(/^--- (\w+)(?:: (.+))?$/);
    if (head) {
      section = head[1];
      if (!parts[section]) throw new Error(`${id}: неизвестный раздел ${section}`);
      if (section === 'text') textTitle = head[2];
    } else if (section === 'theory' && !lesson.goal && line.startsWith('> ')) {
      lesson.goal = line.slice(2);
    } else {
      parts[section].push(line);
    }
  }
  const filled = (name) => parts[name].filter(Boolean);
  lesson.theory = parts.theory.join('\n').trim();
  lesson.words = filled('words').map((l) => parseWord(l, id));
  lesson.text = parseText(textTitle, filled('text'), id);
  lesson.practice = filled('practice').map((l) => parseExercise(l, id));
  lesson.task = filled('task').join('\n');
  for (const key of ['title', 'goal', 'theory', 'task']) {
    if (!lesson[key]) throw new Error(`${id}: пустой раздел ${key}`);
  }
  return lesson;
}

export function parseLevel(id, source) {
  const [meta, ...unitBlocks] = source.split(/^## /m);
  const [name, title, summary] = split(meta.replace(/^% /, '').trim(), ' | ');
  const units = unitBlocks.map((block) => {
    const [head, ...lessons] = block.split(/^# /m);
    return { title: head.trim(), lessons: lessons.map(parseLesson) };
  });
  return { id, name, title, summary, units };
}

export function parsePlacement(source) {
  const bank = {};
  for (const block of source.split(/^# /m).slice(1)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const level = lines.shift();
    let skill = '';
    let context = '';
    const items = [];
    for (const line of lines) {
      if (line.startsWith('--- ')) {
        skill = line.slice(4);
        context = '';
      } else if (line.startsWith('? ')) {
        const { prompt, options } = parseExercise(line, `placement ${level}`);
        const item = { id: `${level}-${items.length}`, level, skill, prompt, options };
        if (skill === 'reading') item.passage = context;
        if (skill === 'listening') item.audio = context;
        items.push(item);
      } else {
        context = line.replace(/^~ /, '');
      }
    }
    bank[level] = items;
  }
  return bank;
}

export function loadCourse(dir) {
  const read = (name) => readFileSync(join(dir, `${name}.md`), 'utf8');
  const levels = LEVELS.map((id) => parseLevel(id, read(id)));
  const ids = levels.flatMap((l) => l.units.flatMap((u) => u.lessons.map((lesson) => lesson.id)));
  const repeated = ids.find((id, i) => ids.indexOf(id) !== i);
  if (repeated) throw new Error(`Повторяется урок ${repeated}`);
  return { levels, placement: parsePlacement(read('placement')) };
}
