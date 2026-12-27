// Собирает dist-file/english-scale.html: весь сайт одним файлом, который открывается
// двойным щелчком. С диска браузер не загружает модули по относительным путям,
// поэтому каждый модуль вкладывается в карту импорта как data-адрес.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { loadCourse } from '../server/course.js';

const root = join(import.meta.dirname, '..');
const web = join(root, 'web');
const read = (path) => readFileSync(join(web, path), 'utf8');

const imports = {};
for (const entry of readdirSync(join(web, 'js'), { recursive: true })) {
  const name = entry.replaceAll('\\', '/');
  if (!name.endsWith('.js') || /^backend-(http|claude)/.test(name)) continue;
  const code = read(`js/${name}`).replace(/'(\.\.?\/[\w./-]+\.js)'/g, (_, path) =>
    `'app/${posix.join(posix.dirname(name), path)}'`);
  imports[`app/${name}`] = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
}
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const put = (page, from, to) => {
  if (!page.includes(from)) throw new Error(`В index.html нет строки ${from}`);
  return page.replace(from, () => to);
};

let page = read('index.html');
page = put(page, 'name="store" content="http"', 'name="store" content="local"');
page = put(page, '<link rel="stylesheet" href="css/site.css">', `<style>\n${read('css/site.css')}</style>`);
page = put(page, '<script type="module" src="js/app.js"></script>',
  `<script type="application/json" id="course">${json(loadCourse(join(root, 'content')))}</script>
<script type="importmap">${json({ imports })}</script>
<script type="module">import 'app/app.js';</script>`);

mkdirSync(join(root, 'dist-file'), { recursive: true });
writeFileSync(join(root, 'dist-file', 'english-scale.html'), page);
console.log('Готово: dist-file/english-scale.html');
