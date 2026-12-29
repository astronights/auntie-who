// Beside the tree, for the person with the private edit link: add people, answer questions, share.
import { config, cultures } from '../config.js';
import { indexFamily, describeInEnglish, isOlder } from '../lib/kinship.js';
import {
  ROLES, visible, rolesFor, spousesOf, childrenWithOneParent, addRelative, changePerson,
  removePerson, linkCouple, unlinkCouple, openQuestions, setAgeOrder, setSex, familyName, firstSteps, siblingsOf, fullName,
} from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { STYLES, COLOURS, paperOf, stillTree, svg } from '../tree/draw.js';
import { layoutFamily } from '../tree/layout.js';
import { titleFor, titleForm, treeLabel } from './family.js';
import { rememberFamily, countStep } from '../store.js';
import {
  el, button, linkButton, panel, field, textInput, choices, dropdown, checkbox, orderSelect, orderHint, form, copyButton, whatsApp, head, avatar, icon,
} from '../ui.js';

const orNull = (select) => (select.value ? Number(select.value) : null);

function typedName(value) {
  const name = cleanText(value);
  if (!name) throw new Error('Please type a name.');
  return name;
}

// ---------- The whole family ----------
export function buildPanel(ctx) {
  const people = visible(ctx.family);
  return [
    head(familyName(ctx.family), { sub: people.length === 1 ? '1 person so far' : `${people.length} people. Titles are what ${ctx.speaker.name} would say.` }),
    ctx.notice(),
    !ctx.linkSaved && people.length > 1 ? keepLink(ctx) : questions(ctx, indexFamily(ctx.family)),
    el('p', {}, 'Tap anyone to add their parents, brothers, sisters or children.'),
    carryOn(ctx),
    dropdown('culture', 'Culture', cultures.map((c) => [c.id, c.name]), ctx.culture.id, {
      onchange: (e) => ctx.save((f) => ({ ...f, languages: cultures.find((c) => c.id === e.target.value).languages }), 'Saved. Everyone’s titles have changed.').catch(() => {}),
    }),
  ];
}

// While the tree is small, a way back to the first steps.
function carryOn(ctx) {
  if (visible(ctx.family).length > 8) return null;
  const next = firstSteps(ctx.family).find((s) => s.kind === 'parent' && s.person && ['father', 'mother'].every((role) => rolesFor(ctx.family, s.person.id).includes(role)));
  return next && linkButton(`Add ${stepTitle(next).toLowerCase()}`, ctx.link(`start/${next.id}`), 'main');
}

// ---------- The first few relatives ----------
const stepTitle = ({ side, kind }) => `Your ${side === 'me' ? '' : `${side}’s `}${kind === 'parent' ? 'parents' : 'brothers and sisters'}`;

export function stepPanel(ctx, step) {
  const { family } = ctx;
  const { side, kind, person } = step;
  // Dad's and Mum's families are asked about only once we know Dad and Mum.
  const steps = firstSteps(family).filter((s) => s.person || step.id === 'me-parent');
  const at = steps.findIndex((s) => s.id === step.id);
  const following = steps.slice(at + 1).find((s) => s.person || s.side !== 'me');
  const onward = `start/${following ? following.id : 'done'}`;
  const label = following ? 'Next' : 'Finish';
  const top = (hint) => [head(stepTitle(step), { sub: `Step ${at + 1} of ${steps.length}. ${hint}`, back: ctx.link(''), backLabel: 'Finish' }), ctx.notice()];
  const go = () => { location.hash = ctx.link(onward); };

  if (kind === 'parent') {
    const whose = { me: '', dad: 'His ', mum: 'Her ' }[side];
    const { fields, add } = parentFields(ctx, person, (role) => (whose ? whose + ROLES[role].label.toLowerCase() : ROLES[role].label));
    return [...top('Nicknames are fine. Leave empty if you don’t know.'), form(async () => {
      const { next, names } = add();
      if (names.length) await ctx.save(next, `Added ${names.join(' and ')}.`, onward);
      else go();
    }, label, fields)];
  }

  const here = siblingsOf(family, person.id).filter((p) => !p.hidden).map((p) => p.name);
  return [head(stepTitle(step), { sub: `Step ${at + 1} of ${steps.length}. ${here.length ? `Added: ${here.join(', ')}.` : `None? Tap ${label}.`}`, back: ctx.link(''), backLabel: 'Finish' }),
    siblingForm(ctx, person, label, go)];
}

// For the buttons that send the family's link, not the private edit link.
const countShare = (event) => { if (event.target.closest('.button')) countStep('share_tapped'); };

// Said just before the buttons, where people decide whether to trust it.
const trust = (where) => el('p', { cls: 'soft' }, `Anyone who gets this link can see the names, even if it’s forwarded, but they can’t change anything. You can turn it off ${where}. We can’t read the names.`);

// The end of the first steps: anything still unclear, then straight to sharing.
export function endPanel(ctx, ending) {
  const ask = ending === 'done' && questions(ctx, indexFamily(ctx.family));
  if (ask) return [head('Almost done', { back: ctx.link(''), backLabel: 'Close' }), ctx.notice(), ask, linkButton('Skip for now', ctx.link('start/share'), 'plain')];
  return [
    head('Your tree is ready', { sub: 'Send it to your family. They tap their own name and see what to call everyone.', back: ctx.link(''), backLabel: 'Close' }),
    trust('any time under Share'),
    el('div', { cls: 'stack', onclick: countShare },
      whatsApp('Send to your family', `${config.familyDescription}\n${ctx.viewUrl}`),
      copyButton('Copy the link', ctx.viewUrl)),
    linkButton(ctx.linkSaved ? 'Add more people' : 'Next: keep your private edit link', ctx.link(''), 'plain'),
  ];
}

// Dad and Mum together, whichever are missing.
function parentFields(ctx, person, labelOf) {
  const missing = rolesFor(ctx.family, person.id).filter((role) => ROLES[role].kind === 'parent');
  const inputs = missing.map((role) => [role, textInput(`name-${role}`, '', { autocapitalize: 'words' })]);
  return {
    fields: el('div', { cls: 'two' }, inputs.map(([role, input]) => field(labelOf(role), input))),
    add() {
      let next = ctx.family;
      const names = [];
      for (const [role, input] of inputs) {
        if (!input.value.trim()) continue;
        const name = typedName(input.value);
        next = addRelative(next, person.id, role, { name }).family;
        names.push(name);
      }
      return { next, names };
    },
  };
}

// Type a name, then one tap adds them. Older or younger is easier to know than a birth
// order, and is enough for most titles. The form stays, ready for the next one.
function siblingForm(ctx, person, label, done, order) {
  const name = textInput('name', '', { autocapitalize: 'words' });
  let picked;
  const pick = (words, role, age) => button(words, (e) => { picked = { role, age }; e.target.form.requestSubmit(); });
  const unsure = el('div', { cls: 'pair', hidden: true }, pick('Brother', 'brother'), pick('Sister', 'sister'));
  return form(async () => {
    const choice = picked;
    picked = null;
    if (!choice) {
      if (name.value.trim()) throw new Error(`Tap how ${cleanText(name.value)} is related, to add them.`);
      done();
      return;
    }
    const value = typedName(name.value);
    await ctx.save(addRelative(ctx.family, person.id, choice.role, { name: value, age: choice.age, birthOrder: order ? orNull(order) : null }).family, `Added ${value}.`);
    document.getElementById('name')?.focus({ preventScroll: true });
  }, label,
  field('Name or nickname', name),
  el('div', { cls: 'pair picks', role: 'group', 'aria-label': 'Add them as' },
    pick('Older brother', 'brother', 'older'), pick('Younger brother', 'brother', 'younger'),
    pick('Older sister', 'sister', 'older'), pick('Younger sister', 'sister', 'younger')),
  button('Not sure who is older', (e) => { e.target.hidden = true; unsure.hidden = false; }, 'plain'), unsure,
  order && birthOrderField(order));
}
const birthOrderField = (order) => el('details', { cls: 'block' }, el('summary', {}, 'Know their birth order?'), field('Birth order', order, orderHint));

// ---------- Design ----------
export function designPanel(ctx) {
  const layout = layoutFamily(ctx.family);
  const looks = el('div', { cls: 'grid', role: 'group', 'aria-label': 'Design' }, Object.entries(STYLES).map(([id, s]) => {
    const { root, box } = stillTree(ctx.family, layout, id, { viewer: ctx.speaker.id, label: treeLabel(ctx, ctx.speaker.id, ctx.language) }, familyName(ctx.family));
    const picture = svg('svg', { viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`, 'aria-hidden': 'true' });
    picture.append(root);
    const preview = el('span', { cls: 'preview' }, picture);
    preview.style.background = paperOf(id);
    return el('label', { cls: 'look' }, el('input', { type: 'radio', name: 'style', value: id, checked: id === ctx.style, onchange: () => ctx.setStyle(id) }), preview, el('b', {}, s.name));
  }));
  // Shown only while Lanterns is chosen (styles.css). The culture's own colour is not
  // stored, so it follows the culture.
  const pickColour = async (id) => {
    const colour = id === ctx.culture.theme.night ? undefined : id;
    await ctx.save((family) => ({ ...family, colour }), '').catch(() => {});
    document.querySelector('.colours :checked')?.focus({ preventScroll: true });
  };
  const colours = el('fieldset', { cls: 'field colours' }, el('legend', {}, 'Lantern colour'), el('div', {}, Object.entries(COLOURS).map(([id, c]) => {
    const dot = el('span');
    dot.style.background = c.night;
    return el('label', { title: c.name }, el('input', { type: 'radio', name: 'colour', value: id, 'aria-label': c.name, checked: id === ctx.colour, onchange: () => pickColour(id) }), dot);
  })));
  return [
    head('Design', { sub: 'Everyone in the family sees the one you pick.', back: ctx.link(''), backLabel: 'Done' }),
    ctx.notice(),
    colours,
    looks,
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
  const name = (id) => fullName(ctx.family, id);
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
    const change = { name: typedName(name.value), sex: new FormData(f).get('sex'), birthOrder: orNull(order) };
    await ctx.save(changePerson(family, person.id, change), 'Saved.');
  }, 'Save changes',
  field('Name or nickname', name),
  choices('sex', 'Male or female', [['m', 'Male'], ['f', 'Female']], person.sex),
  field('Birth order', order, orderHint));

  const partner = el('select', { id: 'partner' }, others.map((p) => el('option', { value: p.id }, fullName(family, p.id))));
  const sure = el('div', { cls: 'stack', hidden: true },
    el('p', {}, `Remove ${person.name}? Everyone else stays, and stays related.`),
    button(`Yes, remove ${person.name}`, () => ctx.save(removePerson(family, person.id), `${person.name} has been removed.`, '').catch(() => {}), 'main'),
    button('No, keep', () => { sure.hidden = true; }));

  const roles = rolesFor(family, person.id);
  // One button for each kind of relative. Which one exactly is asked next.
  const kinds = [['parent', 'Parents'], ['sibling', 'Brother or sister'], ['spouse', 'Husband or wife'], ['child', 'Child']].filter(([kind]) => roles.some((r) => ROLES[r].kind === kind));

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
  const what = { parent: 'parents', sibling: 'brother or sister', spouse: 'husband or wife', child: 'child' }[kind];
  const only = roles.length === 1 && roles[0];
  // Back to the same person afterwards, ready to add another.
  const home = `person/${person.id}`;
  const top = [head(`${person.name}’s ${only ? ROLES[only].label.toLowerCase() : what}`, { back: ctx.link(home), backLabel: 'Cancel' }), ctx.notice()];
  const order = orderSelect('order', null);

  if (kind === 'parent') {
    const { fields, add } = parentFields(ctx, person, (role) => (only ? 'Name or nickname' : ROLES[role].label));
    return [...top, form(async () => {
      const { next, names } = add();
      if (!names.length) throw new Error('Please type a name.');
      await ctx.save(next, `Added ${names.join(' and ')}.`, home);
    }, 'Add', fields)];
  }
  if (kind === 'sibling') {
    return [...top, siblingForm(ctx, person, 'Done', () => { location.hash = ctx.link(home); }, order),
      el('p', { cls: 'soft' }, 'Half brother or sister? Add them as a child of the parent they share.')];
  }

  const name = textInput('name', '', { autocapitalize: 'words' });
  const also = kind === 'spouse' ? childrenWithOneParent(family, person.id) : spousesOf(family, person.id);
  return [...top, form(async (f) => {
    const value = typedName(name.value);
    const role = only || new FormData(f).get('role');
    if (!role) throw new Error(`Please choose ${roles.map((r) => ROLES[r].label.toLowerCase()).join(' or ')}.`);
    const ticked = [...f.querySelectorAll('input[name=also]:checked')].map((i) => i.value);
    const { family: next } = addRelative(family, person.id, role, { name: value, birthOrder: kind === 'child' ? orNull(order) : null, also: ticked });
    await ctx.save(next, `Added ${value}.`, home);
  }, 'Add',
  field('Name or nickname', name),
  !only && choices('role', 'Who are you adding?', roles.map((r) => [r, ROLES[r].label])),
  also.length > 0 && el('fieldset', { cls: 'field' },
    el('legend', {}, kind === 'spouse' ? 'Also a parent of' : 'The other parent is'),
    also.map((p) => checkbox(p.id, p.name ? fullName(family, p.id) : 'the other parent', true))),
  kind === 'child' && birthOrderField(order))];
}

// ---------- Sharing ----------
export function sharePanel(ctx, moved) {
  const problem = el('p', { cls: 'error', role: 'alert' });
  const sure = el('div', { cls: 'stack', hidden: true },
    el('p', {}, 'This deletes the tree and every title, for everyone. It cannot be undone.'),
    button('Yes, delete everything', () => ctx.remove((message) => { problem.textContent = message; }), 'main'),
    button('No, keep it', () => { sure.hidden = true; }));
  // One link for everyone, or one that opens as a certain person. Both show the whole family.
  const links = el('div', { cls: 'links' });
  const linkFor = (personId) => {
    const person = visible(ctx.family).find((p) => p.id === personId);
    const url = person ? `${ctx.viewUrl}/for/${person.id}` : ctx.viewUrl;
    links.replaceChildren(
      el('p', { role: 'status' }, person ? `Always opens as ${person.name}. It stops working if you remove them.` : 'They tap their own name when it opens.'),
      trust('below'),
      el('div', { cls: 'stack', onclick: countShare },
        whatsApp('Share on WhatsApp', `${person ? `${person.name}, see what to call everyone in our family.` : config.familyDescription}\n${url}`),
        copyButton('Copy the link', url)),
      el('p', { cls: 'soft' }, el('a', { cls: 'inline', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'See what they will see')));
  };
  linkFor('');
  return [
    head('Share', { sub: 'No download, no sign-up.', back: ctx.link(''), backLabel: 'Done' }),
    ctx.notice(),
    moved && el('p', { cls: 'good', role: 'status' }, 'The old links are off. Save your new private edit link, then send your family the new link.'),
    moved && el('div', { cls: 'stack' }, saveLinkButtons(ctx)),
    dropdown('share-for', 'Who is it for?', [['', 'Everyone'], ...visible(ctx.family).map((p) => [p.id, fullName(ctx.family, p.id)])], '', { onchange: (e) => linkFor(e.target.value) }),
    links,
    el('details', { cls: 'block' }, el('summary', {}, 'Turn off this link'), form(() => ctx.turnOffLink(), 'Turn it off and make a new one',
      el('p', {}, 'Every link to this tree stops working, including your private edit link. You get new ones, and send the new link to your family. It can’t undo what someone has already seen.'))),
    linkButton('Print or save a poster', ctx.link('poster'), 'wide'),
    el('details', { cls: 'block' }, el('summary', {}, 'Your private edit link'),
      el('p', {}, 'Keep this for yourself. Anyone who has it can change or delete the tree. If you lose it, we cannot send you a new one.'),
      el('div', { cls: 'stack' }, saveLinkButtons(ctx))),
    el('details', { cls: 'block' }, el('summary', {}, 'Delete this tree'),
      el('p', {}, 'Removes everything from the site straight away. Our host’s backups can keep a scrambled copy for up to 30 days.'),
      button('Delete', () => { sure.hidden = false; sure.scrollIntoView({ block: 'nearest' }); }), sure, problem),
  ];
}
