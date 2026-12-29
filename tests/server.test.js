import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';
import { config } from '../public/config.js';
import { newEditKey, newAddress, viewKeyFrom, editProofFrom, scramble, unscramble, withoutKeys } from '../public/lib/secret.js';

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
    DB: { prepare, batch: async (all) => { const done = []; for (const s of all) done.push(await s.run()); return done; } },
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

// What a browser would send.
const key = newEditKey();
const viewKey = await viewKeyFrom(key);
const proof = await editProofFrom(key);
const big = { data: await scramble(demo, viewKey), ready: true };
const small = { data: await scramble({ people: [demo.people[0]] }, viewKey), ready: false };
const create = async (env, body = big) => (await send(env, 'POST', '/api/families', { key: proof, body })).body;

test('create, view, change and delete a family', async () => {
  const env = makeEnv();
  const { id } = await create(env);
  assert.match(id, /^[\w-]{22}$/);
  const seen = await send(env, 'GET', `/api/families/${id}`);
  assert.deepEqual(await unscramble(seen.body.data, viewKey), demo);
  assert.equal(seen.headers.get('x-robots-tag'), 'noindex, nofollow');

  const saved = await send(env, 'PUT', `/api/families/${id}`, { key: proof, body: { ...small, version: 1 } });
  assert.equal(saved.body.version, 2);
  assert.equal(env.db.prepare('SELECT updated_on FROM families').get().updated_on, new Date().toISOString().slice(0, 10));
  assert.equal((await unscramble((await send(env, 'GET', `/api/families/${id}`)).body.data, viewKey)).people.length, 1);

  assert.equal((await send(env, 'DELETE', `/api/families/${id}`, { key: proof })).status, 200);
  assert.equal((await send(env, 'GET', `/api/families/${id}`)).status, 404);
  assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM families').get().n, 0);
});

test('nothing in the database is readable, and no key is stored', async () => {
  const env = makeEnv();
  await create(env);
  const all = JSON.stringify([env.db.prepare('SELECT * FROM families').all(), env.db.prepare('SELECT * FROM counts').all()]);
  for (const p of demo.people) assert.ok(!all.includes(p.name) && !all.includes(p.id), p.name);
  for (const secret of [key, viewKey, proof]) assert.ok(!all.includes(secret));
});

test('the server refuses a family that is not scrambled', async () => {
  const env = makeEnv();
  for (const data of [JSON.stringify(demo), demo, '1.short', `1.${'x'.repeat(50)} Ryan`, undefined]) {
    assert.equal((await send(env, 'POST', '/api/families', { key: proof, body: { data, family: demo } })).status, 400);
  }
});

test('the wrong key opens nothing, and changes are noticed', async () => {
  await assert.rejects(unscramble(big.data, await viewKeyFrom(newEditKey())), /link is not quite right/);
  const at = 40;
  const altered = big.data.slice(0, at) + (big.data[at] === 'A' ? 'B' : 'A') + big.data.slice(at + 1);
  await assert.rejects(unscramble(altered, viewKey), /link is not quite right/);
  assert.notEqual(await scramble(demo, viewKey), big.data, 'never scrambled the same way twice');
  assert.equal(new Set([key, viewKey, proof]).size, 3);
});

test('the view link cannot change anything', async () => {
  const env = makeEnv();
  const { id } = await create(env);
  for (const wrong of [undefined, 'A'.repeat(43), id, viewKey, await editProofFrom(viewKey)]) {
    assert.equal((await send(env, 'PUT', `/api/families/${id}`, { key: wrong, body: { ...small, version: 1 } })).status, 403);
    assert.equal((await send(env, 'DELETE', `/api/families/${id}`, { key: wrong })).status, 403);
  }
  assert.equal((await send(env, 'GET', `/api/families/${id}`, { key: 'A'.repeat(43) })).status, 403);
});

test('two people saving at once do not overwrite each other', async () => {
  const env = makeEnv();
  const { id } = await create(env);
  assert.equal((await send(env, 'PUT', `/api/families/${id}`, { key: proof, body: { ...big, version: 1 } })).status, 200);
  assert.equal((await send(env, 'PUT', `/api/families/${id}`, { key: proof, body: { ...small, version: 1 } })).status, 409);
});

test('counts families once, when they are big enough, and links from real families only', async () => {
  const env = makeEnv();
  const put = (id, version) => send(env, 'PUT', `/api/families/${id}`, { key: proof, body: { ...big, version } });
  const a = await create(env, small);
  assert.deepEqual(counts(env), { tree_started: 1 });
  await put(a.id, 1);
  await put(a.id, 2);
  assert.deepEqual(counts(env), { tree_started: 1, family_created: 1 });

  const b = await create(env, { ...small, from: a.id });
  await put(b.id, 1);
  await create(env, { ...big, from: 'B'.repeat(22) });
  assert.deepEqual(counts(env), { tree_started: 3, family_created: 3, family_from_link: 1 });
  await send(env, 'DELETE', `/api/families/${b.id}`, { key: proof });
  assert.deepEqual(counts(env), { tree_started: 3, family_created: 3, family_from_link: 1 }, 'deleting a family keeps the totals');
});

test('bad requests are refused politely', async () => {
  const env = makeEnv();
  const post = (body, headers, k = proof) => send(env, 'POST', '/api/families', { key: k, body, headers });
  assert.equal((await post('not json')).status, 400);
  assert.equal((await post('null')).status, 400);
  assert.equal((await post(`"${'x'.repeat(90000)}"`)).status, 400);
  assert.equal((await post(big, {}, 'short')).status, 400);
  assert.equal((await post(big, { 'content-type': 'text/plain' })).status, 400);
  assert.equal((await post(big, { origin: 'https://elsewhere.test' })).status, 403);
  assert.equal((await send(env, 'GET', '/api/families')).status, 405);
  assert.equal((await send(env, 'GET', '/api/families/short')).status, 404);
});

test('the largest allowed family fits', async () => {
  const people = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`.padEnd(7, 'x'), name: '\u{20000}'.repeat(40), sex: 'm', parents: ['p0xxxxx', 'p1xxxxx'], birthOrder: 10 }));
  const titles = Array.from({ length: 200 }, () => ({ language: 'zh', text: '伯'.repeat(10), roman: 'x'.repeat(20), from: 'p0xxxxx', to: 'p1xxxxx' }));
  const data = await scramble({ people, couples: [], older: [], titles }, viewKey);
  assert.ok(data.length < 80000, `${data.length}`);
  assert.equal((await send(makeEnv(), 'POST', '/api/families', { key: proof, body: { data, ready: true } })).status, 201);
});

test('limits and a broken database give a clear message', async () => {
  const env = makeEnv();
  const limited = { ...env, CREATE_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal((await send(limited, 'POST', '/api/families', { key: proof, body: big })).status, 429);
  const broken = { ...env, DB: { prepare() { throw new Error('limit reached'); } } };
  const result = await send(broken, 'GET', `/api/families/${'A'.repeat(22)}`);
  assert.equal(result.status, 503);
  assert.ok(!result.body.error.includes('limit reached'));
});

test('pages carry the name, and family pages stay out of search engines', async () => {
  const env = makeEnv();
  const get = async (path) => { const r = await worker.fetch(new Request(`https://site.test${path}`), env); return { html: await r.text(), headers: r.headers }; };
  const home = await get('/');
  assert.ok(home.html.includes(`<title>${config.frontTitle}</title>`) && !home.html.includes('{{'));
  assert.equal(home.headers.get('x-robots-tag'), null);
  assert.equal((await get('/privacy')).headers.get('x-robots-tag'), null);
  for (const path of [`/f/${'A'.repeat(22)}`, `/edit/${'A'.repeat(22)}`, '/new']) {
    const page = await get(path);
    assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
    assert.match(page.headers.get('cache-control'), /no-transform/);
  }
});

test('a message is emailed on, and nothing is stored', async () => {
  const sent = [];
  const env = { ...makeEnv(), CONTACT_TO: 'inbox@example.com', EMAIL: { send: async (m) => { sent.push(m); } } };
  const post = (body, e = env) => send(e, 'POST', '/api/contact', { body });
  assert.equal((await post({ message: ' Hello ', reply: 'a@example.com' })).status, 200);
  assert.equal(sent[0].to, 'inbox@example.com');
  assert.equal(sent[0].from.email, 'contact@site.test');
  assert.equal(sent[0].replyTo, 'a@example.com');
  assert.ok(sent[0].text.startsWith('Hello\n'));
  assert.equal((await post({ message: 'No reply needed' })).status, 200);
  assert.ok(!('replyTo' in sent[1]));
  for (const bad of [{}, { message: ' ' }, { message: 'x'.repeat(2001) }, { message: 'x', reply: 'nope' }, { message: 'x', reply: 'a@b.c\nBcc: d@e.f' }, 'null', '{']) assert.equal((await post(bad)).status, 400);
  assert.equal(sent.length, 2);
  // Off until it is set up, and the inbox is never given away.
  assert.equal((await post({ message: 'x' }, makeEnv())).status, 404);
  const broken = await post({ message: 'x' }, { ...env, EMAIL: { send: async () => { throw new Error('inbox@example.com refused'); } } });
  assert.equal(broken.status, 503);
  assert.ok(!broken.body.error.includes('inbox'));
  const html = async (e) => (await worker.fetch(new Request('https://site.test/privacy'), e)).text();
  assert.ok((await html(env)).includes('data-contact') && !(await html(env)).includes('inbox@'));
  assert.ok(!(await html(makeEnv())).includes('data-contact'));
});

test('a family link in a message loses its secret part', () => {
  assert.equal(withoutKeys('See https://x.fyi/f/abc_-1#KEY and /edit/zz#KEY2/share, #1'), 'See https://x.fyi/f/abc_-1 and /edit/zz #1');
});

test('the country picks the sample family, on the front and start pages only', async () => {
  const sample = async (path, country) => {
    const request = new Request(`https://site.test${path}`);
    if (country) Object.defineProperty(request, 'cf', { value: { country } });
    return (await (await worker.fetch(request, makeEnv())).text()).match(/data-sample="(\w+)"/)?.[1];
  };
  for (const [country, id] of [['SG', 'chinese'], ['CN', 'chinese'], ['IN', 'hindi'], ['KR', 'korean'], ['BD', 'bengali'], ['US', 'english'], [undefined, 'english']]) assert.equal(await sample('/', country), id);
  assert.equal(await sample('/new', 'IN'), 'hindi');
  assert.equal(await sample(`/f/${'A'.repeat(22)}`, 'IN'), undefined);
});

test('www and http go to the one secure address', async () => {
  const go = async (address, headers = {}) => { const r = await worker.fetch(new Request(address, { headers }), makeEnv()); return [r.status, r.headers.get('location')]; };
  assert.deepEqual(await go('https://www.site.test/f/abc?ref=x'), [301, 'https://site.test/f/abc?ref=x']);
  assert.deepEqual(await go('http://site.test/new', { 'cf-visitor': '{"scheme":"http"}' }), [301, 'https://site.test/new']);
  assert.deepEqual(await go('https://site.test/', { 'cf-visitor': '{"scheme":"https"}' }), [200, null]);
});

test('visits are counted on public pages only', async () => {
  const before = config.goatcounter;
  config.goatcounter = 'test';
  const rules = async (path) => (await worker.fetch(new Request(`https://site.test${path}`), makeEnv())).headers.get('content-security-policy');
  for (const path of ['/', '/new', '/privacy', '/contact']) assert.ok((await rules(path)).includes('https://test.goatcounter.com'));
  for (const path of [`/f/${'A'.repeat(22)}`, `/edit/${'A'.repeat(22)}`]) assert.ok(!(await rules(path)).includes('goatcounter'));
  config.goatcounter = before;
});

test('the name is written in config.js only', async () => {
  const { execFileSync } = await import('node:child_process');
  const root = new URL('..', import.meta.url);
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'public', 'worker'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(files.filter((f) => read(f).includes(config.name)), ['public/config.js']);
});

test('every page shares the same picture, so a preview never shows a family', async () => {
  for (const path of ['/', `/f/${'A'.repeat(22)}`]) {
    const html = await (await worker.fetch(new Request(`https://site.test${path}`), makeEnv())).text();
    assert.ok(html.includes('content="https://site.test/share.png"'));
    assert.ok(!html.includes('{{'));
  }
});

test('search engines are told about public pages and never about a family', async () => {
  const get = async (path) => { const r = await worker.fetch(new Request(`https://site.test${path}`), makeEnv()); return { text: await r.text(), type: r.headers.get('content-type'), robots: r.headers.get('x-robots-tag') }; };
  const robots = await get('/robots.txt');
  assert.match(robots.type, /^text\/plain/);
  assert.ok(robots.text.includes('Sitemap: https://site.test/sitemap.xml'));
  assert.ok(!/Disallow: \/($|f|edit)/m.test(robots.text));
  const map = await get('/sitemap.xml');
  assert.match(map.type, /^application\/xml/);
  const listed = [...map.text.matchAll(/<loc>https:\/\/site\.test([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(listed, ['/', '/privacy', '/contact']);
  for (const path of listed) assert.equal((await get(path)).robots, null);
  assert.ok((await get('/?ref=reddit')).text.includes('<link rel="canonical" href="https://site.test/">'));
  for (const path of [`/f/${'A'.repeat(22)}`, `/edit/${'A'.repeat(22)}`, '/new']) {
    const page = await get(path);
    assert.match(page.robots, /noindex/);
    assert.ok(!page.text.includes('canonical'));
  }
});

test('steps are counted by name only, and nothing else is accepted', async () => {
  const env = makeEnv();
  const step = (body, method = 'POST', e = env) => worker.fetch(new Request('https://site.test/api/step', { method, body: method === 'POST' ? body : undefined }), e);
  for (const name of ['start_page', 'steps_done', 'share_tapped', 'family_opened', 'family_opened']) assert.equal((await step(name)).status, 200);
  for (const wrong of ['', 'family_created', 'family_opened/abc', 'x'.repeat(9999), viewKey]) assert.equal((await step(wrong)).status, 400);
  assert.equal((await step('', 'GET')).status, 405);
  assert.equal((await step('start_page', 'POST', { ...env, STEP_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
  assert.deepEqual(counts(env), { start_page: 1, steps_done: 1, share_tapped: 1, family_opened: 2 });
  await create(env, small);
  assert.equal(counts(env).tree_started, 1);
  const query = read('docs/going-live.md').match(/SELECT day,[\s\S]*?;/)[0];
  assert.deepEqual({ ...env.db.prepare(query).get(), day: '' }, { day: '', opened_start: 1, started: 1, three_people: 0, finished_steps: 1, shared: 1, relatives_opened: 2, new_from_link: 0 });
});

test('turning off a link moves the family, and every old link stops', async () => {
  const env = makeEnv();
  const { id } = await create(env);
  const before = counts(env);
  const [newKey, to] = [newEditKey(), newAddress()];
  const newProof = await editProofFrom(newKey);
  const body = { data: await scramble(demo, await viewKeyFrom(newKey)), to, proof: newProof, version: 1 };
  const move = (more = {}, by = proof) => send(env, 'POST', `/api/families/${id}/move`, { key: by, body: { ...body, ...more } });
  assert.equal((await move({}, newProof)).status, 403);
  assert.equal((await move({}, null)).status, 403);
  for (const wrong of [{ to: 'x' }, { proof: 'x' }, { proof }, { data: 'Ryan' }]) assert.equal((await move(wrong)).status, 400);
  assert.equal((await move({ version: 7 })).status, 409);
  assert.equal((await send(env, 'GET', `/api/families/${id}`)).status, 200, 'still there after every refusal');
  assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM families').get().n, 1);

  assert.equal((await move()).status, 200);
  assert.equal((await send(env, 'GET', `/api/families/${id}`)).status, 404);
  assert.equal((await send(env, 'GET', `/api/families/${to}`, { key: proof })).status, 403);
  const seen = await send(env, 'GET', `/api/families/${to}`, { key: newProof });
  assert.deepEqual(await unscramble(seen.body.data, await viewKeyFrom(newKey)), demo);
  await assert.rejects(unscramble(seen.body.data, viewKey), 'the old key does not open it');
  assert.equal((await send(env, 'PUT', `/api/families/${to}`, { key: newProof, body: { ...body, ready: true, version: 1 } })).status, 200);
  assert.deepEqual(counts(env), before, 'the same family is not counted twice');
  assert.equal((await move()).status, 404);
});
