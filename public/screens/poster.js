// The poster: print it, save it as a PDF, or send it as a picture. All made on this
// device, so the names never leave it.
import { config } from '../config.js';
import { visible } from '../lib/edit.js';
import { layoutFamily } from '../tree/layout.js';
import { stillTree, svg, STYLES, SIDES, SANS } from '../tree/draw.js';
import { treeLabel, relativesOf } from './family.js';
import { el, button, field, head, choices } from '../ui.js';

const PAPER = { clean: '#ffffff', garden: '#fffafa', code: '#151014', space: '#ffffff' };
const LONG = 1414;
const SHORT = 1000;

function write(value, x, y, size, fill, anchor = 'middle', weight = 700) {
  const t = svg('text', { x, y, 'font-size': size, 'font-weight': weight, fill, 'text-anchor': anchor, 'font-family': `${SANS}, "Title Kai"` });
  t.textContent = value;
  return t;
}

export function makePoster(ctx, { viewer, style, wide, language }) {
  const layout = layoutFamily(ctx.family);
  const [w, h] = wide ? [LONG, SHORT] : [SHORT, LONG];
  const view = { viewer: viewer?.id, label: viewer && treeLabel(ctx, viewer.id, language) };
  const { root, box } = stillTree(ctx.family, layout, style, view);
  const ink = style === 'code' ? '#ffffff' : '#241a1c';
  const page = svg('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${w} ${h}`, width: w, height: h, class: 'poster' });
  page.append(svg('rect', { width: w, height: h, fill: PAPER[style] }));
  const area = { x: 50, y: 135, w: w - 100, h: h - 220 };
  const scale = Math.min(area.w / box.width, area.h / box.height, 2);
  const dx = area.x + (area.w - box.width * scale) / 2 - box.x * scale;
  const dy = (style === 'garden' ? area.y + area.h - box.height * scale : area.y + (area.h - box.height * scale) / 2) - box.y * scale;
  root.setAttribute('transform', `translate(${dx} ${dy}) scale(${scale})`);
  page.append(root);
  // A plain gold rule inside the edge.
  page.append(svg('rect', { x: 18, y: 18, width: w - 36, height: h - 36, fill: 'none', stroke: '#d9a441', 'stroke-width': 2 }));
  page.append(write(ctx.family.title || 'Our family', w / 2, 72, 46, ink));
  if (viewer) {
    page.append(write(`What ${viewer.name} calls everyone, in ${language.name}`, w / 2, 106, 21, ink, 'middle', 600));
    let x = 50;
    for (const g of relativesOf(ctx, viewer)) {
      page.append(svg('circle', { cx: x + 8, cy: h - 40, r: 8, fill: style === 'code' ? SIDES[g.side].bright : SIDES[g.side].disc }), write(g.name, x + 23, h - 34, 17, ink, 'start', 700));
      x += 50 + g.name.length * 9.2;
    }
  }
  page.append(write(config.name, w - 50, h - 34, 17, ink, 'end', 700));
  return page;
}

const asData = async (path) => {
  const bytes = new Uint8Array(await (await fetch(path)).arrayBuffer());
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return `data:font/woff2;base64,${btoa(text)}`;
};

// A picture cannot reach the page's fonts, so they are put inside it.
async function toPicture(page) {
  const [kai, sans] = await Promise.all([asData('/fonts/kai.woff2'), asData('/fonts/figtree-latin.woff2')]);
  const copy = page.cloneNode(true);
  const style = svg('style');
  style.textContent = `@font-face{font-family:"Title Kai";src:url(${kai})}@font-face{font-family:Figtree;font-weight:300 900;src:url(${sans})}`;
  copy.prepend(style);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // Safari needs a moment to read fonts inside a picture.
    await new Promise((done) => { setTimeout(done, 150); });
    const canvas = document.createElement('canvas');
    canvas.width = page.viewBox.baseVal.width * 2;
    canvas.height = page.viewBox.baseVal.height * 2;
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((done, fail) => { canvas.toBlob((b) => (b ? done(b) : fail(new Error('no picture'))), 'image/png'); });
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Returns the side panel and the preview that takes the tree's place.
export function posterScreen(ctx, options) {
  const people = visible(ctx.family);
  const o = options;
  o.wide ??= layoutFamily(ctx.family).width > 700;
  const viewer = people.find((p) => p.id === o.viewer);
  const language = ctx.languages.find((l) => l.id === o.language) ?? ctx.languages[0];
  const style = o.style ?? ctx.style;
  const page = makePoster(ctx, { viewer, style, wide: o.wide, language });
  const change = (key, value) => { o[key] = value; ctx.render(); };
  const status = el('p', { cls: 'error', role: 'status' });

  const print = () => {
    document.querySelector('.print')?.remove();
    document.body.append(el('div', { cls: `print ${o.wide ? 'wide' : 'tall'}` }, page.cloneNode(true)));
    window.print();
  };
  const picture = async (send) => {
    status.textContent = 'Making the picture…';
    try {
      const file = new File([await toPicture(page)], 'family-tree.png', { type: 'image/png' });
      if (send && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else {
        const link = el('a', { href: URL.createObjectURL(file), download: file.name });
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
      status.textContent = '';
    } catch (error) {
      status.textContent = error.name === 'AbortError' ? '' : 'This browser could not make the picture. Try opening the page in Chrome or Safari.';
    }
  };
  const canSend = navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] });
  const who = el('select', { id: 'poster-who', onchange: (e) => change('viewer', e.target.value || null) },
    el('option', { value: '' }, 'Names only'), people.map((p) => el('option', { value: p.id, selected: p === viewer }, `What ${p.name} calls everyone`)));
  const look = el('select', { id: 'poster-look', onchange: (e) => change('style', e.target.value) }, Object.entries(STYLES).map(([id, s]) => el('option', { value: id, selected: id === style }, s.name)));
  const words = el('select', { id: 'poster-language', onchange: (e) => change('language', e.target.value) }, ctx.languages.map((l) => el('option', { value: l.id, selected: l === language }, l.name)));
  const shape = choices('shape', 'Paper', [['wide', 'Wide'], ['tall', 'Tall']], o.wide ? 'wide' : 'tall');
  shape.addEventListener('change', (e) => change('wide', e.target.value === 'wide'));

  return {
    stage: el('div', { cls: 'sheet' }, page),
    panel: [
      head('Poster', { sub: 'A4 or A3. Made on your device.', back: ctx.link(ctx.canEdit ? 'share' : o.back ?? ''), backLabel: 'Close' }),
      field('Show', who), viewer && ctx.languages.length > 1 && field('Language', words), field('Look', look), shape,
      el('div', { cls: 'stack' },
        button('Print or save as PDF', print, 'main'),
        canSend && button('Send as a picture', () => picture(true)),
        button('Download the picture', () => picture(false))),
      status,
      el('p', { cls: 'soft' }, 'For a PDF, choose “Save as PDF” in the print window. If printing does nothing, open this page in Chrome or Safari.'),
    ],
  };
}
