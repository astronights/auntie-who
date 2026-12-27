// The family's name, made part of each design. `kit` holds the brushes from draw.js.
// Every sign is drawn round 0,0 and says how much room it needs above or below the tree.
const FONT = 30;

export function drawSign(name, style, { width, reach, tilt = 0.2 }, kit) {
  const { svg, text, measure, fit, flower, fonts, inks, theme, streams } = kit;
  // A wide tree is shown smaller, so its sign is larger, to stay readable.
  const k = Math.min(3, Math.max(1, width / 620));
  const most = Math.max(width - 70, 430);
  const code = style === 'code';
  const weight = code ? 600 : 800;
  const family = code ? fonts.mono : fonts.name;
  const words = code ? `const family = "${name}";` : name;
  const natural = measure(words, (code ? 22 : FONT) * k, weight, family);
  const size = (code ? 22 : FONT) * k * Math.max(0.5, Math.min(1, most / natural));
  const shown = fit(words, size, weight, most, family);
  const long = measure(shown, size, weight, family);
  const node = svg('g', { class: 'family-sign' });
  const write = (fill, y, props) => text(shown, { y, 'font-size': size, 'font-weight': weight, fill, 'font-family': family, ...props });
  const pad = 30 * k;
  const half = long / 2 + pad;
  // Cords and posts have to meet the beam or the ground, however short that is.
  const post = Math.min(half * 0.72, reach - 8);
  const art = (html) => node.append(svg('g', { 'aria-hidden': 'true' }, html));
  const done = (room, w = half * 2) => ({ node, room: room * k, width: w });

  if (style === 'lantern') {
    // A name board over a doorway, with the beam hung under it.
    const [top, foot] = [-86 * k, -30 * k];
    art(`<path d="M${-post} ${foot}V0M${post} ${foot}V0" stroke="${inks.gold}" stroke-width="${2.4 * k}"/>
      <rect x="${-half}" y="${top}" width="${half * 2}" height="${foot - top}" rx="${7 * k}" fill="${inks.gold}"/>
      <rect x="${-half + 4 * k}" y="${top + 4 * k}" width="${half * 2 - 8 * k}" height="${foot - top - 8 * k}" rx="${4 * k}" fill="${theme.night}"/>
      <rect x="${-half + 8 * k}" y="${top + 8 * k}" width="${half * 2 - 16 * k}" height="${foot - top - 16 * k}" rx="${2 * k}" fill="none" stroke="${inks.gold}" stroke-width="${k}"/>
      ${flower(-half, (top + foot) / 2, 1.5 * k, theme.flowers[0])}${flower(half, (top + foot) / 2, 1.5 * k, theme.flowers[0])}`);
    node.append(write('#ffe9bd', (top + foot) / 2 + size * 0.35));
    return done(100);
  }
  if (style === 'river') {
    // The name floats on the water that everyone comes down from.
    const line = (y, w, rise) => { const step = w / 2; return `M${-w} ${y}q${step / 2} ${-rise} ${step} 0t${step} 0t${step} 0t${step} 0`; };
    art(streams.slice(0, 3).map((c, i) => `<path d="${line((-30 + i * 11) * k, half * (1.12 - i * 0.2), 13 * k)}" fill="none" stroke="${c}" stroke-width="${6 * k}" stroke-linecap="round" opacity="${0.75 - i * 0.12}"/>`).join(''));
    node.append(write(inks.ink, -48 * k));
    return done(90, half * 2.3);
  }
  if (style === 'metro') {
    // An enamel station sign, with the colours of the lines that stop here.
    const [top, foot] = [-74 * k, -20 * k];
    art(`<rect x="${-half}" y="${top}" width="${half * 2}" height="${foot - top}" rx="${8 * k}" fill="${inks.ink}"/>
      ${streams.slice(0, 3).map((c, i) => `<rect x="${-half + 14 * k + i * (half * 2 - 28 * k) / 3}" y="${foot - 11 * k}" width="${(half * 2 - 28 * k) / 3 - 3 * k}" height="${5 * k}" rx="${2.5 * k}" fill="${c}"/>`).join('')}`);
    node.append(write('#fff', top + 21 * k + size * 0.35));
    return done(86);
  }
  if (code) {
    // The first line of the file.
    const t = write('#f3e9ec', -26 * k);
    const cut = shown.indexOf('"');
    t.textContent = '';
    const part = (value, fill) => { const s = svg('tspan', { fill }); s.textContent = value; t.append(s); };
    const end = shown.endsWith('";') ? -1 : shown.length;
    if (cut < 0) part(shown, '#b3a8ff');
    else { part(shown.slice(0, cut), '#b3a8ff'); part(shown.slice(cut, end), '#f3c65f'); part(shown.slice(end === -1 ? -1 : shown.length), '#f3e9ec'); }
    node.append(t);
    return done(60, long);
  }
  if (style === 'garden') {
    // A wooden name plate at the foot of the tree.
    const [top, foot] = [16 * k, 70 * k];
    art(`<path d="M${-post} 0V${top}M${post} 0V${top}" stroke="${inks.bark}" stroke-width="${5 * k}"/>
      <rect x="${-half}" y="${top}" width="${half * 2}" height="${foot - top}" rx="${9 * k}" fill="${inks.bark}"/>
      <rect x="${-half + 6 * k}" y="${top + 6 * k}" width="${half * 2 - 12 * k}" height="${foot - top - 12 * k}" rx="${5 * k}" fill="none" stroke="${inks.gold}" stroke-width="${1.4 * k}"/>
      ${flower(-half + 3 * k, top + 3 * k, 1.5 * k, theme.flowers[0])}${flower(-half + 21 * k, top - 2 * k, k, theme.flowers[1])}${flower(half - 3 * k, foot - 3 * k, 1.3 * k, theme.flowers[0])}`);
    node.append(write('#fff3dc', (top + foot) / 2 + size * 0.35));
    return done(82);
  }
  if (style === 'space') {
    // Lettering set round the front edge of the garden.
    const id = `edge-${kit.next()}`;
    const bend = Math.min(half * 0.3, 60 * k) * (0.5 + tilt * 2.5);
    art(`<path id="${id}" d="M${-half * 1.1} ${10 * k}Q0 ${10 * k + bend * 2} ${half * 1.1} ${10 * k}" fill="none"/>
      <path d="M${-half * 1.1} ${24 * k}Q0 ${24 * k + bend * 2} ${half * 1.1} ${24 * k}" fill="none" stroke="${inks.gold}" stroke-width="${2.5 * k}" stroke-linecap="round"/>`);
    const t = write(inks.ink, undefined);
    const on = svg('textPath', { href: `#${id}`, startOffset: '50%' });
    on.textContent = shown;
    t.textContent = '';
    t.append(on);
    node.append(t);
    return done(30 + (bend * 1.1) / k);
  }
  // Classic: a plain heading over a gold rule.
  art(`<path d="M${-half} ${-20 * k}H${-10 * k}M${10 * k} ${-20 * k}H${half}" stroke="${inks.gold}" stroke-width="${2 * k}"/><path d="M0 ${-26 * k}l${6 * k} ${6 * k}l${-6 * k} ${6 * k}l${-6 * k} ${-6 * k}z" fill="${inks.gold}"/>`);
  node.append(write(inks.ink, -40 * k));
  return done(76);
}
