import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../server/app.js';
import { loadCourse } from '../server/course.js';
import { openDb } from '../server/db.js';

const root = join(import.meta.dirname, '..');
const db = openDb(':memory:');
const server = createApp({ db, course: loadCourse(join(root, 'content')), webDir: join(root, 'web') });
let base;

before(async () => {
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});
after(() => {
  server.close();
  server.closeAllConnections();
  db.close();
});

const call = (method, path, body, headers = {}) =>
  fetch(base + path, {
    method,
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...headers },
    body: body && JSON.stringify(body),
  });
const cookieOf = (response) => response.headers.get('set-cookie').split(';')[0];
const signUp = async (login) => cookieOf(await call('POST', '/api/register', { login, password: 'long-password' }));
const record = { best: 90, last: 90, tries: 1, at: 1 };

test('регистрация, сохранение и вход с другого устройства', async () => {
  const cookie = await signUp('Anna');
  assert.equal((await call('PUT', '/api/records/lesson/a1-to-be', record, { cookie })).status, 200);
  await call('PUT', '/api/records/lesson/a1-to-be', { ...record, best: 95 }, { cookie });

  const second = await call('POST', '/api/login', { login: ' anna ', password: 'long-password' });
  assert.equal(second.status, 200);
  const state = await (await call('GET', '/api/state', null, { cookie: cookieOf(second) })).json();
  assert.equal(state.login, 'anna');
  assert.equal(state.records.lesson['a1-to-be'].best, 95);
});

test('чужой прогресс не виден, выход закрывает сессию', async () => {
  const cookie = await signUp('boris');
  const state = await (await call('GET', '/api/state', null, { cookie })).json();
  assert.deepEqual(state.records, {});
  await call('POST', '/api/logout', {}, { cookie });
  assert.equal((await call('GET', '/api/state', null, { cookie })).status, 401);
});

test('плохие данные отклоняются', async () => {
  const cookie = await signUp('clara');
  const put = async (path, body) => (await call('PUT', `/api/records/${path}`, body, { cookie })).status;
  assert.equal(await put('lesson/no-such-lesson', record), 400);
  assert.equal(await put('lesson/a1-to-be', { ...record, best: 900 }), 400);
  assert.equal(await put('constructor/x', {}), 400);
  assert.equal(await put('day/2026-01-01', { count: 1, words: 2, done: ['lesson-a1-can'] }), 200);
  assert.equal(await put('day/2026-01-01', { count: 1, done: ['lesson-nope'] }), 400);
  assert.equal(await put('plan/next', { next: 'exam-b1', title: '', goal: '', due: {} }), 200);
  assert.equal(await put('note/a1-to-be', { text: 'я'.repeat(60_000) }), 413);
  assert.equal((await call('PUT', '/api/records/lesson/a1-to-be', record)).status, 401);
  assert.equal((await call('POST', '/api/register', { login: 'clara', password: 'long-password' })).status, 409);
  assert.equal((await call('POST', '/api/register', { login: 'dan', password: 'short' })).status, 400);
});

test('подбор пароля и запросы с чужих сайтов блокируются', async () => {
  await signUp('eva');
  const foreign = await call('POST', '/api/logout', {}, { Origin: 'https://evil.example' });
  assert.equal(foreign.status, 403);
  const statuses = [];
  for (let i = 0; i < 11; i += 1) {
    statuses.push((await call('POST', '/api/login', { login: 'eva', password: 'guess' })).status);
  }
  assert.equal(statuses[0], 401);
  assert.equal(statuses.at(-1), 429);
});

test('файлы вне папки web недоступны', async () => {
  assert.equal((await call('GET', '/..%2fpackage.json')).status, 404);
  assert.equal((await call('GET', '/js/check.js')).status, 200);
});
