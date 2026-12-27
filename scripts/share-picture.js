// Draws the picture shown when a link is shared, and the phone icons.
// Needs Playwright, and the site running: npm start, then node scripts/share-picture.js
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../public/', import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto('http://localhost:3000/privacy');
await page.evaluate(async () => {
  const { svg, seal, SIDES, SANS, TITLE, COLOURS } = await import('/tree/draw.js');
  const { config } = await import('/config.js');
  const gold = '#d9a441';
  // Words from more than one language, hung at different heights.
  const words = [['伯伯', 'father', 170, 190], ['बुआ', 'close', 385, 130], ['舅舅', 'mother', 600, 205], ['मौसी', 'father', 815, 130], ['姑姑', 'close', 1030, 190]];
  await Promise.all([document.fonts.load(`600 27px ${TITLE}`, words.map((w) => w[0]).join('')), document.fonts.load('800 90px Figtree', 'A')]);
  const root = svg('svg', { viewBox: '0 0 1200 630', width: 1200, height: 630 });
  root.append(svg('rect', { width: 1200, height: 630, fill: COLOURS.red.night }), svg('rect', { x: 60, y: 34, width: 1080, height: 12, rx: 6, fill: gold }));
  for (const [text, side, x, y] of words) {
    root.append(svg('path', { d: `M${x} 40V${y - 70}`, stroke: gold, 'stroke-width': 3 }));
    const g = seal(text, { fill: SIDES[side].bright, ring: gold, ink: '#3d0a10', shape: 'lantern' });
    g.setAttribute('transform', `translate(${x} ${y}) scale(1.75)`);
    root.append(g);
  }
  const line = (text, y, size, weight, fill) => { const t = svg('text', { x: 600, y, 'font-size': size, 'font-weight': weight, fill, 'text-anchor': 'middle', 'font-family': SANS }); t.textContent = text; root.append(t); };
  line(config.headline, 442, 124, 800, '#fff');
  line('Know what to call every relative', 516, 44, 600, '#f6dfb4');
  line(location.hostname === 'localhost' ? 'auntiewho.fyi' : location.hostname, 584, 30, 600, gold);
  document.body.replaceChildren(root);
  document.body.style.margin = 0;
});
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}share.png` });
// Phones round the corners themselves, so the icon fills its square.
for (const size of [180, 192]) {
  await page.setViewportSize({ width: size, height: size });
  await page.evaluate(async (px) => {
    const art = new DOMParser().parseFromString(await (await fetch('/icon.svg')).text(), 'image/svg+xml').documentElement;
    art.setAttribute('width', px);
    art.setAttribute('height', px);
    art.querySelector('rect').setAttribute('rx', 0);
    art.style.display = 'block';
    document.body.replaceChildren(document.importNode(art, true));
  }, size);
  await page.screenshot({ path: `${out}icon-${size}.png` });
}
await browser.close();
