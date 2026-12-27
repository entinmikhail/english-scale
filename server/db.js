// Хранилище на SQLite: пользователи, сессии и записи о прогрессе.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      login TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS records (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, kind, key)
    ) WITHOUT ROWID;
  `);

  const q = {
    addUser: db.prepare('INSERT INTO users (login, password, created_at) VALUES (?, ?, ?)'),
    userByLogin: db.prepare('SELECT id, login, password FROM users WHERE login = ?'),
    addSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    session: db.prepare(`SELECT u.id, u.login FROM sessions s JOIN users u ON u.id = s.user_id
                         WHERE s.token_hash = ? AND s.expires_at > ?`),
    dropSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    dropExpired: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
    records: db.prepare('SELECT kind, key, value FROM records WHERE user_id = ?'),
    putRecord: db.prepare(`INSERT INTO records (user_id, kind, key, value, updated_at) VALUES (?, ?, ?, ?, ?)
                           ON CONFLICT (user_id, kind, key)
                           DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`),
  };

  return {
    // Возвращает нового пользователя или null, если логин занят.
    addUser(login, password) {
      if (q.userByLogin.get(login)) return null;
      const { lastInsertRowid } = q.addUser.run(login, password, Date.now());
      return { id: Number(lastInsertRowid), login };
    },
    userByLogin: (login) => q.userByLogin.get(login),
    addSession(tokenHash, userId, expiresAt) {
      q.dropExpired.run(Date.now());
      q.addSession.run(tokenHash, userId, expiresAt);
    },
    userBySession: (tokenHash) => q.session.get(tokenHash, Date.now()),
    dropSession: (tokenHash) => q.dropSession.run(tokenHash),
    records(userId) {
      const state = {};
      for (const { kind, key, value } of q.records.all(userId)) {
        (state[kind] ??= {})[key] = JSON.parse(value);
      }
      return state;
    },
    putRecord: (userId, kind, key, value) =>
      q.putRecord.run(userId, kind, key, JSON.stringify(value), Date.now()),
    close: () => db.close(),
  };
}
