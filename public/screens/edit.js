// Beside the tree, for the person with the private edit link: add people, answer questions, share.
import { config } from '../config.js';
import { indexFamily, findRelation, describeInEnglish, isOlder } from '../lib/kinship.js';
import {
  ROLES, visible, rolesFor, spousesOf, childrenWithOneParent, addRelative, changePerson,
  removePerson, linkCouple, unlinkCouple, openQuestions, setAgeOrder, setSex,
} from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { nameGrid } from './family.js';
import { rememberFamily } from '../store.js';
import {
  el, button, linkButton, panel, field, textInput, choices, checkbox, orderSelect, orderHint, form, copyButton, whatsApp, head, avatar, icon,
} from '../ui.js';

const orNull = (select) => (select.value ? Number(select.value) : null);

function freeName(ctx, value, except) {
  const name = cleanText(value);
  if (!name) throw new Error('Please type a name.');
  if (visible(ctx.family).some((p) => p.id !== except && p.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`There is already a ${name}. Add something to tell them apart, such as “${name} (small)”.`);
  }
  return name;
}

// ---------- The whole family ----------
export function buildPanel(ctx) {
  const people = visible(ctx.family);
  const index = indexFamily(ctx.family);
  const title = textInput('family-title', ctx.family.title, { placeholder: 'For example, The Tan family' });
  return [
    head(ctx.family.title || 'Your family', { sub: people.length === 1 ? '1 person so far' : `${people.length} people` }),
    ctx.notice(),
    el('p', { cls: 'tip' }, 'Tap anyone on the tree to add their relatives or change their details.'),
    questions(ctx, index),
    !ctx.linkSaved && people.length > 1 && keepLink(ctx),
    el('details', { cls: 'block', open: !ctx.family.title && people.length > 3 }, el('summary', {}, 'Name this tree'),
      form(() => ctx.save({ ...ctx.family, title: cleanText(title.value, 'family name') }, 'Saved.'), 'Save name', field('Shown at the top of the page and on the poster', title))),
    el('details', { cls: 'block' }, el('summary', {}, 'Find someone by name'), nameGrid(ctx, (p) => `person/${p.id}`)),
    people.length > 1 && linkButton('Share with the family', ctx.link('share'), 'main wide'),
  ];
}

function keepLink(ctx) {
  return el('section', { cls: 'question' },
    el('h3', {}, 'Keep your private edit link'),
    el('p', {}, 'It is the only way to change this tree later. We cannot send you a new one.'),
    el('div', { cls: 'stack' }, saveLinkButtons(ctx), button('I’ve kept it', () => { rememberFamily({ id: ctx.id, key: ctx.key, saved: true }); ctx.render(); }, 'plain')));
}
const saveLinkButtons = (ctx) => [
  whatsApp('Send it to myself on WhatsApp', `My PRIVATE link to edit our family tree. Do not forward it.\n${ctx.editUrl}`),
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
    return el('section', { cls: 'question' }, el('h3', {}, `Is ${name(sexes[0])} male or female?`), el('p', {}, 'Some titles depend on this.'),
      el('div', { cls: 'pair' }, button('Male', () => save(setSex(ctx.family, sexes[0], 'm')), 'dark'), button('Female', () => save(setSex(ctx.family, sexes[0], 'f')), 'dark')), more);
  }
  const picked = [];
  const list = el('div', { cls: 'pair' });
  const heading = el('h3');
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
    }, 'dark')), ...(picked.length ? [button('Start again', () => { picked.length = 0; draw(); }, 'plain')] : []));
  };
  draw();
  return el('section', { cls: 'question' }, heading, el('p', {}, 'Some titles depend on who is older. Tap from oldest to youngest.'), list, more);
}

// ---------- One person ----------
export function personPanel(ctx, person) {
  const { family } = ctx;
  const first = visible(family)[0];
  const relation = first !== person && findRelation(indexFamily(family), first.id, person.id);
  const spouses = spousesOf(family, person.id);
  const others = visible(family).filter((p) => p.id !== person.id && !spouses.includes(p));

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
  const sure = el('div', { cls: 'stack', hidden: true },
    el('p', {}, `Remove ${person.name}? Everyone else stays, and stays related.`),
    button(`Yes, remove ${person.name}`, () => ctx.save(removePerson(family, person.id), `${person.name} has been removed.`, '').catch(() => {}), 'main'),
    button('No, keep', () => { sure.hidden = true; }));

  return [
    head(person.name, { sub: relation ? describeInEnglish(relation, `${first.name}’s`) : person === first ? 'Started this tree' : 'Not linked yet', picture: avatar(person, { size: 'large' }), back: ctx.link(''), backLabel: 'Done' }),
    ctx.notice(),
    panel(`Add ${person.name}’s…`, el('div', { cls: 'roles' }, rolesFor(family, person.id).map((role) => el('a', { cls: 'role', href: ctx.link(`add/${person.id}/${role}`) },
      icon('plus'), ROLES[role].label)))),
    el('details', { cls: 'block' }, el('summary', {}, `Change ${person.name}’s details`), details),
    spouses.map((s) => el('p', { cls: 'married' }, `Married to ${s.name || 'someone not named'} `, button('Not a couple', () => ctx.save(unlinkCouple(family, person.id, s.id), 'They are no longer shown as a couple.').catch(() => {}), 'plain'))),
    !spouses.length && others.length > 0 && el('details', { cls: 'block' }, el('summary', {}, 'Married to someone already here?'),
      form(() => ctx.save(linkCouple(family, person.id, partner.value), 'Saved.'), 'Link as a couple', field('Husband or wife', partner))),
    visible(family).length > 1 && el('div', {}, button(`Remove ${person.name}`, () => { sure.hidden = false; sure.scrollIntoView({ block: 'nearest' }); }, 'plain'), sure),
  ];
}

// ---------- Add someone ----------
export function addPanel(ctx, person, role) {
  const { family } = ctx;
  const { label, kind } = ROLES[role];
  const name = textInput('name', '', { autocapitalize: 'words' });
  const order = orderSelect('order', null);
  const showsOrder = kind === 'sibling' || kind === 'child';
  const ownOrder = kind === 'sibling' && !person.birthOrder ? orderSelect('own-order', null) : null;
  const also = kind === 'spouse' ? childrenWithOneParent(family, person.id) : kind === 'child' ? spousesOf(family, person.id) : [];
  const nameOf = (p) => p.name || 'the other parent';

  return [
    head(`${person.name}’s ${label.toLowerCase()}`, { back: ctx.link(`person/${person.id}`), backLabel: 'Cancel' }),
    ctx.notice(),
    form(async (f) => {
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
    kind === 'sibling' && el('p', { cls: 'soft' }, 'This means the same mum and dad. For a half brother or sister, tap the parent they share and add a son or daughter.')),
  ];
}

// ---------- Sharing ----------
export function sharePanel(ctx) {
  const problem = el('p', { cls: 'error', role: 'alert' });
  const sure = el('div', { cls: 'stack', hidden: true },
    el('p', {}, 'This deletes the tree and every title, for everyone. It cannot be undone.'),
    button('Yes, delete everything', () => ctx.remove((message) => { problem.textContent = message; }), 'main'),
    button('No, keep it', () => { sure.hidden = true; }));
  return [
    head('Share', { sub: 'They tap their own name. No download and no sign-up.', back: ctx.link(''), backLabel: 'Done' }),
    ctx.notice(),
    panel(null,
      el('p', { cls: 'link' }, ctx.viewUrl),
      el('div', { cls: 'stack' },
        whatsApp('Share on WhatsApp', `${config.familyDescription}\n${ctx.viewUrl}`),
        copyButton('Copy the link', ctx.viewUrl),
        el('a', { cls: 'button', href: ctx.viewUrl, target: '_blank', rel: 'noopener noreferrer' }, 'See what they will see'),
        linkButton('Print, PDF or picture', ctx.link('poster'))),
      el('p', { cls: 'tip' }, 'Anyone who has this link can see the names and how everyone is related. They cannot change anything.')),
    panel('Your private edit link',
      el('p', {}, 'Keep this for yourself. Anyone who has it can change or delete the tree. If you lose it, we cannot send you a new one.'),
      el('div', { cls: 'stack' }, saveLinkButtons(ctx))),
    panel('Delete this tree',
      el('p', {}, 'Removes everything from the site straight away. Our host’s backups can keep a scrambled copy for up to 30 days.'),
      button('Delete this tree', () => { sure.hidden = false; sure.scrollIntoView({ block: 'nearest' }); }, 'plain'), sure, problem),
  ];
}
