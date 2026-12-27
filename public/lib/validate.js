// Checks a family before it is saved and again when it is opened. Only the fields
// listed here are kept. The server cannot do this, because it cannot read families.
import { cultures } from '../config.js';

// The layout of a saved family. Raise it when a change would be lost or misread by
// an older page, and teach cleanFamily to read every earlier number.
//   1: people, couples, older, titles, languages
//   2: adds title (the family's name for its page) and style (how the tree looks)
export const BUNDLE_VERSION = 2;
// What the page can show. Weddings and others may follow.
const KINDS = ['family'];
// `colour` is left out when the family has the culture's own.
export const NIGHTS = ['red', 'plum', 'blue', 'green'];
export const LOOKS = ['clean', 'garden', 'code', 'space', 'lantern', 'river', 'metro'];

export const LIMITS = { people: 60, name: 40, titles: 200, order: 20 };

const ID = /^[a-z0-9]{1,16}$/;
const TOKENS = /^(F|M|S|D|H|W|oB|yB|oZ|yZ)( (F|M|S|D|H|W|oB|yB|oZ|yZ)){0,11}$/;

export class FamilyError extends Error {}
const check = (ok, message) => { if (!ok) throw new FamilyError(message); };
const list = (value) => { check(Array.isArray(value), 'Something in this family is not in the right form.'); return value; };

export function cleanText(value, what = 'name') {
  check(typeof value === 'string', `Please type a ${what}.`);
  // Control and invisible direction characters have no place in a name.
  const text = value.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
  check([...text].length <= LIMITS.name, `That ${what} is too long. Please keep it under ${LIMITS.name} letters.`);
  check((text.match(/\d/g) ?? []).length < 7, `Please leave phone numbers and dates out of the ${what}.`);
  return text;
}

export function cleanFamily(input) {
  check(input && typeof input === 'object', 'Something in this family is not in the right form.');
  const bundle = input.bundle ?? 1;
  const kind = input.kind ?? 'family';
  // Saved by a newer page than this one. Opening it here could lose what is new.
  check(Number.isInteger(bundle) && bundle >= 1 && bundle <= BUNDLE_VERSION && KINDS.includes(kind), 'This family was made with a newer version of the site. Please close this page and open the link again.');
  const languages = [...new Set(list(input.languages ?? cultures[0].languages))];
  check(languages.length >= 1 && languages.length <= 10 && languages.every((l) => ID.test(l)), 'Something in this family is not in the right form.');

  const people = list(input.people).map((p) => {
    check(p && ID.test(p.id), 'Something in this family is not in the right form.');
    const hidden = p.hidden === true;
    const name = hidden ? '' : cleanText(p.name);
    check(hidden || name, 'Please type a name.');
    check([null, 'm', 'f'].includes(p.sex), 'Something in this family is not in the right form.');
    check(p.birthOrder === null || (Number.isInteger(p.birthOrder) && p.birthOrder >= 1 && p.birthOrder <= LIMITS.order), 'That birth order is not possible.');
    const parents = list(p.parents);
    check(parents.length <= 2 && new Set(parents).size === parents.length, 'A person can have two parents here.');
    return { id: p.id, name, sex: p.sex, parents: [...parents], birthOrder: p.birthOrder, ...(hidden && { hidden }) };
  });
  check(people.length >= 1, 'A family needs at least one person.');
  check(people.length <= LIMITS.people, `A family can have up to ${LIMITS.people} people for now.`);
  const byId = new Map(people.map((p) => [p.id, p]));
  check(byId.size === people.length, 'Something in this family is not in the right form.');

  for (const p of people) {
    const seen = new Set();
    const queue = [...p.parents];
    while (queue.length) {
      const id = queue.pop();
      check(byId.has(id), 'Something in this family is not in the right form.');
      check(id !== p.id, `${p.name || 'Someone'} cannot be their own ancestor.`);
      if (!seen.has(id)) { seen.add(id); queue.push(...byId.get(id).parents); }
    }
  }
  const pairs = (value) => {
    const seen = new Set();
    return list(value).map((pair) => {
      const [a, b] = list(pair);
      check(pair.length === 2 && a !== b && byId.has(a) && byId.has(b), 'Something in this family is not in the right form.');
      return [a, b];
    }).filter(([a, b]) => { const k = `${a} ${b}`; if (seen.has(k)) return false; seen.add(k); return true; });
  };
  const titles = list(input.titles ?? []).map((t) => {
    check(t && ID.test(t.language), 'Something in this family is not in the right form.');
    const text = cleanText(t.text, 'title');
    check(text, 'Please type the title.');
    const word = { language: t.language, text, roman: cleanText(t.roman ?? '', 'title') };
    if (t.path !== undefined) {
      check(typeof t.path === 'string' && TOKENS.test(t.path) && [null, 'older', 'younger'].includes(t.age), 'Something in this family is not in the right form.');
      return { ...word, path: t.path, age: t.age };
    }
    check(byId.has(t.from) && byId.has(t.to) && t.from !== t.to, 'Something in this family is not in the right form.');
    return { ...word, from: t.from, to: t.to };
  });
  check(titles.length <= LIMITS.titles, 'This family has too many titles of its own.');
  const older = pairs(input.older ?? []);
  check(older.length <= people.length * people.length, 'Something in this family is not in the right form.');
  // An unknown look only changes the picture, so it falls back instead of failing.
  const style = LOOKS.includes(input.style) ? input.style : LOOKS[0];
  return { bundle: BUNDLE_VERSION, kind, languages, title: cleanText(input.title ?? '', 'family name'), style, ...(NIGHTS.includes(input.colour) && { colour: input.colour }), people, couples: pairs(input.couples ?? []), older, titles };
}
