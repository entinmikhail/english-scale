import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWordCorrect, sameAnswer } from '../web/js/check.js';
import * as p from '../web/js/progress.js';

const lesson = (id) => ({ id, title: id, words: [{ en: `${id} word` }], practice: Array.from({ length: 6 }, (_, i) => ({ type: 'gap', prompt: `${id}-${i}`, answers: ['x'] })) });
const course = {
  levels: ['a1', 'a2'].map((id) => ({ id, units: [{ title: 'u', lessons: [lesson(`${id}-1`), lesson(`${id}-2`)] }] })),
};

test('сокращения, регистр и пунктуация не мешают ответу', () => {
  assert.ok(sameAnswer("I'm not tired", 'I am not tired.'));
  assert.ok(sameAnswer('i can’t swim', 'I can not swim'));
  assert.ok(sameAnswer('He’s gone', 'He has gone'));
  assert.ok(sameAnswer("I'd have come", 'I would have come'));
  assert.ok(sameAnswer("Tom's car", "Tom's car"));
});

test('грамматические ошибки остаются ошибками', () => {
  assert.ok(!sameAnswer('He go home', 'He goes home'));
  assert.ok(!sameAnswer('toms car', "Tom's car"));
  assert.ok(!sameAnswer('', 'yes'));
  assert.ok(!sameAnswer("I'd go", 'I will go'));
});

test('слово принимается с to или артиклем и без них', () => {
  assert.ok(isWordCorrect('to go to work', 'go to work'));
  assert.ok(isWordCorrect('letter', 'a letter'));
  assert.ok(!isWordCorrect('letter', 'latter'));
});

test('карта: первый урок следующий, тест засчитывает уровни', () => {
  assert.deepEqual(p.overview(course, {}).next, { type: 'lesson', id: 'a1-1' });
  const tested = p.overview(course, { placement: { last: { passed: 'a1' } } });
  assert.equal(tested.levels[0].status['a1-1'], 'credited');
  assert.equal(tested.next.id, 'a2-1');
  assert.equal(tested.reached.level.id, 'a1');
});

test('карта: после всех уроков уровня идёт экзамен, затем следующий уровень', () => {
  const done = { 'a1-1': { best: 90 }, 'a1-2': { best: 70 } };
  assert.deepEqual(p.overview(course, { lesson: done }).next, { type: 'exam', id: 'a1' });
  const after = p.overview(course, { lesson: done, exam: { a1: { best: 85 } } });
  assert.equal(after.next.id, 'a2-1');
  assert.equal(p.overview(course, { lesson: { 'a1-1': { best: 60 } } }).next.id, 'a1-1');
});

test('тест: уровень засчитан, только если сданы все предыдущие', () => {
  const blocks = (...scores) => scores.map((right, i) => ({ level: ['a1', 'a2', 'b1'][i], right }));
  assert.equal(p.placementResult(blocks(9, 6, 5)), 'a2');
  assert.equal(p.placementResult(blocks(3)), null);
});

test('без звука блок теста сохраняет размер', () => {
  const bank = ['grammar', 'vocab', 'reading', 'listening'].flatMap((skill) => Array.from({ length: 6 }, (_, i) => ({ id: skill + i, skill })));
  assert.equal(p.placementBlock(bank, 1, true).length, 9);
  const silent = p.placementBlock(bank, 1, false);
  assert.equal(silent.length, 9);
  assert.ok(silent.every((q) => q.skill !== 'listening'));
});

test('слова: интервал растёт и сбрасывается', () => {
  assert.deepEqual(p.reviewWord([0, 10], true, 10), [1, 11]);
  assert.deepEqual(p.reviewWord([1, 11], true, 11), [2, 14]);
  assert.deepEqual(p.reviewWord([4, 11], false, 11), [0, 11]);
  const words = p.addWords({ 'a1-1 word': [3, 50] }, course.levels[0].units[0].lessons[0], 10);
  assert.deepEqual(words, { 'a1-1 word': [3, 50] });
});

test('серия дней не обрывается, пока сегодня ещё не закончилось', () => {
  const today = new Date(2026, 2, 1);
  const days = { '2026-02-28': { count: 1 }, '2026-02-27': { count: 2 } };
  assert.equal(p.streak(days, today), 2);
  assert.equal(p.streak({ '2026-02-26': { count: 1 } }, today), 0);
});

test('экзамен берёт вопросы из каждого урока', () => {
  const questions = p.examQuestions(course.levels[0], 5, 8);
  assert.equal(questions.length, 8);
  assert.equal(new Set(questions.map((q) => q.lesson)).size, 2);
});
