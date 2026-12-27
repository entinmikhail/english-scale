import { esc, theoryHtml } from '../format.js';
import { addWords, dayNumber, lessonRecord, overview, PASS_LESSON, percent } from '../progress.js';
import { mistakesHtml, runQuiz } from '../quiz.js';
import { hush } from '../speech.js';
import { draft } from '../store.js';
import { $, $$, icons } from '../ui.js';

const STEPS = [['theory', 'Правило'], ['words', 'Слова'], ['text', 'Текст'], ['practice', 'Упражнения'], ['task', 'Своими словами']];

export function lesson(app, id) {
  const { lesson: data, level } = app.lessons.get(id);
  const draftKey = `${app.store.user}:lesson:${id}`;
  let saveTimer;

  app.view.className = `${level.id} narrow`;
  app.view.innerHTML = `<div class="lesson-head"><p class="soft"><a href="#map">Карта</a>, ${level.name}</p><h1>${esc(data.title)}</h1><p>${esc(data.goal)}</p></div>
    <div class="steps" role="group" aria-label="Части урока">${STEPS.map(([key, name]) => `<button type="button" data-step="${key}">${name}</button>`).join('')}</div>
    <div id="body"></div>`;
  const body = $('#body');
  const follow = (step, text) => `<div><button type="button" data-step="${step}">${text}</button></div>`;

  const steps = {
    theory() {
      body.innerHTML = `<div class="stack"><p class="soft">Нажмите на английский пример, чтобы услышать его.</p><div class="theory">${theoryHtml(data.theory)}</div>${follow('words', 'К словам')}</div>`;
    },
    words() {
      body.innerHTML = `<div class="stack"><p class="soft">Прочитайте вслух. После упражнений эти слова начнут возвращаться на повторение.</p><ul class="words">${data.words.map((w) => `<li>
        <button type="button" class="sound" data-say="${esc(w.en)}" aria-label="Слушать: ${esc(w.en)}">${icons.sound}</button>
        <strong lang="en">${esc(w.en)}</strong><span>${esc(w.ru)}</span><span class="example" lang="en">${esc(w.example)}</span></li>`).join('')}</ul>${follow('text', 'К тексту')}</div>`;
    },
    text() {
      const { title, paragraphs } = data.text;
      body.innerHTML = `<div class="stack"><h2 lang="en">${esc(title)}</h2><div class="reading" lang="en">${paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
        <div class="row"><button type="button" class="plain" data-say="${esc(paragraphs.join(' '))}">Слушать целиком</button>${follow('practice', 'К упражнениям')}</div>
        <p class="soft">Упражнения начнутся с вопросов по этому тексту.</p></div>`;
    },
    practice() {
      const passage = data.text.paragraphs.join('\n');
      const practice = data.practice.filter((e) => app.sound || e.type !== 'dictation');
      const items = [...data.text.questions.map((q) => ({ ...q, passage })), ...practice];
      const saved = draft.get(draftKey);
      const seed = saved?.seed ?? Date.now() % 1e9;
      const fits = saved?.size === items.length;
      runQuiz(body, {
        items, seed, repeat: true,
        saved: fits ? saved.state : undefined,
        onSave: (state) => draft.set(draftKey, { seed, size: items.length, state }),
        onDone: finish,
      });
    },
    task() {
      const note = app.store.records.note?.[id]?.text ?? '';
      body.innerHTML = `<div class="stack"><h2>Своими словами</h2><p>${esc(data.task).replace(/\*([^*]+)\*/g, '<i lang="en">$1</i>')}</p>
        <label>Ваш текст<textarea id="note" lang="en" maxlength="10000"></textarea></label>
        <p class="soft">Текст сохраняется сам. Автоматической проверки здесь нет: перечитайте его через день и сверьте с правилом урока или покажите преподавателю.</p>
        <div><a class="button" href="#map">К карте</a></div></div>`;
      const area = $('#note');
      area.value = note;
      const save = () => {
        clearTimeout(saveTimer);
        if (area.value !== (app.store.records.note?.[id]?.text ?? '')) app.store.put('note', id, { text: area.value });
      };
      area.oninput = () => {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 800);
      };
      area.onblur = save;
    },
  };

  function finish({ results, right, total }) {
    draft.set(draftKey, null);
    const score = percent(right, total);
    const passed = score >= PASS_LESSON;
    const { records } = app.store;
    app.store.put('lesson', id, lessonRecord(records.lesson?.[id], score, Date.now()));
    app.store.put('words', id, addWords(records.words?.[id], data, dayNumber() + 1));
    app.practised(passed ? { done: `lesson-${id}` } : undefined);
    const { next } = overview(app.course, records);
    body.innerHTML = `<div class="stack"><p class="big">${score}%</p>
      <h2>${passed ? 'Урок пройден' : `Нужно ${PASS_LESSON}%, попробуйте ещё раз`}</h2>
      <p>С первой попытки верно ${right} из ${total}. ${passed ? 'Слова урока вернутся на повторение завтра.' : 'Перечитайте правило и вернитесь к упражнениям.'}</p>
      <div class="row">${passed ? '<button type="button" data-step="task">Закрепить своими словами</button>' : '<button type="button" data-step="theory">Перечитать правило</button>'}
        ${passed && next ? `<a class="button plain" href="#${next.type}-${next.id}">${next.type === 'exam' ? 'Экзамен уровня' : 'Следующий урок'}</a>` : ''}
        <button type="button" class="link" data-step="practice">Пройти заново</button></div>
      ${mistakesHtml(results)}</div>`;
  }

  function open(step) {
    hush();
    for (const b of $$('.steps button')) {
      if (b.dataset.step === step) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    }
    steps[step]();
  }
  app.view.onclick = (event) => {
    const step = event.target.closest('[data-step]')?.dataset.step;
    if (!step || !body.isConnected) return;
    open(step);
    scrollTo(0, 0);
  };
  const wanted = app.openStep;
  app.openStep = null;
  open(wanted ?? (draft.get(draftKey) ? 'practice' : 'theory'));
}
