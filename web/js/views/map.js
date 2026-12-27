import { esc, plural } from '../format.js';
import { dailyPlan, dayNumber, dueWords, overview, PASS_EXAM, percent, streak, weakestLesson } from '../progress.js';
import { $$, icons } from '../ui.js';

const STATUS = { done: 'пройден', credited: 'зачтён', next: 'следующий', todo: 'не пройден' };

function intro(app, road) {
  const { records } = app.store;
  const isNew = !records.placement && !records.lesson;
  if (isNew) {
    return `<div class="stack"><h1>С чего начнём?</h1>
      <p>Если вы уже что-то знаете, пройдите тест: он займёт до 15 минут, и пройденные уровни сразу зачтутся. Если учите с нуля, откройте первый урок.</p>
      <div class="row"><a class="button" href="#test">Определить уровень</a><a class="button plain" href="#lesson-${road.next.id}">Начать с нуля</a></div></div>`;
  }
  const plan = dailyPlan(app.course, records);
  const names = {
    words: (s) => [`Повторить слова: ${s.goal}`, s.done ? 'Повторено' : s.reviewed ? `Уже ${s.reviewed}, осталось ${s.goal - s.reviewed}` : 'Около 5–10 минут'],
    lesson: (s) => [`Урок «${app.lessons.get(s.id).lesson.title}»`, app.lessons.get(s.id).lesson.goal],
    exam: (s) => [`Экзамен ${s.id.toUpperCase()}`, '24 вопроса по всему уровню'],
    note: () => ['Написать своими словами', 'Короткий текст по теме урока'],
  };
  const current = plan.steps.find((s) => !s.done);
  const left = plan.steps.filter((s) => !s.done).length;
  const title = plan.done ? 'На сегодня всё' : left === plan.steps.length ? 'Порция на сегодня' : `Осталось: ${plural(left, 'шаг', 'шага', 'шагов')}`;
  return `<div class="stack"><h1>${title}</h1>
    <ol class="plan">${plan.steps.map((s) => {
    const [name, note] = names[s.kind](s);
    return `<li class="${s.done ? 'ready' : ''}"><a href="#${s.link}" ${s.kind === 'note' ? 'data-open="task"' : ''}><span class="box">${s.done ? icons.tick : ''}</span>
        <span><strong>${esc(name)}</strong><br><span class="soft">${esc(note)}</span></span><span class="aloud">${s.done ? 'сделано' : 'не сделано'}</span></a></li>`;
  }).join('')}</ol>
    ${plan.done ? extra(app, road, plan) : `<a class="button" href="#${current.link}" ${current.kind === 'note' ? 'data-open="task"' : ''}>${left === plan.steps.length ? 'Начать' : 'Продолжить'}</a>`}</div>`;
}

// Порция сделана: заниматься дальше можно, но не обязательно.
function extra(app, road, plan) {
  const { records } = app.store;
  const weak = weakestLesson(records);
  const buttons = [
    road.next && `<a class="button" href="#${road.next.type}-${road.next.id}">${road.next.type === 'exam' ? `Экзамен ${road.next.id.toUpperCase()}` : 'Следующий урок'}</a>`,
    plan.due && `<a class="button plain" href="#words">Ещё слова: ${plan.due}</a>`,
    weak && `<a class="button plain" href="#lesson-${weak}">Подтянуть «${esc(app.lessons.get(weak).lesson.title)}»: ${records.lesson[weak].best}%</a>`,
  ].filter(Boolean);
  return `<p>${road.next ? 'Можно закрыть сайт до завтра. А если идёт хорошо, продолжайте:' : 'Все уроки курса пройдены. Завтра вернутся слова, а дальше лучший учитель — книги, фильмы и живой разговор.'}</p>
    ${buttons.length ? `<div class="row">${buttons.join('')}</div>` : ''}`;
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
  for (const link of $$('[data-open]')) link.onclick = () => { app.openStep = link.dataset.open; };
}
