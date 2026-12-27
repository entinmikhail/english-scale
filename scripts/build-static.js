// Собирает dist/: сайт без сервера для публикации артефактом Claude.
// Вход там не нужен, прогресс хранит база артефакта (web/js/backend-claude.js).
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCourse } from '../server/course.js';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
cpSync(join(root, 'web'), dist, { recursive: true });
for (const name of ['http', 'local']) rmSync(join(dist, 'js', `backend-${name}.js`));
writeFileSync(join(dist, 'course.json'), JSON.stringify(loadCourse(join(root, 'content'))));

const page = join(dist, 'index.html');
const search = 'Курс английского языка для русскоязычных от A1 до C1. Ученик проходит тест на уровень, затем уроки с правилами, словами, текстами и упражнениями, видит карту маршрута в виде цветных линий метро и повторяет слова по интервалам. Прогресс сохраняется.';
writeFileSync(page, readFileSync(page, 'utf8')
  .replace('name="store" content="http"', 'name="store" content="claude"')
  .replace('</title>', `</title>\n<meta name="claude:search" content="${search}">`));
console.log('Готово: dist/');
