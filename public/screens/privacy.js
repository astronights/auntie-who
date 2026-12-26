// The privacy notice. Keep it true: change it whenever what we save changes.
import { config } from '../config.js';
import { brand } from './home.js';
import { el, linkButton, panel } from '../ui.js';

const list = (...items) => el('ul', { cls: 'dots' }, items.map((i) => el('li', {}, i)));
const p = (text) => el('p', {}, text);

export function privacyScreen() {
  return [
    el('header', { cls: 'nav' }, brand(), linkButton('Close', '/')),
    el('main', { cls: 'reading' }, el('h1', { tabindex: '-1' }, 'Your privacy'),
      panel('What we save',
        p('When someone makes a family page, we save:'),
        list('The name or nickname typed for each person', 'Whether they are male or female', 'Who their parents, husband or wife are', 'Birth order, and who is older than whom', 'The page’s title, look and languages, and any titles the family has changed'),
        p('We use this only to show each person what to call everyone.'),
        p('We never ask for birthdays, phone numbers, addresses, emails or photos. Please don’t type them in. For children, a nickname is best.')),
      panel('Who can see it',
        p('Names and family details are scrambled on your phone before they reach us. The key is in the family’s link, and is not sent to us. We cannot read them in our database, and neither can the company that hosts it.'),
        p('Anyone who has the family’s link can see the page, so share it only with people you trust. Anyone with the private edit link can also change or delete it. We ask search engines not to list family pages.')),
      panel('What else we keep',
        p('We count how many families are made each day, and how many began from another family’s page. The totals do not say which families.'),
        p('Next to each scrambled family we keep the day it was last changed, how many times it was saved, and whether it began from another family’s page.'),
        p('We don’t use ads, cookies or trackers, and we don’t sell or share anything. If you make a family, your own phone remembers its edit link and your name, to help you find it again.'),
        p('The site runs on Cloudflare. Like any web host, it sees visitors’ internet addresses. We use them for a moment to stop spam and do not save them in our database. Cloudflare may store and handle data outside your country.')),
      panel('How long, and how to delete',
        p('A family stays until someone deletes it. With the edit link, open Share and choose Delete this tree. It goes from the site straight away. Backups can keep the scrambled copy for up to 30 days.'),
        p('If you are on a family’s page and want your name changed or removed, ask whoever made it.'),
        config.contact && el('p', {}, 'If they can’t help, or you have a question, write to ', el('a', { href: `mailto:${config.contact}` }, config.contact), '. To have a family deleted, send only the part of its link before the # sign, so that we cannot read the page.')),
      el('p', { cls: 'small' }, `Last changed ${config.privacyDate}.`)),
  ];
}
