// The live tree: tap people, drag to move, pinch or use the buttons to zoom, spin in 3D.
import { layoutFamily, radiusOf } from './layout.js';
import { drawPeople, drawLines, drawScenery, flatSpot, spaceSpot, placeSign, svg, STYLES, paperOf, heightOf } from './draw.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Tree {
  // embedded: part of a longer page, so up and down must still scroll the page.
  // onsign: what tapping the family's name does, if anything.
  constructor(box, { onpick, onsign, embedded = false }) {
    Object.assign(this, { box, onpick, onsign, embedded, camera: { x: 0, y: 0, zoom: 1 }, turn: 0.4, tilt: 0.2, known: new Set(), pointers: new Map() });
    this.svg = svg('svg', { class: 'tree', role: 'group', 'aria-label': 'Family tree' });
    this.world = svg('g');
    this.svg.append(this.world);
    box.append(this.svg);
    this.resize = new ResizeObserver(() => { if (this.layout && box.clientWidth) this.frame(!this.placed, this.whole); });
    this.resize.observe(box);
    this.listen();
  }

  show({ family, style, view, name }) {
    const sameFamily = family === this.family;
    const sameStyle = style === this.style;
    const newViewer = view.viewer !== this.view?.viewer;
    Object.assign(this, { family, style, view, name });
    if (!sameFamily) this.layout = layoutFamily(family);
    this.box.dataset.look = style;
    this.box.style.background = paperOf(style);
    const { nodes } = drawPeople(family, this.layout, style, view);
    this.nodes = nodes;
    this.wires = svg('g');
    const scenery = drawScenery(this.layout, style, style === 'space' ? spaceSpot(this.layout, this.turn, this.tilt) : flatSpot(this.layout, style));
    const focused = this.crowd?.contains(document.activeElement) && document.activeElement.dataset.id;
    this.scenery = scenery;
    this.crowd = svg('g');
    for (const [id, node] of nodes) {
      const person = family.people.find((p) => p.id === id);
      if (!person.hidden) {
        node.setAttribute('role', 'button');
        node.setAttribute('tabindex', '0');
        const label = view.label?.(person);
        node.setAttribute('aria-label', `${person.name}${view.viewer === id ? ', you' : label?.title ? `, ${label.title}` : ''}`);
        node.classList.add('tap');
      }
      if (!this.known.has(id) && this.known.size) node.classList.add('new');
      // Titles turn over one after another, spreading out from whoever is speaking.
      if (newViewer && view.viewer) {
        const [a, b] = [this.layout.spots.get(view.viewer), this.layout.spots.get(id)];
        const wait = Math.hypot(a.x - b.x, a.y - b.y) * 0.45;
        for (const t of node.querySelectorAll('.title')) { t.classList.add('flip'); t.style.animationDelay = `${wait}ms`; }
      }
      this.crowd.append(node);
    }
    this.known = new Set(nodes.keys());
    this.world.replaceChildren(scenery.back, this.wires, ...(scenery.leaves ? [scenery.leaves] : []), this.crowd);
    this.nameplate = null;
    this.rename(name);
    this.place();
    if (!sameStyle || !this.placed) this.frame(true);
    else if (!sameFamily || view.selected || newViewer) this.frame(false);
    this.spin(style === 'space');
    if (focused) nodes.get(focused)?.focus({ preventScroll: true });
  }

  // Draws the name again on its own, so it can change while it is being typed.
  rename(name) {
    this.name = name;
    const old = this.nameplate?.node;
    // The small front page tree has no room to spare on a phone.
    this.nameplate = this.embedded && this.box.clientWidth < 620 ? null : placeSign(name, this.layout, this.style, this.tilt);
    old?.remove();
    if (!this.nameplate) return;
    const { node } = this.nameplate;
    if (this.onsign) { node.classList.add('tap-sign'); node.setAttribute('role', 'button'); node.setAttribute('tabindex', '0'); node.setAttribute('aria-label', `${name}. Change the name`); }
    this.world.append(node);
  }

  place() {
    const at = this.style === 'space' ? spaceSpot(this.layout, this.turn, this.tilt) : flatSpot(this.layout, this.style);
    this.at = at;
    if (this.style === 'space') {
      this.scenery.move(at);
      if (this.nameplate && this.signTilt !== this.tilt) { this.signTilt = this.tilt; this.rename(this.name); }
    }
    const lines = drawLines(this.layout, this.style, at);
    while (this.wires.childNodes.length < lines.length) this.wires.append(svg('path'));
    lines.forEach((line, i) => { for (const [k, v] of Object.entries(line)) if (v !== undefined) this.wires.childNodes[i].setAttribute(k, v); });
    const spots = [...this.nodes].map(([id, node]) => ({ node, ...at(id) }));
    for (const s of spots) {
      s.node.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${s.scale.toFixed(3)})`);
      if (this.style === 'space') s.node.setAttribute('opacity', clamp(0.35 + 0.65 * (s.depth + 0.9), 0.35, 1).toFixed(2));
    }
    if (this.style === 'space') {
      // Nearer people are drawn last. Moving elements loses keyboard focus, so only when needed.
      const order = spots.sort((a, b) => a.depth - b.depth).map((s) => s.node);
      if (order.some((n, i) => this.crowd.childNodes[i] !== n) && !this.crowd.contains(document.activeElement)) this.crowd.append(...order);
    }
  }

  // Puts everyone in view, or moves to the chosen person when the tree is large.
  frame(jump, whole = false) {
    this.whole = whole; // Kept for when the space for the tree changes size.
    const w = this.box.clientWidth;
    const full = this.box.clientHeight;
    if (!w || !full) return;
    this.svg.setAttribute('viewBox', `0 0 ${w} ${full}`);
    // On a phone the front page's panel lies over the bottom of the tree.
    const over = this.covered?.() ?? 0;
    const h = full - over + (over ? 40 : 0);
    const { layout } = this;
    const room = this.nameplate ?? { above: 0, below: 0, width: 0 };
    const space = this.style === 'space';
    const radius = radiusOf(layout);
    const wide = Math.max(room.width + 40, space ? radius * 2.24 + 60 : layout.width + (this.style === 'code' ? 260 : 170));
    const above = (STYLES[this.style].above ?? 50) + room.above;
    const below = (STYLES[this.style].below ?? 90) + room.below;
    const high = heightOf(layout, this.style);
    const tall = high + (space ? 355 + room.below : above + below + 10);
    const top = 16;
    const all = Math.min(w / wide, (h - top - 66) / tall, 1);
    const focus = this.view.selected ?? this.view.viewer;
    // The front page still scrolls up and down, so there the tree only moves sideways and
    // every generation has to fit.
    const readable = this.embedded && w >= 820 ? Math.min(all, 0.66) : this.embedded ? Math.max(all, Math.min(0.85, (full - 150) / tall)) : w < 620 ? 0.7 : 0.66;
    const middle = { x: layout.width / 2 - (this.style === 'code' ? 40 : 0), y: high / 2 + (space ? 32 + room.below / 2 : (below - above) / 2) };
    // Where the people themselves are, without the space kept round them.
    this.people = space
      ? { left: middle.x - wide / 2, right: middle.x + wide / 2, top: middle.y - tall / 2, bottom: middle.y + tall / 2, w, h }
      : { left: -45, right: layout.width + 45, top: -50, bottom: high + 60, w, h };
    let zoom = all;
    let centre = middle;
    if (!whole && all < readable && !(space && this.embedded)) {
      zoom = jump || !this.placed ? readable : Math.max(this.camera.zoom, readable);
      const spot = focus && layout.spots.has(focus) ? this.at(focus) : middle;
      // Stay within the tree when it nearly fits.
      const hold = (value, size, seen) => (seen >= size ? size / 2 : clamp(value, seen / 2 - 20, size - seen / 2 + 20));
      centre = {
        x: hold(spot.x + wide / 2 - middle.x, wide, w / zoom) - wide / 2 + middle.x,
        y: hold(spot.y + 30 + tall / 2 - middle.y, tall, (h - top - 66) / zoom) - tall / 2 + middle.y,
      };
      // In 3D the chosen person turns to the front, so only the height matters.
      if (space) centre.x = middle.x;
    }
    const target = { zoom, x: w / 2 - centre.x * zoom, y: top + (h - top - 66) / 2 - centre.y * zoom };
    this.move(target, jump || !this.placed);
    this.placed = true;
  }

  move(target, jump) {
    cancelAnimationFrame(this.moving);
    const apply = () => {
      const { x, y, zoom } = this.camera;
      this.world.setAttribute('transform', `translate(${x} ${y}) scale(${zoom})`);
      const p = this.people;
      this.seesAll = (x + p.left * zoom > -12 && x + p.right * zoom < p.w + 12 && y + p.top * zoom > -12 && y + p.bottom * zoom < p.h + 12);
      this.onview?.();
    };
    if (jump || calm.matches) { this.camera = target; apply(); return; }
    const from = { ...this.camera };
    const start = performance.now();
    const tick = (now) => {
      const t = clamp((now - start) / 450, 0, 1);
      const e = 1 - (1 - t) ** 3;
      for (const k of ['x', 'y', 'zoom']) this.camera[k] = from[k] + (target[k] - from[k]) * e;
      apply();
      if (t < 1) this.moving = requestAnimationFrame(tick);
    };
    this.moving = requestAnimationFrame(tick);
  }

  zoomBy(factor, x = this.box.clientWidth / 2, y = this.box.clientHeight / 2, jump = false) {
    const zoom = clamp(this.camera.zoom * factor, 0.15, 2.5);
    const f = zoom / this.camera.zoom;
    this.move({ zoom, x: x - (x - this.camera.x) * f, y: y - (y - this.camera.y) * f }, jump);
  }

  // Turns slowly until someone takes hold of it, and brings the chosen person to the front.
  spin(on) {
    cancelAnimationFrame(this.spinning);
    if (!on) return;
    const chosen = this.view.selected ?? (this.held ? null : this.view.viewer);
    if (chosen && chosen !== this.facing) {
      this.facing = chosen;
      const goal = -((this.layout.spots.get(chosen).x - this.layout.width / 2) / (this.layout.width + 190)) * 2 * Math.PI;
      const from = this.turn;
      const way = Math.atan2(Math.sin(goal - from), Math.cos(goal - from));
      if (calm.matches) { this.turn = from + way; this.place(); return; }
      const start = performance.now();
      const swing = (now) => {
        const t = clamp((now - start) / 700, 0, 1);
        this.turn = from + way * (1 - (1 - t) ** 3);
        this.place();
        this.spinning = requestAnimationFrame(t < 1 ? swing : () => this.spin(true));
      };
      this.spinning = requestAnimationFrame(swing);
      return;
    }
    if (calm.matches || this.held) return;
    let last = performance.now();
    const tick = (now) => {
      if (!this.box.isConnected) return;
      if (!this.view.selected && !document.hidden && !this.crowd.contains(document.activeElement)) { this.turn += Math.min(now - last, 50) * 0.00016; this.place(); }
      last = now;
      this.spinning = requestAnimationFrame(tick);
    };
    this.spinning = requestAnimationFrame(tick);
  }

  listen() {
    const { svg: el, pointers } = this;
    const pick = (event) => {
      const id = event.target.closest?.('.tap')?.dataset.id;
      if (id) this.onpick(id);
      else if (event.target.closest?.('.tap-sign')) this.onsign();
    };
    el.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(event); } });
    el.addEventListener('click', (event) => { if (!this.dragged) pick(event); });
    el.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) { this.dragged = false; this.travel = 0; }
      cancelAnimationFrame(this.moving);
    });
    addEventListener('pointermove', (event) => {
      const was = pointers.get(event.pointerId);
      if (!was) return;
      const now = { x: event.clientX, y: event.clientY };
      const others = [...pointers].filter(([id]) => id !== event.pointerId).map(([, p]) => p);
      pointers.set(event.pointerId, now);
      const [dx, dy] = [now.x - was.x, now.y - was.y];
      this.travel += Math.abs(dx) + Math.abs(dy);
      if (this.travel < 7) return;
      this.dragged = true;
      if (others.length) {
        const [o] = others;
        const box = el.getBoundingClientRect();
        const far = (p) => Math.hypot(p.x - o.x, p.y - o.y) || 1;
        this.zoomBy(far(now) / far(was), (now.x + o.x) / 2 - box.left, (now.y + o.y) / 2 - box.top, true);
      } else if (this.style === 'space') {
        this.held = true;
        cancelAnimationFrame(this.spinning);
        this.turn += dx * 0.008;
        if (!this.embedded || event.pointerType === 'mouse') this.tilt = clamp(this.tilt + dy * 0.004, 0.02, 0.6);
        this.place();
      } else {
        this.move({ ...this.camera, x: this.camera.x + dx, y: this.camera.y + (this.embedded && event.pointerType !== 'mouse' ? 0 : dy) }, true);
      }
    });
    const end = (event) => pointers.delete(event.pointerId);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    el.addEventListener('wheel', (event) => {
      if (this.embedded && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const box = el.getBoundingClientRect();
      this.zoomBy(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX - box.left, event.clientY - box.top, true);
    }, { passive: false });
  }
}
