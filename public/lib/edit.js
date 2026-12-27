// Changes to a family. Each function returns a new family and leaves the old one alone.
import { indexFamily, findRelation, possiblePaths } from './kinship.js';
import { findTitle } from './titles.js';

export const ROLES = {
  father: { label: 'Dad', sex: 'm', kind: 'parent' },
  mother: { label: 'Mum', sex: 'f', kind: 'parent' },
  brother: { label: 'Brother', sex: 'm', kind: 'sibling' },
  sister: { label: 'Sister', sex: 'f', kind: 'sibling' },
  husband: { label: 'Husband', sex: 'm', kind: 'spouse' },
  wife: { label: 'Wife', sex: 'f', kind: 'spouse' },
  son: { label: 'Son', sex: 'm', kind: 'child' },
  daughter: { label: 'Daughter', sex: 'f', kind: 'child' },
};

const find = (family, id) => family.people.find((p) => p.id === id);
const update = (family, id, change) => ({ ...family, people: family.people.map((p) => (p.id === id ? { ...p, ...change } : p)) });

export function newId(family) {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const id = `p${[...bytes].map((b) => (b % 36).toString(36)).join('')}`;
    if (!family || !find(family, id)) return id;
  }
}

export function startFamily(name, sex, { title = '', style = 'clean', languages } = {}) {
  return { title, style, ...(languages && { languages }), people: [{ id: newId(), name, sex, parents: [], birthOrder: null }], couples: [], older: [], titles: [] };
}

export const visible = (family) => family.people.filter((p) => !p.hidden);
export const childrenOf = (family, id) => family.people.filter((p) => p.parents.includes(id));
export const spousesOf = (family, id) => family.couples.filter((c) => c.includes(id)).map((c) => find(family, c[0] === id ? c[1] : c[0]));
export const siblingsOf = (family, id) => {
  const me = find(family, id);
  return family.people.filter((p) => p.id !== id && me.parents.length > 0
    && p.parents.length === me.parents.length && p.parents.every((x) => me.parents.includes(x)));
};

// People can share a name. This says which one is meant, such as "Raj’s daughter", and
// is empty when nobody else has the name.
export function whichOne(family, id) {
  const { name } = find(family, id);
  const same = visible(family).filter((p) => p.name.toLowerCase() === name.toLowerCase());
  if (same.length < 2) return '';
  const hints = (p) => {
    const word = (m, f, other) => ({ m, f })[p.sex] ?? other;
    const by = (people, w) => people.filter((x) => x && !x.hidden).map((x) => `${x.name}’s ${w}`);
    return [
      ...by(p.parents.map((x) => find(family, x)), word('son', 'daughter', 'child')),
      ...by(spousesOf(family, p.id), word('husband', 'wife', 'partner')),
      ...by(childrenOf(family, p.id), word('dad', 'mum', 'parent')),
      ...by(siblingsOf(family, p.id), word('brother', 'sister', 'sibling')),
    ];
  };
  const taken = new Set(same.filter((p) => p.id !== id).flatMap(hints));
  return hints(find(family, id)).find((h) => !taken.has(h)) ?? `${same.findIndex((p) => p.id === id) + 1} of ${same.length}`;
}
// The name, with that added when it is needed.
export function fullName(family, id) {
  const which = whichOne(family, id);
  return find(family, id).name + (which && ` (${which})`);
}

// Which "add" buttons make sense for this person.
export function rolesFor(family, id) {
  const person = find(family, id);
  const parents = person.parents.map((x) => find(family, x));
  const canAddParent = (sex) => parents.some((p) => p.hidden && (p.sex === null || p.sex === sex))
    || (parents.length < 2 && !parents.some((p) => p.sex === sex));
  const married = spousesOf(family, id);
  const canAddSpouse = (sex) => married.length === 0 || married.some((p) => p.hidden && (p.sex === null || p.sex === sex));
  return Object.keys(ROLES).filter((role) => {
    const { kind, sex } = ROLES[role];
    if (kind === 'parent') return canAddParent(sex);
    if (kind === 'spouse') return canAddSpouse(sex);
    return true;
  });
}

// The first relatives to ask for, one step at a time. `side` is whose family a step is about.
export function firstSteps(family) {
  const me = visible(family)[0];
  const parent = (sex) => me.parents.map((x) => find(family, x)).find((p) => p.sex === sex && !p.hidden);
  return [['me', me], ['dad', parent('m')], ['mum', parent('f')]].flatMap(([side, person]) => ['parent', 'sibling'].map((kind) => ({ id: `${side}-${kind}`, side, kind, person })));
}

// Children who might also belong to a new husband or wife: ask, do not assume.
export function childrenWithOneParent(family, id) {
  return childrenOf(family, id).filter((c) => c.parents.length === 1 && !c.hidden);
}

// `also` lists people to link as well: for a spouse, the children they share;
// for a child, the other parent. `age` says if a brother or sister is 'older' or 'younger'.
export function addRelative(family, id, role, { name, birthOrder = null, also = [], age = null }) {
  const { kind, sex } = ROLES[role];
  const base = find(family, id);
  const person = { id: newId(family), name, sex, parents: [], birthOrder };
  const add = (f, p) => ({ ...f, people: [...f.people, p] });
  let next;

  // Someone who was only a link gets a name.
  const fill = (candidates) => {
    const spot = candidates.find((p) => p.hidden && p.sex === sex) ?? candidates.find((p) => p.hidden && p.sex === null);
    if (!spot) return null;
    person.id = spot.id;
    return {
      ...family,
      people: family.people.map((p) => (p.id === spot.id ? { ...person, parents: p.parents, birthOrder: birthOrder ?? p.birthOrder } : p)),
    };
  };
  const linkChildren = (f) => ({
    ...f, people: f.people.map((p) => (also.includes(p.id) && p.parents.length < 2 && !p.parents.includes(person.id) ? { ...p, parents: [...p.parents, person.id] } : p)),
  });

  if (kind === 'parent') {
    next = fill(base.parents.map((x) => find(family, x)));
    if (!next) {
      const children = new Set([id, ...siblingsOf(family, id).map((p) => p.id)]);
      next = add(family, person);
      next = { ...next, people: next.people.map((p) => (children.has(p.id) ? { ...p, parents: [...p.parents, person.id] } : p)) };
    }
    const other = find(next, id).parents.find((x) => x !== person.id);
    if (other && !next.couples.some((c) => c.includes(other) && c.includes(person.id))) {
      next = { ...next, couples: [...next.couples, [other, person.id]] };
    }
  } else if (kind === 'spouse') {
    next = linkChildren(fill(spousesOf(family, id)) ?? { ...add(family, person), couples: [...family.couples, [id, person.id]] });
  } else if (kind === 'child') {
    next = add(family, { ...person, parents: [id, ...also].slice(0, 2) });
  } else {
    let parents = base.parents;
    next = family;
    if (!parents.length) {
      // Brothers and sisters are linked through a parent, so make one without a name.
      const link = { id: newId(family), name: '', sex: null, parents: [], birthOrder: null, hidden: true };
      next = update(add(next, link), id, { parents: [link.id] });
      parents = [link.id];
    }
    next = add(next, { ...person, parents: [...parents] });
  }
  if (age) next = setAgeOrder(next, age === 'older' ? [person.id, id] : [id, person.id]);
  return { family: tidy(next), id: person.id };
}

export function changePerson(family, id, { name, sex, birthOrder }) {
  return tidy(update(family, id, { name, sex, birthOrder }));
}

export function unlinkCouple(family, a, b) {
  return prune({ ...family, couples: family.couples.filter((c) => !(c.includes(a) && c.includes(b))) });
}

export function linkCouple(family, a, b) {
  return { ...family, couples: [...family.couples, [a, b]] };
}

// Someone who holds others together stays as a link with no name. Others go completely.
export function removePerson(family, id) {
  return prune({
    ...update(family, id, { name: '', hidden: true }),
    titles: family.titles.filter((t) => t.from !== id && t.to !== id),
  });
}

// How every pair of named people is related, to tell whether a change matters.
function relations(family) {
  const index = indexFamily(family);
  const people = visible(family);
  return JSON.stringify(people.map((a) => [
    siblingsOf(family, a.id).filter((p) => !p.hidden).map((p) => p.id),
    people.map((b) => {
      const relation = findRelation(index, a.id, b.id);
      return relation && possiblePaths(relation).paths.map((p) => [p.tokens, p.age]);
    }),
  ]));
}

// A person without a name is kept only while named people are related through them.
function prune(family) {
  const before = relations(family);
  let next = family;
  for (let again = true; again;) {
    again = false;
    for (const { id } of next.people.filter((p) => p.hidden)) {
      const smaller = without(next, id);
      if (relations(smaller) === before) { next = smaller; again = true; }
    }
  }
  return next;
}

function without(family, id) {
  const others = (pairs) => pairs.filter((c) => !c.includes(id));
  return {
    ...family,
    people: family.people.filter((p) => p.id !== id).map((p) => ({ ...p, parents: p.parents.filter((x) => x !== id) })),
    couples: others(family.couples),
    older: others(family.older),
  };
}

// Facts about age must not contradict each other. Birth order wins, then the
// newest answer, so changing your mind always works.
function tidy(family) {
  const kept = [];
  for (const [a, b] of family.older) {
    const { older } = indexFamily({ ...family, older: kept });
    const seen = new Set([b]);
    const queue = [b];
    while (queue.length) for (const n of older.get(queue.pop())) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    if (!seen.has(a)) kept.push([a, b]);
  }
  return { ...family, older: kept };
}

// Oldest first.
export function setAgeOrder(family, ids) {
  const pairs = ids.slice(1).map((id, i) => [ids[i], id]);
  const old = family.older.filter(([a, b]) => !pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a)));
  return tidy({ ...family, older: [...pairs, ...old] });
}

export const setSex = (family, id, sex) => update(family, id, { sex });

// Everything we still need to know to give each pair of people one title.
export function openQuestions(family, languages) {
  const index = indexFamily(family);
  const people = visible(family);
  const facts = new Map();
  for (const a of people) {
    for (const b of people) {
      const relation = a !== b && findRelation(index, a.id, b.id);
      if (!relation) continue;
      for (const language of languages) {
        for (const f of findTitle(language, relation, family.titles).missing) facts.set(f.key, f);
      }
    }
  }
  const shown = (id) => !find(family, id).hidden;
  const sexes = [...facts.values()].filter((f) => f.type === 'sex' && shown(f.person)).map((f) => f.person);
  // Put people who need comparing into groups, so they can be put in order in one go.
  const near = new Map();
  for (const f of facts.values()) {
    if (f.type !== 'older' || !shown(f.a) || !shown(f.b)) continue;
    for (const [x, y] of [[f.a, f.b], [f.b, f.a]]) near.set(x, [...(near.get(x) ?? []), y]);
  }
  const groups = [];
  const seen = new Set();
  for (const id of near.keys()) {
    if (seen.has(id)) continue;
    const group = [];
    const queue = [id];
    seen.add(id);
    while (queue.length) {
      const at = queue.shift();
      group.push(at);
      for (const n of near.get(at)) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    }
    groups.push(group);
  }
  return { sexes, groups };
}

// ---------- A family's own words ----------
const sameTarget = (a, b) => a.language === b.language && (a.path !== undefined
  ? a.path === b.path && a.age === b.age
  : b.path === undefined && a.from === b.from && a.to === b.to);

export function setTitle(family, title, replaces) {
  return { ...family, titles: [title, ...family.titles.filter((t) => t !== replaces && !sameTarget(t, title))] };
}
export const removeTitle = (family, title) => ({ ...family, titles: family.titles.filter((t) => t !== title) });

// What to call the whole family when nobody has given it a name.
export const familyName = (family) => family.title || `${visible(family)[0].name}’s family`;
