// The front page, and starting a tree.
import { config, cultures } from '../config.js';
import { startFamily, visible } from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { createFamily, getStart, setStart, myFamilies, rememberFamily } from '../store.js';
import { el, linkButton, field, textInput, choices, form, segment } from '../ui.js';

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
        segment('Culture', cultures.map((c) => [c.id, c.name]), ctx.culture.id, ctx.showSample),
        mine.length > 0 && el('div', { cls: 'mine' }, el('p', {}, 'Made on this device. Only you see this.'), mine.map((f) => linkButton(f.name ? `Open ${f.name}’s tree` : 'Open your tree', `/edit/${f.id}#${f.key}`)))),
      stage),
    el('footer', { cls: 'foot' }, el('span', {}, 'No sign-up, no ads. Names are scrambled, so only people with your link can read them.'), ctx.server && el('a', { href: '/privacy' }, 'Your privacy'), document.body.dataset.contact && el('a', { href: '/contact' }, 'Contact')),
  ];
}

export function newPage() {
  const start = getStart() ?? {};
  const name = textInput('name', start.name ?? '', { autocapitalize: 'words' });
  const title = textInput('family-title', '', { autocapitalize: 'words' });
  // The example and the page's colours follow the culture.
  const example = (id) => {
    document.body.dataset.culture = id ?? '';
    title.setAttribute('placeholder', `For example, ${(cultures.find((c) => c.id === id) ?? cultures[0]).familyName}`);
  };
  const culture = choices('culture', 'Culture', cultures.map((c) => [c.id, c.name]), start.culture);
  culture.addEventListener('change', (e) => example(e.target.value));
  example(start.culture);
  return [
    el('header', { cls: 'nav' }, brand(), linkButton('Cancel', '/')),
    el('main', { cls: 'new' }, el('h1', { tabindex: '-1' }, 'Start your tree'), form(async (f) => {
      const data = new FormData(f);
      const value = cleanText(name.value);
      if (!value) throw new Error('Please type your name.');
      if (!data.get('sex')) throw new Error('Please choose male or female. Titles depend on it.');
      const chosen = cultures.find((c) => c.id === data.get('culture'));
      if (!chosen) throw new Error('Please choose a culture. You can change it later.');
      const family = startFamily(value, data.get('sex'), { title: cleanText(title.value, 'family name'), style: 'garden', languages: chosen.languages });
      const { id, key } = await createFamily(family, start.from);
      setStart(null);
      rememberFamily({ id, key, name: value });
      location.replace(`/edit/${id}#${key}/person/${visible(family)[0].id}`);
    }, 'Start',
    field('Family name', title),
    field('Your name or nickname', name),
    choices('sex', 'You are', [['m', 'Male'], ['f', 'Female']], start.sex),
    culture)),
    el('footer', { cls: 'foot' }, el('span', {}, 'Names are scrambled before we save them.'), el('a', { href: '/privacy' }, 'Your privacy')),
  ];
}
