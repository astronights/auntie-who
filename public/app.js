// Decides what to show.
//   /              front page with the made-up family
//   /new           start a tree
//   /privacy       privacy notice
//   /f/<id>#<view key>     a family, for relatives
//   /edit/<id>#<edit key>  a family, for the person with the private edit link
// Keys come after # because browsers never send that part to a server.
import { config } from './config.js';
import { answerFact } from './lib/kinship.js';
import { setAgeOrder, setSex, visible, ROLES } from './lib/edit.js';
import { VIEW_KEY, EDIT_KEY, viewKeyFrom } from './lib/secret.js';
import { watchVoice } from './lib/speech.js';
import { loadFamily, saveFamily, deleteFamily, myFamilies, rememberFamily, forgetFamily } from './store.js';
import { STYLES } from './tree/draw.js';
import { Tree } from './tree/stage.js';
import { whoPanel, viewerPanel, relativePanel, listView, treeLabel } from './screens/family.js';
import { buildPanel, personPanel, addPanel, sharePanel } from './screens/edit.js';
import { posterScreen } from './screens/poster.js';
import { homePage, newPage, brand } from './screens/home.js';
import { privacyScreen } from './screens/privacy.js';
import { el, linkButton, iconButton, icon } from './ui.js';

const app = document.getElementById('app');
const [, area, id] = location.pathname.split('/');
let currentRoute;
let saved; // The family as the server has it.
let version;
let queue = Promise.resolve();
let answers = []; // What a relative has filled in on this page only.
let message = '';
let keepMessage = false;
const poster = {};

const ctx = {
  id: area === 'f' || area === 'edit' ? id : null,
  // The edit key on an edit page, the view key on a family's page.
  key: area === 'f' || area === 'edit' ? location.hash.slice(1).split('/')[0] : null,
  viewKey: null,
  canEdit: area === 'edit',
  demo: !area,
  server: document.body.dataset.server === 'yes',
  languages: [],
  voices: new Map(),
  family: null,
  style: 'clean',
  mode: 'tree', // or 'list'
  treeLanguage: null,
  link: (route) => `#${ctx.key ? `${ctx.key}/` : ''}${route}`,
  render,
  notice: () => message && el('p', { cls: 'good', role: 'status' }, message),
  get viewUrl() { return `${location.origin}/f/${id}#${ctx.viewKey}`; },
  get editUrl() { return `${location.origin}/edit/${id}#${ctx.key}`; },
  get linkSaved() { return myFamilies().find((f) => f.id === id)?.saved; },

  // Saves to the server first, and only then shows the change.
  // One at a time, so quick taps cannot trip over each other.
  async save(next, done, route) {
    const turn = queue.then(() => saveFamily(id, ctx.key, next, version));
    queue = turn.catch(() => {});
    try {
      ({ family: saved, version } = await turn);
    } catch (error) {
      if (error.status === 409) {
        ({ family: saved, version } = await loadFamily(id, { editKey: ctx.key }));
        ctx.family = saved;
      }
      message = error.message;
      if (error.status === 409 || !app.querySelector('.panel form')) render();
      throw error;
    }
    ctx.family = { ...saved, style: ctx.style };
    message = done;
    if (route !== undefined && ctx.link(route) !== location.hash) { keepMessage = true; location.replace(ctx.link(route)); } else render();
  },
  async remove(onerror) {
    try { await deleteFamily(id, ctx.key); } catch (error) { onerror(error.message); return; }
    forgetFamily(id);
    location.replace('/');
  },
  // The organiser's answer is saved for everyone. A relative's stays on this page.
  answer(fact, value) {
    if (ctx.canEdit) {
      const next = fact.type === 'sex' ? setSex(ctx.family, fact.person, value) : setAgeOrder(ctx.family, value === fact.a ? [fact.a, fact.b] : [fact.b, fact.a]);
      ctx.save(next, 'Thank you. Saved.').catch(() => {});
      return;
    }
    answers.push({ fact, value });
    applyAnswers();
  },
};

function applyAnswers() {
  ctx.family = answers.reduce((family, a) => answerFact(family, a.fact, a.value), saved);
  render();
}

// Let a relative undo a mistaken tap.
if (!ctx.canEdit) {
  ctx.settled = (viewer, person) => {
    const about = [viewer.id, person.id];
    const answer = answers.findLast(({ fact }) => (fact.type === 'older' ? about.includes(fact.a) && about.includes(fact.b) : about.includes(fact.person)));
    if (!answer) return null;
    const name = (x) => saved.people.find((p) => p.id === x).name;
    const said = answer.fact.type === 'older' ? `You said ${name(answer.value)} is older. ` : `You said ${name(answer.fact.person)} is ${answer.value === 'm' ? 'male' : 'female'}. `;
    return el('p', { cls: 'tip' }, said,
      ctx.id && 'Only you see this. Tell whoever made this page, so everyone gets it. ',
      el('button', { cls: 'undo', type: 'button', onclick: () => { answers = answers.filter((a) => a !== answer); applyAnswers(); } }, 'Undo'));
  };
}

// ---------- The tree and its panel ----------
let tree;
let parts;

const segment = (label, options, chosen, onpick) => el('div', { cls: 'segment', role: 'group', 'aria-label': label },
  options.map(([value, name, picture]) => el('button', { type: 'button', 'aria-label': name, 'aria-pressed': String(value === chosen), onclick: () => onpick(value) }, picture && icon(picture), picture ? el('span', {}, name) : name)));

function buildShell() {
  const stage = el('div', { cls: 'stage' });
  const canvas = el('div', { cls: 'canvas' });
  const list = el('div', { cls: 'list' });
  const sheet = el('div', { cls: 'sheet-holder' });
  const tools = el('div', { cls: 'tools' });
  const corner = el('div', { cls: 'corner' });
  const zoom = el('div', { cls: 'zoom' }, iconButton('plus', 'Closer', () => tree.zoomBy(1.35)), iconButton('minus', 'Further', () => tree.zoomBy(1 / 1.35)), iconButton('fit', 'See everyone', () => tree.frame(false, true)));
  const panel = el('aside', { cls: 'panel', 'aria-label': 'Details' });
  stage.append(canvas, list, sheet, tools, corner, zoom);
  tree = new Tree(canvas, { embedded: ctx.demo, onpick });
  // On a phone the front page's panel lies over the tree instead of below it.
  tree.covered = () => (getComputedStyle(panel).position === 'absolute' ? panel.offsetHeight - 10 : 0);
  parts = { stage, canvas, list, sheet, tools, corner, zoom, panel, shell: el('div', { cls: `shell${ctx.demo ? ' embedded' : ''}` }, stage, panel), tabs: el('nav', { cls: 'tabs', 'aria-label': 'Edit your tree' }), title: el('span', { cls: 'family-name' }) };
}

function onpick(personId) {
  const { viewer, page } = readRoute();
  const to = page === 'build' ? `person/${personId}` : !viewer || viewer.id === personId ? personId : `${viewer.id}--${personId}`;
  location.hash = ctx.link(to);
}

function readRoute() {
  let route = location.hash.slice(1);
  if (ctx.key) route = route.split('/').slice(1).join('/');
  const person = (x) => visible(ctx.family).find((p) => p.id === x);
  const [word, personId, role] = route.split('/');
  if (word === 'poster') return { route, page: 'poster' };
  if (ctx.canEdit) {
    if (word === 'share') return { route, page: 'share' };
    if (word === 'titles') return { route, page: 'titles' };
    if (word === 'person' && person(personId)) return { route, page: 'build', person: person(personId) };
    if (word === 'add' && person(personId) && ROLES[role]) return { route, page: 'build', person: person(personId), role };
  }
  const [a, b] = route.split('--').map(person);
  if (a) return { route, page: 'titles', viewer: a, relative: b === a ? undefined : b };
  if (ctx.canEdit) return { route, page: 'build' };
  if (ctx.demo && word !== 'who') return { route, page: 'titles', viewer: person('ryan') };
  return { route, page: 'titles' };
}

function panelFor({ page, viewer, relative, person, role }) {
  if (page === 'share') return sharePanel(ctx);
  if (page === 'build') return role ? addPanel(ctx, person, role) : person ? personPanel(ctx, person) : buildPanel(ctx);
  if (viewer && relative) return relativePanel(ctx, viewer, relative);
  return viewer ? viewerPanel(ctx, viewer) : whoPanel(ctx);
}

// The tree and the buttons over it.
function drawTree() {
  const { page, viewer, relative, person } = readRoute();
  const listing = !parts.list.hidden;
  const language = ctx.languages.find((l) => l.id === ctx.treeLanguage) ?? ctx.languages[0];
  if (!parts.canvas.hidden) tree.show({ family: ctx.family, style: ctx.style, view: { viewer: viewer?.id, selected: relative?.id ?? person?.id, label: viewer && treeLabel(ctx, viewer.id, language) } });
  parts.tools.hidden = page === 'poster' || listing;
  parts.tools.replaceChildren(segment('Look', Object.entries(STYLES).map(([k, s]) => [k, s.name]), ctx.style, chooseStyle));
  parts.corner.hidden = page === 'poster';
  parts.corner.replaceChildren(
    ...(page === 'titles' && !ctx.demo ? [segment('Tree or list', [['tree', 'Tree', 'tree'], ['list', 'List', 'list']], ctx.mode, (v) => { ctx.mode = v; render(); })] : []),
    ...(viewer && !listing && ctx.languages.length > 1 ? [segment('Language on the tree', ctx.languages.map((l) => [l.id, l.name]), language.id, (v) => { ctx.treeLanguage = v; drawTree(); })] : []));
}

function render() {
  const now = readRoute();
  const { route, page, viewer } = now;
  const moved = route !== currentRoute;
  if (moved && !keepMessage) message = '';
  keepMessage = false;
  if (page !== 'poster') { poster.viewer = viewer?.id ?? poster.viewer; poster.back = page === 'titles' ? route : ''; }

  const printing = page === 'poster' && posterScreen(ctx, poster);
  const listing = !printing && ctx.mode === 'list' && page === 'titles';
  parts.canvas.hidden = Boolean(printing || listing);
  parts.zoom.hidden = parts.canvas.hidden;
  parts.list.hidden = !listing;
  parts.sheet.hidden = !printing;
  parts.sheet.replaceChildren(...(printing ? [printing.stage] : []));
  if (listing) parts.list.replaceChildren(...listView(ctx, viewer));

  // Redraw the panel, but not under someone's fingers.
  const contents = (printing ? printing.panel : panelFor(now)).flat(Infinity).filter(Boolean);
  const scroll = parts.panel.scrollTop;
  parts.panel.replaceChildren(...contents);
  parts.panel.scrollTop = moved || message ? 0 : scroll;
  parts.shell.classList.toggle('open', Boolean(now.relative) || route === 'who');
  parts.shell.classList.toggle('listing', Boolean(listing && viewer && !now.relative));
  drawTree();
  if (moved && currentRoute !== undefined && !ctx.demo) parts.panel.querySelector('h2')?.focus({ preventScroll: true });
  parts.tabs.replaceChildren(...[['', 'Build', 'people', 'build'], ['titles', 'Titles', 'words', 'titles'], ['share', 'Share', 'share', 'share'], ['poster', 'Poster', 'poster', 'poster']]
    .map(([to, label, picture, name]) => el('a', { href: ctx.link(to), 'aria-current': name === page ? 'page' : null }, icon(picture), label)));
  parts.title.textContent = ctx.family.title;
  currentRoute = route;
}

// Changing the look leaves the panel alone, so a half-filled form is not lost.
let styleTimer;
function chooseStyle(style) {
  ctx.style = style;
  drawTree();
  if (!ctx.canEdit) return;
  // The organiser's choice is what the family sees first. It goes along with any other
  // change made meanwhile, or is saved on its own shortly after.
  ctx.family = { ...ctx.family, style };
  clearTimeout(styleTimer);
  styleTimer = setTimeout(() => {
    queue = queue.then(async () => {
      if (saved.style === ctx.style) return;
      ({ family: saved, version } = await saveFamily(id, ctx.key, { ...saved, style: ctx.style }, version));
    }).catch(() => {});
  }, 700);
}

// ---------- Start ----------
async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Sorry, this page could not be loaded. Please check your connection and try again.');
  return response.json();
}

async function start() {
  document.title = config.name;
  if (area === 'privacy') { app.replaceChildren(...privacyScreen()); return; }
  const family = ctx.id ? loadFamily(ctx.id, ctx.canEdit ? { editKey: ctx.key } : { viewKey: ctx.key }) : getJson('/data/demo-family.json').then((f) => ({ family: { titles: [], title: '', ...f } }));
  let languages;
  [{ family: saved, version }, ...languages] = await Promise.all([family, ...config.languages.map((x) => getJson(`/data/titles/${x}.json`))]);
  // A family sees the languages it was made with.
  ctx.languages = languages.filter((l) => (saved.languages ?? config.languages).includes(l.id));
  ctx.family = saved;
  ctx.style = STYLES[saved.style] ? saved.style : 'clean';
  // Names are measured to fit, so wait for the lettering, but not for long.
  await Promise.race([Promise.all(['700 15px Figtree', '27px "Title Kai"'].map((f) => document.fonts.load(f, 'A姑'))), new Promise((done) => { setTimeout(done, 1500); })]).catch(() => {});
  if (area === 'new') { app.replaceChildren(...newPage(ctx)); return; }

  ctx.viewKey = ctx.canEdit ? await viewKeyFrom(ctx.key) : ctx.key;
  if (ctx.canEdit) rememberFamily({ id, key: ctx.key, name: visible(saved)[0]?.name });
  buildShell();
  if (ctx.demo) {
    app.replaceChildren(...homePage(ctx, parts.shell).filter(Boolean));
  } else {
    document.body.classList.add('full');
    app.replaceChildren(el('header', { cls: `nav${ctx.canEdit ? ' editing' : ''}` }, brand(), parts.title, ctx.canEdit ? parts.tabs : linkButton('Poster', ctx.link('poster'))), parts.shell);
  }
  addEventListener('hashchange', () => {
    // A different link pasted into the same tab.
    if (ctx.id && location.hash.slice(1).split('/')[0] !== ctx.key) location.reload();
    else render();
  });
  render();
  for (const language of ctx.languages) {
    watchVoice(language.speech, (voice) => {
      ctx.voices.set(language.id, voice);
      // Do not redraw while someone is filling in a form.
      if (readRoute().relative && !app.querySelector('details[open]')) render();
    });
  }
}

const stop = (text) => app.replaceChildren(el('div', { cls: 'loading' }, el('p', { role: 'alert' }, text), linkButton('Go to the front page', '/', 'main')));
if (ctx.id && !(ctx.canEdit ? EDIT_KEY : VIEW_KEY).test(ctx.key)) {
  stop('This link is incomplete. Please ask for it again, or check that you copied all of it.');
} else {
  start().catch((error) => {
    console.error(error);
    if (error.status === 404) forgetFamily(id);
    stop(error.message);
  });
}
