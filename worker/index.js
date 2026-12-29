// The server: gives out the page, and stores families in D1.
// Families arrive scrambled (public/lib/secret.js). Nothing here can read them.
import { config, cultures, sampleFor } from '../public/config.js';
import { ANSWERS, agreed, titleKey } from '../public/lib/check.js';
import { withoutKeys } from '../public/lib/secret.js';

const VIEW_ID = /^[A-Za-z0-9_-]{22}$/;
const EDIT_PROOF = /^[A-Za-z0-9_-]{43}$/;
const SCRAMBLED = /^1\.[A-Za-z0-9_-]{40,}$/;
const MAX_LENGTH = 80000;

const GONE = 'This family is not here. It may have been deleted, the link may have been turned off, or part of it may be missing.';

class BadRequest extends Error {}

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' },
});
const problem = (status, message) => json({ error: message }, status);

function randomText(bytes) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

// Only a fingerprint of the edit proof is stored, so a copy of the database cannot be used to change anything.
async function fingerprint(proof) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const proofFrom = (request) => request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';

async function readBody(request) {
  const wrong = 'This family could not be saved. Please reload the page and try again.';
  const large = 'This family is too large to save.';
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new BadRequest(wrong);
  if (Number(request.headers.get('content-length')) > MAX_LENGTH) throw new BadRequest(large);
  const text = await request.text();
  if (text.length > MAX_LENGTH) throw new BadRequest(large);
  let body;
  try { body = JSON.parse(text); } catch { throw new BadRequest(wrong); }
  // Refuses anything readable, so names can never be stored by mistake.
  if (typeof body?.data !== 'string' || !SCRAMBLED.test(body.data)) throw new BadRequest(wrong);
  return body;
}

const today = () => new Date().toISOString().slice(0, 10);

// Totals for the day. Nothing says who, or which family.
const addOne = (env, event) => env.DB.prepare('INSERT INTO counts (day, event, n) VALUES (?1, ?2, 1) ON CONFLICT (day, event) DO UPDATE SET n = n + 1').bind(today(), event);
const countStatements = (env, fromLink) => [addOne(env, 'family_created'), ...(fromLink ? [addOne(env, 'family_from_link')] : [])];

// Steps only the page can see. It sends the step's name and nothing else.
const STEPS = ['start_page', 'steps_done', 'share_tapped', 'family_opened'];
async function countStep(request, env) {
  if (request.method !== 'POST') return problem(405, 'Not allowed.');
  const step = await request.text();
  if (!STEPS.includes(step)) return problem(400, 'Not a step we count.');
  await addOne(env, step).run();
  return json({ counted: true });
}

// The title check. Only totals are kept: the title, the answer, and the word they typed.
// Nothing here changes what the site suggests.
const CHECKS_TABLE = "CREATE TABLE IF NOT EXISTS checks (language TEXT NOT NULL, title TEXT NOT NULL, answer TEXT NOT NULL, word TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (language, title, answer, word)) WITHOUT ROWID";
async function withChecks(env, work) {
  try { return await work(); } catch (error) {
    if (!/no such table/.test(error.message)) throw error;
    await env.DB.prepare(CHECKS_TABLE).run();
    return work();
  }
}
async function titleChecks(request, env, url, language) {
  if (!cultures.some((c) => c.languages.includes(language))) return problem(404, 'We do not have that language.');
  if (request.method === 'GET') {
    const { results } = await withChecks(env, () => env.DB.prepare("SELECT title, SUM(n) AS n, SUM(n * (answer = 'right')) AS right, SUM(n * (answer = 'other')) AS other FROM checks WHERE language = ?1 GROUP BY title").bind(language).all());
    const response = json({
      agreed: Object.fromEntries(results.filter(agreed).map((r) => [r.title, r.right])),
      asked: Object.fromEntries(results.map((r) => [r.title, r.n])),
    });
    // Every visit asks for this, so a browser keeps it for an hour.
    response.headers.set('cache-control', 'private, max-age=3600');
    return response;
  }
  if (request.method !== 'POST') return problem(405, 'Not allowed.');
  const wrong = new BadRequest('That could not be saved. Please reload the page and try again.');
  const text = await request.text();
  if (text.length > 2000) throw wrong;
  let body;
  try { body = JSON.parse(text); } catch { throw wrong; }
  if (!ANSWERS.includes(body?.answer)) throw wrong;
  // Only titles we really suggest can be answered.
  const file = await (await env.ASSETS.fetch(new Request(new URL(`/data/titles/${language}.json`, url)))).json();
  if (!file.titles.some((rule) => titleKey(rule) === body.title)) throw wrong;
  const word = body.answer === 'other' && typeof body.word === 'string' ? withoutKeys(body.word).trim().slice(0, 60) : '';
  await withChecks(env, () => env.DB.prepare('INSERT INTO checks (language, title, answer, word, n) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT (language, title, answer, word) DO UPDATE SET n = n + 1').bind(language, body.title, body.answer, word).run());
  return json({ saved: true });
}

async function createFamily(request, env) {
  const body = await readBody(request);
  const proof = proofFrom(request);
  if (!EDIT_PROOF.test(proof)) throw new BadRequest('This family could not be saved. Please reload the page and try again.');
  const from = VIEW_ID.test(body.from ?? '') && await env.DB.prepare('SELECT 1 FROM families WHERE view_id = ?1').bind(body.from).first();
  const id = randomText(16);
  const counted = body.ready === true;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO families (view_id, edit_hash, data, from_link, counted, updated_on) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(id, await fingerprint(proof), body.data, from ? 1 : 0, counted ? 1 : 0, today()),
    addOne(env, 'tree_started'),
    ...(counted ? countStatements(env, from) : []),
  ]);
  return json({ id, version: 1 }, 201);
}

async function oneFamily(request, env, id) {
  const row = await env.DB.prepare('SELECT edit_hash, data, version, from_link, counted FROM families WHERE view_id = ?1').bind(id).first();
  if (!row) return problem(404, GONE);
  const proof = proofFrom(request);
  const canEdit = EDIT_PROOF.test(proof) && await fingerprint(proof) === row.edit_hash;

  if (request.method === 'GET') {
    if (proof && !canEdit) return problem(403, 'This edit link is not right. Please check that you copied all of it.');
    return json({ data: row.data, version: row.version });
  }
  if (!canEdit) return problem(403, 'You need the private edit link to change this family.');
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM families WHERE view_id = ?1').bind(id).run();
    return json({ deleted: true });
  }
  if (request.method === 'PUT') {
    const body = await readBody(request);
    // Saves only if nobody else saved since this page loaded the family.
    const saved = await env.DB.prepare('UPDATE families SET data = ?1, version = version + 1, updated_on = ?4 WHERE view_id = ?2 AND version = ?3')
      .bind(body.data, id, Number(body.version) || 0, today()).run();
    if (!saved.meta.changes) return problem(409, 'Someone else changed this family just now. We have loaded their changes. Please make yours again.');
    if (!row.counted && body.ready === true) {
      const first = await env.DB.prepare('UPDATE families SET counted = 1 WHERE view_id = ?1 AND counted = 0').bind(id).run();
      if (first.meta.changes) await env.DB.batch(countStatements(env, row.from_link));
    }
    return json({ version: row.version + 1 });
  }
  return problem(405, 'Not allowed.');
}

// Turns off every link to a family, by moving it to a new address with new keys. Both steps
// happen together or not at all. The page picks the address, so that it can find the family
// again if the connection drops before our answer arrives.
async function moveFamily(request, env, id) {
  if (request.method !== 'POST') return problem(405, 'Not allowed.');
  const row = await env.DB.prepare('SELECT edit_hash FROM families WHERE view_id = ?1').bind(id).first();
  if (!row) return problem(404, GONE);
  const proof = proofFrom(request);
  if (!EDIT_PROOF.test(proof) || await fingerprint(proof) !== row.edit_hash) return problem(403, 'You need the private edit link to change this family.');
  const body = await readBody(request);
  if (!VIEW_ID.test(body.to ?? '') || !EDIT_PROOF.test(body.proof ?? '') || body.proof === proof) throw new BadRequest('The link could not be changed. Please reload the page and try again.');
  const version = Number(body.version) || 0;
  // Nothing is counted, because it is the same family.
  const [made] = await env.DB.batch([
    env.DB.prepare('INSERT INTO families (view_id, edit_hash, data, from_link, counted, updated_on) SELECT ?1, ?2, ?3, from_link, counted, ?4 FROM families WHERE view_id = ?5 AND version = ?6')
      .bind(body.to, await fingerprint(body.proof), body.data, today(), id, version),
    env.DB.prepare('DELETE FROM families WHERE view_id = ?1 AND version = ?2').bind(id, version),
  ]);
  if (!made.meta.changes) return problem(409, 'Someone else changed this family just now. Please reload the page and try again.');
  return json({ id: body.to, version: 1 });
}

// Passes a message on by email. Nothing is stored. The address it goes to is a secret
// in Cloudflare (CONTACT_TO), never in this code.
const canContact = (env) => Boolean(env.EMAIL && env.CONTACT_TO);
async function contact(request, env, url) {
  if (request.method !== 'POST') return problem(405, 'Not allowed.');
  if (!canContact(env)) return problem(404, 'Messages are not switched on yet.');
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new BadRequest('Please reload the page and try again.');
  const text = await request.text();
  if (text.length > 10000) throw new BadRequest('Your message is too long. Please make it shorter.');
  let body;
  try { body = JSON.parse(text); } catch { throw new BadRequest('Please reload the page and try again.'); }
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  const reply = typeof body?.reply === 'string' ? body.reply.trim() : '';
  if (!message) throw new BadRequest('Please type a message.');
  if (message.length > 2000) throw new BadRequest('Your message is too long. Please make it shorter.');
  if (reply && (reply.length > 120 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(reply))) throw new BadRequest('Please check your email address, or leave it empty.');
  try {
    await env.EMAIL.send({
      to: env.CONTACT_TO,
      from: { email: `contact@${url.hostname}`, name: config.name },
      ...(reply && { replyTo: reply }),
      subject: `Message from the ${config.name} site`,
      text: `${message}\n\n--\n${reply ? `Reply to: ${reply}` : 'No email address was given.'}`,
    });
  } catch (error) {
    console.error('Message not sent:', error.code ?? error.name);
    return problem(503, 'We could not send your message just now. Please try again later.');
  }
  return json({ sent: true });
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
    if (url.pathname === '/api/step') {
      if (env.STEP_LIMIT && !(await env.STEP_LIMIT.limit({ key: visitor })).success) return problem(429, 'Too many tries.');
      return await countStep(request, env);
    }
    const checking = url.pathname.match(/^\/api\/check\/([a-z]{2,3})$/)?.[1];
    if (checking) {
      if (request.method !== 'GET' && env.CHECK_LIMIT && !(await env.CHECK_LIMIT.limit({ key: visitor })).success) return problem(429, 'That was quick! Please wait a minute and carry on.');
      return await titleChecks(request, env, url, checking);
    }
    if (url.pathname === '/api/contact') {
      if (env.CREATE_LIMIT && !(await env.CREATE_LIMIT.limit({ key: `contact ${visitor}` })).success) return problem(429, 'Too many tries. Please wait a minute and try again.');
      return await contact(request, env, url);
    }
    const moving = url.pathname.match(/^\/api\/families\/([^/]+)\/move$/)?.[1];
    if (moving && VIEW_ID.test(moving)) return await moveFamily(request, env, moving);
    const id = url.pathname.match(/^\/api\/families\/([^/]+)$/)?.[1];
    if (id && VIEW_ID.test(id)) return await oneFamily(request, env, id);
    return problem(404, GONE);
  } catch (error) {
    if (error instanceof BadRequest) return problem(400, error.message);
    console.error(error.message);
    return problem(503, 'We could not reach the families just now. Please try again in a few minutes.');
  }
}

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The pages search engines may list. Everything else is marked noindex.
const LISTED = ['/', '/privacy', '/contact'];

// Family pages are not blocked in robots.txt: a search engine has to open a page to see its noindex.
// They are never named in either file.
const forSearch = {
  '/robots.txt': (origin) => ['text/plain', `User-agent: *\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`],
  '/sitemap.xml': (origin) => ['application/xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${LISTED.map((path) => `<url><loc>${origin}${path}</loc></url>`).join('\n')}\n</urlset>\n`],
};

// One page for every address. Previews in WhatsApp show the site's name, never the family's.
async function page(request, env, url) {
  const template = await env.ASSETS.fetch(new Request(new URL('/', url), { method: 'GET' }));
  const isPrivate = !LISTED.includes(url.pathname);
  // Visits are counted on public pages only. A family's page cannot reach GoatCounter at all.
  const counter = config.goatcounter && ['/', '/new', '/privacy', '/contact', '/check'].includes(url.pathname) ? ` https://${config.goatcounter}.goatcounter.com` : '';
  const html = (await template.text())
    .replaceAll('{{title}}', escape(url.pathname === '/' ? config.frontTitle : config.title))
    .replaceAll('{{origin}}', escape(url.origin))
    .replaceAll('{{description}}', escape(url.pathname.startsWith('/f/') ? config.familyDescription : url.pathname === '/check' ? config.checkDescription : config.description))
    // One address per page, so links ending in ?ref= are not listed separately.
    .replace('</head>', isPrivate ? '</head>' : `<link rel="canonical" href="${escape(url.origin + url.pathname)}">\n</head>`)
    .replace('data-server="no"', `data-server="yes"${canContact(env) ? ' data-contact="yes"' : ''}${['/', '/new', '/check'].includes(url.pathname) ? ` data-sample="${sampleFor(request.cf?.country).id}"` : ''}`);
  return new Response(request.method === 'HEAD' ? null : html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // no-transform stops Cloudflare adding its own analytics script to the page.
      'cache-control': 'no-cache, no-transform',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'content-security-policy': `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:${counter}; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      ...(isPrivate && { 'x-robots-tag': 'noindex, nofollow' }),
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // One address only: phones remember trees per address, and scrambling needs https.
    // Browsers carry the secret part after # across by themselves.
    const insecure = request.headers.get('cf-visitor')?.includes('"http"');
    if (insecure || url.hostname.startsWith('www.')) {
      url.protocol = 'https:';
      url.hostname = url.hostname.replace(/^www\./, '');
      return new Response(null, { status: 301, headers: { location: url.href } });
    }
    if (url.pathname.startsWith('/api/')) return api(request, env, url);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Not allowed', { status: 405 });
    if (Object.hasOwn(forSearch, url.pathname)) {
      const [type, text] = forSearch[url.pathname](url.origin);
      return new Response(request.method === 'HEAD' ? null : text, { headers: { 'content-type': `${type}; charset=utf-8`, 'x-content-type-options': 'nosniff' } });
    }
    return page(request, env, url);
  },
};
