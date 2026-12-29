// Decides where everyone stands in the tree. Pure arithmetic, no drawing.
// Generations are rows. Couples stand together, brothers and sisters oldest first.
export const PARTNER_GAP = 118; // between husband and wife
export const GAP = 136; // between everyone else
export const ROW = 186;

// How wide the 3D tree is, from its middle.
export const radiusOf = (layout) => Math.max(170, (layout.width + 190) / (2 * Math.PI) * 1.55);

function generations(family) {
  const links = new Map(family.people.map((p) => [p.id, []]));
  for (const p of family.people) for (const q of p.parents) { links.get(p.id).push([q, -1]); links.get(q).push([p.id, 1]); }
  for (const [a, b] of family.couples) { links.get(a).push([b, 0]); links.get(b).push([a, 0]); }
  const level = new Map();
  for (const { id } of family.people) {
    if (level.has(id)) continue;
    const group = [id];
    level.set(id, 0);
    for (let i = 0; i < group.length; i++) {
      for (const [next, step] of links.get(group[i])) if (!level.has(next)) { level.set(next, level.get(group[i]) + step); group.push(next); }
    }
    const top = Math.min(...group.map((x) => level.get(x)));
    for (const x of group) level.set(x, level.get(x) - top);
  }
  return level;
}

// Moves blocks as little as possible so that none overlap, keeping their order.
function spread(blocks, wanted) {
  let offset = 0;
  const pools = [];
  blocks.forEach((b, i) => {
    if (i) offset += blocks[i - 1].width / 2 + GAP + b.width / 2;
    b.offset = offset;
    let pool = { sum: wanted[i] - offset, n: 1, blocks: [b] };
    while (pools.length && pools.at(-1).sum / pools.at(-1).n > pool.sum / pool.n) {
      const last = pools.pop();
      pool = { sum: last.sum + pool.sum, n: last.n + pool.n, blocks: [...last.blocks, ...pool.blocks] };
    }
    pools.push(pool);
  });
  for (const pool of pools) for (const b of pool.blocks) b.x = pool.sum / pool.n + b.offset;
}

export function layoutFamily(family) {
  const level = generations(family);
  const byId = new Map(family.people.map((p) => [p.id, p]));
  const childrenOf = (id) => family.people.filter((p) => p.parents.includes(id)).map((p) => p.id);

  // A block is a person, or people joined by marriage in the same generation.
  const blockOf = new Map();
  const blocks = [];
  for (const { id } of family.people) {
    if (blockOf.has(id)) continue;
    const members = [id];
    for (let i = 0; i < members.length; i++) {
      for (const [a, b] of family.couples) {
        const other = a === members[i] ? b : b === members[i] ? a : null;
        if (other && !members.includes(other) && level.get(other) === level.get(id)) members.push(other);
      }
    }
    // Someone married twice stands between their partners.
    if (members.length > 2) {
      const partners = (m) => family.couples.filter((c) => c.includes(m)).map((c) => c.find((x) => x !== m)).filter((x) => members.includes(x));
      const line = [];
      const walk = (m) => { if (line.includes(m)) return; line.push(m); partners(m).forEach(walk); };
      walk(members.find((m) => partners(m).length === 1) ?? id);
      members.splice(0, members.length, ...line);
    }
    const block = { members, level: level.get(id), width: (members.length - 1) * PARTNER_GAP, x: 0 };
    for (const m of members) blockOf.set(m, block);
    blocks.push(block);
  }
  const rows = [];
  for (const b of blocks) (rows[b.level] ??= []).push(b);
  for (let i = 0; i < rows.length; i++) rows[i] ??= [];

  // Lines to draw: one for each set of brothers and sisters, one for each couple.
  const groups = new Map();
  for (const p of family.people) {
    if (!p.parents.length) continue;
    const key = [...p.parents].sort().join();
    if (!groups.has(key)) groups.set(key, { parents: p.parents, children: [] });
    groups.get(key).children.push(p.id);
  }

  const xOf = (id) => { const b = blockOf.get(id); return b.x + b.members.indexOf(id) * PARTNER_GAP - b.width / 2; };
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const fromParents = (b) => {
    const spots = b.members.flatMap((m, i) => (byId.get(m).parents.length ? [mean(byId.get(m).parents.map(xOf)) - (i * PARTNER_GAP - b.width / 2)] : []));
    return spots.length ? mean(spots) : null;
  };
  const fromChildren = (b) => {
    const spots = b.members.flatMap((m) => childrenOf(m).map(xOf));
    return spots.length ? mean(spots) : null;
  };
  const birth = (b) => Math.min(...b.members.map((m) => (byId.get(m).parents.length && byId.get(m).birthOrder) || 99));
  const sortRow = (row, want) => {
    const key = new Map(row.map((b, i) => [b, [want(b) ?? b.x, i]]));
    row.sort((a, b) => {
      const d = key.get(a)[0] - key.get(b)[0];
      return Math.abs(d) > 1 ? d : birth(a) - birth(b) || key.get(a)[1] - key.get(b)[1];
    });
  };
  // Husband and wife swap places when that brings each closer to their own parents.
  const turn = (b) => {
    if (b.members.length !== 2) return;
    const [l, r] = b.members.map((m) => (byId.get(m).parents.length ? mean(byId.get(m).parents.map(xOf)) : null));
    if ((l !== null && r !== null && l > r) || (l === null && r !== null && r < b.x - 1) || (r === null && l !== null && l > b.x + 1)) b.members.reverse();
  };
  const place = (row, want) => spread(row, row.map((b) => want(b) ?? b.x));
  const crossings = () => {
    let n = 0;
    for (let g = 1; g < rows.length; g++) {
      const lines = rows[g].flatMap((b) => b.members.flatMap((m) => (byId.get(m).parents.length ? [[mean(byId.get(m).parents.map(xOf)), xOf(m)]] : [])));
      for (let i = 0; i < lines.length; i++) for (let j = 0; j < i; j++) if ((lines[i][0] - lines[j][0]) * (lines[i][1] - lines[j][1]) < 0) n++;
    }
    // Someone standing between brothers and sisters who is not one of them, or married to one.
    for (const { children } of groups.values()) {
      const xs = children.map(xOf);
      const mine = new Set(children.map((c) => blockOf.get(c)));
      n += rows[level.get(children[0])].filter((b) => !mine.has(b) && b.x > Math.min(...xs) && b.x < Math.max(...xs)).length;
    }
    return n;
  };

  // Pairs of brothers and sisters where the younger one stands first.
  const disorder = () => [...groups.values()].reduce((sum, { children }) => {
    const known = children.filter((c) => byId.get(c).birthOrder);
    return sum + known.reduce((n, a) => n + known.filter((b) => byId.get(a).birthOrder < byId.get(b).birthOrder && xOf(a) > xOf(b)).length, 0);
  }, 0);

  rows.forEach((row) => { row.forEach((b, i) => { b.x = i * GAP * 2; }); });
  let best = null;
  for (let pass = 0; pass < 14; pass++) {
    for (let g = rows.length - 2; g >= 0; g--) { sortRow(rows[g], fromChildren); place(rows[g], fromChildren); }
    for (let g = 1; g < rows.length; g++) { sortRow(rows[g], fromParents); rows[g].forEach(turn); place(rows[g], fromParents); }
    const n = crossings();
    if (!best || n < best.n) best = { n, rows: rows.map((r) => [...r]), members: new Map(blocks.map((b) => [b, [...b.members]])), x: new Map(blocks.map((b) => [b, b.x])) };
  }
  best.rows.forEach((r, i) => { rows[i] = r; });
  for (const b of blocks) { b.members = best.members.get(b); b.x = best.x.get(b); }
  // Try moving one block at a time while that helps.
  const settle = (passes) => {
    for (let pass = 0; pass < passes; pass++) {
      for (let g = rows.length - 2; g >= 0; g--) place(rows[g], fromChildren);
      for (let g = 1; g < rows.length; g++) place(rows[g], fromParents);
    }
  };
  settle(6);
  let tangles = crossings();
  let wrong = disorder();
  // Fewer crossed lines come first, then the oldest first.
  for (let round = 0; (tangles || wrong) && round < 4; round++) {
    let moved = false;
    for (const row of rows) {
      for (const block of [...row]) {
        if (!tangles && !wrong) break;
        const from = row.indexOf(block);
        const xs = blocks.map((b) => b.x);
        let found = null;
        for (let to = 0; to < row.length; to++) {
          if (from === to) continue;
          row.splice(to, 0, row.splice(from, 1)[0]);
          settle(4);
          const n = crossings();
          const w = disorder();
          const than = found ?? { n: tangles, w: wrong };
          if (n < than.n || (n === than.n && w < than.w)) found = { n, w, to, xs: blocks.map((b) => b.x) };
          row.splice(from, 0, row.splice(to, 1)[0]);
          blocks.forEach((b, i) => { b.x = xs[i]; });
        }
        if (!found) continue;
        row.splice(found.to, 0, row.splice(from, 1)[0]);
        blocks.forEach((b, i) => { b.x = found.xs[i]; });
        tangles = found.n;
        wrong = found.w;
        moved = true;
      }
    }
    if (!moved) break;
  }
  // Settle: parents over their children, children under their parents.
  settle(30);
  for (let g = rows.length - 2; g >= 0; g--) place(rows[g], (b) => { const c = fromChildren(b); const p = fromParents(b); return c === null ? p : p === null ? c : (c + p) / 2; });

  // People with no children have nothing below to line up with, so put them right under their parents.
  for (let g = 1; g < rows.length; g++) place(rows[g], (b) => (fromChildren(b) === null ? fromParents(b) : null));

  const xs = family.people.map((p) => xOf(p.id));
  const left = Math.min(...xs);
  const spots = new Map(family.people.map((p) => [p.id, { x: xOf(p.id) - left, y: level.get(p.id) * ROW, level: level.get(p.id) }]));

  return {
    unnamed: new Set(family.people.filter((p) => p.hidden).map((p) => p.id)),
    spots, levels: rows.length, width: Math.max(...xs) - left, height: (rows.length - 1) * ROW, groups: [...groups.values()], couples: family.couples, crossings: tangles,
  };
}
