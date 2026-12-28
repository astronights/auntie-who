// Works out how two people are related, from stored facts only.
// Knows nothing about any language: titles live in data/titles/.
//
// Family facts:
//   people:  [{ id, name, sex: 'm' | 'f' | null, parents: [id], birthOrder: number | null, hidden? }]
//            A hidden person only links others together, such as a parent nobody has named.
//   couples: [[id, id]]
//   older:   [[olderId, youngerId]]   for people who are not siblings, such as cousins
//
// A path is a list of tokens read from the viewer outwards:
//   F M father, mother          S D son, daughter         H W husband, wife
//   oB yB older/younger brother (than the person before)  oZ yZ older/younger sister

export function indexFamily(family) {
  const people = new Map(family.people.map((p) => [p.id, p]));
  const links = new Map(family.people.map((p) => [p.id, []]));
  const older = new Map(family.people.map((p) => [p.id, new Set()]));

  for (const p of family.people) {
    for (const parent of p.parents) {
      links.get(p.id).push({ to: parent, step: 'up' });
      links.get(parent).push({ to: p.id, step: 'down' });
    }
  }
  for (const [a, b] of family.couples) {
    links.get(a).push({ to: b, step: 'spouse' });
    links.get(b).push({ to: a, step: 'spouse' });
  }
  for (const [a, b] of family.older ?? []) older.get(a).add(b);
  // Birth order only compares children of exactly the same parents. For half
  // siblings the numbering could mean two things, so an explicit fact is needed.
  for (const a of family.people) {
    for (const b of family.people) {
      if (sameParents(a, b) && a.birthOrder && b.birthOrder && a.birthOrder < b.birthOrder) {
        older.get(a.id).add(b.id);
      }
    }
  }
  return { people, links, older };
}

function sameParents(a, b) {
  return a.id !== b.id && a.parents.length > 0 && a.parents.length === b.parents.length
    && a.parents.every((id) => b.parents.includes(id));
}

// true: a is older. false: a is younger. null: not known (or the facts disagree).
export function isOlder(index, a, b) {
  const reaches = (from, to) => {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
      for (const next of index.older.get(queue.pop())) {
        if (next === to) return true;
        if (!seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    return false;
  };
  const ab = reaches(a, b);
  const ba = reaches(b, a);
  return ab === ba ? null : ab;
}

// Every shortest chain of steps from one person to another.
function shortestChains(index, from, to) {
  const distance = new Map([[from, 0]]);
  const before = new Map([[from, []]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    if (at === to) break;
    for (const { to: next, step } of index.links.get(at)) {
      if (!distance.has(next)) {
        distance.set(next, distance.get(at) + 1);
        before.set(next, []);
        queue.push(next);
      }
      if (distance.get(next) === distance.get(at) + 1) before.get(next).push({ from: at, to: next, step });
    }
  }
  if (!distance.has(to)) return [];
  const walk = (id) => (id === from ? [[]]
    : before.get(id).flatMap((s) => walk(s.from).map((chain) => [...chain, s])));
  return walk(to);
}

// Join "up then down" into one sibling step.
function toHops(chain) {
  const hops = [];
  for (let i = 0; i < chain.length; i++) {
    const s = chain[i];
    const next = chain[i + 1];
    if (s.step === 'up' && next?.step === 'down') {
      hops.push({ step: 'sibling', from: s.from, to: next.to });
      i++;
    } else {
      hops.push({ step: s.step, from: s.from, to: s.to });
    }
  }
  return hops;
}

// For cousins and their like: who on the viewer's own line is in the same
// generation as the relative, so that "older or younger" means something?
function sameGeneration(hops) {
  let start = 0;
  let end = hops.length;
  if (hops[start]?.step === 'spouse') start++;
  if (end > start && hops[end - 1].step === 'spouse') end--;
  const blood = hops.slice(start, end);
  const ups = blood.filter((h) => h.step === 'up').length;
  const downs = blood.filter((h) => h.step === 'down').length;
  const siblings = blood.filter((h) => h.step === 'sibling').length;
  if (siblings !== 1 || blood.some((h) => h.step === 'spouse') || downs < 1 || ups < downs) return null;
  return { line: blood[ups - downs].from, relative: blood.at(-1).to };
}

export function findRelation(index, viewer, relative) {
  if (viewer === relative) return null;
  const seen = new Set();
  const routes = [];
  for (const chain of shortestChains(index, viewer, relative)) {
    const hops = toHops(chain);
    const key = hops.map((h) => `${h.step}>${h.to}`).join(' ');
    if (!seen.has(key)) { seen.add(key); routes.push(hops); }
  }
  if (!routes.length) return null;
  const marriages = (hops) => hops.filter((h) => h.step === 'spouse').length;
  routes.sort((a, b) => marriages(a) - marriages(b));
  return describeRoute(index, viewer, relative, routes[0]);
}

function describeRoute(index, viewer, relative, hops) {
  return { viewer, relative, hops, compare: sameGeneration(hops), index };
}

// The same relation, seen from the viewer's husband or wife.
export function fromSpouse(relation) {
  if (relation.hops[0].step !== 'spouse' || relation.hops.length < 2) return null;
  const hops = relation.hops.slice(1);
  return describeRoute(relation.index, relation.hops[0].to, relation.relative, hops);
}

const sexFact = (person) => ({ key: `sex:${person}`, type: 'sex', person });
function ageFact(a, b) {
  const [x, y] = [a, b].sort();
  return { key: `older:${x}:${y}`, type: 'older', a: x, b: y };
}

// List the path under every combination of facts we do not know.
// With nothing missing there is exactly one. Only some languages care whether a man or a
// woman is speaking, so that is a missing fact only when `speaker` is asked for.
export function possiblePaths(relation, { speaker = false } = {}) {
  const { index, hops, compare } = relation;
  const missing = new Map();
  const sexOf = (id) => {
    const known = index.people.get(id).sex;
    if (!known) { const f = sexFact(id); missing.set(f.key, f); }
    return (answers) => known ?? answers[`sex:${id}`];
  };
  const olderThan = (a, b) => {
    const known = isOlder(index, a, b);
    const f = ageFact(a, b);
    if (known === null) missing.set(f.key, f);
    return (answers) => known ?? (answers[f.key] === (f.a === a));
  };

  const makers = hops.map((h) => {
    const sex = sexOf(h.to);
    if (h.step === 'sibling') {
      const older = olderThan(h.to, h.from);
      return (ans) => (older(ans) ? 'o' : 'y') + (sex(ans) === 'm' ? 'B' : 'Z');
    }
    const [m, f] = { up: 'FM', down: 'SD', spouse: 'HW' }[h.step];
    return (ans) => (sex(ans) === 'm' ? m : f);
  });
  const older = compare && olderThan(compare.relative, compare.line);
  const by = speaker && sexOf(relation.viewer);
  const married = isMarried(index, relation.relative);

  if (missing.size > MAX_UNKNOWN) return { missing: [], paths: [] };
  let answers = [{}];
  for (const f of missing.values()) {
    const values = f.type === 'sex' ? ['m', 'f'] : [true, false];
    answers = answers.flatMap((a) => values.map((v) => ({ ...a, [f.key]: v })));
  }
  return {
    missing: [...missing.values()],
    paths: answers.map((a) => ({
      answers: a,
      tokens: makers.map((make) => make(a)),
      age: older ? (older(a) ? 'older' : 'younger') : null,
      by: by ? by(a) : null,
      married,
    })),
  };
}

// Has a husband, wife or child in the tree. A tree that shows none may only be unfinished,
// so a title file should mention the married word as an alternative.
const isMarried = (index, id) => index.links.get(id).some((l) => l.step === 'down' || (l.step === 'spouse' && !index.people.get(l.to).hidden));

// More unknown facts than this and the possible titles stop being useful.
export const MAX_UNKNOWN = 8;

// Add an answer as a stored fact. Returns a new family.
//   sex fact: 'm' | 'f'.   older fact: the id of the older person.
export function answerFact(family, fact, answer) {
  if (fact.type === 'sex') {
    return { ...family, people: family.people.map((p) => (p.id === fact.person ? { ...p, sex: answer } : p)) };
  }
  const younger = answer === fact.a ? fact.b : fact.a;
  return { ...family, older: [...(family.older ?? []), [answer, younger]] };
}

// Position among siblings for number titles such as "second aunt".
// Families count in two ways: brothers and sisters apart, or all together.
export function siblingPositions(relation) {
  const hop = relation.hops.findLast((h) => h.step === 'sibling');
  if (!hop) return [];
  const { people } = relation.index;
  const person = people.get(hop.to);
  if (!person.birthOrder) return [];
  const siblings = [...people.values()].filter((p) => sameParents(p, person));
  const before = siblings.filter((p) => p.birthOrder && p.birthOrder < person.birthOrder);
  const complete = before.length === person.birthOrder - 1 && before.every((p) => p.sex);
  const positions = [person.birthOrder];
  // Counting brothers and sisters apart needs every older sibling to be listed.
  if (complete) positions.unshift(before.filter((p) => p.sex === person.sex).length + 1);
  return [...new Set(positions)];
}

const WORDS = {
  F: 'dad', M: 'mum', S: 'son', D: 'daughter', H: 'husband', W: 'wife',
  oB: 'older brother', yB: 'younger brother', oZ: 'older sister', yZ: 'younger sister',
};
const VAGUE = {
  up: 'parent', down: 'child', spouse: 'spouse', sibling: 'brother or sister',
};

// "Your dad's older brother's wife"
export function describeInEnglish(relation, whose = 'Your') {
  const { paths } = possiblePaths(relation);
  const words = relation.hops.map((h, i) => {
    const options = new Set(paths.map((p) => p.tokens[i]));
    if (!options.size) return VAGUE[h.step];
    if (options.size === 1) return WORDS[paths[0].tokens[i]];
    const sexes = new Set([...options].map((t) => t.at(-1)));
    if (h.step === 'sibling' && sexes.size === 1) return sexes.has('B') ? 'brother' : 'sister';
    return VAGUE[h.step];
  });
  let text = `${whose} ${words.join('’s ')}`;
  const ages = new Set(paths.map((p) => p.age));
  if (relation.compare?.line === relation.viewer && relation.compare.relative === relation.relative && ages.size === 1) {
    text += `, ${[...ages][0]} than you`;
  }
  return text;
}

// Which part of the page a relative belongs in.
export function sideOf(relation) {
  const steps = relation.hops.map((h) => h.step);
  const inner = steps.slice(1, -1);
  if (steps[0] === 'spouse' && steps.length > 1) return 'spouse';
  // Someone who can only be reached through another couple's marriage.
  if (steps[0] !== 'spouse' && inner.includes('spouse')) return 'marriage';
  if (steps[0] === 'up' && steps.length > 1) {
    const sex = relation.index.people.get(relation.hops[0].to).sex;
    return sex === 'm' ? 'father' : sex === 'f' ? 'mother' : 'parent';
  }
  return 'close';
}

// 2 = grandparents' generation, 0 = the viewer's own, -1 = children's.
export function generationOf(relation) {
  return relation.hops.reduce((n, h) => n + (h.step === 'up') - (h.step === 'down'), 0);
}
