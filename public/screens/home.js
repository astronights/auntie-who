// The front page, and starting a tree.
import { config, cultures } from '../config.js';
import { startFamily, visible } from '../lib/edit.js';
import { cleanText } from '../lib/validate.js';
import { createFamily, getStart, setStart, myFamilies, rememberFamily } from '../store.js';
import { el, icon, linkButton, field, textInput, choices, dropdown, form } from '../ui.js';

export const brand = () => el('a', { cls: 'brand', href: '/' }, el('img', { src: '/icon.svg', alt: '', width: 36, height: 36 }), el('span', {}, config.name));

// The same foot on every public page, on one line where it fits.
export function foot(words) {
  const links = [['/privacy', 'Privacy'], document.body.dataset.contact && ['/contact', 'Contact']].filter((l) => l && l[0] !== location.pathname);
  return el('footer', { cls: 'foot' }, words && el('p', {}, words), el('nav', {}, links.map(([href, label]) => el('a', { href }, label))));
}

// One headline, one tree, one button. `stage` is the live tree, already built.
export function homePage(ctx, stage) {
  return [
    el('header', { cls: 'nav red' }, brand(), ctx.server && linkButton('Make your tree', '/new', 'gold')),
    el('main', { cls: 'home' },
      el('section', { cls: 'hero' },
        el('h1', {}, config.headline),
        el('p', {}, config.intro),
        el('p', { cls: 'demo' }, config.demo)),
      stage),
    foot('No sign-up, no ads. Names are scrambled, so only people with your link can read them.'),
  ];
}

export function newPage() {
  const start = { culture: document.body.dataset.sample, ...getStart() };
  const name = textInput('name', start.name ?? '', { autocapitalize: 'words' });
  const title = textInput('family-title', '', { autocapitalize: 'words' });
  // The example and the page's colours follow the culture.
  const example = (id) => {
    document.body.dataset.culture = id ?? '';
    title.setAttribute('placeholder', `For example, ${(cultures.find((c) => c.id === id) ?? cultures[0]).familyName}`);
  };
  const culture = dropdown('culture', 'Culture', cultures.map((c) => [c.id, c.name]), start.culture, { empty: 'Choose one' });
  culture.addEventListener('change', (e) => example(e.target.value));
  example(start.culture);
  // Kept off the front page, but someone who closed the page still needs a way back.
  const mine = myFamilies();
  return [
    el('header', { cls: 'nav' }, brand(), linkButton('Cancel', '/')),
    el('main', { cls: 'new' }, el('h1', { tabindex: '-1' }, 'Start your tree'), form(async (f) => {
      const data = new FormData(f);
      const value = cleanText(name.value);
      if (!value) throw new Error('Please type your name.');
      if (!data.get('sex')) throw new Error('Please choose male or female. Titles depend on it.');
      const chosen = cultures.find((c) => c.id === data.get('culture'));
      if (!chosen) throw new Error('Please choose a culture. You can change it later.');
      const family = startFamily(value, data.get('sex'), { title: cleanText(title.value, 'family name'), style: 'lantern', languages: chosen.languages });
      const { id, key } = await createFamily(family, start.from);
      setStart(null);
      rememberFamily({ id, key, name: value });
      location.replace(`/edit/${id}#${key}/start/me-parent`);
    }, 'Start',
    field('Family name', title),
    field('Your name or nickname', name),
    // Said where names are first typed. A new tab, so that nothing typed is lost.
    el('p', { cls: 'promise' }, icon('lock'), el('span', {}, 'Names are scrambled on your device before they’re saved, so we can’t read them. ', el('a', { href: '/privacy', target: '_blank', rel: 'noopener' }, 'How it works'))),
    choices('sex', 'You are', [['m', 'Male'], ['f', 'Female']], start.sex),
    culture),
    mine.length > 0 && el('details', { cls: 'block mine' }, el('summary', {}, 'Open a tree I already made'),
      el('p', { cls: 'soft' }, 'Made on this device. Only you see this.'),
      el('div', { cls: 'stack' }, mine.map((f) => linkButton(f.name ? `${f.name}’s tree` : 'Your tree', `/edit/${f.id}#${f.key}`))))),
    foot('Only your link can open it.'),
  ];
}
