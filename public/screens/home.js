// The front page, and starting a family.
import { config } from '../config.js';
import { startFamily } from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { createFamily, getStart, setStart, myFamilies, rememberFamily } from '../store.js';
import { nameGrid } from './family.js';
import { el, bar, linkButton, button, panel, field, textInput, choices, form, cups } from '../ui.js';

const promises = () => el('ul', { cls: 'promises' }, [
  'Free, with no download and no sign-up',
  'Nicknames are fine. We never ask for birthdays, phone numbers or addresses',
  'Names are scrambled before we save them. Only people with your link can read them',
  'No ads or trackers. Delete everything whenever you like',
].map((text) => el('li', {}, text)));

export function homeScreen(ctx) {
  const mine = ctx.server ? myFamilies() : [];
  const start = () => { setStart(null); location.assign('/new'); };
  return [
    el('header', { cls: 'hero' }, el('div', { cls: 'wrap' },
      el('h1', { tabindex: '-1' }, config.name),
      el('p', { cls: 'lead' }, 'Auntie, 姑姑 or 阿姨? See what to call everyone in the family, and share it with them.'),
      ctx.server && button('Make one for your family', start, 'bright'),
      cups())),
    el('main', { cls: 'wrap' },
      mine.length > 0 && panel('Your families on this phone', el('div', { cls: 'answers' }, mine.map((f) => linkButton(f.name ? `Edit ${f.name}’s family` : 'Edit your family', `/edit/${f.id}#${f.key}`)))),
      el('section', { cls: 'group' },
        el('h2', {}, 'Try it: who are you?'),
        el('p', { cls: 'under' }, 'This is a made-up family. Tap any name to see everyone through their eyes.')),
      nameGrid(ctx),
      ctx.server && panel('Made for real families', promises(), button('Make one for your family', start, 'solid')),
      ctx.server && el('p', { cls: 'status' }, el('a', { cls: 'foot', href: '/privacy' }, 'Your privacy'))),
  ];
}

export function newScreen() {
  const start = getStart() ?? {};
  const name = textInput('name', start.name ?? '', { autocapitalize: 'words' });
  return [
    bar(el('h1', { tabindex: '-1' }, 'Start your family'), linkButton('Cancel', '/')),
    el('main', { cls: 'wrap' },
      el('section', { cls: 'panel' }, form(async (f) => {
        const value = cleanText(name.value);
        const sex = new FormData(f).get('sex');
        if (!value) throw new Error('Please type your name.');
        if (!sex) throw new Error('Please choose male or female. Titles depend on it.');
        const family = startFamily(value, sex);
        const { id, key } = await createFamily(family, start.from);
        setStart(null);
        rememberFamily({ id, key, name: value });
        location.replace(`/edit/${id}#${key}/person/${family.people[0].id}`);
      }, 'Start adding family',
      el('p', {}, 'Begin with yourself. Next you’ll add your parents, brothers, sisters and so on.'),
      field('Your name or nickname', name, 'Use the name the family knows.'),
      choices('sex', 'You are', [['m', 'Male'], ['f', 'Female']], start.sex))),
      panel('Before you start', promises(), el('a', { cls: 'foot', href: '/privacy' }, 'Your privacy'))),
  ];
}
