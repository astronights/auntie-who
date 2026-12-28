import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';
import { cultures } from '../public/config.js';
import { indexFamily, findRelation } from '../public/lib/kinship.js';
import { findTitle } from '../public/lib/titles.js';
import { bigFamily, titleKey, agreed } from '../public/lib/check.js';
import { uncheckedNote } from '../public/screens/family.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const files = cultures.flatMap((c) => c.languages).map((id) => JSON.parse(read(`public/data/titles/${id}.json`)));

function makeEnv() {
  const db = new DatabaseSync(':memory:'); // Starts empty, as the live one does.
  const prepare = (sql, args = []) => ({
    bind: (...values) => prepare(sql, values),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { db.prepare(sql).run(...args); },
  });
  return { db, DB: { prepare }, ASSETS: { fetch: async (r) => new Response(read(`public${new URL(r.url).pathname}`)) } };
}
const call = async (env, method, path, body, headers = {}) => {
  const r = await worker.fetch(new Request(`https://site.test/api/check/${path}`, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);
  return { status: r.status, headers: r.headers, body: await r.json() };
};

test('everyone in the big family has one title in every language', () => {
  for (const me of ['m', 'f']) {
    const family = bigFamily(me);
    const index = indexFamily(family);
    for (const language of files) for (const p of family.people) {
      if (p.id !== 'me') assert.equal(findTitle(language, findRelation(index, 'me', p.id)).status, 'known', `${language.id} ${me} ${p.id}`);
    }
  }
});

test('every line of a title file has a name of its own', () => {
  for (const { id, titles } of files) assert.equal(new Set(titles.map(titleKey)).size, titles.length, id);
});

test('answers are added up, with nothing about who gave them', async () => {
  const env = makeEnv();
  const ko = files.find((f) => f.id === 'ko');
  const [a, b] = ko.titles.map(titleKey);
  for (let i = 0; i < 5; i++) assert.equal((await call(env, 'POST', 'ko', { title: a, answer: 'right', name: 'Mina' })).status, 200);
  await call(env, 'POST', 'ko', { title: b, answer: 'right' });
  await call(env, 'POST', 'ko', { title: b, answer: 'other', word: ' 아부지 https://x.fyi/f/abc#KEY ' });
  await call(env, 'POST', 'ko', { title: b, answer: 'unsure', word: 'dropped' });
  const { body, headers } = await call(env, 'GET', 'ko');
  assert.deepEqual(body, { agreed: { [a]: 5 }, asked: { [a]: 5, [b]: 3 } });
  assert.match(headers.get('cache-control'), /max-age/);
  assert.deepEqual((await call(env, 'GET', 'hi')).body, { agreed: {}, asked: {} });
  const rows = env.db.prepare('SELECT * FROM checks').all();
  assert.deepEqual(Object.keys(rows[0]), ['language', 'title', 'answer', 'word', 'n']);
  assert.ok(!JSON.stringify(rows).includes('Mina') && !JSON.stringify(rows).includes('KEY') && !JSON.stringify(rows).includes('dropped'));
  // The query in the guide works.
  const query = read('docs/going-live.md').match(/SELECT language,[\s\S]*?;/)[0];
  assert.equal(env.db.prepare(query).all().length, 2);
});

test('the table the Worker makes is the one in the schema', async () => {
  const env = makeEnv();
  await call(env, 'GET', 'ko');
  const other = new DatabaseSync(':memory:');
  other.exec(read('db/schema.sql'));
  const columns = (db) => db.prepare('PRAGMA table_info(checks)').all();
  assert.ok(columns(env.db).length);
  assert.deepEqual(columns(env.db), columns(other));
});

test('only real titles and real answers are taken', async () => {
  const env = makeEnv();
  const title = titleKey(files[0].titles[0]);
  for (const body of ['', 'x', 'null', { title }, { title, answer: 'yes' }, { title: 'made up', answer: 'right' }, { answer: 'right' }, 'x'.repeat(3000)]) assert.equal((await call(env, 'POST', files[0].id, body)).status, 400, JSON.stringify(body).slice(0, 40));
  assert.equal((await call(env, 'POST', 'xx', { title, answer: 'right' })).status, 404);
  assert.equal((await call(env, 'DELETE', files[0].id)).status, 405);
  assert.equal((await call(env, 'POST', files[0].id, { title, answer: 'right' }, { origin: 'https://other.test' })).status, 403);
  assert.equal((await call({ ...env, CHECK_LIMIT: { limit: async () => ({ success: false }) } }, 'POST', files[0].id, { title, answer: 'right' })).status, 429);
});

test('five must agree and hardly anybody say otherwise, and it is never called checked', () => {
  assert.deepEqual([[4, 0], [5, 0], [5, 1], [5, 2], [9, 2], [10, 2]].map(([right, other]) => agreed({ right, other })), [false, true, true, false, false, true]);
  const rule = files[0].titles[0];
  const language = { ...files[0], agreed: { [titleKey(rule)]: 6 } };
  assert.match(uncheckedNote(language, [rule]), /^6 .* speakers say/);
  assert.ok(!/checked/.test(uncheckedNote(language, [rule])));
  for (const args of [[files[0], [rule]], [language, [rule, files[0].titles[1]]], [language, []], [language]]) assert.match(uncheckedNote(...args), /not yet checked/);
});
