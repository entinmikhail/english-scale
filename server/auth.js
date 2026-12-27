import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
export const SESSION_MS = 90 * 24 * 3600 * 1000;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

// Для несуществующего логина считаем такой же хеш, чтобы по времени ответа
// нельзя было узнать, есть ли такой пользователь.
const decoy = hashPassword(randomBytes(16).toString('hex'));

export async function checkPassword(password, stored) {
  const [salt, key] = (stored ?? (await decoy)).split(':').map((part) => Buffer.from(part, 'hex'));
  const same = timingSafeEqual(key, await derive(password, salt, 64));
  return same && stored != null;
}

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// Ограничивает число попыток на ключ за окно времени.
export function createLimiter({ max, windowMs }) {
  const hits = new Map();
  return (key, now = Date.now()) => {
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
    const entry = hits.get(key);
    if (!entry || entry.until <= now) {
      hits.set(key, { count: 1, until: now + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= max;
  };
}
