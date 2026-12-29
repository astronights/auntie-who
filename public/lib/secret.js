// Scrambles a family on the phone before it is saved, so the database holds
// nothing readable. Uses the browser's own encryption (AES-GCM).
//
// The edit key is the one secret. Two others are made from it, one way only:
//   view key    unlocks the names. It is in the family's link, after the #,
//               which browsers never send to a server.
//   edit proof  is sent to the server to show that someone may save. It cannot
//               unlock anything.
// So relatives cannot work out the edit key, and the server cannot read names.
const encoder = new TextEncoder();
const FORMAT = '1.';
export const VIEW_KEY = /^[A-Za-z0-9_-]{22}$/;
export const EDIT_KEY = /^[A-Za-z0-9_-]{32}$/;

function toText(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
const toBytes = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

async function derive(purpose, editKey) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(`${purpose}:${editKey}`)));
}

export const newEditKey = () => toText(crypto.getRandomValues(new Uint8Array(24)));
// An address for a family, in the same form the server makes.
export const newAddress = () => toText(crypto.getRandomValues(new Uint8Array(16)));
export const viewKeyFrom = async (editKey) => toText((await derive('view', editKey)).slice(0, 16));
export const editProofFrom = async (editKey) => toText(await derive('edit', editKey));

const unlockKey = (viewKey) => crypto.subtle.importKey('raw', toBytes(viewKey), 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function scramble(value, viewKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await unlockKey(viewKey), encoder.encode(JSON.stringify(value)));
  const all = new Uint8Array(12 + secret.byteLength);
  all.set(iv);
  all.set(new Uint8Array(secret), 12);
  return FORMAT + toText(all);
}

export async function unscramble(text, viewKey) {
  try {
    if (!text.startsWith(FORMAT)) throw new Error('unknown format');
    const all = toBytes(text.slice(FORMAT.length));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await unlockKey(viewKey), all.slice(12));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw new Error('This link is not quite right, so we cannot open the family. Please ask for the link again and copy all of it.');
  }
}

// Takes the secret part out of any family link in a piece of writing.
export const withoutKeys = (text) => text.replace(/(\/(?:f|edit)\/[\w-]+)#[^\s]*/g, '$1');
