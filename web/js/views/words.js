import { isWordCorrect } from '../check.js';
import { esc, plural } from '../format.js';
import { dayNumber, dueWords, reviewWord, wordStats } from '../progress.js';
import { say } from '../speech.js';
import { $ } from '../ui.js';

const SESSION = 20;

export function words(app) {
  const { store, course, view } = app;
  view.className = 'narrow';

  function home(note = '') {
    const due = dueWords(course, store.records, dayNumber());
    const { total, strong } = wordStats(store.records);
    view.innerHTML = `<div class="stack"><h1>${due.length ? `Повторить: ${plural(due.length, 'слово', 'слова', 'слов')}` : 'Слова'}</h1>
      ${note ? `<p>${note}</p>` : ''}
      ${total ? `<dl class="facts"><div><dt>слов изучается</dt><dd>${total}</dd></div><div><dt>закреплено надолго</dt><dd>${strong}</dd></div><div><dt>ждут сегодня</dt><dd>${due.length}</dd></div></dl>` : ''}
      <p>${total ? 'Каждое верное слово возвращается позже: через день, три дня, неделю, две, месяц, три месяца. Забытое возвращается сразу.' : 'Здесь появятся слова из уроков, которые вы прошли. Сайт будет напоминать их через растущие промежутки, пока не запомнятся.'}</p>
      <div>${due.length ? '<button id="start">Повторять</button>' : total ? '<p><strong>На сегодня всё повторено.</strong></p>' : '<a class="button" href="#map">Выбрать урок</a>'}</div></div>`;
    if (due.length) $('#start').onclick = () => session(due.slice(0, SESSION));
  }

  function session(queue) {
    let pos = 0;
    let right = 0;
    const planned = queue.length;
    const missed = new Set();

    function show() {
      if (pos >= queue.length) {
        app.practised();
        home(`Готово. С первого раза вспомнили ${right} из ${planned}. <a href="#map">К порции на сегодня</a>`);
        return;
      }
      const word = queue[pos];
      const id = `${word.lesson}/${word.en}`;
      const count = word.en.split(' ').length;
      view.innerHTML = `<form class="quiz"><div class="track"><i style="width:${(pos / queue.length) * 100}%"></i></div>
        <p class="soft">Вспомните по-английски. Начинается на «${esc(word.en.replace(/^to /, '')[0])}»${count > 1 ? `, ${plural(count, 'слово', 'слова', 'слов')}` : ''}</p>
        <p class="ask">${esc(word.ru)}</p>
        <input id="answer" aria-label="Слово по-английски" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
        <div class="foot stack"><div class="row"><button type="submit">Проверить</button><button type="button" class="link" id="unknown">Не помню</button></div></div></form>`;
      const input = $('#answer');
      input.focus({ preventScroll: true });
      let answered = false;

      const check = (known) => {
        answered = true;
        input.disabled = true;
        if (!missed.has(id)) {
          const saved = store.records.words[word.lesson];
          store.put('words', word.lesson, { ...saved, [word.en]: reviewWord(saved[word.en], known, dayNumber()) });
          app.practised({ words: 1 });
          if (known) right += 1;
        } else if (known) {
          // Вспомнили со второго раза: на сегодня хватит, спросим завтра.
          store.put('words', word.lesson, { ...store.records.words[word.lesson], [word.en]: [0, dayNumber() + 1] });
        }
        if (!known) {
          missed.add(id);
          queue.push(word);
        }
        if (app.sound) say(word.en);
        $('.foot').innerHTML = `<div class="verdict ${known ? 'ok' : 'no'}" role="status"><strong>${known ? 'Верно' : 'Повторим ещё раз'}</strong>
          <p><b lang="en">${esc(word.en)}</b> — ${esc(word.ru)}</p><p lang="en">${esc(word.example)}</p></div>
          <div class="row"><button type="submit" id="go">Дальше</button></div>`;
        $('#go').focus({ preventScroll: true });
      };
      $('#unknown').onclick = () => check(false);
      $('form').onsubmit = (event) => {
        event.preventDefault();
        if (answered) {
          pos += 1;
          show();
        } else if (input.value.trim()) check(isWordCorrect(word.en, input.value));
      };
    }
    show();
  }
  home();
}
