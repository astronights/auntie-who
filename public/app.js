// Decides which screen to show.
//   /              front page with the made-up family
//   /new           start a family
//   /f/<id>        a family, for relatives
//   /edit/<id>#<key>   a family, for the person with the private edit link.
//                  The key comes after # because browsers never send that part to a server.
import { config } from './config.js';
import { answerFact } from './lib/kinship.js';
import { setAgeOrder, setSex, visible } from './lib/edit.js';
import { cleanFamily } from './lib/validate.js';
import { watchVoice } from './lib/speech.js';
import { loadFamily, saveFamily, deleteFamily, myFamilies, rememberFamily, forgetFamily } from './store.js';
import { whoScreen, familyScreen, relativeScreen } from './screens/family.js';
import { homeScreen, newScreen } from './screens/home.js';
import { peopleScreen, personScreen, addScreen, titlesScreen, shareScreen } from './screens/edit.js';
import { ROLES } from './lib/edit.js';
import { el, linkButton } from './ui.js';

const app = document.getElementById('app');
const [, area, id] = location.pathname.split('/');
const scrollPositions = new Map();
let currentRoute;
let saved; // The family as the server has it.
let version;
let answers = []; // What a relative has filled in on this page only.
let message = '';

const ctx = {
  id: area === 'f' || area === 'edit' ? id : null,
  key: area === 'edit' ? location.hash.slice(1).split('/')[0] : null,
  canEdit: area === 'edit',
  server: document.body.dataset.server === 'yes',
  languages: [],
  voices: new Map(),
  family: null,
  link: (route) => `#${area === 'edit' ? `${ctx.key}/` : ''}${route}`,
  render,
  notice: () => message && el('p', { cls: 'note good', role: 'status' }, message),
  get viewUrl() { return `${location.origin}/f/${id}`; },
  get editUrl() { return `${location.origin}/edit/${id}#${ctx.key}`; },
  get linkSaved() { return myFamilies().find((f) => f.id === id)?.saved; },

  // Saves to the server first, and only then shows the change.
  async save(next, done, route) {
    try {
      ({ family: saved, version } = await saveFamily(id, ctx.key, cleanFamily(next), version));
    } catch (error) {
      if (error.status === 409) {
        ({ family: saved, version } = await loadFamily(id, ctx.key));
        ctx.family = saved;
      }
      message = error.message;
      if (error.status === 409 || !app.querySelector('form')) { render(); scrollTo(0, 0); }
      throw error;
    }
    ctx.family = saved;
    message = done;
    if (route !== undefined && ctx.link(route) !== location.hash) { keepMessage = true; location.replace(ctx.link(route)); } else { render(); scrollTo(0, 0); }
  },
  async remove() {
    try { await deleteFamily(id, ctx.key); } catch (error) { ctx.onDeleteError(error.message); return; }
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
let keepMessage = false;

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
    return el('p', { cls: 'note' }, said,
      ctx.id && 'Only you see this. Tell whoever made this page, so everyone gets it. ',
      el('button', { cls: 'undo', type: 'button', onclick: () => { answers = answers.filter((a) => a !== answer); applyAnswers(); } }, 'Undo'));
  };
}

function chooseScreen(route) {
  if (area === 'new') return newScreen(ctx);
  const person = (x) => visible(ctx.family).find((p) => p.id === x);
  if (ctx.canEdit) {
    const [word, personId, role] = route.split('/');
    if (word === 'titles') return titlesScreen(ctx);
    if (word === 'share') return shareScreen(ctx);
    if (word === 'person' && person(personId)) return personScreen(ctx, person(personId));
    if (word === 'add' && person(personId) && ROLES[role]) return addScreen(ctx, person(personId), role);
  }
  const [viewer, relative] = route.split('--').map(person);
  if (viewer && relative && viewer !== relative) return relativeScreen(ctx, viewer, relative);
  if (viewer) return familyScreen(ctx, viewer);
  if (ctx.canEdit) return peopleScreen(ctx);
  return ctx.id ? whoScreen(ctx) : homeScreen(ctx);
}

function render() {
  let route = location.hash.slice(1);
  if (ctx.canEdit) route = route.split('/').slice(1).join('/');
  const moved = route !== currentRoute;
  if (moved && !keepMessage) message = '';
  keepMessage = false;
  app.replaceChildren(...chooseScreen(route).filter(Boolean));
  document.title = config.name;
  if (moved) {
    // Going back to a list returns to the same place in it.
    const comingBack = currentRoute && (currentRoute.startsWith(`${route}--`) || (route === '' && currentRoute.startsWith('person/')));
    if (currentRoute !== undefined) app.querySelector('h1').focus({ preventScroll: true });
    scrollTo(0, comingBack && !message ? scrollPositions.get(route) ?? 0 : 0);
    currentRoute = route;
  }
}

async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Sorry, this page could not be loaded. Please check your connection and try again.');
  return response.json();
}

async function start() {
  document.title = config.name;
  const family = ctx.id ? loadFamily(ctx.id, ctx.key) : getJson('/data/demo-family.json').then((f) => ({ family: { titles: [], ...f } }));
  [{ family: saved, version }, ...ctx.languages] = await Promise.all([family, ...config.languages.map((x) => getJson(`/data/titles/${x}.json`))]);
  ctx.family = saved;
  if (ctx.canEdit) rememberFamily({ id, key: ctx.key, name: visible(saved)[0]?.name });
  history.scrollRestoration = 'manual';
  addEventListener('scroll', () => { if (currentRoute !== undefined) scrollPositions.set(currentRoute, scrollY); }, { passive: true });
  addEventListener('hashchange', () => {
    // A different edit link pasted into the same tab.
    if (ctx.canEdit && location.hash.slice(1).split('/')[0] !== ctx.key) location.reload();
    else render();
  });
  render();
  for (const language of ctx.languages) {
    watchVoice(language.speech, (voice) => {
      ctx.voices.set(language.id, voice);
      // Do not redraw while someone is filling in a form.
      if (!app.querySelector('details[open]') && !app.querySelector('form input:focus')) if (currentRoute.includes('--')) render();
    });
  }
}

if (area === 'edit' && !ctx.key) {
  app.replaceChildren(el('div', { cls: 'loading' }, el('p', {}, 'This edit link is incomplete. Please check that you copied all of it.'), linkButton('Go to the front page', '/')));
} else {
  start().catch((error) => {
    console.error(error);
    if (error.status === 404) forgetFamily(id);
    app.replaceChildren(el('div', { cls: 'loading' }, el('p', { role: 'alert' }, error.message), linkButton('Go to the front page', '/', 'solid')));
  });
}
