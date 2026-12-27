// Версия одним файлом: курс вложен в страницу, прогресс лежит в localStorage
// этого браузера. Копию прогресса можно сохранить в файл и загрузить обратно.
export const accounts = false;
export const backup = true;
const PREFIX = 'english-scale:';
const KINDS = ['lesson', 'exam', 'placement', 'words', 'note', 'day', 'plan'];
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export const course = async () => JSON.parse(document.getElementById('course').textContent);

export async function load() {
  const records = {};
  try {
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(PREFIX)) continue;
      const [kind, key] = name.slice(PREFIX.length).split('/');
      (records[kind] ??= {})[key] = JSON.parse(localStorage.getItem(name));
    }
  } catch {
    throw new Error('Браузер не даёт сохранять данные. Откройте файл не в приватном окне.');
  }
  return { login: 'local', records };
}

export async function put(kind, key, value) {
  localStorage.setItem(`${PREFIX}${kind}/${key}`, JSON.stringify(value));
}
export const logout = async () => {};

export async function exportText() {
  const { records } = await load();
  return JSON.stringify({ app: 'english-scale', version: 1, records });
}

// Заменяет прогресс целиком. Сначала проверяет файл, потом трогает данные.
export async function importText(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch { /* сообщение ниже */ }
  const kinds = isRecord(data?.records) ? Object.entries(data.records) : [];
  const valid = data?.app === 'english-scale' && isRecord(data.records) &&
    kinds.every(([kind, map]) => KINDS.includes(kind) && isRecord(map) && Object.values(map).every(isRecord));
  if (!valid) throw new Error('Это не файл с прогрессом English Scale');
  for (const name of Object.keys(localStorage)) if (name.startsWith(PREFIX)) localStorage.removeItem(name);
  for (const [kind, map] of kinds) for (const [key, value] of Object.entries(map)) await put(kind, key, value);
}
