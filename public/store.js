// Talks to the server, and remembers on this phone only the edit links made here.
async function call(method, path, { key, body } = {}) {
  let response;
  try {
    response = await fetch(`/api/families${path}`, {
      method,
      headers: { ...(key && { authorization: `Bearer ${key}` }), ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('We could not connect. Please check your internet and try again.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error ?? 'Something went wrong. Please try again.'), { status: response.status });
  return result;
}
export const createFamily = (family, from) => call('POST', '', { body: { family, from } });
export const loadFamily = (id, key) => call('GET', `/${id}`, { key });
export const saveFamily = (id, key, family, version) => call('PUT', `/${id}`, { key, body: { family, version } });
export const deleteFamily = (id, key) => call('DELETE', `/${id}`, { key });

// Private browsing and some in-app browsers refuse storage. The site works without it.
const read = (storage, name, fallback) => { try { return JSON.parse(globalThis[storage].getItem(name)) ?? fallback; } catch { return fallback; } };
const write = (storage, name, value) => { try { globalThis[storage].setItem(name, JSON.stringify(value)); return true; } catch { return false; } };

export const myFamilies = () => read('localStorage', 'families', []);
export function rememberFamily(entry) {
  const others = myFamilies().filter((f) => f.id !== entry.id);
  const old = myFamilies().find((f) => f.id === entry.id);
  return write('localStorage', 'families', [{ ...old, ...entry }, ...others]);
}
export const forgetFamily = (id) => write('localStorage', 'families', myFamilies().filter((f) => f.id !== id));

// Carries a relative from someone's family page to the "make your own" page.
export const setStart = (start) => write('sessionStorage', 'start', start);
export const getStart = () => read('sessionStorage', 'start', null);
