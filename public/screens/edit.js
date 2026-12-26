// For the person with the private edit link: add people, answer questions, share.
import { config } from '../config.js';
import { indexFamily, findRelation, describeInEnglish, generationOf, isOlder } from '../lib/kinship.js';
import {
  ROLES, visible, rolesFor, spousesOf, siblingsOf, childrenOf, childrenWithOneParent, addRelative, changePerson,
  removePerson, linkCouple, unlinkCouple, openQuestions, setAgeOrder, setSex,
} from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { nameGrid } from './family.js';
import { rememberFamily } from '../store.js';
import {
  el, bar, button, linkButton, panel, field, textInput, choices, checkbox, orderSelect, orderHint, form, copyButton, whatsApp,
} from '../ui.js';

const tabs = (ctx, current) => el('nav', { cls: 'tabs', 'aria-label': 'Edit your family' }, el('div', { cls: 'wrap' },
  [['', 'People'], ['titles', 'Titles'], ['share', 'Share']].map(([route, label]) => el('a', { href: ctx.link(route), 'aria-current': route === current ? 'page' : null }, label))));
const top = (ctx, title, current) => [bar(el('h1', { tabindex: '-1' }, title)), tabs(ctx, current)];
const orNull = (select) => (select.value ? Number(select.value) : null);

function freeName(ctx, value, except) {
  const name = cleanText(value);
  if (!name) throw new Error('Please type a name.');
  if (visible(ctx.family).some((p) => p.id !== except && p.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`There is already a ${name}. Add something to tell them apart, such as “${name} (small)”.`);
  }
  return name;
}

// ---------- People ----------
export function peopleScreen(ctx) {
  const people = visible(ctx.family);
  const index = indexFamily(ctx.family);
  const [first] = people;
  const rows = people.map((person) => {
    const relation = first && findRelation(index, first.id, person.id);
    return { person, relation, generation: relation ? generationOf(relation) : 0 };
  }).sort((a, b) => b.generation - a.generation);
  return [
    ...top(ctx, 'Your family', ''),
    el('main', { cls: 'wrap' },
      ctx.notice(),
      !ctx.linkSaved && people.length > 1 && keepLink(ctx),
      questions(ctx, index),
      el('section', { cls: 'group' },
        el('h2', {}, people.length === 1 ? '1 person' : `${people.length} people`),
        el('p', { cls: 'under' }, 'Tap someone to add their relatives or change their details.'),
        el('ul', {}, rows.map(({ person, relation }) => el('li', {}, el('a', { cls: 'row single', href: ctx.link(`person/${person.id}`) },
          el('span', {}, el('span', { cls: 'who' }, person.name),
            el('span', { cls: 'small' }, person === first ? 'Started this family' : relation ? describeInEnglish(relation, `${first.name}’s`) : 'Not linked yet'))))))),
      people.length > 1 && el('p', { cls: 'after' }, linkButton('Share with the family', ctx.link('share'), 'solid'))),
  ];
}

function keepLink(ctx) {
  return el('section', { cls: 'panel question' },
    el('h2', {}, 'Keep your private edit link'),
    el('p', {}, 'It is the only way to change this family later. We cannot send you a new one.'),
    el('div', { cls: 'answers' }, saveLinkButtons(ctx), button('I’ve kept it', () => { rememberFamily({ id: ctx.id, key: ctx.key, saved: true }); ctx.render(); })));
}
const saveLinkButtons = (ctx) => [
  whatsApp('Send it to myself on WhatsApp', `My PRIVATE link to edit our family page. Do not forward it.\n${ctx.editUrl}`),
  copyButton('Copy the edit link', ctx.editUrl),
];

// Ask one thing at a time.
function questions(ctx, index) {
  const { sexes, groups } = openQuestions(ctx.family, ctx.languages);
  const total = sexes.length + groups.length;
  if (!total) return null;
  const name = (id) => index.people.get(id).name;
  const more = total > 1 && el('p', { cls: 'soft' }, `${total - 1} more after this.`);
  const save = (family) => ctx.save(family, 'Thank you. Saved.').catch(() => {});
  if (sexes.length) {
    return el('section', { cls: 'panel question' }, el('h2', {}, `Is ${name(sexes[0])} male or female?`), el('p', {}, 'Some titles depend on this.'),
      el('div', { cls: 'answers' }, button('Male', () => save(setSex(ctx.family, sexes[0], 'm'))), button('Female', () => save(setSex(ctx.family, sexes[0], 'f')))), more);
  }
  const picked = [];
  const list = el('div', { cls: 'answers' });
  const heading = el('h2');
  const draw = () => {
    const left = groups[0].filter((id) => !picked.includes(id));
    // Do not offer someone we already know is younger than another person still waiting.
    const possible = left.filter((id) => !left.some((other) => other !== id && isOlder(index, other, id)));
    heading.textContent = picked.length ? `Who is next, after ${name(picked.at(-1))}?` : left.length === 2 ? `Who is older, ${name(left[0])} or ${name(left[1])}?` : 'Who is the oldest here?';
    list.replaceChildren(...possible.map((id) => button(name(id), () => {
      picked.push(id);
      const rest = groups[0].filter((x) => !picked.includes(x));
      if (rest.length > 1) draw();
      else save(setAgeOrder(ctx.family, [...picked, ...rest]));
    })), ...(picked.length ? [button('Start again', () => { picked.length = 0; draw(); }, 'plain')] : []));
  };
  draw();
  return el('section', { cls: 'panel question' }, heading, el('p', {}, 'Some titles depend on who is older. Tap from oldest to youngest.'), list, more);
}

// ---------- One person ----------
export function personScreen(ctx, person) {
  const { family } = ctx;
  const spouses = spousesOf(family, person.id);
  const others = visible(family).filter((p) => p.id !== person.id && !spouses.includes(p));
  const label = (p) => p.name || 'someone not named';
  const relatives = [
    ['Parents', person.parents.map((id) => family.people.find((p) => p.id === id))],
    ['Brothers and sisters', siblingsOf(family, person.id)],
    ['Children', childrenOf(family, person.id)],
  ].filter(([, list]) => list.some((p) => p.name));

  const name = textInput('name', person.name);
  const order = orderSelect('order', person.birthOrder);
  const details = form(async (f) => {
    const change = { name: freeName(ctx, name.value, person.id), sex: new FormData(f).get('sex'), birthOrder: orNull(order) };
    await ctx.save(changePerson(family, person.id, change), 'Saved.');
  }, 'Save changes',
  field('Name or nickname', name),
  choices('sex', 'Male or female', [['m', 'Male'], ['f', 'Female']], person.sex),
  field('Birth order', order, orderHint));

  const partner = el('select', { id: 'partner' }, others.map((p) => el('option', { value: p.id }, p.name)));
  const sure = el('div', { cls: 'answers', hidden: true },
    el('p', {}, `Remove ${person.name}? Everyone else stays, and stays related.`),
    button(`Yes, remove ${person.name}`, () => ctx.save(removePerson(family, person.id), `${person.name} has been removed.`, '').catch(() => {}), 'solid'),
    button('No, keep', () => { sure.hidden = true; }));

  return [
    bar(el('h1', { tabindex: '-1' }, person.name), linkButton('Done', ctx.link(''))),
    el('main', { cls: 'wrap' },
      ctx.notice(),
      panel(`Add ${person.name}’s…`, el('div', { cls: 'roles' }, rolesFor(family, person.id).map((role) => linkButton(ROLES[role].label, ctx.link(`add/${person.id}/${role}`), 'solid')))),
      (relatives.length > 0 || spouses.length > 0) && panel('Already added',
        el('ul', {}, relatives.map(([heading, list]) => el('li', {}, el('b', {}, `${heading}: `), list.map(label).join(', '))),
          spouses.map((s) => el('li', {}, el('b', {}, s.sex === 'm' ? 'Husband: ' : s.sex === 'f' ? 'Wife: ' : 'Married to: '), label(s), ' ',
            button('Not a couple', () => ctx.save(unlinkCouple(family, person.id, s.id), 'They are no longer shown as a couple.').catch(() => {}), 'plain'))))),
      el('details', { cls: 'panel' }, el('summary', {}, `Change ${person.name}’s details`), details),
      !spouses.length && others.length > 0 && el('details', { cls: 'panel' }, el('summary', {}, 'Married to someone already here?'),
        form(() => ctx.save(linkCouple(family, person.id, partner.value), 'Saved.'), 'Link as a couple', field('Husband or wife', partner))),
      visible(family).length > 1 && el('section', { cls: 'panel' }, button(`Remove ${person.name}`, () => { sure.hidden = false; }, 'plain'), sure)),
  ];
}

// ---------- Add someone ----------
export function addScreen(ctx, person, role) {
  const { family } = ctx;
  const { label, kind } = ROLES[role];
  const name = textInput('name', '', { autocapitalize: 'words' });
  const order = orderSelect('order', null);
  const showsOrder = kind === 'sibling' || kind === 'child';
  const ownOrder = kind === 'sibling' && !person.birthOrder ? orderSelect('own-order', null) : null;
  const also = kind === 'spouse' ? childrenWithOneParent(family, person.id) : kind === 'child' ? spousesOf(family, person.id) : [];
  const nameOf = (p) => p.name || 'the other parent';

  return [
    bar(el('h1', { tabindex: '-1' }, `${person.name}’s ${label.toLowerCase()}`), linkButton('Cancel', ctx.link(`person/${person.id}`))),
    el('main', { cls: 'wrap' }, ctx.notice(), el('section', { cls: 'panel' }, form(async (f) => {
      const base = ownOrder && ownOrder.value ? changePerson(family, person.id, { name: person.name, sex: person.sex, birthOrder: orNull(ownOrder) }) : family;
      const value = freeName(ctx, name.value);
      const ticked = [...f.querySelectorAll('input[name=also]:checked')].map((i) => i.value);
      const { family: next } = addRelative(base, person.id, role, { name: value, birthOrder: showsOrder ? orNull(order) : null, also: ticked });
      await ctx.save(next, `Added ${value}.`, `person/${person.id}`);
    }, `Add ${label.toLowerCase()}`,
    field('Name or nickname', name, 'Use the name the family knows.'),
    showsOrder && field('Birth order', order, orderHint),
    ownOrder && field(`${person.name}’s birth order`, ownOrder),
    also.length > 0 && el('fieldset', { cls: 'field' },
      el('legend', {}, kind === 'spouse' ? 'Also a parent of' : 'The other parent is'),
      also.map((p) => checkbox(p.id, nameOf(p), true))),
    kind === 'sibling' && el('p', { cls: 'soft' }, 'This means the same mum and dad. For a half brother or sister, go to the parent they share and add a son or daughter.')))),
  ];
}

// ---------- Titles and sharing ----------
export function titlesScreen(ctx) {
  return [
    ...top(ctx, 'Titles', 'titles'),
    el('main', { cls: 'wrap' }, ctx.notice(),
      el('p', { cls: 'under first' }, 'Does your family say something different? Choose who is speaking, then the relative, to change a title. Your family’s own word always wins.'),
      nameGrid(ctx)),
  ];
}

export function shareScreen(ctx) {
  const sure = el('div', { cls: 'answers', hidden: true },
    el('p', {}, 'This deletes the family and every title, for everyone. It cannot be undone.'),
    button('Yes, delete everything', () => ctx.remove(), 'solid'),
    button('No, keep it', () => { sure.hidden = true; }));
  const problem = el('p', { cls: 'error', role: 'alert' });
  ctx.onDeleteError = (message) => { problem.textContent = message; };
  return [
    ...top(ctx, 'Share', 'share'),
    el('main', { cls: 'wrap' }, ctx.notice(),
      panel('Send this to the family',
        el('p', {}, 'They tap their own name. No download and no sign-up.'),
        el('p', { cls: 'link' }, ctx.viewUrl),
        el('div', { cls: 'answers' },
          whatsApp('Share on WhatsApp', `${config.familyDescription}\n${ctx.viewUrl}`),
          copyButton('Copy the link', ctx.viewUrl),
          el('a', { cls: 'button', href: ctx.viewUrl, target: '_blank', rel: 'noopener noreferrer' }, 'See what they will see')),
        el('p', { cls: 'note' }, 'Anyone who has this link can see the names and how everyone is related. They cannot change anything.')),
      panel('Your private edit link',
        el('p', {}, 'Keep this for yourself. Anyone who has it can change or delete the family. If you lose it, we cannot send you a new one.'),
        el('div', { cls: 'answers' }, saveLinkButtons(ctx))),
      panel('Delete this family',
        el('p', {}, 'Removes everything from the site straight away. Our host’s backups can keep a scrambled copy for up to 30 days.'),
        button('Delete this family', () => { sure.hidden = false; }, 'plain'), sure, problem)),
  ];
}
