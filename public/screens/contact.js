// A message to whoever runs the site. It is emailed on and never stored.
import { brand } from './home.js';
import { sendMessage } from '../store.js';
import { withoutKeys } from '../lib/secret.js';
import { el, linkButton, field, textInput, form } from '../ui.js';

export function contactScreen() {
  const message = el('textarea', { id: 'message', maxlength: 2000, rows: 5 });
  const reply = textInput('reply', '', { type: 'email', inputmode: 'email', autocomplete: 'email', maxlength: 120 });
  const main = el('main', { cls: 'new' }, el('h1', { tabindex: '-1' }, 'Send us a message'), form(async () => {
    // Someone may paste their family's link. We should not be able to open it.
    const text = withoutKeys(message.value.trim());
    if (!text) throw new Error('Please type a message.');
    await sendMessage({ message: text, reply: reply.value.trim() });
    main.replaceChildren(el('h1', { tabindex: '-1' }, 'Thank you'), el('p', {}, 'Your message has been sent.'), linkButton('Go to the front page', '/', 'main'));
    main.querySelector('h1').focus();
  }, 'Send', field('Your message', message), field('Your email, only if you want a reply', reply)));
  return [
    el('header', { cls: 'nav' }, brand(), linkButton('Cancel', '/')),
    main,
    el('footer', { cls: 'foot' }, el('a', { href: '/privacy' }, 'Your privacy')),
  ];
}
