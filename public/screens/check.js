// The title check: a big made-up tree, and three answers for each relative. Kept apart from
// real families: nothing here can open or change one.
import { cultures, cultureOf } from '../config.js';
import { indexFamily, findRelation, describeInEnglish } from '../lib/kinship.js';
import { findTitle } from '../lib/titles.js';
import { bigFamily, titleKey } from '../lib/check.js';
import { cleanText } from '../lib/validate.js';
import { watchVoice } from '../lib/speech.js';
import { countVisit } from '../visits.js';
import { getJson, checksFor, sendCheck, myChecks, rememberChecks } from '../store.js';
import { Tree } from '../tree/stage.js';
import { phrase, tint, treeLabel } from './family.js';
import { brand } from './home.js';
import { dress, el, button, linkButton, iconButton, dropdown, field, textInput, segment, head, form, languageName } from '../ui.js';

const LANGUAGES = cultures.flatMap((c) => c.languages);

export async function checkPage(app) {
  countVisit();
  const files = new Map(await Promise.all(LANGUAGES.map(async (id) => [id, await getJson(`/data/titles/${id}.json`)])));
  const ctx = { family: bigFamily('m'), voices: new Map() };
  let language = null;
  let me = 'm';
  let answers = {}; // Title key to answer, on this device.
  let asked = {}; // Title key to how many people have answered it.
  let questions = [];
  let selected = null;
  let thanks = false;

  const canvas = el('div', { cls: 'canvas' });
  const zoom = el('div', { cls: 'zoom' }, iconButton('fit', 'See everyone', () => tree.frame(false, true)));
  const panel = el('aside', { cls: 'panel', 'aria-label': 'Details' });
  const tree = new Tree(canvas, { onpick: (id) => { selected = id === 'me' ? null : id; thanks = false; draw(); } });
  tree.onview = () => { zoom.hidden = tree.seesAll; };

  // Everyone with a title in this language. Several relatives can share one line of the file.
  function ask() {
    const index = indexFamily(ctx.family);
    questions = !language ? [] : ctx.family.people.filter((p) => p.id !== 'me').flatMap((person) => {
      const relation = findRelation(index, 'me', person.id);
      const { status, title } = findTitle(language, relation);
      return status === 'known' ? [{ id: person.id, relation, title, key: titleKey(title) }] : [];
    });
  }
  const left = () => questions.filter((q) => !answers[q.key]);
  // The ones with the fewest answers come first, so that every title gets some.
  const next = () => left().reduce((best, q) => (best && (asked[best.key] ?? 0) <= (asked[q.key] ?? 0) ? best : q), null)?.id ?? null;

  async function choose(id) {
    language = files.get(id);
    history.replaceState(null, '', `/check?language=${id}`);
    const culture = cultureOf([id]);
    answers = myChecks(id);
    ask();
    await dress(culture, [language]);
    if (!ctx.voices.has(id)) watchVoice(language.speech, (voice) => { ctx.voices.set(id, voice); });
    draw();
    ({ asked } = await checksFor(id));
  }

  async function answer(q, said, word = '') {
    await sendCheck(language.id, { title: q.key, answer: said, word });
    answers = { ...answers, [q.key]: said };
    rememberChecks(language.id, answers);
    selected = next();
    thanks = !selected;
    draw();
  }

  const count = () => {
    const all = new Set(questions.map((q) => q.key));
    return `${[...all].filter((k) => answers[k]).length} of ${all.size} answered`;
  };

  function startPanel() {
    const picker = dropdown('language', 'Language', LANGUAGES.map((id) => [id, languageName(files.get(id))]), language?.id, { empty: 'Choose one' });
    picker.addEventListener('change', (e) => { thanks = false; choose(e.target.value); });
    const some = questions.some((q) => answers[q.key]);
    return [
      head(thanks ? 'All done. Thank you!' : 'Do these sound right?', { sub: some ? count() : 'A made-up family. Would you call them the same?' }),
      thanks && el('p', {}, 'Know someone else who speaks it? Send them this page.'),
      picker,
      el('div', { cls: 'field' }, el('p', { cls: 'label' }, 'You are'), segment('You are', [['m', 'A man'], ['f', 'A woman']], me, (sex) => { me = sex; thanks = false; ctx.family = bigFamily(sex); ask(); draw(); })),
      language && next() && button(some ? 'Carry on' : 'Start', () => { selected = next(); draw(); }, 'main'),
    ];
  }

  function personPanel(person) {
    const q = questions.find((x) => x.id === person.id);
    const label = language && treeLabel({ family: ctx.family }, 'me', language)(person);
    const top = head(q ? describeInEnglish(q.relation) : person.name, { sub: q && count() });
    top.append(iconButton('close', 'Close', () => { selected = null; draw(); }));
    if (!language) return [top, el('p', {}, 'Choose a language first.')];
    if (!q) return [top, el('p', {}, 'We don’t have a title for this one yet.')];
    const { title } = q;
    const others = (title.alternatives ?? []).map((a) => [a.afterName ? `the name + ${a.text}` : a.text, a.roman && `(${a.roman})`].filter(Boolean).join(' '));
    const error = el('p', { cls: 'error', role: 'alert' });
    const send = (said) => async (e) => {
      const all = [...e.target.parentElement.parentElement.querySelectorAll('button')];
      for (const b of all) b.disabled = true;
      try { await answer(q, said); } catch (problem) { error.textContent = problem.message; for (const b of all) b.disabled = false; }
    };
    const word = textInput('instead', '', { maxlength: 60 });
    const instead = el('div', { hidden: true }, form(() => answer(q, 'other', cleanText(word.value, 'word')), 'Send', field('What would you say?', word, 'In any script. You can leave it empty.')));
    const buttons = el('div', { cls: 'stack' },
      el('div', { cls: 'pair' }, button('Sounds right', send('right'), 'main'), button('I say something else', () => { instead.hidden = false; buttons.hidden = true; word.focus({ preventScroll: true }); instead.scrollIntoView({ block: 'end' }); })),
      el('div', {}, button('Not sure', send('unsure'), 'plain')));
    const said = { right: 'You said this sounds right.', other: 'You said you use another word.', unsure: 'You said you are not sure.' }[answers[q.key]];
    const following = said && next();
    return [
      top,
      tint(el('section', { cls: 'card' }, phrase(ctx, language, { text: title.text, say: title.say, roman: title.roman, note: title.note }, true)), label.side),
      title.byName ? el('p', { cls: 'soft' }, 'We say to call them by name. This is the word for talking about them.') : title.useName && el('p', { cls: 'soft' }, title.instead ?? 'Most families just use the name. This is the word for them.'),
      others.length > 0 && el('p', { cls: 'soft' }, `We also list ${others.join(', ')}.`),
      said ? [el('p', { cls: 'good', role: 'status' }, `${said} Thank you.`), following && button('Next', () => { selected = following; draw(); }, 'main')] : [error, buttons, instead],
    ];
  }

  function draw() {
    const person = ctx.family.people.find((p) => p.id === selected);
    panel.replaceChildren(...(person ? personPanel(person) : startPanel()).flat(Infinity).filter(Boolean));
    panel.scrollTop = 0;
    const label = language && treeLabel({ family: ctx.family }, 'me', language);
    const done = new Set(questions.filter((q) => answers[q.key]).map((q) => q.id));
    tree.show({
      family: ctx.family, style: 'lantern', name: language ? `${language.name} titles` : 'Title check',
      view: { viewer: 'me', selected, label: (p) => { const l = label?.(p); return l && done.has(p.id) ? { ...l, roman: '✓' } : l; } },
    });
    if (person) panel.querySelector('h2').focus({ preventScroll: true });
  }

  const culture = cultures.find((c) => c.id === document.body.dataset.sample);
  const wanted = new URLSearchParams(location.search).get('language');
  document.body.classList.add('full');
  app.replaceChildren(el('header', { cls: 'nav' }, brand(), linkButton('Close', '/')), el('div', { cls: 'shell' }, el('div', { cls: 'stage' }, canvas, zoom), panel));
  const first = LANGUAGES.includes(wanted) ? wanted : culture?.languages[0];
  if (first) await choose(first);
  else { await dress(cultures[0], [files.get(LANGUAGES[0])]); draw(); }
}
