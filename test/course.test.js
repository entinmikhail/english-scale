import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadCourse } from '../server/course.js';
import { isCorrect } from '../web/js/check.js';
import { theoryHtml } from '../web/js/format.js';
import { lessonsOf } from '../web/js/progress.js';

const course = loadCourse(join(import.meta.dirname, '..', 'content'));
const lessons = course.levels.flatMap(lessonsOf);

test('в курсе пять уровней, и в каждом уроке есть всё нужное', () => {
  assert.deepEqual(course.levels.map((l) => l.id), ['a1', 'a2', 'b1', 'b2', 'c1']);
  for (const lesson of lessons) {
    assert.ok(lesson.words.length >= 10, `${lesson.id}: мало слов`);
    assert.ok(lesson.practice.length >= 10, `${lesson.id}: мало упражнений`);
    assert.equal(new Set(lesson.words.map((w) => w.en)).size, lesson.words.length, `${lesson.id}: слова повторяются`);
  }
});

test('каждый эталонный ответ принимается проверкой', () => {
  for (const lesson of lessons) {
    for (const exercise of [...lesson.practice, ...lesson.text.questions]) {
      for (const answer of exercise.answers) {
        assert.ok(isCorrect(exercise, answer), `${lesson.id}: ${exercise.prompt} / ${answer}`);
      }
      for (const wrong of exercise.options?.slice(1) ?? []) {
        assert.ok(!isCorrect(exercise, wrong), `${lesson.id}: ${wrong}`);
      }
    }
  }
});

test('разметка теории превращается в HTML без остатка', () => {
  for (const lesson of lessons) {
    const text = theoryHtml(lesson.theory).replace(/<[^>]+>/g, '');
    assert.doesNotMatch(text, /\*|^\||^#/m, lesson.id);
  }
});

test('банк вступительного теста заполнен для каждого уровня', () => {
  const need = { grammar: 5, vocab: 3, reading: 1, listening: 1 };
  for (const { id } of course.levels) {
    for (const [skill, count] of Object.entries(need)) {
      const items = course.placement[id].filter((q) => q.skill === skill);
      assert.ok(items.length >= count, `${id} ${skill}`);
      if (skill === 'reading') assert.ok(items.every((q) => q.passage));
      if (skill === 'listening') assert.ok(items.every((q) => q.audio));
    }
  }
});
