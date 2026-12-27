// Версия, опубликованная как артефакт Claude: вход не нужен, прогресс лежит
// в личном разделе базы артефакта (data/users/<id>).
export const accounts = false;
const KINDS = ['lesson', 'exam', 'placement', 'words', 'note', 'day', 'plan'];
let home;

export async function course() {
  const response = await fetch('course.json');
  if (!response.ok) throw new Error('Не удалось загрузить курс');
  return response.json();
}

const timeout = (ms) => new Promise((_, reject) => {
  setTimeout(() => reject(new Error('База прогресса не отвечает')), ms);
});

export async function load() {
  const open = async () => {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = await user?.id();
    if (!db || !id) throw new Error('Откройте страницу, войдя в свой аккаунт Claude: без него прогресс негде хранить');
    home = db.doc(`data/users/${id}/progress`);
    const lists = await Promise.all(KINDS.map((kind) => home.collection(kind).limit(1000).get()));
    const records = {};
    lists.forEach((list, i) => {
      for (const doc of list.docs) (records[KINDS[i]] ??= {})[doc.id] = structuredClone(doc.data());
    });
    return { login: id, records };
  };
  return Promise.race([open(), timeout(20_000)]);
}

export async function put(kind, key, value) {
  try {
    await home.collection(kind).doc(key).set(value);
  } catch (error) {
    error.permanent = error.code === 'invalid_argument';
    throw error;
  }
}
export const logout = async () => {};
