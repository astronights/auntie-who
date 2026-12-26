// What relatives see: who are you, everyone's title, and one relative.
import { config } from '../config.js';
import { indexFamily, findRelation, describeInEnglish, sideOf, generationOf } from '../lib/kinship.js';
import { findTitle, findGreeting, sharedPath } from '../lib/titles.js';
import { visible, setTitle, removeTitle } from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { speak } from '../lib/speech.js';
import { setStart } from '../store.js';
import { el, han, bar, button, linkButton, panel, field, textInput, checkbox, form } from '../ui.js';

export const nameGrid = (ctx) => el('ul', { cls: 'names' }, visible(ctx.family).map((p) => el('li', {}, el('a', { href: ctx.link(p.id) }, p.name))));

export function whoScreen(ctx) {
  return [
    el('header', { cls: 'hero short' }, el('div', { cls: 'wrap' },
      el('p', { cls: 'brand' }, config.name),
      el('h1', { tabindex: '-1' }, 'Who are you?'),
      el('p', { cls: 'lead' }, 'Tap your name to see what to call everyone.'))),
    el('main', { cls: 'wrap' }, nameGrid(ctx), otherSide(ctx), el('p', { cls: 'status' }, el('a', { cls: 'foot', href: '/privacy' }, 'Your privacy'))),
  ];
}

// ---------- Everyone's title ----------
const GROUPS = [
  ['close', () => 'Closest family'],
  ['father', () => 'Dad’s side'],
  ['mother', () => 'Mum’s side'],
  ['parent', () => 'Parent’s side'],
  ['spouse', (spouse) => (spouse?.name ? `${spouse.name}’s side` : 'Husband or wife’s side')],
  ['marriage', () => 'Joined by marriage'],
  ['none', () => 'Not linked yet'],
];

export function familyScreen(ctx, viewer) {
  const index = indexFamily(ctx.family);
  const relatives = visible(ctx.family).filter((p) => p.id !== viewer.id).map((person) => {
    const relation = findRelation(index, viewer.id, person.id);
    return { person, relation, side: relation ? sideOf(relation) : 'none', generation: relation ? generationOf(relation) : 0 };
  });
  relatives.sort((a, b) => b.generation - a.generation);
  const spouseRoute = relatives.find((r) => r.side === 'spouse')?.relation;
  const spouse = spouseRoute && index.people.get(spouseRoute.hops[0].to);

  return [
    bar(el('h1', { tabindex: '-1' }, ctx.canEdit ? `${viewer.name}’s titles` : `You are ${viewer.name}`), linkButton('Change', ctx.link(ctx.canEdit ? 'titles' : ''))),
    el('main', { cls: 'wrap' },
      relatives.length === 0 && el('p', { cls: 'note' }, 'There is nobody else here yet.'),
      GROUPS.map(([side, heading]) => {
        const members = relatives.filter((r) => r.side === side);
        return members.length > 0 && el('section', { cls: 'group' },
          el('h2', {}, heading(spouse)),
          el('ul', {}, members.map((r) => el('li', {}, row(ctx, viewer, r)))));
      }),
      otherSide(ctx, viewer),
      el('p', { cls: 'status' }, uncheckedNote())),
  ];
}

function row(ctx, viewer, { person, relation }) {
  const [main, ...others] = ctx.languages;
  const result = relation ? findTitle(main, relation, ctx.family.titles) : { status: 'none' };
  let left;
  if (result.status === 'none') {
    left = [el('span', { cls: 'roman' }, 'No title yet')];
  } else {
    left = [han(main, result.options.map((o) => o.text).join(' / ')), el('span', { cls: 'roman' }, result.options.map((o) => o.roman).filter(Boolean).join(' / '))];
    if (result.status === 'ask') left.push(el('span', { cls: 'ask' }, 'Which one?'));
  }
  const second = relation && others.map((language) => {
    const other = findTitle(language, relation, ctx.family.titles);
    return other.status === 'known' && el('span', { cls: 'small' }, `${language.name}: ${other.title.say ?? (other.title.roman || other.title.text)}`);
  });
  return el('a', { cls: 'row', href: ctx.link(`${viewer.id}--${person.id}`) },
    el('span', {}, left),
    el('span', {},
      el('span', { cls: 'who' }, person.name),
      el('span', { cls: 'small' }, relation ? describeInEnglish(relation) : 'Not linked to you'),
      second));
}

// The way a family page leads to the next family.
function otherSide(ctx, viewer) {
  if (ctx.canEdit || !ctx.server) return null;
  const start = () => {
    setStart({ from: ctx.id, name: ctx.id ? viewer?.name : undefined, sex: ctx.id ? viewer?.sex : undefined });
    location.assign('/new');
  };
  return ctx.id
    ? panel('Have another side of the family?', el('p', {}, 'Your in-laws, or your other parent’s side, can have their own page. It’s free and takes a few minutes.'), button('Make one for your other side', start, 'solid'))
    : panel('Now try it with your own family', el('p', {}, 'Add your family, then share one link. Nobody needs to sign up.'), button('Make one for your family', start, 'solid'));
}

// ---------- One relative ----------
export function relativeScreen(ctx, viewer, person) {
  const index = indexFamily(ctx.family);
  const relation = findRelation(index, viewer.id, person.id);
  const found = ctx.languages.map((language) => ({ language, result: relation ? findTitle(language, relation, ctx.family.titles) : { status: 'none', options: [], missing: [] } }));
  const [main, ...others] = found;
  const missing = found.flatMap((f) => f.result.missing).find((f) => (f.type === 'sex' ? [f.person] : [f.a, f.b]).every((id) => index.people.get(id).name));
  const byName = main.result.title?.useName;
  const sameAs = main.result.sameAs && index.people.get(main.result.sameAs).name;
  const standard = found.some((f) => f.result.options.some((o) => o.status === 'unchecked'));

  return [
    bar(el('p', {}, ctx.canEdit ? `${viewer.name}’s titles` : `You are ${viewer.name}`), linkButton('Back', ctx.link(viewer.id))),
    el('main', {},
      el('section', { cls: 'title-block' }, el('div', { cls: 'wrap' },
        el('h1', { tabindex: '-1' }, person.name),
        el('p', { cls: 'relation' }, relation ? describeInEnglish(relation, ctx.canEdit ? `${viewer.name}’s` : 'Your') : 'Not linked to you'),
        titleBlock(ctx, main))),
      el('div', { cls: 'wrap' },
        ctx.notice(),
        missing && question(ctx, index, missing),
        ctx.settled?.(viewer, person),
        byName && el('p', { cls: 'note' }, `Most families just call ${person.name} by name. The title says who ${person.name} is to ${ctx.canEdit ? viewer.name : 'you'}.`),
        sameAs && el('p', { cls: 'note' }, `The same as what ${sameAs} says.`),
        ctx.canEdit && relation && found.map((f) => titleForm(ctx, relation, viewer, person, f)),
        others.map((f) => otherLanguage(ctx, f)),
        greetings(ctx, found, relation, person),
        otherWords(found),
        !ctx.canEdit && ctx.id && el('p', { cls: 'status' }, 'Does your family say something else? Ask whoever made this page to change it.'),
        standard && el('p', { cls: 'status' }, uncheckedNote()))),
  ];
}

function listenButton(ctx, language, text) {
  const voice = ctx.voices.get(language.id);
  // A Chinese voice cannot read a title typed in English letters.
  if (!voice || !/\p{Script=Han}/u.test(text)) return null;
  return el('button', { cls: 'button', type: 'button', onclick: () => speak(voice, text), 'aria-label': `Listen to ${text}` }, 'Listen');
}

function titleBlock(ctx, { language, result }) {
  if (result.status === 'none') return el('p', { cls: 'roman' }, `We don’t have a ${language.name} title for this one yet. Your family may have its own.`);
  return result.options.map((o, i) => [
    i > 0 && el('p', { cls: 'or' }, 'or'),
    han(language, o.text, 'p'),
    o.roman && el('p', { cls: 'roman' }, o.roman),
    listenButton(ctx, language, o.text),
  ]);
}

function question(ctx, index, fact) {
  const name = (id) => index.people.get(id).name;
  const choice = (label, value) => button(label, () => ctx.answer(fact, value));
  const older = fact.type === 'older';
  return el('section', { cls: 'panel question' },
    el('h2', {}, older ? `Who is older, ${name(fact.a)} or ${name(fact.b)}?` : `Is ${name(fact.person)} male or female?`),
    el('p', {}, 'The title depends on this.'),
    el('div', { cls: 'answers' }, older
      ? [choice(`${name(fact.a)} is older`, fact.a), choice(`${name(fact.b)} is older`, fact.b)]
      : [choice('Male', 'm'), choice('Female', 'f')]));
}

function otherLanguage(ctx, { language, result }) {
  return panel(language.name,
    result.status === 'none' && el('p', {}, `We don’t have a ${language.name} title for this one yet.`),
    result.options.map((o, i) => [
      i > 0 && el('p', {}, 'or'),
      (o.say || o.roman) && el('p', { cls: 'say' }, o.say ?? o.roman),
      han(language, o.text, 'p', 'big'),
      o.say && el('p', { cls: 'soft' }, o.roman),
      listenButton(ctx, language, o.text),
    ]));
}

function greetings(ctx, found, relation, person) {
  const known = found.filter((f) => f.result.status === 'known');
  if (!known.length) return null;
  return panel(`Say hello to ${person.name}`, config.occasions.map((occasion) => {
    const lines = known.map(({ language, result }) => {
      const g = findGreeting(language, occasion.id, result.title, generationOf(relation), person.name);
      return g && el('li', {},
        el('p', { cls: 'soft' }, language.name), han(language, g.text, 'p'), el('p', {}, g.roman), el('p', { cls: 'soft' }, g.english),
        listenButton(ctx, language, g.text));
    }).filter(Boolean);
    return lines.length > 0 && [el('h3', {}, occasion.label), el('ul', {}, lines)];
  }));
}

function otherWords(found) {
  const items = found.filter((f) => f.result.status === 'known').flatMap(({ language, result }) => {
    const numbers = (result.numbered ?? []).map((n, i, all) => ({ ...n, note: all.length > 1 ? 'by number; families count in different ways' : 'by number' }));
    return [...numbers, ...(result.title.alternatives ?? [])].map((a) => el('li', {},
      han(language, a.text, 'p'),
      el('p', {}, `${a.roman} · ${language.name}`),
      a.note && el('p', { cls: 'soft' }, a.note[0].toUpperCase() + a.note.slice(1))));
  });
  return items.length > 0 && panel('Other words families use', el('ul', {}, items));
}

export const uncheckedNote = () => 'Our suggested titles have not been checked by a fluent speaker yet. Families differ, so ask an older relative if you are unsure.';

// ---------- Changing a title (edit link only) ----------
function titleForm(ctx, relation, viewer, person, { language, result }) {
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
    const base = { language: language.id, text, roman: cleanText(roman.value, 'title') };
    const pairOnly = !shared || onlyPair.querySelector('input').checked;
    const title = pairOnly ? { ...base, from: viewer.id, to: person.id } : { ...base, ...shared };
    await ctx.save(setTitle(ctx.family, title, own), `Saved. ${pairOnly ? `${viewer.name} says` : 'Everyone related this way says'} ${text}.`);
  };
  return el('details', { cls: 'panel' },
    el('summary', {}, `Change the ${language.name} title`),
    form(save, 'Save title',
      field('What your family says', word, 'Chinese characters or English letters.'),
      field('How to say it', roman, 'You can leave this empty.'),
      shared && onlyPair,
      shared && el('p', { cls: 'soft' }, 'Leave this unticked to change it for everyone related in the same way.')),
    own && button('Go back to the suggested title', () => ctx.save(removeTitle(ctx.family, own), 'Back to the suggested title.').catch(() => {})));
}
