// Draws a family as SVG. The screen, the poster and the small previews all use this.
import { ROW, radiusOf } from './layout.js';

export const STYLES = {
  clean: { name: 'Classic' },
  garden: { name: 'Blossom' },
  space: { name: '3D garden' },
  code: { name: 'Code' },
};

// Each side of the family has a colour: a disc, a pale fill, words on that fill, and a
// bright one for dark backgrounds.
export const SIDES = {
  close: { disc: '#b0750c', soft: '#fbefd3', deep: '#6b4500', bright: '#f3c65f' },
  father: { disc: '#17655b', soft: '#dcefea', deep: '#0f4a42', bright: '#6fd3c2' },
  mother: { disc: '#a3245a', soft: '#f9e2eb', deep: '#7e1743', bright: '#ff9cc0' },
  spouse: { disc: '#4b3f9e', soft: '#e7e4f7', deep: '#372c80', bright: '#b3a8ff' },
  parent: { disc: '#4c742b', soft: '#e6f0dc', deep: '#345618', bright: '#a9d67f' },
  marriage: { disc: '#5c6472', soft: '#eceef1', deep: '#3f4650', bright: '#b9c1ce' },
  plain: { disc: '#a3121b', soft: '#fbe9e9', deep: '#7a0b13', bright: '#f3c65f' }, // before anyone is speaking
  none: { disc: '#77717a', soft: '#efedf0', deep: '#4a454d', bright: '#b9c1ce' },
};
// Each culture has its own seal colour and flowers.
const theme = { petals: 5, flowers: ['#d2374b', '#efa3b0'] };
export function useTheme({ seal, petals, flowers }) {
  SIDES.plain.disc = seal;
  Object.assign(theme, { petals, flowers });
}
const YOU = '#c4141f';
const GOLD = '#d9a441';
const INK = '#241a1c';

const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag, props = {}, html) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) node.setAttribute(k, v);
  if (html) node.innerHTML = html; // Only ever drawings made here. Names go through text().
  return node;
};
const text = (value, props) => { const t = svg('text', { 'text-anchor': 'middle', ...props }); t.textContent = value; return t; };

let canvas;
function fit(value, size, weight, width, family) {
  canvas ??= document.createElement('canvas').getContext('2d');
  canvas.font = `${weight} ${size}px ${family}`;
  if (canvas.measureText(value).width <= width) return value;
  const letters = [...value];
  while (letters.length > 1 && canvas.measureText(`${letters.join('')}…`).width > width) letters.pop();
  return `${letters.join('').trimEnd()}…`;
}

export const SANS = 'Figtree, system-ui, sans-serif';
export const TITLE = '"Title Kai", "Title Devanagari", "Kaiti SC", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
export const ROMAN = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

// Splits a title so it sits well inside a round seal.
function sealLines(words) {
  const letters = [...words];
  // Scripts written in square characters stack well. Everything else is set as words.
  if (!/^[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]+$/u.test(words)) {
    // Long titles break at the space or hyphen nearest the middle.
    const [cut] = [...words.matchAll(/[ -]/g)].map((m) => m.index + 1).sort((a, b) => Math.abs(a - words.length / 2) - Math.abs(b - words.length / 2));
    const lines = cut && letters.length > 5 ? [words.slice(0, cut).trim(), words.slice(cut)] : [words];
    const font = /^[\x20-\x7e]+$/.test(words) ? SANS : TITLE;
    canvas ??= document.createElement('canvas').getContext('2d');
    canvas.font = `600 20px ${font}`;
    const widest = Math.max(...lines.map((l) => canvas.measureText(l).width));
    return { lines, size: Math.min(lines.length > 1 ? 18 : 24, 20 * 57 / widest), font };
  }
  if (letters.length <= 3) return { lines: [words], size: [36, 36, 28, 20][letters.length], font: TITLE };
  const half = Math.ceil(letters.length / 2);
  return { lines: [letters.slice(0, half).join(''), letters.slice(half).join('')], size: Math.min(21, 54 / half), font: TITLE };
}

// The round seal each person is drawn as.
export function seal(words, { fill, ring, ink = '#fff', plain = false }) {
  const g = svg('g');
  g.append(svg('circle', { r: 38, fill: 'none', stroke: ring, 'stroke-width': 1.6 }), svg('circle', { r: 34, fill }));
  const { lines, size, font } = plain ? { lines: [words], size: [...words].length > 1 ? 18 : 27, font: SANS } : sealLines(words);
  const word = svg('g', { class: 'title' });
  lines.forEach((line, i) => word.append(text(line, { y: size * (font === TITLE ? 0.35 : 0.34) + (i - (lines.length - 1) / 2) * size * 1.12, 'font-size': size, 'font-weight': 600, fill: ink, 'font-family': font })));
  g.append(word);
  return g;
}
export const initial = (name) => [...name][0]?.toUpperCase() ?? '';

// view: { viewer, selected, label(person) -> { side, title, roman, ask } | null }
// Every person is drawn at 0,0 so the caller decides where they go.
export function drawPeople(family, layout, style, view) {
  const nodes = new Map();
  const order = [...layout.spots].sort((a, b) => a[1].y - b[1].y || a[1].x - b[1].x).map(([id]) => id);
  const code = style === 'code';
  const names = code ? MONO : SANS;

  for (const p of family.people) {
    const g = svg('g', { 'data-id': p.id });
    nodes.set(p.id, g);
    if (p.hidden) { g.append(svg('circle', { r: 6, fill: code ? '#4a4048' : '#cfc7c9' })); continue; }
    const label = view.label?.(p);
    const you = view.viewer === p.id;
    const side = SIDES[label?.side ?? (view.viewer ? 'none' : 'plain')];
    const inner = svg('g', { class: 'person' });
    g.append(inner);
    inner.append(svg('rect', { x: -57, y: -40, width: 114, height: 122, fill: 'transparent' }));
    if (view.selected === p.id) inner.append(svg('circle', { r: 44, fill: 'none', stroke: code ? '#fff' : YOU, 'stroke-width': 3 }));

    const words = you ? 'You' : label ? (label.ask ? '?' : label.title ?? '–') : initial(p.name);
    const plain = you || !label || label.ask || !label.title;
    inner.append(seal(words, {
      fill: you ? YOU : code ? '#1d171b' : side.disc, ring: code && !you ? side.bright : GOLD, ink: code && !you ? side.bright : '#fff', plain,
    }));
    inner.append(text(fit(p.name, 15, 700, 108, names), { y: 58, 'font-size': code ? 14 : 15, 'font-weight': 700, fill: code ? '#fff' : INK, 'font-family': names }));
    const second = you ? code && '← this' : label ? (label.ask ? 'Which one?' : label.roman) : code && `[${order.indexOf(p.id)}]`;
    // In 3D, lines pass behind the words, so the words get a white edge.
    if (style === 'space') { const name = inner.lastChild; name.setAttribute('stroke', '#fff'); name.setAttribute('stroke-width', 5); name.setAttribute('paint-order', 'stroke'); }
    if (second) inner.append(text(fit(second, 13, 500, 112, ROMAN), { y: 76, 'font-size': 13, 'font-weight': 500, fill: code ? '#cbbfc4' : label?.ask ? YOU : '#625559', 'font-family': code && !label ? MONO : ROMAN, class: 'title', ...(style === 'space' ? { stroke: '#fff', 'stroke-width': 4, 'paint-order': 'stroke' } : {}) }));
  }
  return { nodes };
}

const BARK = '#5a3d38';
const HALF = 40;
const FOOT = 86;

// at(id) says where a person is now. Returns [{ d, ...how to draw it }].
export function drawLines(layout, style, at) {
  const lines = [];
  const add = (d, props) => lines.push({ d, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...props });
  const coupleSet = new Set(layout.couples.flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`]));
  const near = (a, b) => coupleSet.has(`${a} ${b}`) && Math.abs(layout.spots.get(a).x - layout.spots.get(b).x) < 200;

  // Where lines to the children begin: between two partners, or below one parent.
  const starts = ({ parents }) => {
    if (parents.length === 2 && near(...parents)) {
      const [a, b] = parents.map(at);
      return [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, pair: true }];
    }
    return parents.map((p) => ({ ...at(p), pair: false }));
  };
  const lane = new Map();

  if (style === 'garden') {
    const thick = (level) => Math.max(2.5, 9 - 2.2 * level);
    for (const [a, b] of layout.couples) { const [p, q] = [at(a), at(b)]; add(`M${p.x} ${p.y}Q${(p.x + q.x) / 2} ${(p.y + q.y) / 2 + 10} ${q.x} ${q.y}`, { stroke: BARK, 'stroke-width': thick(layout.spots.get(a).level) }); }
    for (const group of layout.groups) {
      for (const s of starts(group)) {
        for (const c of group.children) {
          const e = at(c);
          const from = s.y + (s.pair ? 5 : -HALF);
          const to = e.y + FOOT - 2;
          add(`M${s.x} ${from}C${s.x} ${from - 58} ${e.x} ${to + 52} ${e.x} ${to}`, { stroke: BARK, 'stroke-width': thick(layout.spots.get(c).level - 0.5) });
        }
      }
    }
    return lines;
  }
  if (style === 'space') {
    const wood = (level) => Math.max(2.5, 9 - 2 * level);
    for (const [a, b] of layout.couples) { const [p, q] = [at(a), at(b)]; add(`M${p.x} ${p.y}Q${(p.x + q.x) / 2} ${(p.y + q.y) / 2 + 12} ${q.x} ${q.y}`, { stroke: BARK, 'stroke-width': wood(layout.spots.get(a).level) * p.scale }); }
    for (const group of layout.groups) {
      for (const s of starts(group)) {
        for (const c of group.children) {
          const e = at(c);
          const from = s.y + (s.pair ? 6 : -HALF * s.scale);
          const to = e.y + (FOOT - 4) * e.scale;
          add(`M${s.x} ${from}C${s.x} ${from - 50} ${e.x} ${to + 50} ${e.x} ${to}`, { stroke: BARK, 'stroke-width': wood(layout.spots.get(c).level - 0.5) * e.scale, opacity: haze(e.depth) });
        }
      }
    }
    // Every oldest couple grows from one trunk.
    const foot = at.point(0, floorOf(layout), 0);
    for (const root of rootsOf(layout)) {
      const [a, b] = [at(root[0]), at(root.at(-1))];
      const [x, y] = [(a.x + b.x) / 2, root.length > 1 ? (a.y + b.y) / 2 + 6 : a.y + (FOOT - 4) * a.scale];
      add(`M${x} ${y}C${x} ${y + (foot.y - y) * 0.5} ${foot.x} ${foot.y - (foot.y - y) * 0.45} ${foot.x} ${foot.y}`, { stroke: BARK, 'stroke-width': 11 * a.scale, opacity: haze(a.depth) });
    }
    return lines;
  }
  if (style === 'code') {
    for (const [a, b] of layout.couples) { const [p, q] = [at(a), at(b)]; add(`M${p.x} ${p.y}L${q.x} ${q.y}`, { stroke: '#8a7a81', 'stroke-width': 2, 'stroke-dasharray': '3 7' }); }
    for (const group of layout.groups) {
      for (const s of starts(group)) {
        for (const c of group.children) {
          const e = at(c);
          const from = s.y + FOOT - 2;
          const angle = Math.atan2(e.y - from, e.x - s.x);
          const [x, y] = [e.x - Math.cos(angle) * 41, e.y - Math.sin(angle) * 41];
          const wing = (turn) => `${x - 11 * Math.cos(angle + turn)} ${y - 11 * Math.sin(angle + turn)}`;
          add(`M${s.x} ${s.pair ? s.y : from}V${from}L${x} ${y}M${wing(0.45)}L${x} ${y}L${wing(-0.45)}`, { stroke: '#9a8990', 'stroke-width': 2.2 });
        }
      }
    }
    return lines;
  }
  for (const [a, b] of layout.couples) { const [p, q] = [at(a), at(b)]; add(`M${p.x} ${p.y}L${q.x} ${q.y}`, { stroke: GOLD, 'stroke-width': 3 }); }
  for (const group of layout.groups) {
    const row = layout.spots.get(group.children[0]).level;
    const n = lane.get(row) ?? 0;
    lane.set(row, n + 1);
    for (const s of starts(group)) {
      const from = s.pair ? s.y : s.y + FOOT;
      for (const c of group.children) {
        const e = at(c);
        const bus = e.y - HALF - 26 - (n % 3) * 9;
        const r = Math.min(16, Math.abs(e.x - s.x) / 2);
        const way = Math.sign(e.x - s.x);
        add(r < 1 ? `M${s.x} ${from}V${e.y - HALF}` : `M${s.x} ${from}V${bus - r}Q${s.x} ${bus} ${s.x + way * r} ${bus}H${e.x - way * r}Q${e.x} ${bus} ${e.x} ${bus + r}V${e.y - HALF}`, { stroke: '#cbbdb8', 'stroke-width': 2.5 });
      }
    }
  }
  return lines;
}

// Far things fade a little, as they would in mist.
const haze = (depth) => Math.min(1, 0.45 + 0.55 * (depth + 0.9)).toFixed(2);
const moonOf = (layout) => Math.max(radiusOf(layout) * 1.12, layout.height * 0.62 + 90);
const floorOf = (layout) => layout.height / 2 + FOOT + 62;

// The oldest people on each branch: nobody above them, or above who they married.
export function rootsOf(layout) {
  const rooted = new Set(layout.groups.flatMap((x) => x.children));
  const done = new Set();
  const roots = [];
  for (const [id] of layout.spots) {
    if (rooted.has(id) || done.has(id)) continue;
    const partner = layout.couples.find((c) => c.includes(id))?.find((x) => x !== id);
    if (partner && rooted.has(partner)) continue;
    const root = partner ? [id, partner] : [id];
    root.forEach((x) => done.add(x));
    roots.push(root);
  }
  return roots;
}

function flower(x, y, size, fill) {
  const ring = (n, d, r) => Array.from({ length: n }, (_, i) => `<circle cx="${(Math.sin(i * 2 * Math.PI / n) * d).toFixed(1)}" cy="${(-Math.cos(i * 2 * Math.PI / n) * d).toFixed(1)}" r="${r}" fill="${fill}"/>`).join('');
  // Five petals make a blossom. More make a marigold, with a second ring inside.
  const petals = theme.petals === 5 ? `${ring(5, 5, 4.3)}<circle r="2" fill="${GOLD}"/>`
    : `${ring(theme.petals, 6.4, 2.9)}<circle r="6" fill="${fill}"/><circle r="4.200" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1"/><circle r="1.800" fill="#a8450c"/>`;
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${Math.round(x * 7) % 72}) scale(${size})">${petals}</g>`;
}

// The garden the 3D tree stands in: a moon gate behind, a round lawn below, and flowers
// that turn with the tree. `move` puts everything where it belongs for the current view.
function moonGarden(layout) {
  const radius = radiusOf(layout);
  const floor = floorOf(layout);
  const middle = layout.width / 2;
  const back = svg('g', { 'aria-hidden': 'true' });
  const moon = moonOf(layout);
  back.append(svg('circle', { cx: middle, cy: layout.height / 2 - 6, r: moon, fill: '#fff', stroke: GOLD, 'stroke-width': 2.5 }), svg('circle', { cx: middle, cy: layout.height / 2 - 6, r: moon - 12, fill: '#fdf1ee' }));
  const lawn = svg('ellipse', { fill: '#dfeade', stroke: GOLD, 'stroke-width': 2.5 });
  const path = svg('ellipse', { fill: 'none', stroke: '#b9cfb9', 'stroke-width': 1.5 });
  back.append(lawn, path);
  const front = svg('g', { 'aria-hidden': 'true' });
  const bits = [];
  const bloom = (into, place, size, i) => { const node = svg('g', {}, flower(0, 0, 1, theme.flowers[i % 2 ? 0 : 1])); into.append(node); bits.push({ node, place, size }); };
  const each = Math.max(2, Math.min(6, Math.floor(130 / layout.spots.size)));
  let i = 0;
  for (const [id, s] of layout.spots) {
    if (s.level === 0 && layout.levels > 1) continue;
    for (let k = 0; k < each; k++) {
      i += 1;
      const a = -Math.PI * (0.1 + 0.8 * ((i * 0.618) % 1));
      const d = 44 + (i % 4) * 7;
      bloom(front, (at) => { const p = at(id); return { ...p, x: p.x + Math.cos(a) * d * p.scale, y: p.y + Math.sin(a) * d * p.scale }; }, i % 3 ? 1.1 : 0.7, i);
    }
  }
  // Fallen petals on the lawn, thicker near the trunk.
  for (let k = 0; k < 26; k++) {
    const a = k * 2.4;
    const d = radius * (0.12 + 0.85 * (k / 26));
    bloom(back, (at) => at.point(Math.sin(a) * d, floor, Math.cos(a) * d), 0.55, k);
  }
  const move = (at) => {
    const c = at.point(0, floor, 0);
    const [near, far] = [at.flat(0, floor, radius * 1.12), at.flat(0, floor, -radius * 1.12)];
    for (const [node, size] of [[lawn, 1], [path, 0.55]]) {
      node.setAttribute('cx', c.x);
      node.setAttribute('cy', c.y);
      node.setAttribute('rx', radius * 1.12 * size);
      node.setAttribute('ry', Math.max(3, Math.abs(near.y - far.y) / 2 * size));
    }
    for (const b of bits) {
      const p = b.place(at);
      b.node.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${(b.size * p.scale).toFixed(2)})`);
      b.node.setAttribute('opacity', haze(p.depth));
    }
  };
  return { back, leaves: front, move };
}

// Things behind the people: trunks and flowers for blossom, row numbers for code.
export function drawScenery(layout, style, at) {
  if (style === 'space') { const garden = moonGarden(layout); garden.move(at); return garden; }
  const g = svg('g', { 'aria-hidden': 'true' });
  if (style === 'garden') {
    const floor = layout.height + FOOT + 44;
    const [strong, light] = theme.flowers;
    let trunks = '';
    let flowers = '';
    let i = 0;
    for (const [id, s] of layout.spots) {
      if (s.level === 0 && layout.levels > 1) continue;
      const p = at(id);
      // Flowers sit round the upper edge of each seal, clear of the words.
      const many = s.level === layout.levels - 1 ? 4 : 2;
      for (let k = 0; k < many; k++) {
        i += 1;
        const a = -Math.PI * (0.12 + 0.76 * (((i * 0.618) % 1)));
        const d = 42 + (i % 3) * 7;
        flowers += flower(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, i % 3 ? 1 : 0.7, i % 2 ? strong : light);
      }
    }
    for (const group of layout.groups) {
      const [a, b] = [at(group.parents[0]), at(group.parents.at(-1))];
      const x = (a.x + b.x) / 2;
      const y = a.y - 52;
      flowers += flower(x - 9, y, 1, strong) + flower(x + 10, y - 12, 0.75, light);
    }
    // Families with no one older above them grow from the ground.
    for (const [id, partner] of rootsOf(layout)) {
      const p = at(id);
      const x = partner ? (p.x + at(partner).x) / 2 : p.x;
      const y = partner ? p.y + 5 : p.y + FOOT - 2;
      // Stop short where a trunk would run through someone else's branch or name.
      const level = layout.spots.get(id).level;
      const blocked = [...layout.spots].some(([other, s]) => s.level < level && Math.abs(at(other).x - x) < 66)
        || layout.groups.some((group) => {
          if (layout.spots.get(group.parents[0]).level >= level) return false;
          const xs = [...group.parents, ...group.children].map((m) => at(m).x);
          return x > Math.min(...xs) && x < Math.max(...xs);
        });
      if (blocked) {
        if (!partner) trunks += `<path d="M${x} ${y}V${y + 14}" stroke="${BARK}" stroke-width="4" stroke-linecap="round"/>`;
        continue;
      }
      trunks += `<path d="M${x - 4} ${y}L${x - 7} ${floor}H${x + 7}L${x + 4} ${y}Z" fill="${BARK}"/>`;
    }
    g.append(svg('g', {}, `${trunks}<path d="M-70 ${floor}H${layout.width + 70}" stroke="${GOLD}" stroke-width="2"/>`));
    return { back: g, leaves: svg('g', { 'aria-hidden': 'true' }, flowers) };
  }
  if (style === 'code') {
    for (let i = 0; i < layout.levels; i++) {
      g.append(svg('line', { x1: -150, x2: layout.width + 90, y1: i * ROW, y2: i * ROW, stroke: '#3a3037', 'stroke-width': 1.5, 'stroke-dasharray': '2 8' }));
      const t = text(`depth ${i}`, { x: -150, y: i * ROW - 10, 'font-size': 13, fill: '#a8989f', 'font-family': MONO, 'text-anchor': 'start' });
      g.append(t);
    }
  }
  return { back: g, leaves: null };
}

// Where people stand in a look that does not move. The garden grows upwards.
export const flatSpot = (layout, style) => (id) => {
  const s = layout.spots.get(id);
  return { x: s.x, y: style === 'garden' ? layout.height - s.y : s.y, scale: 1, depth: 0 };
};

// Wraps the tree round an upside-down cone that grows upwards, then looks at it from the front.
export function spaceSpot(layout, turn, tilt) {
  const around = layout.width + 190;
  const radius = radiusOf(layout);
  const eye = 1500 + radius * 2;
  const flat = (x, y, z) => {
    const deep = z * Math.cos(tilt) - y * Math.sin(tilt);
    const scale = eye / (eye - deep);
    return { x: layout.width / 2 + x * scale, y: layout.height / 2 + (y * Math.cos(tilt) + z * Math.sin(tilt)) * scale, scale: scale * (0.86 + 0.24 * (deep / radius)), depth: deep / radius };
  };
  const at = (id) => {
    const s = layout.spots.get(id);
    const wide = radius * (layout.levels > 1 ? 0.58 + 0.42 * (s.level / (layout.levels - 1)) : 1);
    const a = ((s.x - layout.width / 2) / around) * 2 * Math.PI + turn;
    return flat(Math.sin(a) * wide, layout.height / 2 - s.y, Math.cos(a) * wide);
  };
  at.flat = flat;
  // A spot in the garden itself, which turns with the tree.
  at.point = (x, y, z) => flat(x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn));
  return at;
}

// A still drawing with everyone in place, for posters and previews.
export function stillTree(family, layout, style, view, turn = 0.35) {
  const at = style === 'space' ? spaceSpot(layout, turn, 0.2) : flatSpot(layout, style);
  const root = svg('g');
  const { nodes } = drawPeople(family, layout, style, view);
  const { back, leaves } = drawScenery(layout, style, at);
  const wires = svg('g');
  for (const line of drawLines(layout, style, at)) wires.append(svg('path', line));
  root.append(back, wires);
  if (leaves) root.append(leaves);
  const spots = [...nodes].map(([id, node]) => ({ id, node, ...at(id) })).sort((a, b) => a.depth - b.depth);
  for (const s of spots) {
    s.node.setAttribute('transform', `translate(${s.x} ${s.y}) scale(${s.scale})`);
    if (style === 'space') s.node.setAttribute('opacity', Math.min(1, 0.72 + 0.28 * (s.depth + 1)));
    root.append(s.node);
  }
  const xs = spots.map((s) => s.x);
  const ys = spots.map((s) => s.y);
  const pad = style === 'code' ? 165 : 78;
  if (style === 'space') {
    const [r, floor] = [moonOf(layout) + 16, layout.height / 2 + floorOf(layout)];
    const box = { x: layout.width / 2 - r, y: layout.height / 2 - 6 - r, right: layout.width / 2 + r, bottom: floor + 90 };
    return { root, box: { ...box, width: box.right - box.x, height: box.bottom - box.y } };
  }
  const box = { x: Math.min(...xs) - pad, y: Math.min(...ys) - (style === 'garden' ? 72 : 50), right: Math.max(...xs) + 78, bottom: Math.max(...ys) + (style === 'garden' ? 136 : 90) };
  return { root, box: { ...box, width: box.right - box.x, height: box.bottom - box.y } };
}
