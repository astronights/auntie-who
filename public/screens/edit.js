// Beside the tree, for the person with the private edit link: add people, answer questions, share.
import { config, cultures, cultureOf } from '../config.js';
import { indexFamily, describeInEnglish, isOlder } from '../lib/kinship.js';
import {
  ROLES, visible, rolesFor, spousesOf, childrenWithOneParent, addRelative, changePerson,
  removePerson, linkCouple, unlinkCouple, openQuestions, setAgeOrder, setSex, familyName,
} from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { STYLES, paperOf, stillTree, svg } from '../tree/draw.js';
import { layoutFamily } from '../tree/layout.js';
import { titleFor, titleForm, treeLabel } from './family.js';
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
  return [
    head(familyName(ctx.family), { sub: people.length === 1 ? '1 person so far' : `${people.length} people. Titles are what ${ctx.speaker.name} would say.` }),
    ctx.notice(),
    questions(ctx, indexFamily(ctx.family)) ?? (!ctx.linkSaved && people.length > 1 && keepLink(ctx)),
    el('p', {}, 'Tap anyone to add their parents, brothers, sisters or children.'),
  ];
}

// ---------- Name, culture and look ----------
export function settingsPanel(ctx) {
  const layout = layoutFamily(ctx.family);
  const title = textInput('family-title', ctx.family.title, {
    placeholder: familyName(ctx.family),
    // Saved on leaving the box, so there is no button to find.
    onchange: () => ctx.save((family) => ({ ...family, title: title.value }), 'Saved.').catch(() => {}),
  });
  const culture = choices('culture', 'Culture', cultures.map((c) => [c.id, c.name]), cultureOf(ctx.family.languages).id);
  culture.addEventListener('change', (e) => ctx.save((family) => ({ ...family, languages: cultures.find((c) => c.id === e.target.value).languages }), 'Saved. Everyone’s titles have changed.').catch(() => {}));
  const looks = el('div', { cls: 'grid' }, Object.entries(STYLES).map(([id, s]) => {
    const { root, box } = stillTree(ctx.family, layout, id, { viewer: ctx.speaker.id, label: treeLabel(ctx, ctx.speaker.id, ctx.language) });
    const picture = svg('svg', { viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`, 'aria-hidden': 'true' });
    picture.append(root);
    const preview = el('span', { cls: 'preview' }, picture);
    preview.style.background = paperOf(id);
    return el('label', { cls: 'look' }, el('input', { type: 'radio', name: 'style', value: id, checked: id === ctx.style, onchange: () => ctx.setStyle(id) }), preview, el('b', {}, s.name));
  }));
  return [
    head('Your tree', { back: ctx.link(''), backLabel: 'Done' }),
    ctx.notice(),
    field('Family name', title),
    culture,
    el('fieldset', { cls: 'field' }, el('legend', {}, 'Look'), looks),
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
  const { speaker } = ctx;
  const said = speaker !== person && titleFor(ctx, speaker, person);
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

  const roles = rolesFor(family, person.id);
  // One button for each kind of relative. Which one exactly is asked next.
  const kinds = [['parent', 'Parent'], ['sibling', 'Brother or sister'], ['spouse', 'Husband or wife'], ['child', 'Child']].filter(([kind]) => roles.some((r) => ROLES[r].kind === kind));

  return [
    head(person.name, { sub: said ? (said.relation ? describeInEnglish(said.relation, `${speaker.name}’s`) : 'Not linked yet') : `Titles are in ${person.name}’s words`, picture: avatar(person, { side: said ? said.side : 'you', size: 'large' }), back: ctx.link(''), backLabel: 'Done' }),
    ctx.notice(),
    panel(`Add ${person.name}’s…`, el('div', { cls: 'roles' }, kinds.map(([kind, label]) => el('a', { cls: 'role', href: ctx.link(`add/${person.id}/${kind}`) }, icon('plus'), label)))),
    said && el('section', { cls: 'block said' }, el('h3', {}, `${speaker.name} says`), said.parts, said.relation && titleForm(ctx, said.relation, speaker, person, said.result)),
    el('details', { cls: 'block' }, el('summary', {}, `Edit ${person.name}`), details,
      spouses.map((s) => el('p', { cls: 'married' }, `Married to ${s.name || 'someone not named'} `, button('Not a couple', () => ctx.save(unlinkCouple(family, person.id, s.id), 'They are no longer shown as a couple.').catch(() => {}), 'plain'))),
      !spouses.length && others.length > 0 && el('details', { cls: 'block' }, el('summary', {}, 'Married to someone already here?'),
        form(() => ctx.save(linkCouple(family, person.id, partner.value), 'Saved.'), 'Link as a couple', field('Husband or wife', partner))),
      visible(family).length > 1 && el('div', {}, button(`Remove ${person.name}`, () => { sure.hidden = false; sure.scrollIntoView({ block: 'nearest' }); }, 'plain'), sure)),
    said && button(`See the tree as ${person.name}`, () => ctx.setSpeaker(person.id), 'wide'),
  ];
}

// ---------- Add someone ----------
export function addPanel(ctx, person, kind) {
  const { family } = ctx;
  const roles = rolesFor(family, person.id).filter((r) => ROLES[r].kind === kind);
  const what = { parent: 'parent', sibling: 'brother or sister', spouse: 'husband or wife', child: 'child' }[kind];
  const only = roles.length === 1 && roles[0];
  const name = textInput('name', '', { autocapitalize: 'words' });
  const order = orderSelect('order', null);
  const showsOrder = kind === 'sibling' || kind === 'child';
  const ownOrder = kind === 'sibling' && !person.birthOrder ? orderSelect('own-order', null) : null;
  const also = kind === 'spouse' ? childrenWithOneParent(family, person.id) : kind === 'child' ? spousesOf(family, person.id) : [];

  return [
    head(`${person.name}’s ${only ? ROLES[only].label.toLowerCase() : what}`, { back: ctx.link(`person/${person.id}`), backLabel: 'Cancel' }),
    ctx.notice(),
    form(async (f) => {
      const role = only || new FormData(f).get('role');
      if (!role) throw new Error(`Please choose ${roles.map((r) => ROLES[r].label.toLowerCase()).join(' or ')}.`);
      const base = ownOrder && ownOrder.value ? changePerson(family, person.id, { name: person.name, sex: person.sex, birthOrder: orNull(ownOrder) }) : family;
      const value = freeName(ctx, name.value);
      const ticked = [...f.querySelectorAll('input[name=also]:checked')].map((i) => i.value);
      const { family: next } = addRelative(base, person.id, role, { name: value, birthOrder: showsOrder ? orNull(order) : null, also: ticked });
      await ctx.save(next, `Added ${value}.`, `person/${person.id}`);
    }, 'Add',
    !only && choices('role', 'Who are you adding?', roles.map((r) => [r, ROLES[r].label])),
    field('Name or nickname', name),
    showsOrder && field('Birth order', order, orderHint),
    ownOrder && field(`${person.name}’s birth order`, ownOrder),
    also.length > 0 && el('fieldset', { cls: 'field' },
      el('legend', {}, kind === 'spouse' ? 'Also a parent of' : 'The other parent is'),
      also.map((p) => checkbox(p.id, p.name || 'the other parent', true))),
    kind === 'sibling' && el('p', { cls: 'soft' }, 'Half brother or sister? Add them as a child of the parent they share.')),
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
    head('Share', { sub: 'They tap their own name. No download, no sign-up.', back: ctx.link(''), backLabel: 'Done' }),
    ctx.notice(),
    el('div', { cls: 'stack' },
      whatsApp('Share on WhatsApp', `${config.familyDescription}\n${ctx.viewUrl}`),
      copyButton('Copy the link', ctx.viewUrl),
      linkButton('Print or save a poster', ctx.link('poster'))),
    el('p', { cls: 'soft' }, 'Anyone with this link can see the names and how everyone is related. They cannot change anything. ',
      el('a', { cls: 'inline', href: ctx.viewUrl, target: '_blank', rel: 'noopener noreferrer' }, 'See what they will see')),
    el('details', { cls: 'block' }, el('summary', {}, 'Your private edit link'),
      el('p', {}, 'Keep this for yourself. Anyone who has it can change or delete the tree. If you lose it, we cannot send you a new one.'),
      el('div', { cls: 'stack' }, saveLinkButtons(ctx))),
    el('details', { cls: 'block' }, el('summary', {}, 'Delete this tree'),
      el('p', {}, 'Removes everything from the site straight away. Our host’s backups can keep a scrambled copy for up to 30 days.'),
      button('Delete', () => { sure.hidden = false; sure.scrollIntoView({ block: 'nearest' }); }), sure, problem),
  ];
}
