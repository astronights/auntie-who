// Decides what to show.
//   /              front page with the made-up family
//   /new           start a tree
//   /privacy       privacy notice
//   /check         people who speak a language say whether its titles sound right
//   /f/<id>#<view key>     a family, for relatives
//   /edit/<id>#<edit key>  a family, for the person with the private edit link
// Keys come after # because browsers never send that part to a server.
import { config, cultures, cultureOf, sampleById } from './config.js';
import { answerFact } from './lib/kinship.js';
import { setAgeOrder, setSex, visible, familyName, fullName, firstSteps } from './lib/edit.js';
import { cleanText } from './lib/validate.js';
import { VIEW_KEY, EDIT_KEY, viewKeyFrom } from './lib/secret.js';
import { watchVoice } from './lib/speech.js';
import { checksFor, countStep, getJson, loadFamily, saveFamily, deleteFamily, moveFamily, myFamilies, rememberFamily, forgetFamily, getStart, setStart } from './store.js';
import { STYLES, useColour } from './tree/draw.js';
import { Tree } from './tree/stage.js';
import { whoPanel, viewerPanel, relativePanel, listView, treeLabel } from './screens/family.js';
import { buildPanel, designPanel, personPanel, addPanel, stepPanel, endPanel, sharePanel } from './screens/edit.js';
import { posterScreen } from './screens/poster.js';
import { homePage, newPage, brand } from './screens/home.js';
import { privacyScreen } from './screens/privacy.js';
import { contactScreen } from './screens/contact.js';
import { checkPage } from './screens/check.js';
import { countVisit } from './visits.js';
import { dress, el, linkButton, iconButton, icon } from './ui.js';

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

// A link made for one person: #key/for/their id. It opens as them and stays theirs.
const madeFor = () => (area === 'f' && location.hash.slice(1).match(/^[^/]*\/for\/([^/]+)/)?.[1]) || null;

const ctx = {
  id: area === 'f' || area === 'edit' ? id : null,
  // The edit key on an edit page, the view key on a family's page.
  key: area === 'f' || area === 'edit' ? location.hash.slice(1).split('/')[0] : null,
  viewKey: null,
  only: madeFor(),
  canEdit: area === 'edit',
  demo: !area,
  server: document.body.dataset.server === 'yes',
  languages: [],
  voices: new Map(),
  family: null,
  style: 'clean',
  mode: 'tree', // or 'list'
  speakerId: null, // While editing: whose titles the tree shows. The first person unless changed.
  get speaker() { const people = visible(ctx.family); return people.find((p) => p.id === ctx.speakerId) ?? people[0]; },
  setSpeaker(personId) { ctx.speakerId = personId; location.hash = ctx.link(''); },
  languageId: null,
  get language() { return ctx.languages.find((l) => l.id === ctx.languageId) ?? ctx.languages[0]; },
  setLanguage(languageId) { ctx.languageId = languageId; render(); },
  setStyle: chooseStyle,
  get colour() { return ctx.family.colour ?? ctx.culture.theme.night; },
  get culture() { return cultureOf(ctx.languages.map((l) => l.id)); },
  link: (route) => `#${ctx.key ? `${ctx.key}/` : ''}${ctx.only ? `for/${ctx.only}/` : ''}${route}`,
  render,
  notice: () => message && el('p', { cls: 'good', role: 'status' }, message),
  get viewUrl() { return `${location.origin}/f/${id}#${ctx.viewKey}`; },
  get editUrl() { return `${location.origin}/edit/${id}#${ctx.key}`; },
  get linkSaved() { return myFamilies().find((f) => f.id === id)?.saved; },

  // Saves to the server first, and only then shows the change.
  // One at a time, so quick taps cannot trip over each other.
  // `next` is the whole family, or a function that changes the latest one. A half-filled form
  // may hold a family from before the name or look changed, so those two come from here.
  async save(next, done, route) {
    const turn = queue.then(() => saveFamily(id, ctx.key, typeof next === 'function' ? next({ ...saved, style: ctx.style }) : { ...next, title: saved.title, style: ctx.style }, version));
    queue = turn.catch(() => {});
    try {
      ({ family: saved, version } = await turn);
    } catch (error) {
      if (error.status === 409) {
        ({ family: saved, version } = await loadFamily(id, { editKey: ctx.key }));
        await useLanguages(saved.languages);
        ctx.family = saved;
      }
      message = error.message;
      if (error.status === 409 || !app.querySelector('.panel form')) render();
      throw error;
    }
    await useLanguages(saved.languages);
    ctx.family = { ...saved, style: ctx.style };
    message = done;
    if (route !== undefined && ctx.link(route) !== location.hash) { keepMessage = true; location.replace(ctx.link(route)); } else render();
  },
  // Every link sent so far stops working, and the page opens again at the new one.
  async turnOffLink() {
    clearTimeout(styleTimer);
    const turn = queue.then(() => moveFamily(id, ctx.key, { ...saved, style: ctx.style }, version));
    queue = turn.then(() => {}, () => {});
    const fresh = await turn;
    location.replace(`/edit/${fresh.id}#${fresh.key}/share/moved`);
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
    const name = (x) => fullName(saved, x);
    const said = answer.fact.type === 'older' ? `You said ${name(answer.value)} is older. ` : `You said ${name(answer.fact.person)} is ${answer.value === 'm' ? 'male' : 'female'}. `;
    return el('p', { cls: 'tip' }, said,
      ctx.id && 'Only you see this. Tell whoever made this page, so everyone gets it. ',
      el('button', { cls: 'undo', type: 'button', onclick: () => { answers = answers.filter((a) => a !== answer); applyAnswers(); } }, 'Undo'));
  };
}

// ---------- The tree and its panel ----------
let tree;
let parts;

function buildShell() {
  const stage = el('div', { cls: 'stage' });
  const canvas = el('div', { cls: 'canvas' });
  const list = el('div', { cls: 'list' });
  const sheet = el('div', { cls: 'sheet-holder' });
  const corner = el('div', { cls: 'corner' });
  const zoom = el('div', { cls: 'zoom' }, iconButton('fit', 'See everyone', () => tree.frame(false, true)));
  zoom.hidden = true;
  const panel = el('aside', { cls: 'panel', 'aria-label': 'Details' });
  stage.append(canvas, list, sheet, corner, zoom);
  tree = new Tree(canvas, { embedded: ctx.demo, onpick, onsign: ctx.canEdit && editTitle });
  // Offered only when it would do something.
  tree.onview = () => { zoom.hidden = canvas.hidden || tree.seesAll; };
  // On a phone the front page's panel lies over the tree instead of below it.
  tree.covered = () => (getComputedStyle(panel).position === 'absolute' ? panel.offsetHeight - 10 : 0);
  parts = { canvas, list, sheet, corner, zoom, panel, shell: el('div', { cls: `shell${ctx.demo ? ' embedded' : ''}` }, stage, panel), menu: el('nav', { cls: 'tabs' }), title: ctx.canEdit ? el('button', { cls: 'family-name', type: 'button', onclick: editTitle }, el('span'), icon('pencil')) : el('span', { cls: 'family-name' }, el('span')) };
}

function onpick(personId) {
  const { viewer } = readRoute();
  const to = ctx.canEdit ? `person/${personId}` : !viewer || viewer.id === personId ? personId : `${viewer.id}--${personId}`;
  location.hash = ctx.link(to);
}

function readRoute() {
  let route = location.hash.slice(1);
  if (ctx.key) route = route.split('/').slice(ctx.only ? 3 : 1).join('/');
  const person = (x) => visible(ctx.family).find((p) => p.id === x);
  const [word, personId, role] = route.split('/');
  if (word === 'poster') return { route, page: 'poster' };
  if (ctx.canEdit) {
    if (word === 'share') return { route, page: 'share', moved: personId === 'moved' };
    if (word === 'design') return { route, page: word };
    const step = word === 'start' && firstSteps(ctx.family).find((s) => s.id === personId && s.person);
    // Too few people to share yet, so those carry on to the usual page.
    if (word === 'start' && ['done', 'share'].includes(personId) && visible(ctx.family).length > 2) return { route, page: 'build', ending: personId };
    if (step) return { route, page: 'build', person: step.person, step };
    if (word === 'person' && person(personId)) return { route, page: 'build', person: person(personId) };
    if (word === 'add' && person(personId) && ['parent', 'sibling', 'spouse', 'child'].includes(role)) return { route, page: 'build', person: person(personId), role };
    return { route, page: 'build' };
  }
  const [picked, b] = route.split('--').map(person);
  const a = ctx.only ? person(ctx.only) : picked;
  if (a) return { route, page: 'titles', viewer: a, relative: b === a ? undefined : b };
  if (ctx.demo && word !== 'who') return { route, page: 'titles', viewer: person(ctx.culture.sample.speaker) };
  return { route, page: 'titles' };
}

function panelFor({ page, viewer, relative, person, role, step, ending, moved }) {
  if (page === 'share') return sharePanel(ctx, moved);
  if (page === 'design') return designPanel(ctx);
  if (step) return stepPanel(ctx, step);
  if (ending) { countStep('steps_done'); return endPanel(ctx, ending); }
  if (page === 'build') return role ? addPanel(ctx, person, role) : person ? personPanel(ctx, person) : buildPanel(ctx);
  if (viewer && relative) return relativePanel(ctx, viewer, relative);
  return viewer ? viewerPanel(ctx, viewer) : whoPanel(ctx);
}

// The tree and the buttons over it.
function drawTree() {
  const { page, viewer, relative, person, step } = readRoute();
  const speaker = ctx.canEdit ? ctx.speaker : viewer;
  if (!parts.canvas.hidden) tree.show({ family: ctx.family, style: ctx.style, name: familyName(ctx.family), view: { viewer: speaker?.id, selected: relative?.id ?? person?.id, label: speaker && treeLabel(ctx, speaker.id, ctx.language) } });
  parts.corner.hidden = page === 'poster' || !(ctx.demo || speaker);
  const listing = ctx.mode === 'list';
  const looks = Object.keys(STYLES);
  parts.corner.replaceChildren(...[ctx.demo
    // The sample shows off one look at a time.
    ? el('button', { cls: 'button float', type: 'button', onclick: () => chooseStyle(looks[(looks.indexOf(ctx.style) + 1) % looks.length]) }, icon('look'), 'Another look')
    // Relatives can swap the tree for a list in large words. Whoever builds it needs the tree.
    : !ctx.canEdit && el('button', { cls: 'button float', type: 'button', onclick: () => { ctx.mode = listing ? 'tree' : 'list'; render(); } }, icon(listing ? 'tree' : 'list'), listing ? 'Tree' : 'List'),
  // The first steps are busy enough without it.
  ctx.canEdit && !step && page !== 'design' && el('a', { cls: 'button float', href: ctx.link('design') }, icon('look'), 'Design')].filter(Boolean));
  if (page === 'design') tree.frame(true, true);
}

function render() {
  const now = readRoute();
  useColour(ctx.colour);
  const { route, page, viewer } = now;
  const moved = route !== currentRoute;
  if (moved && !keepMessage) message = '';
  keepMessage = false;
  if (page !== 'poster') { poster.viewer = ctx.canEdit ? ctx.speaker.id : viewer?.id ?? poster.viewer; poster.back = page === 'titles' ? route : ''; }

  const printing = page === 'poster' && posterScreen(ctx, poster);
  const listing = !printing && ctx.mode === 'list' && !ctx.canEdit && Boolean(viewer);
  parts.canvas.hidden = Boolean(printing || listing);
  parts.zoom.hidden = parts.canvas.hidden || tree.seesAll !== false;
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
  // After the first steps, show the whole family.
  if (currentRoute?.startsWith('start/') && (!route || now.ending)) tree.frame(false, true);
  if (moved && currentRoute !== undefined && !ctx.demo) parts.panel.querySelector('h2')?.focus({ preventScroll: true });
  const items = ctx.canEdit ? [['share', 'Share', 'share']] : [['poster', 'Poster', 'poster']];
  parts.menu.replaceChildren(...items.map(([to, label, picture]) => el('a', { href: ctx.link(to), 'aria-current': to === page ? 'page' : null }, icon(picture), label)));
  parts.title.firstChild.textContent = familyName(ctx.family);
  if (ctx.canEdit) parts.title.setAttribute('aria-label', `${familyName(ctx.family)}. Change the name`);
  currentRoute = route;
}

// The family's name is changed where it is shown. The panel is left alone, so a
// half-filled form is not lost.
function editTitle() {
  if (!parts.title.isConnected) return;
  const unnamed = familyName({ ...ctx.family, title: '' });
  // Looks like the title it stands in for, and is as wide as the words in it.
  const input = el('input', { type: 'text', maxlength: 40, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', 'aria-label': 'Family name', value: ctx.family.title, placeholder: unnamed });
  const mirror = el('span', { 'aria-hidden': 'true' });
  const box = el('span', { cls: 'family-name editing' }, el('span', { cls: 'typing' }, mirror, input));
  const typed = () => { mirror.textContent = input.value || unnamed; input.setCustomValidity(''); };
  let closed = false;
  const close = () => { closed = true; box.replaceWith(parts.title); };
  const save = async () => {
    if (closed) return;
    let title;
    try { title = cleanText(input.value, 'family name'); } catch (error) { input.setCustomValidity(error.message); input.reportValidity(); return; }
    close();
    if (title === ctx.family.title) { showName(); return; }
    const show = (name) => { ctx.family = { ...ctx.family, title: name }; if (app.querySelector('.panel form')) showName(); else render(); };
    show(title);
    const turn = queue.then(async () => { ({ family: saved, version } = await saveFamily(id, ctx.key, { ...saved, style: ctx.style, title }, version)); });
    queue = turn.catch(() => {});
    try { await turn; } catch (error) { message = error.message; show(saved.title); }
  };
  input.addEventListener('input', () => { typed(); tree.rename(input.value.trim() || unnamed); });
  input.addEventListener('blur', save);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); save().then(() => parts.title.focus()); }
    if (e.key === 'Escape') { close(); showName(); parts.title.focus(); }
  });
  typed();
  parts.title.replaceWith(box);
  input.focus();
  input.select();
}
function showName() {
  parts.title.firstChild.textContent = familyName(ctx.family);
  if (!parts.canvas.hidden) tree.rename(familyName(ctx.family));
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
// Title files, voices, lettering and colours for one culture.
const files = new Map();
// A real family sees every language of its culture, so one added later reaches older trees too.
async function useLanguages(ids) {
  const { languages } = cultureOf(ids);
  const wanted = ctx.id ? languages : languages.filter((x) => ids.includes(x));
  if (wanted.join() === ctx.languages.map((l) => l.id).join()) return;
  for (const x of wanted) if (!files.has(x)) files.set(x, await getJson(`/data/titles/${x}.json`));
  ctx.languages = wanted.map((x) => files.get(x));
  if (!ctx.others) for (const language of ctx.languages) checksFor(language.id).then(({ agreed }) => { language.agreed = agreed; });
  await dress(ctx.culture, ctx.languages);
  for (const language of [...ctx.languages, ...(ctx.others ?? [])]) {
    if (ctx.voices.has(language.id)) continue;
    ctx.voices.set(language.id, null);
    watchVoice(language.speech, (voice) => {
      ctx.voices.set(language.id, voice);
      // Do not redraw while someone is filling in a form.
      if (parts?.canvas.isConnected && readRoute().relative && !app.querySelector('details[open]')) render();
    });
  }
}

async function start() {
  document.title = location.pathname === '/' ? config.frontTitle : config.title;
  if (!ctx.id) countVisit();
  if (area === 'contact' && document.body.dataset.contact) { app.replaceChildren(...contactScreen()); return; }
  if (area === 'privacy') { app.replaceChildren(...privacyScreen()); return; }
  if (area === 'check' && ctx.server) { await checkPage(app); return; }
  if (area === 'new') { countStep('start_page'); app.replaceChildren(...newPage()); return; }
  if (area && !ctx.id) { stop('There is nothing at this address. Please check the link.'); return; }
  if (ctx.id) ({ family: saved, version } = await loadFamily(ctx.id, ctx.canEdit ? { editKey: ctx.key } : { viewKey: ctx.key }));
  else {
    // The server picks the sample by country. A link can ask for one, as in /?sample=hindi.
    const asked = new URLSearchParams(location.search).get('sample');
    if (asked) setStart({ ...getStart(), culture: asked });
    const { sample, languages, compare, familyName: title } = sampleById(asked ?? document.body.dataset.sample);
    // The front page keeps to one language for each culture. Real families can switch.
    if (compare) ctx.others = await Promise.all(cultures.map((c) => c.languages[0]).map((x) => getJson(`/data/titles/${x}.json`)));
    saved = { titles: [], title, style: 'lantern', languages: languages.slice(0, 1), ...await getJson(sample.path) };
  }
  if (ctx.only && !visible(saved).some((p) => p.id === ctx.only)) { stop('This link no longer works. Please ask whoever sent it for a new one.'); return; }
  await useLanguages(saved.languages);
  ctx.family = saved;
  ctx.style = STYLES[saved.style] ? saved.style : 'clean';

  ctx.viewKey = ctx.canEdit ? await viewKeyFrom(ctx.key) : ctx.key;
  if (ctx.canEdit) rememberFamily({ id, key: ctx.key, name: visible(saved)[0]?.name });
  buildShell();
  if (ctx.demo) {
    app.replaceChildren(...homePage(ctx, parts.shell).filter(Boolean));
  } else {
    document.body.classList.add('full');
    app.replaceChildren(el('header', { cls: 'nav' }, brand(), parts.title, parts.menu), parts.shell);
  }
  addEventListener('hashchange', () => {
    // A different link pasted into the same tab.
    if (ctx.id && (location.hash.slice(1).split('/')[0] !== ctx.key || madeFor() !== ctx.only)) location.reload();
    else render();
  });
  render();
  // Looking at your own tree on the phone that made it is not a relative opening it.
  if (area === 'f' && !myFamilies().some((f) => f.id === id)) countStep('family_opened');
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
