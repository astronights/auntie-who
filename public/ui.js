// Small building blocks shared by every screen.
import { svg, seal, initial, SIDES, TITLE, useTheme } from './tree/draw.js';

// Builds elements with text only, so a name can never be treated as code.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key === 'cls' ? 'class' : key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const han = (language, text, tag = 'span', extra = '') => el(tag, {
  cls: `han ${[...text].length > 3 ? 'long' : ''} ${extra}`.trim(), lang: language.htmlLang,
}, text);

const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  fit: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M7.500 10.500h6"/>', sound: '<path d="M4 9.500v5h4l5 4v-13l-5 4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>',
  tree: '<path d="M12 8v4M6 16v-1.500Q6 12 8.500 12h7Q18 12 18 14.500V16"/><circle cx="12" cy="5" r="3"/><circle cx="6" cy="19" r="3"/><circle cx="18" cy="19" r="3"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>', share: '<path d="M12 15V4M8 7.500L12 3.500l4 4M5 13v5.500Q5 20 6.500 20h11q1.500 0 1.500-1.500V13"/>',
  poster: '<path d="M7 9V4h10v5M7 17H4.500Q4 17 4 16.500v-6Q4 9 5.500 9h13q1.500 0 1.500 1.500v6q0 .5-.5.5H17M7 14h10v6H7z"/>', people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20q.5-6 6.500-6t6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500q3 1 3.500 5.500"/>',
  pencil: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18z"/>',
  look: '<circle cx="12" cy="12" r="2"/><path d="M12 10c-3-2-2.500-6 0-7 2.500 1 3 5 0 7zM14 12c2-3 6-2.500 7 0-1 2.500-5 3-7 0zM12 14c3 2 2.500 6 0 7-2.500-1-3-5 0-7zM10 12c-2 3-6 2.500-7 0 1-2.500 5-3 7 0z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  words: '<path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
};
export function icon(name) {
  const node = svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, ICONS[name]);
  return node;
}

export function avatar(person, { side = 'plain', size = 'small' } = {}) {
  const box = svg('svg', { viewBox: '-40 -40 80 80', class: `avatar ${size}`, 'aria-hidden': 'true' });
  box.append(seal(initial(person.name), { fill: side === 'you' ? '#c4141f' : SIDES[side].disc, ring: '#d9a441', plain: true }));
  return box;
}

export const button = (label, onclick, extra = '') => el('button', { cls: `button ${extra}`.trim(), type: 'button', onclick }, label);
export const linkButton = (label, href, extra = '') => el('a', { cls: `button ${extra}`.trim(), href }, label);
export const iconButton = (name, label, onclick, extra = '') => el('button', { cls: `round ${extra}`.trim(), type: 'button', onclick, 'aria-label': label, title: label }, icon(name));
export const iconLink = (name, label, href) => el('a', { cls: 'round', href, 'aria-label': label, title: label }, icon(name));
export const panel = (heading, ...children) => el('section', { cls: 'block' }, heading && el('h3', {}, heading), children);

// The top of the side panel: what it is about, and a way out.
export const head = (title, { sub, back, backLabel = 'Back', picture, action } = {}) => el('header', { cls: 'head' },
  picture, el('div', { cls: 'grow' }, el('h2', { tabindex: '-1' }, title), sub && el('p', { cls: 'soft' }, sub)), action, back !== undefined && iconLink('close', backLabel, back));

export function field(label, input, hint) {
  return el('div', { cls: 'field' }, el('label', { for: input.id }, label), hint && el('p', { cls: 'soft' }, hint), input);
}
export const textInput = (id, value = '', props = {}) => el('input', { id, type: 'text', maxlength: 40, autocomplete: 'off', value, ...props });

export function choices(name, legend, options, chosen) {
  return el('fieldset', { cls: 'field' }, el('legend', {}, legend), el('div', { cls: 'pair' },
    options.map(([value, label]) => el('label', { cls: 'choice' },
      el('input', { type: 'radio', name, value, checked: value === chosen }), el('span', {}, label)))));
}

// `empty` is what a list says before anything is chosen.
export const dropdown = (id, label, options, chosen, { empty, ...props } = {}) => field(label, el('select', { id, name: id, ...props },
  empty && el('option', { value: '', disabled: true, selected: !options.some(([value]) => value === chosen) }, empty),
  options.map(([value, words]) => el('option', { value, selected: value === chosen }, words))));

export const checkbox = (id, label, checked) => el('label', { cls: 'choice' },
  el('input', { type: 'checkbox', id, name: 'also', value: id, checked }), el('span', {}, label));

const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
export function orderSelect(id, value) {
  return el('select', { id },
    el('option', { value: '' }, 'Not sure'),
    Array.from({ length: 15 }, (_, i) => i + 1).map((n) => el('option', { value: n, selected: n === value }, n === 1 ? '1st (oldest)' : ordinal(n))));
}
export const orderHint = 'Count all the brothers and sisters, even ones you don’t add here.';

// A form that shows what went wrong and cannot be sent twice.
export function form(onsubmit, label, ...fields) {
  const error = el('p', { cls: 'error', role: 'alert' });
  const send = el('button', { cls: 'button main', type: 'submit' }, label);
  return el('form', {
    novalidate: true,
    onsubmit: async (event) => {
      event.preventDefault();
      if (send.disabled) return;
      send.disabled = true;
      error.textContent = '';
      try { await onsubmit(event.target); } catch (e) { error.textContent = e.message; }
      send.disabled = false;
    },
  }, fields, error, send);
}

export function copyButton(label, text) {
  const node = button(label, async () => {
    try {
      await navigator.clipboard.writeText(text);
      node.textContent = 'Copied';
    } catch {
      node.textContent = 'Press and hold the link to copy it';
    }
    setTimeout(() => { node.textContent = label; }, 3000);
  });
  return node;
}
export const whatsApp = (label, text) => el('a', {
  cls: 'button main', href: `https://wa.me/?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener noreferrer',
}, label);

// Two or three choices side by side, with one always on.
export const segment = (label, options, chosen, onpick) => el('div', { cls: 'segment', role: 'group', 'aria-label': label },
  options.map(([value, name]) => el('button', { type: 'button', 'aria-pressed': String(value === chosen), onclick: () => onpick(value) }, name)));
// A language with two sets of words says which one.
export const languageName = (l) => (l.choice ? `${l.name} (${l.choice})` : l.name);
export const languageSwitch = (ctx) => ctx.languages.length > 1 && segment('Language', ctx.languages.map((l) => [l.id, l.choice ?? l.name]), ctx.language.id, ctx.setLanguage);

// The colours and lettering of a culture. Names are measured to fit, so wait for the
// lettering, but not for long.
export async function dress(culture, languages) {
  document.body.dataset.culture = culture.id;
  useTheme(culture.theme);
  const words = languages.map((l) => l.titles[0].text).join('');
  await Promise.race([Promise.all([document.fonts.load('700 15px Figtree', 'A'), document.fonts.load(`600 27px ${TITLE}`, words)]), new Promise((done) => { setTimeout(done, 1500); })]).catch(() => {});
}
