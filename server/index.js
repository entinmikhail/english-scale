import { join } from 'node:path';
import { createApp } from './app.js';
import { loadCourse } from './course.js';
import { openDb } from './db.js';

const root = join(import.meta.dirname, '..');
const port = Number(process.env.PORT ?? 3000);
const db = openDb(process.env.DB_FILE ?? join(root, 'data', 'english.db'));

const server = createApp({
  db,
  course: loadCourse(join(root, 'content')),
  webDir: join(root, 'web'),
  trustProxy: process.env.TRUST_PROXY === '1',
  allowSignup: process.env.ALLOW_SIGNUP !== '0',
});
server.listen(port, () => console.log(`Сайт открыт: http://localhost:${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  });
}
