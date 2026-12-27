// The poster: print it, save it as a PDF, or send it as a picture. All made on this
// device, so the names never leave it.
import { config, cultureOf } from '../config.js';
import { visible, familyName, fullName } from '../lib/edit.js';
import { layoutFamily } from '../tree/layout.js';
import { stillTree, svg, SIDES, SANS, TITLE, STYLES, paperOf } from '../tree/draw.js';
import { treeLabel, relativesOf } from './family.js';
import { el, button, field, head } from '../ui.js';

const LONG = 1414;
const SHORT = 1000;

function write(value, x, y, size, fill, anchor = 'middle', weight = 700) {
  const t = svg('text', { x, y, 'font-size': size, 'font-weight': weight, fill, 'text-anchor': anchor, 'font-family': `${SANS}, ${TITLE}` });
  t.textContent = value;
  return t;
}

export function makePoster(ctx, { viewer, style, wide, language }) {
  const layout = layoutFamily(ctx.family);
  const [w, h] = wide ? [LONG, SHORT] : [SHORT, LONG];
  const view = { viewer: viewer?.id, label: viewer && treeLabel(ctx, viewer.id, language) };
  const { root, box } = stillTree(ctx.family, layout, style, view, familyName(ctx.family));
  const ink = STYLES[style].dark ? '#ffffff' : '#241a1c';
  const page = svg('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: `0 0 ${w} ${h}`, width: w, height: h, class: 'poster' });
  page.append(svg('rect', { width: w, height: h, fill: paperOf(style) }));
  // The family's name is part of the drawing.
  const top = viewer ? 92 : 50;
  const area = { x: 50, y: top, w: w - 100, h: h - top - 80 };
  const scale = Math.min(area.w / box.width, area.h / box.height, 2);
  const dx = area.x + (area.w - box.width * scale) / 2 - box.x * scale;
  const dy = (style === 'garden' ? area.y + area.h - box.height * scale : area.y + (area.h - box.height * scale) / 2) - box.y * scale;
  root.setAttribute('transform', `translate(${dx} ${dy}) scale(${scale})`);
  page.append(root);
  // A plain gold rule inside the edge.
  page.append(svg('rect', { x: 18, y: 18, width: w - 36, height: h - 36, fill: 'none', stroke: '#d9a441', 'stroke-width': 2 }));
  if (viewer) {
    page.append(write(`What ${viewer.name} calls everyone, in ${language.name}`, w / 2, 64, 23, ink, 'middle', 600));
    let x = 50;
    for (const g of relativesOf(ctx, viewer)) {
      page.append(svg('circle', { cx: x + 8, cy: h - 40, r: 8, fill: STYLES[style].dark ? SIDES[g.side].bright : SIDES[g.side].disc }), write(g.name, x + 23, h - 34, 17, ink, 'start', 700));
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
async function toPicture(page, titleFont) {
  const [title, sans] = await Promise.all([asData(titleFont), asData('/fonts/figtree-latin.woff2')]);
  const copy = page.cloneNode(true);
  const style = svg('style');
  style.textContent = `@font-face{font-family:"Title Kai";src:url(${title})}@font-face{font-family:Figtree;font-weight:300 900;src:url(${sans})}`;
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

// Returns the side panel and the preview that takes the tree's place. The look and the
// language are the ones on the tree, and the paper turns to suit the shape of the family.
export function posterScreen(ctx, o) {
  const people = visible(ctx.family);
  const viewer = people.find((p) => p.id === o.viewer);
  const wide = layoutFamily(ctx.family).width > 700;
  const page = makePoster(ctx, { viewer, style: ctx.style, wide, language: ctx.language });
  const status = el('p', { cls: 'error', role: 'status' });

  const print = () => {
    document.querySelector('.print')?.remove();
    document.body.append(el('div', { cls: `print ${wide ? 'wide' : 'tall'}` }, page.cloneNode(true)));
    window.print();
  };
  const picture = async () => {
    status.textContent = 'Making the picture…';
    try {
      const file = new File([await toPicture(page, cultureOf(ctx.family.languages).font)], 'family-tree.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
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
  const who = el('select', { id: 'poster-who', onchange: (e) => { o.viewer = e.target.value || null; ctx.render(); } },
    el('option', { value: '' }, 'Names only'), people.map((p) => el('option', { value: p.id, selected: p === viewer }, `What ${fullName(ctx.family, p.id)} calls everyone`)));

  return {
    stage: el('div', { cls: 'sheet' }, page),
    panel: [
      head('Poster', { back: ctx.link(ctx.canEdit ? 'share' : o.back ?? ''), backLabel: 'Close' }),
      field('Show', who),
      el('div', { cls: 'stack' }, button('Print or save as PDF', print, 'main'), button('Save as a picture', picture)),
      status,
      el('p', { cls: 'small' }, 'If printing does nothing, open this page in Chrome or Safari.'),
    ],
  };
}
