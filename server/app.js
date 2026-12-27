import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { checkPassword, createLimiter, hashPassword, hashToken, newToken, SESSION_MS } from './auth.js';
import { createValidator } from './records.js';

const MAX_BODY = 64 * 1024;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Нужен JSON');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Слишком большой запрос');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body === null || typeof body !== 'object') throw new Error();
    return body;
  } catch {
    throw new HttpError(400, 'Некорректный JSON');
  }
}

export function createApp({ db, course, webDir, trustProxy = false, allowSignup = true }) {
  const isValid = createValidator(course);
  const courseJson = gzipSync(JSON.stringify(course));
  const courseTag = `"${createHash('sha256').update(courseJson).digest('hex').slice(0, 20)}"`;
  const loginAttempts = createLimiter({ max: 10, windowMs: 15 * 60_000 });
  const signups = createLimiter({ max: 10, windowMs: 60 * 60_000 });

  // За прокси последний адрес в X-Forwarded-For дописан самим прокси, ему можно верить.
  const clientIp = (req) =>
    (trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  const isHttps = (req) => trustProxy && req.headers['x-forwarded-proto'] === 'https';

  const cookie = (req, token, maxAge) =>
    `session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
  const tokenOf = (req) => req.headers.cookie?.match(/(?:^|;\s*)session=([\w-]+)/)?.[1];

  function send(res, status, body, headers = {}) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY, ...headers });
    res.end(JSON.stringify(body));
  }

  function startSession(req, res, user, status) {
    const token = newToken();
    db.addSession(hashToken(token), user.id, Date.now() + SESSION_MS);
    send(res, status, { login: user.login }, { 'Set-Cookie': cookie(req, token, SESSION_MS / 1000) });
  }

  function requireUser(req) {
    const token = tokenOf(req);
    const user = token && db.userBySession(hashToken(token));
    if (!user) throw new HttpError(401, 'Нужно войти');
    return user;
  }

  async function credentials(req) {
    const { login, password } = await readJson(req);
    if (typeof login !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Введите логин и пароль');
    return { login: login.trim().toLowerCase(), password };
  }

  // Браузер всегда шлёт Origin с изменяющими запросами: чужим сайтам отказываем.
  function rejectForeignOrigin(req) {
    const { origin, host } = req.headers;
    if (origin && URL.parse(origin)?.host !== host) throw new HttpError(403, 'Запрос с чужого сайта');
  }

  async function api(req, res, path) {
    if (req.method !== 'GET') rejectForeignOrigin(req);
    const route = `${req.method} ${path}`;

    if (route === 'GET /api/course') {
      const headers = { 'Cache-Control': 'no-cache', ETag: courseTag };
      if (req.headers['if-none-match'] === courseTag) return res.writeHead(304, headers).end();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', ...headers });
      return res.end(courseJson);
    }
    if (route === 'POST /api/register') {
      if (!allowSignup) throw new HttpError(403, 'Регистрация закрыта');
      const { login, password } = await credentials(req);
      if (!/^[\p{L}\p{N}._@+-]{3,64}$/u.test(login)) {
        throw new HttpError(400, 'Логин: от 3 до 64 символов, буквы, цифры и . _ - @ +');
      }
      if (password.length < 8 || password.length > 200) throw new HttpError(400, 'Пароль: не короче 8 символов');
      if (!signups(clientIp(req))) throw new HttpError(429, 'Слишком много регистраций, попробуйте через час');
      const user = db.addUser(login, await hashPassword(password));
      if (!user) throw new HttpError(409, 'Такой логин уже занят');
      return startSession(req, res, user, 201);
    }
    if (route === 'POST /api/login') {
      const { login, password } = await credentials(req);
      if (!loginAttempts(`${clientIp(req)} ${login}`)) {
        throw new HttpError(429, 'Слишком много попыток, попробуйте через 15 минут');
      }
      const user = db.userByLogin(login);
      if (!(await checkPassword(password.slice(0, 200), user?.password))) {
        throw new HttpError(401, 'Неверный логин или пароль');
      }
      return startSession(req, res, user, 200);
    }
    if (route === 'POST /api/logout') {
      const token = tokenOf(req);
      if (token) db.dropSession(hashToken(token));
      return send(res, 200, {}, { 'Set-Cookie': cookie(req, '', 0) });
    }
    if (route === 'GET /api/state') {
      const user = requireUser(req);
      return send(res, 200, { login: user.login, records: db.records(user.id) });
    }
    const record = path.match(/^\/api\/records\/([a-z]+)\/([\w-]+)$/);
    if (record && req.method === 'PUT') {
      const user = requireUser(req);
      const value = await readJson(req);
      if (!isValid(record[1], record[2], value)) throw new HttpError(400, 'Некорректная запись');
      db.putRecord(user.id, record[1], record[2], value);
      return send(res, 200, {});
    }
    throw new HttpError(404, 'Не найдено');
  }

  async function file(req, res, path) {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Метод не поддерживается');
    const target = normalize(join(webDir, path === '/' ? 'index.html' : path));
    if (!target.startsWith(webDir + sep)) throw new HttpError(404, 'Не найдено');
    let body;
    try {
      body = await readFile(target);
    } catch {
      throw new HttpError(404, 'Не найдено');
    }
    const type = TYPES[extname(target)] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', ...SECURITY });
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  return createServer(async (req, res) => {
    try {
      let path;
      try {
        path = decodeURIComponent(req.url.split('?')[0]);
      } catch {
        throw new HttpError(400, 'Некорректный адрес');
      }
      if (path.includes('\0')) throw new HttpError(400, 'Некорректный адрес');
      await (path.startsWith('/api/') ? api(req, res, path) : file(req, res, path));
    } catch (error) {
      if (!error.status) console.error(error);
      if (res.headersSent) return res.destroy();
      send(res, error.status ?? 500, { error: error.status ? error.message : 'Ошибка сервера' });
    }
  });
}
