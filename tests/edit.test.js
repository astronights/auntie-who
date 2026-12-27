import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  startFamily, addRelative, firstSteps, whichOne, fullName, removePerson, changePerson, setAgeOrder, openQuestions, setTitle, removeTitle, visible, rolesFor, siblingsOf,
} from '../public/lib/edit.js';
import { indexFamily, findRelation, isOlder } from '../public/lib/kinship.js';
import { findTitle, sharedPath } from '../public/lib/titles.js';
import { cleanFamily, LIMITS } from '../public/lib/validate.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url)));
const [zh, nan] = ['zh', 'nan'].map((id) => load(`titles/${id}.json`));
const demo = { titles: [], ...load('demo-family.json') };

// Builds a family the way the screens do, by name.
function builder(name, sex) {
  let family = startFamily(name, sex);
  const id = (n) => family.people.find((p) => p.name === n).id;
  return {
    get family() { return family; },
    set family(f) { family = f; },
    id,
    add(of, role, n, options = {}) {
      ({ family } = addRelative(family, id(of), role, { name: n, ...options }));
      cleanFamily(family);
      return this;
    },
    title(from, to, language = zh) {
      const found = findTitle(language, findRelation(indexFamily(family), id(from), id(to)), family.titles);
      return found.status === 'known' ? found.title.text : found.status === 'ask' ? found.options.map((o) => o.text) : null;
    },
  };
}

test('a family built step by step gives the right titles', () => {
  const f = builder('Me', 'f');
  f.add('Me', 'father', 'Dad').add('Me', 'mother', 'Mum')
    .add('Dad', 'father', 'Gong')
    .add('Dad', 'brother', 'Uncle', { birthOrder: 1 });
  f.family = changePerson(f.family, f.id('Dad'), { name: 'Dad', sex: 'm', birthOrder: 2 });
  f.add('Uncle', 'wife', 'Auntie').add('Uncle', 'son', 'Cousin', { also: [f.id('Auntie')] })
    .add('Mum', 'sister', 'Yi').add('Yi', 'husband', 'YiZhang');
  assert.equal(f.title('Me', 'Gong'), '爷爷');
  assert.equal(f.title('Me', 'Uncle'), '伯伯');
  assert.equal(f.title('Me', 'Auntie'), '伯母');
  assert.equal(f.title('Me', 'Yi'), '阿姨');
  assert.equal(f.title('Me', 'YiZhang'), '姨丈');
  assert.equal(f.title('Mum', 'Gong'), '爸爸');
  assert.deepEqual(f.title('Me', 'Cousin'), ['堂哥', '堂弟']);
});

test('brothers and sisters can be added before their parents, who can be named later', () => {
  const f = builder('Me', 'm').add('Me', 'sister', 'Jie', { birthOrder: 1 });
  assert.equal(visible(f.family).length, 2);
  assert.equal(f.family.people.length, 3);
  f.add('Me', 'mother', 'Mum');
  assert.equal(f.family.people.length, 3, 'the unnamed parent became Mum');
  assert.equal(f.title('Jie', 'Mum'), '妈妈');
  f.add('Jie', 'father', 'Dad');
  assert.equal(f.title('Me', 'Dad'), '爸爸');
  assert.deepEqual(f.family.couples.length, 1);
});

test('a new parent is shared with full brothers and sisters', () => {
  const f = builder('Me', 'm').add('Me', 'father', 'Dad').add('Me', 'brother', 'Bro').add('Bro', 'mother', 'Mum');
  assert.equal(f.title('Me', 'Mum'), '妈妈');
});

test('a new wife is a parent only of the children who were ticked', () => {
  const f = builder('Dad', 'm').add('Dad', 'son', 'A').add('Dad', 'son', 'B');
  f.add('Dad', 'wife', 'W', { also: [f.id('B')] });
  assert.equal(f.title('B', 'W'), '妈妈');
  assert.equal(f.title('A', 'W'), null, 'a step-parent is not guessed');
});

test('only sensible people can be added', () => {
  const f = builder('Me', 'm').add('Me', 'father', 'Dad').add('Me', 'wife', 'W');
  const roles = rolesFor(f.family, f.id('Me'));
  assert.ok(!roles.includes('father') && !roles.includes('wife') && !roles.includes('husband'));
  assert.ok(roles.includes('mother') && roles.includes('brother') && roles.includes('son'));
});

test('removing someone keeps everyone else related, and drops their name', () => {
  const before = findTitle(zh, findRelation(indexFamily(demo), 'ryan', 'ethan')).title.text;
  const next = removePerson(removePerson(demo, 'boonkeng'), 'meilan');
  cleanFamily(next);
  assert.ok(!JSON.stringify(next).includes('Boon Keng'));
  assert.equal(findTitle(zh, findRelation(indexFamily(next), 'ryan', 'ethan')).title.text, before);
  // Someone at the edge goes completely, even with two parents.
  const smaller = removePerson(demo, 'chloe');
  assert.equal(smaller.people.length, demo.people.length - 1);
  assert.equal(removePerson(demo, 'sophie').people.length, demo.people.length - 1);
});

test('removing from every place in turn never leaves a broken family', () => {
  for (const p of demo.people) {
    let family = removePerson(demo, p.id);
    cleanFamily(family);
    for (const q of visible(family)) { family = removePerson(family, q.id); if (family.people.length) cleanFamily(family); }
    assert.equal(family.people.length, 0);
  }
});

test('questions cover missing ages, and answering them settles every title', () => {
  let family = demo;
  let { groups, sexes } = openQuestions(family, [zh, nan]);
  assert.deepEqual(sexes, []);
  assert.deepEqual(groups.map((g) => [...g].sort()), [['chloe', 'sophie']]);
  family = setAgeOrder(family, ['chloe', 'sophie']);
  ({ groups } = openQuestions(family, [zh, nan]));
  assert.deepEqual(groups, []);
});

test('several cousins can be put in order in one go', () => {
  const f = builder('Me', 'm').add('Me', 'father', 'Dad').add('Dad', 'sister', 'Gu');
  for (const n of ['A', 'B', 'C']) f.add('Gu', 'son', n);
  f.add('Dad', 'brother', 'Shu').add('Shu', 'daughter', 'D');
  f.family = { ...f.family, people: f.family.people.map((p) => ({ ...p, birthOrder: { Gu: 1, Dad: 2, Shu: 3 }[p.name] ?? null })) };
  const { groups } = openQuestions(f.family, [zh]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].length, 5);
  f.family = setAgeOrder(f.family, ['A', 'D', 'Me', 'B', 'C'].map(f.id));
  assert.deepEqual(openQuestions(f.family, [zh]).groups, []);
  assert.equal(f.title('Me', 'A'), '表哥');
  assert.equal(f.title('Me', 'D'), '堂姐');
  assert.equal(f.title('Me', 'C'), '表弟');
});

test('changing your mind about age works, and birth order wins over an old answer', () => {
  const swapped = setAgeOrder(setAgeOrder(demo, ['chloe', 'sophie']), ['sophie', 'chloe']);
  assert.equal(isOlder(indexFamily(swapped), 'sophie', 'chloe'), true);
  const f = builder('A', 'm').add('A', 'brother', 'B');
  f.family = setAgeOrder(f.family, [f.id('A'), f.id('B')]);
  f.family = changePerson(f.family, f.id('A'), { name: 'A', sex: 'm', birthOrder: 2 });
  f.family = changePerson(f.family, f.id('B'), { name: 'B', sex: 'm', birthOrder: 1 });
  assert.equal(isOlder(indexFamily(f.family), f.id('B'), f.id('A')), true);
});

// ---------- A family's own words ----------
const relation = (from, to, family = demo) => findRelation(indexFamily(family), from, to);
const own = (language, text, target) => ({ language, text, roman: '', ...target });

test('a family’s own title wins for everyone related in the same way', () => {
  const family = setTitle(demo, own('zh', '公公', sharedPath(relation('ryan', 'kokwah'))));
  cleanFamily(family);
  for (const viewer of ['ryan', 'chloe']) assert.equal(findTitle(zh, relation(viewer, 'kokwah'), family.titles).title.text, '公公');
  // Sophie's mother's father is also 外公, so the same word applies.
  assert.equal(findTitle(zh, relation('sophie', 'boonkeng'), family.titles).title.text, '公公');
  assert.equal(findTitle(zh, relation('ryan', 'boonkeng'), family.titles).title.text, '爷爷');
  assert.equal(findTitle(nan, relation('ryan', 'kokwah'), family.titles).title.text, '外公', 'Hokkien is separate');
});

test('a title for one pair wins over the shared one, and can be taken back', () => {
  const shared = setTitle(demo, own('zh', '公公', sharedPath(relation('ryan', 'kokwah'))));
  const both = setTitle(shared, own('zh', 'Ah Gong', { from: 'ryan', to: 'kokwah' }));
  assert.equal(findTitle(zh, relation('ryan', 'kokwah'), both.titles).title.text, 'Ah Gong');
  assert.equal(findTitle(zh, relation('chloe', 'kokwah'), both.titles).title.text, '公公');
  const { own: word } = findTitle(zh, relation('ryan', 'kokwah'), both.titles);
  assert.equal(findTitle(zh, relation('ryan', 'kokwah'), removeTitle(both, word).titles).title.text, '公公');
});

test('one word covers every path in the same rule, but not others', () => {
  const family = setTitle(demo, own('zh', '表表', sharedPath(relation('sophie', 'ryan'))));
  assert.equal(findTitle(zh, relation('sophie', 'ethan'), family.titles).title.text, '表表');
  assert.equal(findTitle(zh, relation('ryan', 'sophie'), family.titles).title.text, '表妹');
});

test('a relation we do not cover can be given a title', () => {
  const target = sharedPath(relation('ethan', 'kokwah'));
  const family = setTitle(demo, own('zh', '公公', target));
  assert.equal(findTitle(zh, relation('ethan', 'kokwah')).status, 'none');
  assert.equal(findTitle(zh, relation('ethan', 'kokwah'), family.titles).title.text, '公公');
});

test('an own word settles a question without asking', () => {
  assert.equal(sharedPath(relation('chloe', 'sophie')), null);
  const family = setTitle(demo, own('zh', '小表', { from: 'chloe', to: 'sophie' }));
  assert.equal(findTitle(zh, relation('chloe', 'sophie'), family.titles).status, 'known');
});

test('a husband or wife follows the family’s own word', () => {
  const family = setTitle(demo, own('zh', '嫲嫲', sharedPath(relation('weiming', 'siokhwa'))));
  assert.equal(findTitle(zh, relation('siewting', 'siokhwa'), family.titles).title.text, '嫲嫲');
});

// ---------- Checking what is saved ----------
test('only known facts are kept, and never a calculated title', () => {
  const clean = cleanFamily({ ...demo, extra: 1, people: demo.people.map((p) => ({ ...p, birthday: '1 Jan', phone: '123' })) });
  assert.deepEqual(Object.keys(clean), ['bundle', 'kind', 'languages', 'title', 'style', 'people', 'couples', 'older', 'titles']);
  assert.deepEqual(Object.keys(clean.people[0]), ['id', 'name', 'sex', 'parents', 'birthOrder']);
});

test('a family from a newer version of the site is not opened, so nothing new is lost', () => {
  assert.throws(() => cleanFamily({ ...demo, bundle: 3 }), /newer version/);
  assert.throws(() => cleanFamily({ ...demo, kind: 'wedding' }), /newer version/);
  assert.throws(() => cleanFamily({ ...demo, languages: [] }));
  assert.deepEqual(cleanFamily({ ...demo, languages: ['zh', 'ta', 'zh'] }).languages, ['zh', 'ta']);
});

test('bad families are refused', () => {
  const change = (id, c) => ({ ...demo, people: demo.people.map((p) => (p.id === id ? { ...p, ...c } : p)) });
  const bad = [
    null, {}, { people: [] },
    change('ryan', { name: '' }), change('ryan', { name: 'x'.repeat(41) }), change('ryan', { name: 'Ryan 9123 4567' }),
    change('ryan', { sex: 'x' }), change('ryan', { birthOrder: 0 }), change('ryan', { parents: ['nobody'] }),
    change('ryan', { parents: ['ryan'] }), change('siokhwa', { parents: ['ryan'] }), change('ryan', { id: '<script>' }),
    { ...demo, couples: [['ryan', 'ryan']] }, { ...demo, couples: [['ryan']] }, { ...demo, older: [['ryan', 'nobody']] },
    { ...demo, titles: [{ language: 'zh', text: 'x', roman: '', path: 'F Q', age: null }] },
    { ...demo, titles: [{ language: 'zh', text: '', roman: '', path: 'F', age: null }] },
    { ...demo, people: Array.from({ length: LIMITS.people + 1 }, (_, i) => ({ id: `p${i}`, name: 'x', sex: 'm', parents: [], birthOrder: null })) },
  ];
  bad.forEach((family, i) => assert.throws(() => cleanFamily(family), { name: 'Error' }, `case ${i}`));
});

test('the largest allowed family is still quick', () => {
  let family = startFamily('n0', 'm');
  const first = family.people[0].id;
  let r = addRelative(family, first, 'son', { name: 'root' });
  const sons = [r.id];
  family = r.family;
  let n = 0;
  while (family.people.length < LIMITS.people) {
    const of = n % 4 === 0 ? first : sons[n % sons.length];
    r = addRelative(family, of, n % 2 ? 'son' : 'daughter', { name: `n${++n}` });
    family = r.family;
    if (sons.length < 8) sons.push(r.id);
  }
  const t = performance.now();
  openQuestions(family, [zh, nan]);
  const ms = performance.now() - t;
  assert.ok(ms < 3000, `${Math.round(ms)} ms`);
  console.log(`largest family: ${Math.round(ms)} ms`);
  assert.ok(siblingsOf(family, sons[1]).length);
});

test('a brother or sister can be added as older or younger, without a birth order', () => {
  let family = startFamily('Me', 'f');
  const me = family.people[0].id;
  const ben = addRelative(family, me, 'brother', { name: 'Ben', age: 'older' });
  const amy = addRelative(ben.family, me, 'sister', { name: 'Amy', age: 'younger' });
  ({ family } = amy);
  assert.deepEqual(family.older.toSorted(), [[ben.id, me], [me, amy.id]].toSorted());
  assert.equal(siblingsOf(family, me).length, 2);
});

test('the first steps ask about a parent’s family only when that parent is known', () => {
  let family = startFamily('Me', 'f');
  const me = family.people[0].id;
  family = addRelative(family, me, 'brother', { name: 'Ben' }).family;
  assert.deepEqual(firstSteps(family).filter((s) => s.person).map((s) => s.id), ['me-parent', 'me-sibling']);
  family = addRelative(family, me, 'mother', { name: 'Mum' }).family;
  assert.deepEqual(firstSteps(family).filter((s) => s.person).map((s) => s.id), ['me-parent', 'me-sibling', 'mum-parent', 'mum-sibling']);
});

test('two people can share a name, and are told apart by who they are', () => {
  let family = startFamily('Ashmita', 'f');
  const me = family.people[0].id;
  assert.equal(fullName(family, me), 'Ashmita');
  let raj; let cousin; let twin;
  ({ family, id: raj } = addRelative(family, me, 'father', { name: 'Raj' }));
  const anita = addRelative(family, raj, 'sister', { name: 'Anita' });
  ({ family, id: cousin } = addRelative(anita.family, anita.id, 'daughter', { name: 'ashmita' }));
  assert.equal(whichOne(family, me), 'Raj’s daughter');
  assert.equal(whichOne(family, cousin), 'Anita’s daughter');
  assert.equal(whichOne(family, raj), '');
  // Nothing tells sisters with one name apart, so they are numbered.
  ({ family, id: twin } = addRelative(family, me, 'sister', { name: 'Ashmita' }));
  assert.equal(new Set([me, cousin, twin].map((id) => fullName(family, id).toLowerCase())).size, 3);
});
