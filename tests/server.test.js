import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';
import { config } from '../public/config.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const demo = JSON.parse(read('public/data/demo-family.json'));

// The real SQL runs in SQLite, behind the few D1 methods the server uses.
function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(read('db/schema.sql'));
  const prepare = (sql, args = []) => ({
    bind: (...values) => prepare(sql, values),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return {
    db,
    DB: { prepare, batch: async (all) => { for (const s of all) await s.run(); } },
    ASSETS: { fetch: async () => new Response(read('public/index.html')) },
  };
}
const send = async (env, method, path, { key, body, headers = {} } = {}) => {
  const response = await worker.fetch(new Request(`https://site.test${path}`, {
    method,
    headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(key && { authorization: `Bearer ${key}` }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  }), env);
  return { status: response.status, headers: response.headers, body: await response.json() };
};
const counts = (env) => Object.fromEntries(env.db.prepare('SELECT event, SUM(n) AS n FROM counts GROUP BY event').all().map((r) => [r.event, r.n]));
const one = { people: [demo.people[0]], couples: [], older: [], titles: [] };

test('create, view, change and delete a family', async () => {
  const env = makeEnv();
  const made = await send(env, 'POST', '/api/families', { body: { family: demo } });
  assert.equal(made.status, 201);
  const { id, key } = made.body;
  assert.match(id, /^[\w-]{22}$/);
  assert.match(key, /^[\w-]{32}$/);

  const seen = await send(env, 'GET', `/api/families/${id}`);
  assert.equal(seen.body.family.people.length, demo.people.length);
  assert.equal(seen.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.ok(!JSON.stringify(seen.body).includes(key));

  const saved = await send(env, 'PUT', `/api/families/${id}`, { key, body: { family: one, version: 1 } });
  assert.equal(saved.body.version, 2);
  assert.equal((await send(env, 'GET', `/api/families/${id}`)).body.family.people.length, 1);

  assert.equal((await send(env, 'DELETE', `/api/families/${id}`, { key })).status, 200);
  assert.equal((await send(env, 'GET', `/api/families/${id}`)).status, 404);
  assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM families').get().n, 0);
});

test('the view link cannot change anything', async () => {
  const env = makeEnv();
  const { id } = (await send(env, 'POST', '/api/families', { body: { family: demo } })).body;
  const wrong = 'A'.repeat(32);
  for (const key of [undefined, wrong, id]) {
    assert.equal((await send(env, 'PUT', `/api/families/${id}`, { key, body: { family: one, version: 1 } })).status, 403);
    assert.equal((await send(env, 'DELETE', `/api/families/${id}`, { key })).status, 403);
  }
  assert.equal((await send(env, 'GET', `/api/families/${id}`, { key: wrong })).status, 403);
});

test('the edit key itself is never stored', async () => {
  const env = makeEnv();
  const { key } = (await send(env, 'POST', '/api/families', { body: { family: demo } })).body;
  assert.ok(!JSON.stringify(env.db.prepare('SELECT * FROM families').all()).includes(key));
});

test('two people saving at once do not overwrite each other', async () => {
  const env = makeEnv();
  const { id, key } = (await send(env, 'POST', '/api/families', { body: { family: demo } })).body;
  assert.equal((await send(env, 'PUT', `/api/families/${id}`, { key, body: { family: demo, version: 1 } })).status, 200);
  assert.equal((await send(env, 'PUT', `/api/families/${id}`, { key, body: { family: one, version: 1 } })).status, 409);
});

test('counts families once, when they reach three people, and links from real families only', async () => {
  const env = makeEnv();
  const a = (await send(env, 'POST', '/api/families', { body: { family: one } })).body;
  assert.deepEqual(counts(env), {});
  await send(env, 'PUT', `/api/families/${a.id}`, { key: a.key, body: { family: demo, version: 1 } });
  await send(env, 'PUT', `/api/families/${a.id}`, { key: a.key, body: { family: demo, version: 2 } });
  assert.deepEqual(counts(env), { family_created: 1 });

  const b = (await send(env, 'POST', '/api/families', { body: { family: one, from: a.id } })).body;
  await send(env, 'PUT', `/api/families/${b.id}`, { key: b.key, body: { family: demo, version: 1 } });
  await send(env, 'POST', '/api/families', { body: { family: demo, from: 'B'.repeat(22) } });
  assert.deepEqual(counts(env), { family_created: 3, family_from_link: 1 });

  await send(env, 'DELETE', `/api/families/${b.id}`, { key: b.key });
  assert.deepEqual(counts(env), { family_created: 3, family_from_link: 1 }, 'deleting a family keeps the totals');
  assert.ok(!JSON.stringify(env.db.prepare('SELECT * FROM families').all()).includes(`"${b.id}"`));
});

test('bad requests are refused politely', async () => {
  const env = makeEnv();
  const post = (body, headers) => send(env, 'POST', '/api/families', { body, headers });
  assert.equal((await post('not json')).status, 400);
  assert.equal((await post('null')).status, 400);
  assert.equal((await post({ family: { people: [] } })).status, 400);
  assert.equal((await post(`"${'x'.repeat(70000)}"`)).status, 400);
  assert.equal((await post({ family: demo }, { 'content-type': 'text/plain' })).status, 400);
  assert.equal((await post({ family: demo }, { origin: 'https://elsewhere.test' })).status, 403);
  assert.equal((await send(env, 'GET', '/api/families')).status, 405);
  assert.equal((await send(env, 'GET', '/api/families/short')).status, 404);
});

test('limits and a broken database give a clear message', async () => {
  const env = makeEnv();
  const limited = { ...env, CREATE_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal((await send(limited, 'POST', '/api/families', { body: { family: demo } })).status, 429);
  const broken = { ...env, DB: { prepare() { throw new Error('limit reached'); } } };
  const result = await send(broken, 'GET', `/api/families/${'A'.repeat(22)}`);
  assert.equal(result.status, 503);
  assert.ok(!result.body.error.includes('limit reached'));
});

test('pages carry the name, and family pages stay out of search engines', async () => {
  const env = makeEnv();
  const get = async (path) => { const r = await worker.fetch(new Request(`https://site.test${path}`), env); return { html: await r.text(), headers: r.headers }; };
  const home = await get('/');
  assert.ok(home.html.includes(`<title>${config.name}</title>`) && !home.html.includes('{{'));
  assert.equal(home.headers.get('x-robots-tag'), null);
  for (const path of [`/f/${'A'.repeat(22)}`, `/edit/${'A'.repeat(22)}`, '/new']) {
    const page = await get(path);
    assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  }
});

test('the name is written in config.js only', async () => {
  const { execFileSync } = await import('node:child_process');
  const root = new URL('..', import.meta.url);
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'public', 'worker'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(files.filter((f) => read(f).includes(config.name)), ['public/config.js']);
});
