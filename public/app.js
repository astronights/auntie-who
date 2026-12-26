import { config } from './config.js';
import {
  indexFamily, findRelation, answerFact, describeInEnglish, sideOf, generationOf,
} from './lib/kinship.js';
import { findTitle, findGreeting } from './lib/titles.js';
import { watchVoice, speak } from './lib/speech.js';

const app = document.getElementById('app');
const voices = new Map();
const scrollPositions = new Map();
let languages = [];
let demoFamily;
let answers = []; // Facts the visitor has filled in. Kept until the page is reloaded.
let currentRoute;

// Build elements with text only, so a name can never be treated as code.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key === 'cls' ? 'class' : key, value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
const han = (language, text, tag = 'span', extra = '') => el(tag, {
  cls: `han ${[...text].length > 3 ? 'long' : ''} ${extra}`.trim(), lang: language.htmlLang,
}, text);

function currentFamily() {
  return answers.reduce((family, a) => answerFact(family, a.fact, a.value), demoFamily);
}

// ---------- Screen 1: who are you? ----------
function whoScreen(family) {
  return [
    el('header', { cls: 'hero' },
      el('div', { cls: 'wrap' },
        el('p', { cls: 'brand' }, config.name),
        el('h1', { tabindex: '-1' }, 'Who are you?'),
        el('p', { cls: 'lead' }, 'Tap your name to see what to call everyone.'),
        cups())),
    el('main', { cls: 'wrap' },
      el('ul', { cls: 'names' }, family.people.map((p) => el('li', {}, el('a', { href: `#${p.id}` }, p.name)))),
      el('p', { cls: 'status' }, 'This is a made-up family, for trying things out.')),
  ];
}

// A row of kopitiam cups, large to small, like a family lined up for a photo.
function cups() {
  const sizes = [1, 0.86, 1.08, 0.94, 0.72, 0.58, 0.46];
  let x = 4;
  const cup = (scale, i) => {
    const flower = [0, 72, 144, 216, 288].map((r) => `<ellipse cx="33" cy="40" rx="5" ry="8" transform="rotate(${r} 33 48)" fill="${i % 2 ? '#0f7a63' : '#f08a24'}"/>`).join('');
    const out = `<g transform="translate(${x} ${104 - 88 * scale}) scale(${scale})">
      <ellipse cx="36" cy="86" rx="40" ry="6" fill="#e9d7b6"/><ellipse cx="36" cy="84" rx="40" ry="5" fill="#fffaf0"/>
      <path d="M58 30h8a12 12 0 0 1 0 26h-10" fill="none" stroke="#fffaf0" stroke-width="7"/>
      <path d="M4 16h58l-6 56q-1 10-11 10H21q-10 0-11-10z" fill="#fffaf0"/>
      <path d="M50 16h12l-6 56q-1 10-11 10h-9q12-6 14-66z" fill="#f0dfc0"/>
      <ellipse cx="33" cy="16" rx="29" ry="7" fill="#fffaf0"/><ellipse cx="33" cy="17" rx="25" ry="5" fill="#6b3a1e"/>
      ${flower}<circle cx="33" cy="48" r="4" fill="#fffaf0"/></g>`;
    x += 86 * scale - 4;
    return out;
  };
  const drawing = sizes.map(cup).join('');
  const box = document.createElement('div');
  box.innerHTML = `<svg class="cups" viewBox="0 0 ${Math.ceil(x + 4)} 108" aria-hidden="true"><rect y="98" x="-400" width="1400" height="20" fill="#073b31"/>${drawing}</svg>`;
  return box.firstChild;
}

// ---------- Screen 2: everyone's title ----------
const GROUPS = [
  ['close', () => 'Closest family'],
  ['father', () => 'Dad’s side'],
  ['mother', () => 'Mum’s side'],
  ['parent', () => 'Parent’s side'],
  ['spouse', (spouse) => (spouse ? `${spouse.name}’s side` : 'Husband or wife’s side')],
  ['marriage', () => 'Joined by marriage'],
  ['none', () => 'Not linked yet'],
];

function familyScreen(family, index, viewer) {
  const relatives = family.people.filter((p) => p !== viewer).map((person) => {
    const relation = findRelation(index, viewer.id, person.id);
    return { person, relation, side: relation ? sideOf(relation) : 'none', generation: relation ? generationOf(relation) : 0 };
  });
  relatives.sort((a, b) => b.generation - a.generation);
  const spouseRoute = relatives.find((r) => r.side === 'spouse')?.relation;
  const spouse = spouseRoute && index.people.get(spouseRoute.hops[0].to);

  return [
    bar(el('h1', { tabindex: '-1' }, `You are ${viewer.name}`), el('a', { cls: 'button', href: '#' }, 'Change')),
    el('main', { cls: 'wrap' },
      GROUPS.map(([side, heading]) => {
        const members = relatives.filter((r) => r.side === side);
        return members.length > 0 && el('section', { cls: 'group' },
          el('h2', {}, heading(spouse)),
          el('ul', {}, members.map((r) => el('li', {}, row(viewer, r)))));
      }),
      el('p', { cls: 'status' }, uncheckedNote())),
  ];
}

function row(viewer, { person, relation }) {
  const [main, ...others] = languages;
  const result = relation ? findTitle(main, relation) : { status: 'none' };
  let left;
  if (result.status === 'none') {
    left = [el('span', { cls: 'roman' }, 'No title yet')];
  } else {
    left = [han(main, result.options.map((o) => o.text).join(' / ')), el('span', { cls: 'roman' }, result.options.map((o) => o.roman).join(' / '))];
    if (result.status === 'ask') left.push(el('span', { cls: 'ask' }, 'Which one?'));
  }
  const second = relation && others.map((language) => {
    const other = findTitle(language, relation);
    return other.status === 'known' && el('span', { cls: 'small' }, `${language.name}: ${other.title.say ?? other.title.roman}`);
  });
  return el('a', { cls: 'row', href: `#${viewer.id}--${person.id}` },
    el('span', {}, left),
    el('span', {},
      el('span', { cls: 'who' }, person.name),
      el('span', { cls: 'small' }, relation ? describeInEnglish(relation) : 'Not linked to you'),
      second));
}

// ---------- One relative ----------
function relativeScreen(family, index, viewer, person) {
  const relation = findRelation(index, viewer.id, person.id);
  const found = languages.map((language) => ({ language, result: relation ? findTitle(language, relation) : { status: 'none', options: [], missing: [] } }));
  const [main, ...others] = found;
  const missing = found.flatMap((f) => f.result.missing)[0];
  const byName = main.result.title?.useName;
  const sameAs = main.result.sameAs && index.people.get(main.result.sameAs);

  return [
    bar(el('p', {}, `You are ${viewer.name}`), el('a', { cls: 'button', href: `#${viewer.id}` }, 'Back')),
    el('main', {},
      el('section', { cls: 'title-block' }, el('div', { cls: 'wrap' },
        el('h1', { tabindex: '-1' }, person.name),
        el('p', { cls: 'relation' }, relation ? describeInEnglish(relation) : 'Not linked to you'),
        titleBlock(main))),
      el('div', { cls: 'wrap' },
        missing && question(index, missing),
        settledAnswer(viewer, person),
        byName && el('p', { cls: 'note' }, `Most families just call ${person.name} by name. The title says who ${person.name} is to you.`),
        sameAs && el('p', { cls: 'note' }, `The same as what ${sameAs.name} says.`),
        others.map((f) => otherLanguage(f)),
        greetings(found, relation, person),
        otherWords(found),
        el('p', { cls: 'status' }, found.some((f) => f.result.options.some((o) => o.status !== 'checked')) ? uncheckedNote() : ''))),
  ];
}

function titleBlock({ language, result }) {
  if (result.status === 'none') return el('p', { cls: 'roman' }, `We don’t have a ${language.name} title for this one yet. Your family may have its own.`);
  return result.options.map((o, i) => [
    i > 0 && el('p', { cls: 'or' }, 'or'),
    han(language, o.text, 'p'),
    el('p', { cls: 'roman' }, o.roman),
    listenButton(language, o.text),
  ]).flat();
}

function question(index, fact) {
  const name = (id) => index.people.get(id).name;
  const choice = (label, value) => el('button', {
    cls: 'button', type: 'button', onclick: () => { answers.push({ fact, value }); render(); },
  }, label);
  const older = fact.type === 'older';
  return el('section', { cls: 'panel question' },
    el('h2', {}, older ? `Who is older, ${name(fact.a)} or ${name(fact.b)}?` : `Is ${name(fact.person)} male or female?`),
    el('p', {}, 'The title depends on this.'),
    el('div', { cls: 'answers' }, older
      ? [choice(`${name(fact.a)} is older`, fact.a), choice(`${name(fact.b)} is older`, fact.b)]
      : [choice('Male', 'm'), choice('Female', 'f')]));
}

// Let someone undo a mistaken tap.
function settledAnswer(viewer, person) {
  const about = [viewer.id, person.id];
  const answer = answers.findLast(({ fact }) => (fact.type === 'older' ? about.includes(fact.a) && about.includes(fact.b) : about.includes(fact.person)));
  if (!answer) return null;
  const said = answer.fact.type === 'older'
    ? `You said ${demoFamily.people.find((p) => p.id === answer.value).name} is older. `
    : `You said ${demoFamily.people.find((p) => p.id === answer.fact.person).name} is ${answer.value === 'm' ? 'male' : 'female'}. `;
  return el('p', { cls: 'note' }, said, el('button', {
    cls: 'undo', type: 'button', onclick: () => { answers = answers.filter((a) => a !== answer); render(); },
  }, 'Undo'));
}

function otherLanguage({ language, result }) {
  return el('section', { cls: 'panel' },
    el('h2', {}, language.name),
    result.status === 'none' && el('p', {}, `We don’t have a ${language.name} title for this one yet.`),
    result.options.map((o, i) => [
      i > 0 && el('p', {}, 'or'),
      el('p', { cls: 'say' }, o.say ?? o.roman),
      han(language, o.text, 'p', 'big'),
      o.say && el('p', { cls: 'soft' }, o.roman),
      listenButton(language, o.text),
    ]).flat());
}

function greetings(found, relation, person) {
  const known = found.filter((f) => f.result.status === 'known');
  if (!known.length) return null;
  return el('section', { cls: 'panel' },
    el('h2', {}, `Say hello to ${person.name}`),
    config.occasions.map((occasion) => {
      const lines = known.map(({ language, result }) => {
        const g = findGreeting(language, occasion.id, result.title, generationOf(relation), person.name);
        return g && el('li', {},
          el('p', { cls: 'soft' }, language.name),
          han(language, g.text, 'p'),
          el('p', {}, g.roman),
          el('p', { cls: 'soft' }, g.english),
          listenButton(language, g.text));
      }).filter(Boolean);
      return lines.length > 0 && [el('h3', {}, occasion.label), el('ul', {}, lines)];
    }).flat());
}

function otherWords(found) {
  const items = found.filter((f) => f.result.status === 'known').flatMap(({ language, result }) => {
    const numbers = (result.numbered ?? []).map((n, i, all) => ({ ...n, note: all.length > 1 ? 'by number; families count in different ways' : 'by number' }));
    return [...numbers, ...(result.title.alternatives ?? [])].map((a) => el('li', {},
      han(language, a.text, 'p'),
      el('p', {}, `${a.roman} · ${language.name}`),
      a.note && el('p', { cls: 'soft' }, a.note[0].toUpperCase() + a.note.slice(1))));
  });
  return items.length > 0 && el('section', { cls: 'panel' }, el('h2', {}, 'Other words families use'), el('ul', {}, items));
}

// ---------- Shared pieces ----------
function bar(label, action) {
  return el('header', { cls: 'bar' }, el('div', { cls: 'wrap' }, label, action));
}

function listenButton(language, text) {
  const voice = voices.get(language.id);
  return voice ? el('button', { cls: 'button', type: 'button', onclick: () => speak(voice, text), 'aria-label': `Listen to ${text}` }, 'Listen') : null;
}

function uncheckedNote() {
  return 'These titles have not been checked by a fluent speaker yet. Families differ, so ask an older relative if you are unsure.';
}

// ---------- Moving between screens ----------
// Addresses are plain: #ryan is Ryan's list, #ryan--chloe is Chloe as seen by Ryan.
function render() {
  const route = decodeURIComponent(location.hash.slice(1));
  const [viewerId, relativeId] = route.split('--');
  const family = currentFamily();
  const index = indexFamily(family);
  const viewer = index.people.get(viewerId);
  const relative = index.people.get(relativeId);
  const moved = route !== currentRoute;

  let screen;
  if (viewer && relative && viewer !== relative) screen = relativeScreen(family, index, viewer, relative);
  else if (viewer) screen = familyScreen(family, index, viewer);
  else screen = whoScreen(family);
  app.replaceChildren(...screen);

  document.title = viewer ? `${relative ? relative.name : viewer.name} · ${config.name}` : config.name;
  if (moved) {
    // Going back to a list returns to the same place in it.
    const isList = viewer && !relative;
    const comingBack = isList && currentRoute?.startsWith(`${viewerId}--`);
    if (currentRoute !== undefined) app.querySelector('h1').focus({ preventScroll: true });
    scrollTo(0, comingBack ? scrollPositions.get(route) ?? 0 : 0);
    currentRoute = route;
  }
}

async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

try {
  [demoFamily, ...languages] = await Promise.all([
    getJson('data/demo-family.json'),
    ...config.languages.map((id) => getJson(`data/titles/${id}.json`)),
  ]);
  history.scrollRestoration = 'manual';
  addEventListener('scroll', () => { if (currentRoute !== undefined) scrollPositions.set(currentRoute, scrollY); }, { passive: true });
  addEventListener('hashchange', render);
  render();
  for (const language of languages) {
    watchVoice(language.speech, (voice) => { voices.set(language.id, voice); render(); });
  }
} catch (error) {
  console.error(error);
  app.replaceChildren(el('p', { cls: 'loading' }, 'Sorry, the family could not be loaded. Please check your connection and try again.'));
}
