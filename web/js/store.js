// Прогресс в памяти плюс очередь сохранения. Несохранённое лежит в localStorage,
// поэтому обрыв связи или закрытая вкладка не съедают результат урока.
const local = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  },
  set(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch { /* приватный режим: работаем без черновиков */ }
  },
};

export const draft = {
  get: (name) => local.get(`draft:${name}`),
  set: (name, value) => local.set(`draft:${name}`, value),
};

const BACKENDS = {
  http: () => import('./backend-http.js'),
  claude: () => import('./backend-claude.js'),
  local: () => import('./backend-local.js'),
};

export async function createStore() {
  const kind = document.querySelector('meta[name="store"]').content;
  const backend = await BACKENDS[kind]();
  const store = { backend, user: null, records: {}, saving: 'saved', onStatus: () => {}, onSignedOut: () => {} };
  let pending = {};
  let running = false;
  let delay = 1000;

  const slot = () => `pending:${store.user}`;
  const status = (value) => {
    store.saving = value;
    store.onStatus(value);
  };

  async function flush() {
    if (running) return;
    running = true;
    while (Object.keys(pending).length) {
      status('saving');
      const [path, value] = Object.entries(pending)[0];
      const [recordKind, key] = path.split('/');
      const owner = store.user;
      try {
        await backend.put(recordKind, key, value);
        delay = 1000;
        if (store.user !== owner) break;
        if (pending[path] === value) delete pending[path];
        local.set(slot(), Object.keys(pending).length ? pending : null);
      } catch (error) {
        if (error.signedOut) {
          running = false;
          status('error');
          store.onSignedOut();
          return;
        }
        if (error.permanent) {
          console.error('Запись отклонена', path, error);
          delete pending[path];
          local.set(slot(), Object.keys(pending).length ? pending : null);
          continue;
        }
        status('error');
        await new Promise((r) => setTimeout(r, delay));
        delay = Math.min(delay * 2, 30_000);
      }
    }
    running = false;
    status('saved');
  }

  store.load = async () => {
    const state = await backend.load();
    if (!state) return false;
    store.user = state.login;
    store.records = state.records;
    pending = local.get(slot()) ?? {};
    for (const [path, value] of Object.entries(pending)) {
      const [recordKind, key] = path.split('/');
      (store.records[recordKind] ??= {})[key] = value;
    }
    flush();
    return true;
  };

  store.put = (recordKind, key, value) => {
    (store.records[recordKind] ??= {})[key] = value;
    pending[`${recordKind}/${key}`] = value;
    local.set(slot(), pending);
    flush();
  };

  store.logout = async () => {
    await backend.logout();
    store.user = null;
    store.records = {};
    pending = {};
  };
  return store;
}
