// What relatives see beside the tree: who are you, what you call one relative, and the list.
import { cultureOf } from '../config.js';
import { indexFamily, findRelation, describeInEnglish, sideOf, generationOf } from '../lib/kinship.js';
import { findTitle, findGreeting, sharedPath } from '../lib/titles.js';
import { visible, setTitle, removeTitle, whichOne, fullName } from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { speak } from '../lib/speech.js';
import { setStart, sendMessage } from '../store.js';
import { titleKey } from '../lib/check.js';
import { SIDES } from '../tree/draw.js';
import { el, han, button, linkButton, panel, field, textInput, checkbox, form, head, avatar, iconButton, languageSwitch, languageName } from '../ui.js';

export const nameGrid = (ctx, route = (p) => p.id) => el('ul', { cls: 'names' }, visible(ctx.family).map((p) => el('li', {}, el('a', { href: ctx.link(route(p)) }, avatar(p), el('span', {}, p.name, whichOne(ctx.family, p.id) && el('small', {}, whichOne(ctx.family, p.id)))))));

// How to say a title. Some words are only for talking about someone, who is called by name.
const spoken = (title) => (title.byName ? 'by name' : title.say ?? title.roman);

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
    return { side, title: result.title.text, lines: result.title.lines, roman: spoken(result.title) };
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
    head(`You are ${viewer.name}`, { sub: whichOne(ctx.family, viewer.id), picture: avatar(viewer, { side: 'you', size: 'large' }), action: !ctx.only && linkButton('Change', ctx.link(ctx.demo ? 'who' : '')) }),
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
    han(language, result.options.map((o) => o.text).join(' / ')), el('span', { cls: 'roman' }, result.options.map(spoken).filter(Boolean).join(' / ')),
    result.status === 'ask' && el('span', { cls: 'ask' }, 'Which one?')];
  const node = el('a', { cls: 'row', href: ctx.link(`${viewer.id}--${person.id}`) },
    avatar(person, { side }),
    el('span', { cls: 'who' }, el('b', {}, person.name), el('span', { cls: 'soft' }, relation ? describeInEnglish(relation) : 'Not linked yet')),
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
  const sameAs = result.sameAs && fullName(ctx.family, result.sameAs);
  const card = tint(titleCard(ctx, result, person), side);
  return {
    relation, result, side, card,
    parts: [
      missing && question(ctx, missing),
      ctx.settled?.(viewer, person),
      languageSwitch(ctx),
      card,
      result.title?.useName && !result.title.byName && el('p', { cls: 'soft' }, result.title.instead ?? `Most families just call ${person.name} by name.`),
      sameAs && el('p', { cls: 'soft' }, `The same as what ${sameAs} says.`),
    ],
  };
}

export function relativePanel(ctx, viewer, person) {
  const { relation, result, side, card, parts } = titleFor(ctx, viewer, person);
  const [hello, ...later] = greetings(ctx, result, relation, person);
  if (hello) card.append(phrase(ctx, ctx.language, { label: 'Say hello', ...hello.g }));
  // Greetings for particular days and other words wait behind one tap.
  const extra = [...later.map(({ occasion, g }) => ({ label: `For ${occasion.label}`, ...g })), ...otherWords(result)];
  return [
    head(person.name, { sub: relation ? describeInEnglish(relation) : 'Not linked to you', picture: avatar(person, { side, size: 'large' }), back: ctx.link(viewer.id), backLabel: 'Close' }),
    inOtherLanguages(ctx, relation, side) ?? parts,
    extra.length > 0 && el('details', { cls: 'block' }, el('summary', {}, 'More ways to say it'), tint(el('div', { cls: 'card' }, extra.map((x) => phrase(ctx, ctx.language, x))), side)),
    looksWrong(ctx, relation, result),
    !ctx.only && button(`See the tree as ${person.name}`, () => { location.hash = ctx.link(person.id); }, 'wide'),
    result.options.some((o) => o.status === 'unchecked') && el('p', { cls: 'small' }, uncheckedNote(ctx.language, result.options), ctx.demo && ctx.server && !ctx.others && [' ', el('a', { href: `/check?language=${ctx.language.id}` }, `Speak ${ctx.language.name}? Help us check.`)]),
  ];
}

// Sends the title and the relationship, never a name or which family it is.
function looksWrong(ctx, relation, result) {
  if (!document.body.dataset.contact || !relation || result.own) return null;
  const shown = (ctx.others ? ctx.others.map((language) => ({ language, options: findTitle(language, relation).options })) : [{ language: ctx.language, options: result.options }])
    .map(({ language, options }) => `${languageName(language)}: ${options.map((o) => [o.text, o.roman].filter(Boolean).join(' ')).join(' / ') || 'no title'}`);
  const word = textInput('better', '', { maxlength: 200 });
  const box = el('details', { cls: 'block' }, el('summary', {}, result.status === 'none' ? 'Know the right word?' : 'Does this look wrong?'), form(async () => {
    // A pasted link would say which family this is.
    const said = word.value.replace(/\S+\/(f|edit)\/\S*/g, '').trim();
    if (result.status === 'none' && !said) throw new Error('Please type the word.');
    await sendMessage({ message: ['A title to check', describeInEnglish(relation), ...shown, `Rule: ${sharedPath(relation)?.path ?? 'depends on a missing fact'}`, `They say: ${said || '(nothing typed)'}`].join('\n') });
    box.replaceWith(el('p', { cls: 'good', role: 'status' }, 'Thank you. We will check it.'));
  }, 'Send', field('What would you say?', word, 'We get only the title and how you are related, no names.')));
  return box;
}

export function tint(node, side) {
  node.style.setProperty('--soft', SIDES[side].soft);
  node.style.setProperty('--deep', SIDES[side].deep);
  return node;
}

// The one way anything to say is shown: the words, how to say them, what they mean, and a
// button to hear them if the phone has a voice for the language.
export function phrase(ctx, language, { label, text, say, roman, english, note }, big = false) {
  const voice = ctx.voices.get(language.id);
  // A voice cannot read a title typed in another script, such as English letters.
  const heard = voice && new RegExp(`\\p{Script=${language.script}}`, 'u').test(text);
  return el('div', { cls: `phrase${big ? ' main-phrase' : ''}` },
    el('div', { cls: 'grow' },
      label && el('p', { cls: 'tag' }, label),
      han(language, text, 'p'),
      say && el('p', { cls: 'say' }, say),
      roman && el('p', { cls: 'roman' }, roman),
      (english || note) && el('p', { cls: 'meaning' }, english ?? note)),
    heard && iconButton('sound', `Listen to ${text}`, () => speak(voice, text)));
}

const titleCard = (ctx, result, person) => el('section', { cls: 'card' },
  result.status === 'none' ? el('p', {}, 'We don’t have a title for this one yet. Your family may have its own.')
    : result.options.map((o, i) => (o.byName
      ? [phrase(ctx, ctx.language, { label: i > 0 && 'or', text: person.name, note: 'Just use the name.' }, true), phrase(ctx, ctx.language, { label: 'When talking about them', text: o.text, say: o.say, roman: o.roman, note: o.note })]
      : phrase(ctx, ctx.language, { text: o.text, say: o.say, roman: o.roman, note: o.note, label: i > 0 && 'or' }, true))),
  // Words that go after the name are common enough to show straight away.
  result.status === 'known' && (result.title.alternatives ?? []).filter((a) => a.afterName).map((a) => phrase(ctx, ctx.language, { label: 'or', text: `${person.name} ${a.text}`, roman: `${person.name} ${a.roman}`, note: a.note })));

function question(ctx, fact) {
  const name = (id) => fullName(ctx.family, id);
  const choice = (label, value) => button(label, () => ctx.answer(fact, value), 'dark');
  const older = fact.type === 'older';
  return el('section', { cls: 'question' },
    el('h3', {}, older ? `Who is older, ${name(fact.a)} or ${name(fact.b)}?` : `Is ${name(fact.person)} male or female?`),
    el('p', {}, 'The title depends on this.'),
    el('div', { cls: 'pair' }, older
      ? [choice(name(fact.a), fact.a), choice(name(fact.b), fact.b)]
      : [choice('Male', 'm'), choice('Female', 'f')]));
}

// On the English sample only: the same relative in one language from each culture. The tree
// already shows the English word.
function inOtherLanguages(ctx, relation, side) {
  if (!ctx.others || !relation) return null;
  const rows = ctx.others.flatMap((language) => findTitle(language, relation).options.map((o, i) => phrase(ctx, language, { label: i > 0 ? 'or' : language.name, text: o.text, say: o.say, roman: o.roman })));
  return rows.length > 0 ? tint(el('section', { cls: 'card' }, rows), side) : null;
}

// The first one is for any day.
function greetings(ctx, result, relation, person) {
  if (result.status !== 'known') return [];
  return cultureOf([ctx.language.id]).occasions.map((occasion) => ({ occasion, g: findGreeting(ctx.language, occasion.id, result.title, generationOf(relation), person.name) })).filter((x) => x.g);
}

function otherWords(result) {
  if (result.status !== 'known') return [];
  const numbers = (result.numbered ?? []).map((n, i, all) => ({ ...n, note: all.length > 1 ? 'by number; families count in different ways' : 'by number' }));
  return [...numbers, ...(result.title.alternatives ?? []).filter((a) => !a.afterName)].map(({ text, say, roman, note }) => ({ label: 'Another word', text, say, roman, note }));
}

// Agreeing is not the same as checked, so the two are never mixed up.
export function uncheckedNote(language, options = []) {
  const people = Math.min(...options.map((o) => language.agreed?.[titleKey({ paths: [], ...o })] ?? 0));
  if (people > 0 && Number.isFinite(people)) return `${people} ${language.name} speakers say this sounds right. If unsure, ask an older relative.`;
  return 'Suggested titles are not yet checked by a fluent speaker. If unsure, ask an older relative.';
}

// ---------- Changing a title (edit link only) ----------
export function titleForm(ctx, relation, viewer, person, result) {
  const { language } = ctx;
  const { own } = result;
  const shared = sharedPath(relation, language);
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
