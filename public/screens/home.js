// The front page, and starting a tree.
import { config } from '../config.js';
import { startFamily, visible } from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { createFamily, getStart, setStart, myFamilies, rememberFamily } from '../store.js';
import { layoutFamily } from '../tree/layout.js';
import { stillTree, svg, STYLES } from '../tree/draw.js';
import { treeLabel } from './family.js';
import { el, linkButton, button, field, textInput, choices, form } from '../ui.js';

export const brand = () => el('a', { cls: 'brand', href: '/' }, el('img', { src: '/icon.svg', alt: '', width: 36, height: 36 }), el('span', {}, config.name));
const begin = (style) => { setStart({ ...(getStart()?.from && location.pathname === '/new' ? getStart() : {}), style }); location.assign('/new'); };

export function preview(ctx, style) {
  const layout = layoutFamily(ctx.family);
  const { root, box } = stillTree(ctx.family, layout, style, { viewer: 'ryan', label: treeLabel(ctx, 'ryan', ctx.languages[0]) });
  const picture = svg('svg', { viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`, 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid meet' });
  picture.append(root);
  return el('span', { cls: 'preview', 'data-look': style }, picture);
}

const promises = () => el('ul', { cls: 'promises' }, [
  ['No sign-up', 'No download, no account, no birthdays or phone numbers. Nicknames are fine.'],
  ['Scrambled names', 'We cannot read your family. Only people with your link can.'],
  ['No ads, no trackers', 'Delete the whole tree whenever you like.'],
].map(([title, text]) => el('li', {}, el('b', {}, title), el('span', {}, text))));

// `stage` is the live tree, already built.
export function homePage(ctx, stage) {
  const mine = ctx.server ? myFamilies() : [];
  return [
    el('header', { cls: 'nav red' }, brand(), ctx.server && button('Make your tree', () => begin(), 'gold')),
    el('main', { cls: 'home' },
      el('section', { cls: 'hero' },
        el('h1', {}, 'Know what to call everyone in the family'),
        el('p', {}, 'Tap anyone on the tree to see what to say.'),
        mine.length > 0 && el('div', { cls: 'mine' }, mine.map((f) => linkButton(f.name ? `Open ${f.name}’s tree` : 'Open your tree', `/edit/${f.id}#${f.key}`)))),
      stage,
      el('p', { cls: 'under' }, 'This is a made-up family.'),
      el('section', { cls: 'looks' }, el('h2', {}, 'Pick a look'), el('div', { cls: 'grid' }, Object.entries(STYLES).map(([id, s]) => {
        const inside = [preview(ctx, id), el('b', {}, s.name), el('span', { cls: 'soft' }, s.about)];
        return ctx.server ? el('button', { cls: 'look', type: 'button', onclick: () => begin(id) }, inside) : el('div', { cls: 'look' }, inside);
      }))),
      el('section', { cls: 'steps' }, el('h2', {}, 'Three steps, one link'), el('ol', {}, [
        ['Grow the tree', 'Start with yourself, then tap anyone to add mum, dad, cousins and in-laws.'],
        ['Share one link', 'Drop it in the family WhatsApp chat. Everyone taps their own name.'],
        ['Say it right', 'Each person sees every title in Mandarin and Hokkien, and a greeting to go with it.'],
      ].map(([title, text]) => el('li', {}, el('b', {}, title), el('span', {}, text))))),
      el('section', { cls: 'trust' }, el('h2', {}, 'Family stays in the family'), promises()),
      ctx.server && el('section', { cls: 'finish' }, el('h2', {}, 'Who is in your family?'), button('Make your tree', () => begin(), 'gold'))),
    el('footer', { cls: 'foot' }, el('span', {}, config.name), ctx.server && el('a', { href: '/privacy' }, 'Your privacy')),
  ];
}

export function newPage(ctx) {
  const start = getStart() ?? {};
  const name = textInput('name', start.name ?? '', { autocapitalize: 'words' });
  const title = textInput('family-title', '', { placeholder: 'For example, The Tan family' });
  const chosen = STYLES[start.style] ? start.style : 'clean';
  return [
    el('header', { cls: 'nav' }, brand(), linkButton('Cancel', '/')),
    el('main', { cls: 'new' }, el('h1', { tabindex: '-1' }, 'Start your tree'), form(async (f) => {
      const data = new FormData(f);
      const value = cleanText(name.value);
      if (!value) throw new Error('Please type your name.');
      if (!data.get('sex')) throw new Error('Please choose male or female. Titles depend on it.');
      const family = startFamily(value, data.get('sex'), { title: cleanText(title.value, 'family name'), style: data.get('style') });
      const { id, key } = await createFamily(family, start.from);
      setStart(null);
      rememberFamily({ id, key, name: value });
      location.replace(`/edit/${id}#${key}/person/${visible(family)[0].id}`);
    }, 'Start growing',
    el('fieldset', { cls: 'field' }, el('legend', {}, 'Pick a look'), el('p', { cls: 'soft' }, 'You can change it any time.'),
      el('div', { cls: 'grid' }, Object.entries(STYLES).map(([id, s]) => el('label', { cls: 'look' }, el('input', { type: 'radio', name: 'style', value: id, checked: id === chosen }), preview(ctx, id), el('b', {}, s.name), el('span', { cls: 'soft' }, s.about))))),
    el('div', { cls: 'columns' },
      field('Your name or nickname', name, 'Use the name the family knows.'),
      choices('sex', 'You are', [['m', 'Male'], ['f', 'Female']], start.sex),
      field('A name for the tree', title, 'You can leave this empty.')))),
    el('footer', { cls: 'foot' }, el('span', {}, 'Names are scrambled before we save them.'), el('a', { href: '/privacy' }, 'Your privacy')),
  ];
}
