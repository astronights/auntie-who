// Families saved in the past must always open. Each file in tests/bundles is one
// real saved family. Never edit or delete one; add a new file for each new layout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { unscramble, viewKeyFrom } from '../public/lib/secret.js';
import { cleanFamily, BUNDLE_VERSION } from '../public/lib/validate.js';

const folder = new URL('./bundles/', import.meta.url);
const files = readdirSync(folder);

for (const file of files) {
  test(`${file} still opens`, async () => {
    const { editKey, viewKey, data, family } = JSON.parse(readFileSync(new URL(file, folder)));
    assert.equal(await viewKeyFrom(editKey), viewKey, 'the edit link still leads to the same view link');
    const opened = cleanFamily(await unscramble(data, viewKey));
    assert.deepEqual(opened.people, family.people);
    assert.deepEqual(opened.titles, family.titles);
    assert.deepEqual(opened.languages, family.languages);
  });
}
test('there is a saved example of the current layout', () => assert.ok(files.includes(`v${BUNDLE_VERSION}.json`)));
test('a chosen colour is kept, an unknown one is dropped', () => {
  const family = { people: [{ id: 'a', name: 'A', sex: 'f', parents: [], birthOrder: null }] };
  assert.equal(cleanFamily({ ...family, colour: 'blue' }).colour, 'blue');
  assert.ok(!('colour' in cleanFamily({ ...family, colour: 'url(x)' })));
});
