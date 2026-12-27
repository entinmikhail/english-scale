import { esc } from './format.js';
import { addToDay, dayKey, lessonsOf, planSummary } from './progress.js';
import { hush, speechReady } from './speech.js';
import { createStore } from './store.js';
import { $, enableSpeech } from './ui.js';
import { backup } from './views/backup.js';
import { door } from './views/door.js';
import { exam } from './views/exam.js';
import { guide } from './views/guide.js';
import { lesson } from './views/lesson.js';
import { map } from './views/map.js';
import { placement } from './views/placement.js';
import { reference } from './views/reference.js';
import { words } from './views/words.js';

const NAV = [['map', 'Карта'], ['words', 'Слова'], ['reference', 'Справочник'], ['test', 'Тест уровня'], ['guide', 'Как учиться']];
const view = $('#view');
const bar = $('#bar');

const app = {
  view,
  go(name) {
    if (location.hash === `#${name}`) render();
    else location.hash = name;
  },
  // Отмечает занятие сегодняшним днём: из этих записей считается серия.
  practised(what) {
    const { store } = app;
    const key = dayKey();
    store.put('day', key, addToDay(store.records.day?.[key], what));
    if (!what?.words) store.put('plan', 'next', planSummary(app.course, store.records));
  },
};

function drawBar(current) {
  bar.hidden = false;
  bar.innerHTML = `<div class="bar-in"><a class="brand" href="#map">English Scale</a>
    <nav aria-label="Разделы">${[...NAV, ...(app.store.backend.backup ? [['backup', 'Копия']] : [])].map(([id, name]) => `<a href="#${id}" ${id === current ? 'aria-current="page"' : ''}>${name}</a>`).join('')}</nav>
    <span class="sync" role="status"></span>
    ${app.store.backend.accounts ? `<button class="link" id="logout" title="${esc(app.store.user)}">Выйти</button>` : ''}</div>`;
  $('[aria-current]', bar)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  drawSync(app.store.saving);
  if (app.store.backend.accounts) {
    $('#logout').onclick = async () => {
      if (app.store.saving !== 'saved') {
        $('.sync', bar).textContent = 'Сначала сохраним прогресс, подождите';
        return;
      }
      await app.store.logout();
      showDoor();
    };
  }
}
function drawSync(status) {
  const el = $('.sync', bar);
  if (!el) return;
  el.className = `sync ${status}`;
  el.textContent = { saved: '', saving: 'Сохраняем…', error: 'Не удалось сохранить, пробуем ещё раз' }[status];
}

function render() {
  if (!app.store.user) return;
  hush();
  const [, name, id] = location.hash.match(/^#([a-z]+)-?(.*)$/) ?? [null, 'map', ''];
  drawBar(name === 'lesson' || name === 'exam' ? 'map' : name);
  view.className = '';
  const pages = {
    map, words, reference, guide, backup, test: placement,
    lesson: () => (app.lessons.has(id) ? lesson(app, id) : app.go('map')),
    exam: () => (app.course.levels.some((l) => l.id === id) ? exam(app, id) : app.go('map')),
  };
  (pages[name] ?? map)(app);
  scrollTo(0, 0);
  view.focus({ preventScroll: true });
}

function showDoor(message) {
  bar.hidden = true;
  door(app, message, render);
}

async function start() {
  try {
    app.store = await createStore();
    app.store.onStatus = drawSync;
    app.store.onSignedOut = () => {
      app.store.user = null;
      showDoor('Сессия закончилась. Войдите снова: несохранённый прогресс не потеряется.');
    };
    const [course, signedIn, sound] = await Promise.all([app.store.backend.course(), app.store.load(), speechReady]);
    app.course = course;
    app.sound = sound;
    app.lessons = new Map(course.levels.flatMap((level) => lessonsOf(level).map((l) => [l.id, { lesson: l, level }])));
    enableSpeech(view);
    addEventListener('hashchange', render);
    if (signedIn) render();
    else showDoor();
  } catch (error) {
    console.error(error);
    view.innerHTML = `<div class="narrow stack"><h1>Курс не открылся</h1><p>${esc(error.message)}</p><div><button id="again">Попробовать ещё раз</button></div></div>`;
    $('#again').onclick = start;
  }
}
start();
