import { esc } from '../format.js';
import { examQuestions, PASS_EXAM, percent } from '../progress.js';
import { mistakesHtml, runQuiz } from '../quiz.js';
import { draft } from '../store.js';
import { $ } from '../ui.js';

export function exam(app, id) {
  const index = app.course.levels.findIndex((l) => l.id === id);
  const level = app.course.levels[index];
  const after = app.course.levels[index + 1];
  const draftKey = `${app.store.user}:exam:${id}`;
  app.view.className = `${id} narrow`;

  function begin({ seed, state }) {
    const items = examQuestions(level, seed);
    app.view.innerHTML = `<div class="stack"><p><strong>Экзамен ${level.name}</strong></p><div id="quiz"></div></div>`;
    runQuiz($('#quiz'), {
      items, seed, saved: state,
      onSave: (next) => draft.set(draftKey, { seed, state: next }),
      onDone({ results, right, total }) {
        draft.set(draftKey, null);
        const score = percent(right, total);
        const old = app.store.records.exam?.[id];
        app.store.put('exam', id, { best: Math.max(old?.best ?? 0, score), tries: (old?.tries ?? 0) + 1, at: Date.now() });
        app.practised({ done: `exam-${id}` });
        const passed = score >= PASS_EXAM;
        app.view.innerHTML = `<div class="stack"><p class="big">${score}%</p>
          <h1>${passed ? `Уровень ${level.name} пройден` : `Для зачёта нужно ${PASS_EXAM}%`}</h1>
          <p>Верно ${right} из ${total}. ${passed ? (after ? `Впереди ${after.name}: ${esc(after.summary.toLowerCase())}.` : 'Это последний экзамен курса. Поздравляем!') : 'Ниже видно, к каким урокам вернуться. Вопросы в новой попытке будут другими.'}</p>
          <div class="row"><a class="button" href="#map">К карте</a></div>${mistakesHtml(results)}</div>`;
        scrollTo(0, 0);
      },
    });
  }

  const saved = draft.get(draftKey);
  if (saved) return begin(saved);
  app.view.innerHTML = `<div class="stack"><div class="lesson-head"><p class="soft"><a href="#map">Карта</a></p><h1>Экзамен ${level.name}</h1></div>
    <p>24 вопроса из всех уроков уровня, без повтора ошибок. Для зачёта нужно ${PASS_EXAM}%.</p>
    <p>Экзамен можно сдать и до прохождения уроков: тогда оставшиеся уроки уровня зачтутся.</p>
    <div><button id="start">Начать</button></div></div>`;
  $('#start').onclick = () => begin({ seed: Date.now() % 1e9 });
}
