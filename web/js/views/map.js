import { esc, plural } from '../format.js';
import { dayNumber, dueWords, overview, PASS_EXAM, percent, streak } from '../progress.js';
import { $, icons } from '../ui.js';

const STATUS = { done: 'пройден', credited: 'зачтён', next: 'следующий', todo: 'не пройден' };

function intro(app, road) {
  const { records } = app.store;
  const isNew = !records.placement && !records.lesson;
  if (isNew) {
    return `<div class="stack"><h1>С чего начнём?</h1>
      <p>Если вы уже что-то знаете, пройдите тест: он займёт до 15 минут, и пройденные уровни сразу зачтутся. Если учите с нуля, откройте первый урок.</p>
      <div class="row"><a class="button" href="#test">Определить уровень</a><a class="button plain" href="#lesson-${road.next.id}">Начать с нуля</a></div></div>`;
  }
  if (!road.next) {
    return `<div class="stack"><h1>Курс пройден</h1><p>Повторяйте слова и возвращайтесь к урокам, которые забываются. Дальше лучший учитель — книги, фильмы и живой разговор.</p>
      <a class="button" href="#words">Повторить слова</a></div>`;
  }
  const isExam = road.next.type === 'exam';
  const title = isExam ? `Экзамен ${road.next.id.toUpperCase()}` : app.lessons.get(road.next.id).lesson.title;
  const goal = isExam ? 'Все уроки уровня пройдены. Проверьте, что знания закрепились.' : app.lessons.get(road.next.id).lesson.goal;
  return `<div class="stack"><p class="soft">Дальше по маршруту</p><h1>${esc(title)}</h1><p>${esc(goal)}</p>
    <a class="button" href="#${road.next.type}-${road.next.id}">${isExam ? 'Сдать экзамен' : 'Открыть урок'}</a></div>`;
}

function stop(lesson, status) {
  const mark = status === 'done' || status === 'credited' ? icons.tick : '';
  return `<li class="stop ${status}"><a href="#lesson-${lesson.id}" ${status === 'next' ? 'aria-current="step"' : ''}>
    <span class="dot">${mark}</span><span>${status === 'next' ? '<span class="here">Вы здесь</span><br>' : ''}<span class="name">${esc(lesson.title)}</span></span>
    <span class="aloud">${STATUS[status]}</span></a></li>`;
}

function examRow({ level, exam, examPassed, credited, closed, total }) {
  const text = examPassed ? `Экзамен ${level.name} сдан: ${exam.best}%`
    : credited ? `Уровень ${level.name} зачтён вступительным тестом`
      : exam ? `Лучший результат экзамена: ${exam.best}%, нужно ${PASS_EXAM}%`
        : closed === total ? `Все уроки ${level.name} пройдены` : `Экзамен ${level.name}: можно сдать и досрочно`;
  return `<div class="exam ${examPassed || credited ? 'passed' : ''}"><strong>${text}</strong>
    <a href="#exam-${level.id}">${examPassed ? 'Сдать ещё раз' : 'Сдать экзамен'}</a></div>`;
}

export function map(app) {
  const { records } = app.store;
  const road = overview(app.course, records);
  const due = dueWords(app.course, records, dayNumber()).length;
  const days = streak(records.day);
  app.view.innerHTML = `
    <section class="today">${intro(app, road)}
      <dl class="facts">
        <div><dt>курса пройдено</dt><dd>${percent(road.closed, road.total)}%</dd></div>
        <div><dt>${plural(days, 'день', 'дня', 'дней').replace(/^\d+ /, '')} подряд</dt><dd>${days}</dd></div>
        <div><dt><a href="#words">слов повторить</a></dt><dd>${due}</dd></div>
      </dl></section>
    <h2 class="aloud">Карта курса</h2>
    <p class="key"><span class="done b2"><i class="dot">${icons.tick}</i>пройден</span><span class="credited b2"><i class="dot">${icons.tick}</i>зачтён тестом или экзаменом</span><span class="b2"><i class="dot"></i>впереди</span></p>
    ${road.levels.map((l) => `<section class="level ${l.level.id}">
      <div class="level-head"><span class="code">${l.level.name}</span><h2>${esc(l.level.title)}</h2><p>${esc(l.level.summary)}</p><span class="count">${l.closed} из ${l.total}</span></div>
      ${l.level.units.map((u) => `<div class="unit"><h3>${esc(u.title)}</h3><ol class="stops">${u.lessons.map((x) => stop(x, l.status[x.id])).join('')}</ol></div>`).join('')}
      ${examRow(l)}</section>`).join('')}`;
  $('.today .button')?.focus({ preventScroll: true });
}
