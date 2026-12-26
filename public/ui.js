// Small building blocks shared by every screen.

// Builds elements with text only, so a name can never be treated as code.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key === 'cls' ? 'class' : key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const han = (language, text, tag = 'span', extra = '') => el(tag, {
  cls: `han ${[...text].length > 3 ? 'long' : ''} ${extra}`.trim(), lang: language.htmlLang,
}, text);

export const bar = (label, action) => el('header', { cls: 'bar' }, el('div', { cls: 'wrap' }, label, action));
export const button = (label, onclick, extra = '') => el('button', { cls: `button ${extra}`.trim(), type: 'button', onclick }, label);
export const linkButton = (label, href, extra = '') => el('a', { cls: `button ${extra}`.trim(), href }, label);
export const panel = (heading, ...children) => el('section', { cls: 'panel' }, el('h2', {}, heading), children);

export function field(label, input, hint) {
  return el('div', { cls: 'field' }, el('label', { for: input.id }, label), hint && el('p', { cls: 'soft', id: `${input.id}-hint` }, hint), input);
}
export const textInput = (id, value = '', props = {}) => el('input', { id, type: 'text', maxlength: 40, autocomplete: 'off', value, ...props });

export function choices(name, legend, options, chosen) {
  return el('fieldset', { cls: 'field' }, el('legend', {}, legend),
    options.map(([value, label]) => el('label', { cls: 'choice' },
      el('input', { type: 'radio', name, value, checked: value === chosen, required: true }), el('span', {}, label))));
}

export const checkbox = (id, label, checked) => el('label', { cls: 'choice' },
  el('input', { type: 'checkbox', id, name: 'also', value: id, checked }), el('span', {}, label));

const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
export function orderSelect(id, value) {
  return el('select', { id },
    el('option', { value: '' }, 'Not sure'),
    Array.from({ length: 15 }, (_, i) => i + 1).map((n) => el('option', { value: n, selected: n === value }, n === 1 ? '1st (oldest)' : ordinal(n))));
}
export const orderHint = 'Count all the brothers and sisters, even ones you don’t add here.';

// A form that shows what went wrong and cannot be sent twice.
export function form(onsubmit, label, ...fields) {
  const error = el('p', { cls: 'error', role: 'alert' });
  const send = el('button', { cls: 'button solid', type: 'submit' }, label);
  return el('form', {
    novalidate: true,
    onsubmit: async (event) => {
      event.preventDefault();
      if (send.disabled) return;
      send.disabled = true;
      error.textContent = '';
      try { await onsubmit(event.target); } catch (e) { error.textContent = e.message; }
      send.disabled = false;
    },
  }, fields, error, send);
}

export function copyButton(label, text) {
  const node = button(label, async () => {
    try {
      await navigator.clipboard.writeText(text);
      node.textContent = 'Copied';
    } catch {
      node.textContent = 'Press and hold the link above to copy it';
    }
    setTimeout(() => { node.textContent = label; }, 3000);
  });
  return node;
}
export const whatsApp = (label, text, onclick) => el('a', {
  cls: 'button solid', href: `https://wa.me/?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener noreferrer', onclick,
}, label);

// A row of kopitiam cups, large to small, like a family lined up for a photo.
export function cups() {
  const sizes = [1, 0.86, 1.08, 0.94, 0.72, 0.58, 0.46];
  let x = 4;
  const cup = (scale, i) => {
    const flower = [0, 72, 144, 216, 288].map((r) => `<ellipse cx="33" cy="40" rx="5" ry="8" transform="rotate(${r} 33 48)" fill="${i % 2 ? '#0f7a63' : '#f08a24'}"/>`).join('');
    const out = `<g transform="translate(${x} ${104 - 88 * scale}) scale(${scale})">
      <ellipse cx="36" cy="86" rx="40" ry="6" fill="#e9d7b6"/><ellipse cx="36" cy="84" rx="40" ry="5" fill="#fffaf0"/>
      <path d="M58 30h8a12 12 0 0 1 0 26h-10" fill="none" stroke="#fffaf0" stroke-width="7"/>
      <path d="M4 16h58l-6 56q-1 10-11 10H21q-10 0-11-10z" fill="#fffaf0"/>
      <path d="M50 16h12l-6 56q-1 10-11 10h-9q12-6 14-66z" fill="#f0dfc0"/>
      <ellipse cx="33" cy="16" rx="29" ry="7" fill="#fffaf0"/><ellipse cx="33" cy="17" rx="25" ry="5" fill="#6b3a1e"/>
      ${flower}<circle cx="33" cy="48" r="4" fill="#fffaf0"/></g>`;
    x += 86 * scale - 4;
    return out;
  };
  const drawing = sizes.map(cup).join('');
  const box = document.createElement('div');
  box.innerHTML = `<svg class="cups" viewBox="0 0 ${Math.ceil(x + 4)} 108" aria-hidden="true"><rect y="98" x="-400" width="1400" height="20" fill="#073b31"/>${drawing}</svg>`;
  return box.firstChild;
}
