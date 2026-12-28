import { cleanFamily } from './lib/validate.js';
import { visible } from './lib/edit.js';
import { newEditKey, viewKeyFrom, editProofFrom, scramble, unscramble } from './lib/secret.js';

// Talks to the server, and remembers on this phone only the edit links made here.
async function call(method, path, { proof, body } = {}, area = 'families') {
  let response;
  try {
    response = await fetch(`/api/${area}${path}`, {
      method,
      headers: { ...(proof && { authorization: `Bearer ${proof}` }), ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('We could not connect. Please check your internet and try again.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error ?? 'Something went wrong. Please try again.'), { status: response.status });
  return result;
}

// The server cannot see inside a family, so the page says when there are enough
// people for it to count as a real one.
const COUNT_FROM = 3;
async function pack(family, key) {
  return { data: await scramble(family, await viewKeyFrom(key)), ready: visible(family).length >= COUNT_FROM };
}

export async function createFamily(input, from) {
  const key = newEditKey();
  const { id } = await call('POST', '', { proof: await editProofFrom(key), body: { ...await pack(cleanFamily(input), key), from } });
  return { id, key };
}
// Pass the edit key to edit, or only the view key to look.
export async function loadFamily(id, { editKey, viewKey }) {
  const { data, version } = await call('GET', `/${id}`, { proof: editKey && await editProofFrom(editKey) });
  // Checked again here because the server cannot check it.
  return { family: cleanFamily(await unscramble(data, viewKey ?? await viewKeyFrom(editKey))), version };
}
export async function saveFamily(id, key, input, version) {
  const family = cleanFamily(input);
  const saved = await call('PUT', `/${id}`, { proof: await editProofFrom(key), body: { ...await pack(family, key), version } });
  return { family, version: saved.version };
}
export const deleteFamily = async (id, key) => call('DELETE', `/${id}`, { proof: await editProofFrom(key) });

export const sendMessage = (body) => call('POST', '', { body }, 'contact');

export async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Sorry, this page could not be loaded. Please check your connection and try again.');
  return response.json();
}

// What people said on the title check. `agreed` has the titles enough of them agree with, and
// `asked` how many answers each title has. The site works without either.
export const checksFor = (language) => (document.body.dataset.server === 'yes' ? getJson(`/api/check/${language}`) : Promise.reject()).catch(() => ({ agreed: {}, asked: {} }));
export const sendCheck = (language, body) => call('POST', `/${language}`, { body }, 'check');

// Adds one to the day's total for a step, once each time a page is loaded. Only the step's
// name is sent, never who or which family. Nobody should notice if it fails.
const counted = new Set();
export function countStep(step) {
  if (counted.has(step) || document.body.dataset.server !== 'yes') return;
  counted.add(step);
  fetch('/api/step', { method: 'POST', body: step, keepalive: true }).catch(() => {});
}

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

// Which titles were answered on this device, so nobody is asked twice.
export const myChecks = (language) => read('localStorage', `checked-${language}`, {});
export const rememberChecks = (language, answers) => write('localStorage', `checked-${language}`, answers);

// Carries a relative from someone's family page to the "make your own" page.
export const setStart = (start) => write('sessionStorage', 'start', start);
export const getStart = () => read('sessionStorage', 'start', null);
