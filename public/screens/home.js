// The front page, and starting a tree.
import { config } from '../config.js';
import { startFamily, visible } from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { createFamily, getStart, setStart, myFamilies, rememberFamily } from '../store.js';
import { el, linkButton, field, textInput, choices, form } from '../ui.js';

export const brand = () => el('a', { cls: 'brand', href: '/' }, el('img', { src: '/icon.svg', alt: '', width: 36, height: 36 }), el('span', {}, config.name));

// One headline, one tree, one button. `stage` is the live tree, already built.
export function homePage(ctx, stage) {
  const mine = ctx.server ? myFamilies() : [];
  return [
    el('header', { cls: 'nav red' }, brand(), ctx.server && linkButton('Make your tree', '/new', 'gold')),
    el('main', { cls: 'home' },
      el('section', { cls: 'hero' },
        el('h1', {}, 'Know what to call everyone in the family'),
        el('p', {}, 'Try it. Tap anyone on the tree.'),
        mine.length > 0 && el('div', { cls: 'mine' }, mine.map((f) => linkButton(f.name ? `Open ${f.name}’s tree` : 'Open your tree', `/edit/${f.id}#${f.key}`)))),
      stage),
    el('footer', { cls: 'foot' }, el('span', {}, 'No sign-up, no ads. Names are scrambled, so only people with your link can read them.'), ctx.server && el('a', { href: '/privacy' }, 'Your privacy')),
  ];
}

export function newPage(ctx) {
  const start = getStart() ?? {};
  const name = textInput('name', start.name ?? '', { autocapitalize: 'words' });
  return [
    el('header', { cls: 'nav' }, brand(), linkButton('Cancel', '/')),
    el('main', { cls: 'new' }, el('h1', { tabindex: '-1' }, 'Start with you'), form(async (f) => {
      const value = cleanText(name.value);
      const sex = new FormData(f).get('sex');
      if (!value) throw new Error('Please type your name.');
      if (!sex) throw new Error('Please choose male or female. Titles depend on it.');
      const family = startFamily(value, sex, { style: 'garden' });
      const { id, key } = await createFamily(family, start.from);
      setStart(null);
      rememberFamily({ id, key, name: value });
      location.replace(`/edit/${id}#${key}/person/${visible(family)[0].id}`);
    }, 'Start',
    field('Your name or nickname', name),
    choices('sex', 'You are', [['m', 'Male'], ['f', 'Female']], start.sex))),
    el('footer', { cls: 'foot' }, el('span', {}, 'Names are scrambled before we save them.'), el('a', { href: '/privacy' }, 'Your privacy')),
  ];
}
