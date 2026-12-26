// The server: gives out the page, and stores families in D1.
import { config } from '../public/config.js';
import { cleanFamily, FamilyError, LIMITS } from '../public/lib/validate.js';

const VIEW_ID = /^[A-Za-z0-9_-]{22}$/;
const EDIT_KEY = /^[A-Za-z0-9_-]{32}$/;
// A family counts once it has this many named people, so that a first tap or a robot does not.
const COUNT_FROM = 3;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' },
});
const problem = (status, message) => json({ error: message }, status);

function randomText(bytes) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

// Only a fingerprint of the edit key is stored, so the database alone cannot open an edit link.
async function fingerprint(key) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readBody(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new FamilyError('Something in this family is not in the right form.');
  if (Number(request.headers.get('content-length')) > LIMITS.bytes) throw new FamilyError('This family is too large to save.');
  const text = await request.text();
  if (text.length > LIMITS.bytes) throw new FamilyError('This family is too large to save.');
  try { return JSON.parse(text) ?? {}; } catch { throw new FamilyError('Something in this family is not in the right form.'); }
}

const isBigEnough = (family) => family.people.filter((p) => !p.hidden).length >= COUNT_FROM;
function countStatements(env, fromLink) {
  const day = new Date().toISOString().slice(0, 10);
  const add = (event) => env.DB.prepare('INSERT INTO counts (day, event, n) VALUES (?1, ?2, 1) ON CONFLICT (day, event) DO UPDATE SET n = n + 1').bind(day, event);
  return [add('family_created'), ...(fromLink ? [add('family_from_link')] : [])];
}

async function createFamily(request, env) {
  const body = await readBody(request);
  const family = cleanFamily(body.family);
  const from = VIEW_ID.test(body.from ?? '') && await env.DB.prepare('SELECT 1 FROM families WHERE view_id = ?1').bind(body.from).first();
  const id = randomText(16);
  const key = randomText(24);
  const counted = isBigEnough(family);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO families (view_id, edit_hash, data, from_link, counted) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(id, await fingerprint(key), JSON.stringify(family), from ? 1 : 0, counted ? 1 : 0),
    ...(counted ? countStatements(env, from) : []),
  ]);
  return json({ id, key, version: 1 }, 201);
}

async function oneFamily(request, env, id) {
  const row = await env.DB.prepare('SELECT edit_hash, data, version, from_link, counted FROM families WHERE view_id = ?1').bind(id).first();
  if (!row) return problem(404, 'This family is not here. It may have been deleted, or the link may be incomplete.');
  const key = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const canEdit = EDIT_KEY.test(key) && await fingerprint(key) === row.edit_hash;

  if (request.method === 'GET') {
    if (key && !canEdit) return problem(403, 'This edit link is not right. Please check that you copied all of it.');
    return json({ family: JSON.parse(row.data), version: row.version });
  }
  if (!canEdit) return problem(403, 'You need the private edit link to change this family.');
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM families WHERE view_id = ?1').bind(id).run();
    return json({ deleted: true });
  }
  if (request.method === 'PUT') {
    const body = await readBody(request);
    const family = cleanFamily(body.family);
    // Saves only if nobody else saved since this page loaded the family.
    const saved = await env.DB.prepare('UPDATE families SET data = ?1, version = version + 1 WHERE view_id = ?2 AND version = ?3')
      .bind(JSON.stringify(family), id, Number(body.version) || 0).run();
    if (!saved.meta.changes) return problem(409, 'Someone else changed this family just now. We have loaded their changes. Please make yours again.');
    if (!row.counted && isBigEnough(family)) {
      const first = await env.DB.prepare('UPDATE families SET counted = 1 WHERE view_id = ?1 AND counted = 0').bind(id).run();
      if (first.meta.changes) await env.DB.batch(countStatements(env, row.from_link));
    }
    return json({ family, version: row.version + 1 });
  }
  return problem(405, 'Not allowed.');
}

async function api(request, env, url) {
  const visitor = request.headers.get('cf-connecting-ip') ?? 'local';
  if (env.API_LIMIT && !(await env.API_LIMIT.limit({ key: visitor })).success) return problem(429, 'Too many tries. Please wait a minute and try again.');
  // Other websites have no reason to change anything here.
  const origin = request.headers.get('origin');
  if (request.method !== 'GET' && origin && origin !== url.origin) return problem(403, 'Not allowed.');
  try {
    if (url.pathname === '/api/families') {
      if (request.method !== 'POST') return problem(405, 'Not allowed.');
      if (env.CREATE_LIMIT && !(await env.CREATE_LIMIT.limit({ key: visitor })).success) return problem(429, 'Too many tries. Please wait a minute and try again.');
      return await createFamily(request, env);
    }
    const id = url.pathname.match(/^\/api\/families\/([^/]+)$/)?.[1];
    if (id && VIEW_ID.test(id)) return await oneFamily(request, env, id);
    return problem(404, 'This family is not here. It may have been deleted, or the link may be incomplete.');
  } catch (error) {
    if (error instanceof FamilyError) return problem(400, error.message);
    console.error(error.message);
    return problem(503, 'We could not reach the families just now. Please try again in a few minutes.');
  }
}

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// One page for every address. Previews in WhatsApp show the site's name, never the family's.
async function page(request, env, url) {
  const template = await env.ASSETS.fetch(new Request(new URL('/', url), { method: 'GET' }));
  const isFamily = url.pathname !== '/';
  const html = (await template.text())
    .replaceAll('{{name}}', escape(config.name))
    .replaceAll('{{description}}', escape(url.pathname.startsWith('/f/') ? config.familyDescription : config.description))
    .replace('data-server="no"', 'data-server="yes"');
  return new Response(request.method === 'HEAD' ? null : html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-cache',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      ...(isFamily && { 'x-robots-tag': 'noindex, nofollow' }),
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return api(request, env, url);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Not allowed', { status: 405 });
    return page(request, env, url);
  },
};
