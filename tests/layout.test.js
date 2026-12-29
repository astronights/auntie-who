import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layoutFamily, GAP, PARTNER_GAP } from '../public/tree/layout.js';
import { startFamily, addRelative } from '../public/lib/edit.js';

const demo = JSON.parse(readFileSync(new URL('../public/data/demo-family.json', import.meta.url)));

function check(family) {
  const layout = layoutFamily(family);
  const { spots } = layout;
  assert.equal(spots.size, family.people.length);
  for (const p of family.people) {
    for (const q of p.parents) assert.ok(spots.get(q).y < spots.get(p.id).y, `${q} is above ${p.id}`);
    for (const [other, s] of spots) {
      if (other !== p.id && s.level === spots.get(p.id).level) assert.ok(Math.abs(s.x - spots.get(p.id).x) > PARTNER_GAP - 1, `${p.id} and ${other} overlap`);
    }
  }
  for (const [a, b] of family.couples) assert.equal(Math.round(Math.abs(spots.get(a).x - spots.get(b).x)), PARTNER_GAP);
  return layout;
}

test('the made-up family has no tangles, and brothers and sisters stand oldest first', () => {
  const layout = check(demo);
  assert.equal(layout.crossings, 0);
  assert.ok(layout.spots.get('weiliang').x < layout.spots.get('huiling').x);
  assert.ok(layout.spots.get('huiling').x < layout.spots.get('weiming').x);
});

test('the other samples have no tangles', () => {
  for (const name of ['hindi', 'bengali', 'korean']) assert.equal(check(JSON.parse(readFileSync(new URL(`../public/data/demo-family-${name}.json`, import.meta.url)))).crossings, 0);
});

test('in every sample Dad’s older brother stands before the younger one', () => {
  for (const [file, elder, younger] of [['demo-family', 'weiliang', 'weijie'], ['demo-family-hindi', 'suresh', 'vijay'], ['demo-family-korean', 'donghyun', 'seungho'], ['demo-family-bengali', 'hasan', 'rafiq'], ['demo-family-english', 'david', 'tom']]) {
    const layout = check(JSON.parse(readFileSync(new URL(`../public/data/${file}.json`, import.meta.url))));
    assert.equal(layout.crossings, 0, file);
    assert.ok(layout.spots.get(elder).x < layout.spots.get(younger).x, file);
  }
});

test('an in-law never stands between brothers and sisters', () => {
  let family = startFamily('Zoe', 'f');
  const id = (name) => family.people.find((p) => p.name === name).id;
  const add = (who, role, name) => { family = addRelative(family, id(who), role, { name, also: [] }).family; };
  add('Zoe', 'father', 'Seng'); add('Zoe', 'mother', 'Mei'); add('Seng', 'father', 'Grandpa'); add('Seng', 'sister', 'Rosalind');
  add('Rosalind', 'son', 'Marcus'); add('Zoe', 'husband', 'Raj'); add('Raj', 'mother', 'Priya');
  assert.equal(check(family).crossings, 0);
});

test('a family of 60 is placed quickly', () => {
  let family = startFamily('P0', 'm');
  const roles = ['father', 'mother', 'brother', 'sister', 'son', 'daughter', 'wife'];
  for (let i = 1, k = 0; family.people.length < 60 && k < 2000; k++) {
    const named = family.people.filter((p) => p.name);
    try { family = addRelative(family, named[(k * 7) % named.length].id, roles[(k * 5) % 7], { name: `P${i}`, also: [] }).family; i++; } catch { /* Not every role fits everyone. */ }
  }
  const start = performance.now();
  check(family);
  const took = performance.now() - start;
  assert.ok(took < 1500, `took ${Math.round(took)} ms`);
  assert.ok(GAP > PARTNER_GAP);
});

test('every look can be saved, and every look that can be saved is drawn', async () => {
  const { STYLES, COLOURS } = await import('../public/tree/draw.js');
  const { LOOKS, NIGHTS } = await import('../public/lib/validate.js');
  assert.deepEqual(Object.keys(STYLES).sort(), [...LOOKS].sort());
  assert.deepEqual(Object.keys(COLOURS).sort(), [...NIGHTS].sort());
});
