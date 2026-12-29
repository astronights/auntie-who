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
        list('The name or nickname typed for each person', 'Whether they are male or female', 'Who their parents, husband or wife are', 'Birth order, and who is older than whom', 'The family’s name, culture, look and colour, and any titles you have changed'),
        p('We use this only to show each person what to call everyone.'),
        p('We never ask for birthdays, phone numbers, addresses, emails or photos. Please don’t type them in. For children, a nickname is best.')),
      panel('Who can see it',
        p('Names and family details are scrambled on your phone before they reach us. The key is in the family’s link, and is not sent to us. We cannot read them in our database, and neither can the company that hosts it.'),
        p('Anyone who has the family’s link can see the page, even if it was forwarded to them, so share it only with people you trust. To turn a link off, open Share with the edit link and choose Turn off this link. The tree moves to a new link and the old ones stop working. Anyone with the private edit link can also change or delete it. We ask search engines not to list family pages.')),
      panel('What else we keep',
        p('We add up how many times each day someone:'),
        list('Opens the page for making a tree', 'Starts a tree', 'Reaches three people', 'Finishes the first steps', 'Taps to share it', 'Opens a family’s page', 'Starts a tree from another family’s page'),
        p('We keep only the day’s totals. They do not say who it was or which family, and we cannot follow anyone from one step to the next.'),
        p('We look at which country you are visiting from, only to choose the sample family on the front page. We do not keep it.'),
        p('Next to each scrambled family we keep the day it was last changed, how many times it was saved, and whether it began from another family’s page.'),
        p('On the page for checking titles, we add up how many people gave each answer about a title, and keep any word they typed instead. We do not keep who said it or when. Your own device remembers which ones you answered.'),
        config.goatcounter && p('We use GoatCounter to count visits to our public pages: the front page, the start page, the title check, this page and the contact page. It sees that someone visited, the site you came from, and the kind of browser and country. It uses no cookies. It is never used on a family’s page.'),
        p(`We don’t use ads or cookies${config.goatcounter ? '' : ' or trackers'}, and we don’t sell anything. If you make a family, your own phone remembers its edit link and your name, to help you find it again.`),
        document.body.dataset.contact && p('If you tell us a title looks wrong, we are emailed the title, how the two people are related (such as “your mum’s older brother”) and what you typed. We are not told any names or which family it was.'),
        p('The site runs on Cloudflare. Like any web host, it sees visitors’ internet addresses. We use them for a moment to stop spam and do not save them in our database. Cloudflare may store and handle data outside your country.')),
      panel('How long, and how to delete',
        p('A family stays until someone deletes it. With the edit link, open Share and choose Delete this tree. It goes from the site straight away. Backups can keep the scrambled copy for up to 30 days.'),
        p('If you are on a family’s page and want your name changed or removed, ask whoever made it.'),
        document.body.dataset.contact && el('p', {}, 'If they can’t help, or you have a question, ', el('a', { href: '/contact' }, 'send us a message'), '. It is emailed to us and is not kept in our database. Your email address is only needed if you want a reply. To have a family deleted, include the family’s link. We take out the secret part before it is sent, so we cannot open the page.')),
      el('p', { cls: 'small' }, `Last changed ${config.privacyDate}.`)),
  ];
}
