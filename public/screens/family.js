// What relatives see beside the tree: who are you, what you call one relative, and the list.
import { cultureOf } from '../config.js';
import { indexFamily, findRelation, describeInEnglish, sideOf, generationOf } from '../lib/kinship.js';
import { findTitle, findGreeting, sharedPath } from '../lib/titles.js';
import { visible, setTitle, removeTitle } from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { speak } from '../lib/speech.js';
import { setStart } from '../store.js';
import { SIDES } from '../tree/draw.js';
import { el, han, button, linkButton, panel, field, textInput, checkbox, form, head, avatar, icon, languageSwitch } from '../ui.js';

export const nameGrid = (ctx, route = (p) => p.id) => el('ul', { cls: 'names' }, visible(ctx.family).map((p) => el('li', {}, el('a', { href: ctx.link(route(p)) }, avatar(p), el('span', {}, p.name)))));

// What to write under each person on the tree, for whoever is speaking.
export function treeLabel(ctx, viewerId, language) {
  const index = indexFamily(ctx.family);
  return (person) => {
    if (person.id === viewerId) return null;
    const relation = findRelation(index, viewerId, person.id);
    if (!relation) return { side: 'none' };
    const result = findTitle(language, relation, ctx.family.titles);
    const side = sideOf(relation);
    if (result.status === 'none') return { side };
    if (result.status === 'ask') return { side, ask: true, title: result.options.map((o) => o.text).join(' / ') };
    return { side, title: result.title.text, roman: result.title.say ?? result.title.roman };
  };
}

const SIDE_NAMES = {
  close: () => 'Closest family',
  father: () => 'Dad’s side',
  mother: () => 'Mum’s side',
  parent: () => 'Parent’s side',
  spouse: (spouse) => (spouse?.name ? `${spouse.name}’s side` : 'Husband or wife’s side'),
  marriage: () => 'Joined by marriage',
  none: () => 'Not linked yet',
};

export function relativesOf(ctx, viewer) {
  const index = indexFamily(ctx.family);
  const relatives = visible(ctx.family).filter((p) => p.id !== viewer.id).map((person) => {
    const relation = findRelation(index, viewer.id, person.id);
    return { person, relation, side: relation ? sideOf(relation) : 'none', generation: relation ? generationOf(relation) : 0 };
  }).sort((a, b) => b.generation - a.generation);
  const route = relatives.find((r) => r.side === 'spouse')?.relation;
  const spouse = route && index.people.get(route.hops[0].to);
  return Object.keys(SIDE_NAMES).map((side) => ({ side, name: SIDE_NAMES[side](spouse), members: relatives.filter((r) => r.side === side) })).filter((g) => g.members.length);
}

export const legend = (groups) => el('ul', { cls: 'legend' }, groups.map((g) => el('li', {}, dot(g.side), g.name)));
function dot(side) {
  const node = el('i', { cls: 'dot' });
  node.style.background = SIDES[side].disc;
  return node;
}

// ---------- Panels ----------
export const whoPanel = (ctx) => [
  head('Who are you?', { sub: 'Tap your name.' }),
  nameGrid(ctx),
];

export function viewerPanel(ctx, viewer) {
  return [
    head(`You are ${viewer.name}`, { picture: avatar(viewer, { side: 'you', size: 'large' }), action: linkButton('Change', ctx.link(ctx.demo ? 'who' : '')) }),
    el('p', {}, 'Tap anyone to see what to call them.'),
    languageSwitch(ctx),
    legend(relativesOf(ctx, viewer)),
    otherSide(ctx, viewer),
  ];
}

// The list is the easier view for anyone who finds the tree fiddly.
export function listView(ctx, viewer) {
  if (!viewer) return [el('p', { cls: 'tip' }, 'Choose who you are first.'), nameGrid(ctx)];
  return relativesOf(ctx, viewer).map((g) => el('section', { cls: 'group' },
    el('h3', {}, dot(g.side), g.name),
    el('ul', {}, g.members.map((r) => el('li', {}, row(ctx, viewer, r))))));
}

function row(ctx, viewer, { person, relation, side }) {
  const { language } = ctx;
  const result = relation ? findTitle(language, relation, ctx.family.titles) : { status: 'none' };
  const title = result.status === 'none' ? el('span', { cls: 'soft' }, 'No title yet') : [
    han(language, result.options.map((o) => o.text).join(' / ')), el('span', { cls: 'roman' }, result.options.map((o) => o.say ?? o.roman).filter(Boolean).join(' / ')),
    result.status === 'ask' && el('span', { cls: 'ask' }, 'Which one?')];
  const node = el('a', { cls: 'row', href: ctx.link(ctx.canEdit ? `person/${person.id}` : `${viewer.id}--${person.id}`) },
    avatar(person, { side }),
    el('span', { cls: 'who' }, el('b', {}, person.name), el('span', { cls: 'soft' }, relation ? describeInEnglish(relation, ctx.canEdit ? `${viewer.name}’s` : 'Your') : 'Not linked yet')),
    el('span', { cls: 'what' }, title));
  node.style.setProperty('--soft', SIDES[side].soft);
  node.style.setProperty('--deep', SIDES[side].deep);
  return node;
}

// The way a family page leads to the next family.
function otherSide(ctx, viewer) {
  if (ctx.canEdit || !ctx.server || !ctx.id) return null;
  return el('section', { cls: 'invite' }, el('h3', {}, 'Got another side of the family?'),
    button('Make one for your other side', () => { setStart({ from: ctx.id, name: viewer?.name, sex: viewer?.sex }); location.assign('/new'); }, 'dark'));
}

// ---------- One relative ----------
// What one person calls another: the question if something is missing, then the title.
export function titleFor(ctx, viewer, person) {
  const { language } = ctx;
  const index = indexFamily(ctx.family);
  const relation = findRelation(index, viewer.id, person.id);
  const result = relation ? findTitle(language, relation, ctx.family.titles) : { status: 'none', options: [], missing: [] };
  const missing = result.missing.find((f) => (f.type === 'sex' ? [f.person] : [f.a, f.b]).every((id) => index.people.get(id).name));
  const side = relation ? sideOf(relation) : 'none';
  const sameAs = result.sameAs && index.people.get(result.sameAs).name;
  const card = titleCard(ctx, result);
  card.style.setProperty('--soft', SIDES[side].soft);
  card.style.setProperty('--deep', SIDES[side].deep);
  return {
    relation, result, side,
    parts: [
      missing && question(ctx, index, missing),
      ctx.settled?.(viewer, person),
      languageSwitch(ctx),
      card,
      result.title?.useName && el('p', { cls: 'soft' }, `Most families just call ${person.name} by name.`),
      sameAs && el('p', { cls: 'soft' }, `The same as what ${sameAs} says.`),
    ],
  };
}

export function relativePanel(ctx, viewer, person) {
  const { relation, result, side, parts } = titleFor(ctx, viewer, person);
  return [
    head(person.name, { sub: relation ? describeInEnglish(relation) : 'Not linked to you', picture: avatar(person, { side, size: 'large' }), back: ctx.link(viewer.id), backLabel: 'Close' }),
    inOtherLanguages(ctx, relation, side) ?? parts,
    greetings(ctx, result, relation, person),
    otherWords(ctx, result),
    button(`See the tree as ${person.name}`, () => { location.hash = ctx.link(person.id); }, 'wide'),
    result.options.some((o) => o.status === 'unchecked') && el('p', { cls: 'small' }, uncheckedNote()),
  ];
}

function listenButton(ctx, language, text) {
  const voice = ctx.voices.get(language.id);
  // A voice cannot read a title typed in another script, such as English letters.
  if (!voice || !new RegExp(`\\p{Script=${language.script}}`, 'u').test(text)) return null;
  return el('button', { cls: 'button listen', type: 'button', onclick: () => speak(voice, text), 'aria-label': `Listen to ${text}` }, icon('sound'), 'Listen');
}

function titleCard(ctx, result) {
  const { language } = ctx;
  return el('section', { cls: 'card' },
    result.status === 'none' ? el('p', {}, 'We don’t have a title for this one yet. Your family may have its own.')
      : result.options.map((o, i) => [
        i > 0 && el('p', { cls: 'or' }, 'or'),
        han(language, o.text, 'p', 'big'),
        o.say && el('p', { cls: 'say' }, o.say),
        o.roman && el('p', { cls: 'roman' }, o.roman),
        listenButton(ctx, language, o.text)]));
}

function question(ctx, index, fact) {
  const name = (id) => index.people.get(id).name;
  const choice = (label, value) => button(label, () => ctx.answer(fact, value), 'dark');
  const older = fact.type === 'older';
  return el('section', { cls: 'question' },
    el('h3', {}, older ? `Who is older, ${name(fact.a)} or ${name(fact.b)}?` : `Is ${name(fact.person)} male or female?`),
    el('p', {}, 'The title depends on this.'),
    el('div', { cls: 'pair' }, older
      ? [choice(name(fact.a), fact.a), choice(name(fact.b), fact.b)]
      : [choice('Male', 'm'), choice('Female', 'f')]));
}

// The first greeting is shown. The rest are for particular days, so they wait behind a tap.
// On the English sample only: the same relative in one language from each culture. The tree
// already shows the English word.
function inOtherLanguages(ctx, relation, side) {
  if (!ctx.others || !relation) return null;
  const rows = ctx.others.map((language) => ({ language, result: findTitle(language, relation) })).filter((x) => x.result.options.length);
  if (!rows.length) return null;
  const card = el('ul', { cls: 'card across' }, rows.map(({ language, result }) => el('li', {},
    el('span', {}, language.name),
    result.options.map((o, i) => [i > 0 && 'or', han(language, o.text), el('span', { cls: 'roman' }, o.say ?? o.roman)]))));
  card.style.setProperty('--soft', SIDES[side].soft);
  card.style.setProperty('--deep', SIDES[side].deep);
  return card;
}
function greetings(ctx, result, relation, person) {
  if (result.status !== 'known') return null;
  const { language } = ctx;
  const [first, ...rest] = cultureOf([language.id]).occasions.map((occasion) => ({ occasion, g: findGreeting(language, occasion.id, result.title, generationOf(relation), person.name) })).filter((x) => x.g);
  if (!first) return null;
  const bubble = (g) => el('div', { cls: 'bubble' }, han(language, g.text, 'p'), el('p', { cls: 'roman' }, g.roman), el('p', { cls: 'soft' }, g.english), listenButton(ctx, language, g.text));
  return [
    panel('Say hello', bubble(first.g)),
    rest.map(({ occasion, g }) => el('details', { cls: 'block' }, el('summary', {}, `For ${occasion.label}`), bubble(g))),
  ];
}

function otherWords({ language }, result) {
  if (result.status !== 'known') return null;
  const numbers = (result.numbered ?? []).map((n, i, all) => ({ ...n, note: all.length > 1 ? 'by number; families count in different ways' : 'by number' }));
  const items = [...numbers, ...(result.title.alternatives ?? [])].map((a) => el('li', {}, han(language, a.text), el('span', { cls: 'soft' }, [a.roman, a.note].filter(Boolean).join(', '))));
  return items.length > 0 && el('details', { cls: 'block' }, el('summary', {}, 'Other words families use'), el('ul', { cls: 'words' }, items));
}

export const uncheckedNote = () => 'Suggested titles are not yet checked by a fluent speaker. If unsure, ask an older relative.';

// ---------- Changing a title (edit link only) ----------
export function titleForm(ctx, relation, viewer, person, result) {
  const { language } = ctx;
  const { own } = result;
  const shared = sharedPath(relation);
  const id = `title-${language.id}`;
  const first = result.options[0];
  const word = textInput(id, own?.text ?? (result.status === 'known' ? first.text : ''));
  const roman = textInput(`${id}-say`, own?.roman ?? (result.status === 'known' ? first.say ?? first.roman : ''));
  const onlyPair = checkbox(`${id}-pair`, `Only when ${viewer.name} speaks to ${person.name}`, own ? own.path === undefined : false);
  const save = async () => {
    const text = cleanText(word.value, 'title');
    if (!text) throw new Error('Please type the title.');
    // A new word with the old pronunciation left behind would be wrong, so drop it.
    const typed = cleanText(roman.value, 'title');
    const say = text !== cleanText(word.defaultValue, 'title') && typed === cleanText(roman.defaultValue, 'title') ? '' : typed;
    const base = { language: language.id, text, roman: say };
    const pairOnly = !shared || onlyPair.querySelector('input').checked;
    const title = pairOnly ? { ...base, from: viewer.id, to: person.id } : { ...base, ...shared };
    await ctx.save(setTitle(ctx.family, title, own), `Saved. ${pairOnly ? `${viewer.name} says` : 'Everyone related this way says'} ${text}.`);
  };
  return el('details', { cls: 'block' },
    el('summary', {}, 'We say something else'),
    form(save, 'Save title',
      field('What your family says', word, 'In any script, or in English letters.'),
      field('How to say it', roman, 'You can leave this empty.'),
      shared && onlyPair,
      shared && el('p', { cls: 'soft' }, 'Leave this unticked to change it for everyone related in the same way.')),
    own && button('Go back to the suggested title', () => ctx.save(removeTitle(ctx.family, own), 'Back to the suggested title.').catch(() => {}), 'plain'));
}
