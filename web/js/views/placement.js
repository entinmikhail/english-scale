import { plural } from '../format.js';
import { BLOCK_PASS, percent, placementBlock, placementResult } from '../progress.js';
import { runQuiz } from '../quiz.js';
import { draft } from '../store.js';
import { $ } from '../ui.js';

const SKILLS = { grammar: 'Грамматика', vocab: 'Лексика', reading: 'Чтение', listening: 'Аудирование' };
const ABOUT = {
  null: 'Начните с первого урока A1: он написан для тех, кто учит с нуля.',
  a1: 'Вы понимаете простые фразы и можете рассказать о себе.',
  a2: 'Вы справляетесь в поездке и в простом разговоре о прошлом и планах.',
  b1: 'Вы держите разговор на знакомые темы и понимаете основное в тексте.',
  b2: 'Вы свободно спорите, читаете статьи и смотрите фильмы без адаптации.',
  c1: 'Вы понимаете подтекст и меняете стиль под ситуацию. Курс пригодится, чтобы отточить слабые места.',
};

export function placement(app) {
  const { course, store, view } = app;
  const draftKey = `${store.user}:placement`;
  const last = store.records.placement?.last;
  view.className = 'narrow';

  function welcome() {
    view.innerHTML = `<div class="stack"><h1>Тест на уровень</h1>
      <p>Вопросы идут от A1 к C1, по девять на уровень. Как только уровень окажется слишком сложным, тест остановится. Это от 3 до 15 минут.</p>
      <p>Не угадывайте: если не уверены, нажмите «Не знаю», и результат будет точнее. Словарём не пользуйтесь.</p>
      <label class="check"><input type="checkbox" id="sound" ${app.sound ? 'checked' : 'disabled'}>${app.sound ? 'Включить вопросы на слух' : 'В этом браузере нет английского голоса, вопросов на слух не будет'}</label>
      <div class="row"><button id="start">${last ? 'Пройти заново' : 'Начать тест'}</button>${last ? '<button class="plain" id="last">Прошлый результат</button>' : ''}</div>
      <p class="soft">Тест проверяет грамматику, слова, чтение и слух. Устную речь и письмо он не оценивает, поэтому считайте результат ориентиром, а не сертификатом.${last ? ' Новый результат заменит прошлый.' : ''}</p></div>`;
    $('#start').onclick = () => block({ seed: Date.now() % 1e9, sound: $('#sound').checked, blocks: [] });
    if (last) $('#last').onclick = () => result(last);
  }

  function block(run) {
    const level = course.levels[run.blocks.length];
    const questions = placementBlock(course.placement[level.id], run.seed + run.blocks.length, run.sound);
    const items = questions.map((q) => ({ ...q, type: 'choice', answers: [q.options[0]] }));
    view.innerHTML = `<div class="stack"><p><strong>Часть ${run.blocks.length + 1}</strong> <span class="soft">из ${course.levels.length} возможных</span></p><div id="quiz"></div></div>`;
    runQuiz($('#quiz'), {
      items, seed: run.seed, feedback: false, saved: run.state,
      onSave: (state) => draft.set(draftKey, { ...run, state }),
      onDone({ results, right, total }) {
        const skills = {};
        for (const { item, ok } of results) {
          const s = (skills[item.skill] ??= { right: 0, total: 0 });
          s.total += 1;
          if (ok) s.right += 1;
        }
        const blocks = [...run.blocks, { level: level.id, right, total, skills }];
        if (right >= BLOCK_PASS && blocks.length < course.levels.length) {
          const nextRun = { ...run, blocks, state: undefined };
          draft.set(draftKey, nextRun);
          block(nextRun);
          return;
        }
        draft.set(draftKey, null);
        const record = { passed: placementResult(blocks), blocks, at: Date.now() };
        store.put('placement', 'last', record);
        app.practised();
        result(record);
      },
    });
    scrollTo(0, 0);
  }

  function result({ passed, blocks }) {
    const reached = course.levels.findIndex((l) => l.id === passed);
    const start = course.levels[reached + 1];
    const totals = {};
    for (const b of blocks) {
      for (const [skill, s] of Object.entries(b.skills)) {
        const t = (totals[skill] ??= { right: 0, total: 0 });
        t.right += s.right;
        t.total += s.total;
      }
    }
    view.innerHTML = `<div class="stack"><p class="soft">Ваш уровень</p>
      <h1>${passed ? `${course.levels[reached].name}, ${course.levels[reached].title.toLowerCase()}` : 'Начинаем с нуля'}</h1>
      <div class="scale result" aria-hidden="true">${course.levels.map((l, i) => `<i class="${l.id} ${i <= reached ? 'lit' : ''}" style="height:${30 + i * 17.5}%">${l.name}</i>`).join('')}</div>
      <p>${ABOUT[passed]}</p>
      ${reached >= 0 ? `<p>Уровни до ${course.levels[reached].name} включительно зачтены на карте. Их уроки открыты, если захотите что-то освежить.</p>` : ''}
      <div class="row"><a class="button" href="#map">${start ? `Открыть карту: дальше ${start.name}` : 'Открыть карту'}</a></div>
      <h2>По навыкам</h2>
      <div class="bars">${Object.entries(totals).map(([skill, t]) => `<div><span>${SKILLS[skill]}</span><div class="track"><i style="width:${percent(t.right, t.total)}%"></i></div><span>${t.right} из ${t.total}</span></div>`).join('')}</div>
      <h2>По уровням</h2>
      <div class="bars">${blocks.map((b) => `<div class="${b.level}"><span>${b.level.toUpperCase()}</span><div class="track"><i style="width:${percent(b.right, b.total)}%"></i></div><span>${b.right} из ${b.total}</span></div>`).join('')}</div>
      <p class="soft">Уровень засчитан, если верны хотя бы ${plural(BLOCK_PASS, 'ответ', 'ответа', 'ответов')} из девяти.</p></div>`;
    scrollTo(0, 0);
  }

  const saved = draft.get(draftKey);
  if (saved) block(saved);
  else welcome();
}
