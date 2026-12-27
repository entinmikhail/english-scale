import { esc } from '../format.js';
import { lessonsOf } from '../progress.js';
import { $ } from '../ui.js';

export function reference(app) {
  app.view.className = 'narrow';
  const entries = app.course.levels.flatMap((level) => lessonsOf(level).map((lesson) => ({
    level, lesson,
    title: `${lesson.title} ${lesson.goal}`.toLowerCase(),
    body: lesson.theory.replaceAll('*', '').toLowerCase(),
    words: lesson.words.map((w) => ({ ...w, key: `${w.en} ${w.ru}`.toLowerCase() })),
  })));
  app.view.innerHTML = `<div class="stack"><h1>Справочник</h1>
    <label>Правило или слово, по-русски или по-английски<input id="search" type="search" placeholder="used to, артикль, багаж…" autocomplete="off"></label>
    <div class="lookup" id="found"></div></div>`;
  const draw = (query) => {
    const rows = entries.map((e) => {
      const word = query && e.words.find((w) => w.key.includes(query));
      const rank = !query || e.title.includes(query) ? 0 : word ? 1 : e.body.includes(query) ? 2 : -1;
      return { ...e, word, rank };
    }).filter((e) => e.rank >= 0).sort((a, b) => a.rank - b.rank);
    $('#found').innerHTML = rows.length
      ? rows.map(({ level, lesson, word, rank }) => `<a class="${level.id}" href="#lesson-${lesson.id}"><b class="tag">${level.name}</b><strong>${esc(lesson.title)}</strong>
        <span>${rank === 1 ? `${esc(word.en)} — ${esc(word.ru)}` : esc(lesson.goal)}</span></a>`).join('')
      : '<p>Ничего не нашлось. Попробуйте часть слова.</p>';
  };
  $('#search').oninput = (e) => draw(e.target.value.trim().toLowerCase());
  draw('');
}
