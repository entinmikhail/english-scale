// Прогон упражнений по одному. Режимы:
//   feedback: true  — урок и экзамен: сразу показываем разбор
//   repeat: true    — ошибки возвращаются в конце, но балл считаем по первой попытке
//   feedback: false — вступительный тест: без подсказок, есть «Не знаю»
import { isCorrect } from './check.js';
import { esc } from './format.js';
import { seeded, shuffle } from './progress.js';
import { say } from './speech.js';
import { $, $$, icons } from './ui.js';

const HINT = {
  choice: 'Выберите вариант',
  gap: 'Впишите пропущенное',
  order: 'Соберите предложение',
  translate: 'Переведите на английский',
  dictation: 'Запишите, что услышали',
};
const listenButtons = (text) => `<div class="row">
  <button type="button" class="plain" data-say="${esc(text)}">${icons.sound.replace('<svg', '<svg width="20" height="20"')} Слушать</button>
  <button type="button" class="plain" data-say="${esc(text)}" data-rate="0.65">Медленнее</button></div>`;

// Заглавная буква первого слова подсказала бы начало фразы.
const tilesOf = (sentence) => sentence.split(' ').map((word, i) =>
  i === 0 && !/^(I|I'\w+|Anna)$/.test(word) ? word[0].toLowerCase() + word.slice(1) : word);

export function runQuiz(root, { items, seed, saved, feedback = true, repeat = false, onSave = () => {}, onDone }) {
  const state = saved ?? { queue: items.map((_, i) => i), pos: 0, first: {} };

  const next = () => {
    state.pos += 1;
    onSave(state);
    show();
  };

  function show() {
    if (state.pos >= state.queue.length) {
      const results = items.map((item, i) => ({ item, ...state.first[i] }));
      onDone({ results, right: results.filter((r) => r.ok).length, total: items.length });
      return;
    }
    const index = state.queue[state.pos];
    const item = items[index];
    const random = seeded(seed + index * 7919);
    const isRepeat = index in state.first;
    let given = '';
    let answered = false;

    root.innerHTML = `<form class="quiz" novalidate>
      <div class="track" role="progressbar" aria-label="Пройдено вопросов" aria-valuenow="${state.pos}" aria-valuemax="${state.queue.length}"><i style="width:${(state.pos / state.queue.length) * 100}%"></i></div>
      <p class="soft">${state.pos + 1} из ${state.queue.length}. ${HINT[item.type]}${isRepeat ? '. Повторяем ошибку' : ''}</p>
      ${item.passage ? `<div class="reading"><p>${esc(item.passage)}</p></div>` : ''}
      ${item.audio ? listenButtons(item.audio) : ''}
      ${item.type === 'dictation' ? listenButtons(item.answers[0]) : `<p class="ask">${esc(item.prompt).replace(/_{2,}/g, '<span aria-label="пропуск">_____</span>')}</p>`}
      <div class="field"></div>
      <div class="foot stack"></div>
    </form>`;
    const field = $('.field', root);
    const foot = $('.foot', root);

    if (item.type === 'choice') {
      field.innerHTML = `<div class="options">${shuffle(item.options, random).map((o) => `<button type="button" data-value="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
      for (const button of $$('.options button', field)) {
        button.onclick = () => {
          given = button.dataset.value;
          if (feedback) return submit();
          $$('.options button', field).forEach((b) => b.classList.toggle('picked', b === button));
          $('[type=submit]', foot).disabled = false;
        };
      }
    } else if (item.type === 'order') {
      drawTiles();
    } else {
      field.innerHTML = '<input id="answer" aria-label="Ваш ответ" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">';
      $('input', field).focus({ preventScroll: true });
      $('input', field).oninput = (e) => { given = e.target.value; };
    }

    foot.innerHTML = `<div class="row">
      ${item.type === 'choice' && feedback ? '' : `<button type="submit" ${item.type === 'choice' ? 'disabled' : ''}>${feedback ? 'Проверить' : 'Дальше'}</button>`}
      <button type="button" class="link" id="unknown">Не знаю</button></div>`;
    $('#unknown', foot).onclick = () => submit(true);
    $('form', root).onsubmit = (e) => {
      e.preventDefault();
      if (answered) next();
      else if (given.trim()) submit();
    };
    if (item.audio || item.type === 'dictation') say(item.audio ?? item.answers[0]);

    function drawTiles() {
      const words = shuffle(tilesOf(item.answers[0]), random);
      let picked = [];
      field.innerHTML = '<div class="stack"><div class="tiles answer" aria-label="Ваше предложение"></div><div class="tiles" aria-label="Слова"></div></div>';
      const [answer, bank] = $$('.tiles', field);
      const draw = () => {
        answer.innerHTML = picked.map((w, i) => `<button type="button" data-i="${i}">${esc(words[w])}</button>`).join('');
        bank.innerHTML = words.map((w, i) => `<button type="button" data-i="${i}" class="${picked.includes(i) ? 'used' : ''}">${esc(w)}</button>`).join('');
        given = picked.map((w) => words[w]).join(' ');
      };
      const handle = (list, change) => {
        list.onclick = (e) => {
          const button = e.target.closest('button');
          if (!button || answered) return;
          change(Number(button.dataset.i));
          draw();
        };
      };
      handle(answer, (i) => { picked = picked.filter((_, k) => k !== i); });
      handle(bank, (i) => { picked.push(i); });
      draw();
    }

    function submit(unknown = false) {
      if (answered) return;
      const ok = !unknown && isCorrect(item, given);
      record(ok, unknown ? '' : given);
      if (!feedback) return next();
      answered = true;
      for (const el of $$('input, .options button, .tiles button', field)) el.disabled = true;
      for (const b of $$('.options button', field)) {
        if (b.dataset.value === item.answers[0]) b.classList.add('right');
        else if (b.dataset.value === given) b.classList.add('wrong');
      }
      const own = !ok && !unknown && (item.type === 'translate' || item.type === 'order');
      const spoken = item.type === 'choice' || item.type === 'gap' ? null : item.answers[0];
      foot.innerHTML = `<div class="verdict ${ok ? 'ok' : 'no'}" role="status">
          <strong>${ok ? 'Верно' : 'Пока нет'}</strong>
          ${ok && item.type !== 'order' ? '' : `<p>Правильно: <b lang="en">${esc(item.answers[0])}</b></p>`}
          ${item.note ? `<p>${esc(item.note)}</p>` : ''}
        </div>
        <div class="row"><button type="submit" id="go">Дальше</button>
          ${spoken ? `<button type="button" class="plain" data-say="${esc(spoken)}">Слушать</button>` : ''}
          ${own ? '<button type="button" class="link" id="own">Мой вариант тоже верный</button>' : ''}</div>`;
      $('#go', foot).focus({ preventScroll: true });
      foot.scrollIntoView({ block: 'nearest' });
      if (own) {
        $('#own', foot).onclick = () => {
          record(true, given, true);
          next();
        };
      }
    }

    // Балл даёт первая попытка. override: ученик засчитал свой вариант перевода.
    function record(ok, answer, override = false) {
      if (!isRepeat) state.first[index] = { ok, given: answer };
      if (override && state.queue.at(-1) === index && state.queue.length > state.pos + 1) state.queue.pop();
      else if (!ok && repeat) state.queue.push(index);
      onSave({ ...state, pos: state.pos + 1 });
    }
  }
  show();
}

export function mistakesHtml(results) {
  const wrong = results.filter((r) => !r.ok);
  if (!wrong.length) return '<p>Ни одной ошибки.</p>';
  return `<h2>Разберите ошибки</h2><ul class="mistakes">${wrong.map(({ item, given }) => `<li>
    <p>${esc(item.prompt || 'Диктант')}</p>
    <p>${given ? `Ваш ответ: ${esc(given)}. ` : ''}Правильно: <b lang="en">${esc(item.answers[0])}</b></p>
    ${item.note ? `<p class="soft">${esc(item.note)}</p>` : ''}${item.lesson ? `<p class="soft">Урок: ${esc(item.lesson)}</p>` : ''}</li>`).join('')}</ul>`;
}
