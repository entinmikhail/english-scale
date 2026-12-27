// Собственный сервер: см. server/app.js.
export const accounts = true;

async function call(method, path, body) {
  const response = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;
  const error = new Error(data.error ?? 'Сервер не отвечает');
  error.signedOut = response.status === 401;
  error.permanent = response.status === 400 || response.status === 413;
  throw error;
}

export const course = () => call('GET', 'api/course');
export const register = (login, password) => call('POST', 'api/register', { login, password });
export const login = (name, password) => call('POST', 'api/login', { login: name, password });
export const logout = () => call('POST', 'api/logout', {});
export const put = (kind, key, value) => call('PUT', `api/records/${kind}/${key}`, value);

export async function load() {
  try {
    return await call('GET', 'api/state');
  } catch (error) {
    if (error.signedOut) return null;
    throw error;
  }
}
