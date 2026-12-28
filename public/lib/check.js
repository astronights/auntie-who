// The title check: one big made-up family with a relative of every kind, and what people
// say about each title. It never touches a real family.

// `me` is 'm' or 'f', because some titles depend on who is speaking and whose husband or wife it is.
export function bigFamily(me) {
  const people = [];
  const couples = [];
  const add = (id, name, sex, parents = [], birthOrder = null) => { people.push({ id, name, sex, parents, birthOrder }); return id; };
  const marry = (a, b) => couples.push([a, b]);
  const partner = (of, sex) => { marry(of, add(`${of}-spouse`, sex === 'm' ? 'His wife' : 'Her husband', sex === 'm' ? 'f' : 'm')); return [of, `${of}-spouse`]; };
  const [theirs, spouse] = me === 'm' ? ['Wife’s', 'Your wife'] : ['Husband’s', 'Your husband'];
  // Brothers and sisters round one person: older ones first. The youngest brother is not married.
  const siblings = (key, whose, parents) => ({
    before: () => [['b1', 'brother', 'm', 1], ['z1', 'sister', 'f', 2]].map(([k, word, sex, n]) => partner(add(`${key}-${k}`, `${whose} ${word}`, sex, parents, n), sex)),
    after: () => [['b2', 'brother', 'm', 4], ['z2', 'sister', 'f', 5]].map(([k, word, sex, n]) => partner(add(`${key}-${k}`, `${whose} ${word}`, sex, parents, n), sex)).concat([[add(`${key}-b3`, `${whose} brother`, 'm', parents, 6)]]),
  });
  const withParents = (key, whose, sex, name) => {
    const parents = [add(`${key}-f`, `${whose} dad`, 'm'), add(`${key}-m`, `${whose} mum`, 'f')];
    marry(...parents);
    const round = siblings(key, whose, parents);
    const older = round.before();
    add(key, name, sex, parents, 3);
    return { older, younger: round.after() };
  };
  add('great-f', 'Great-grandpa', 'm');
  marry('great-f', add('great-m', 'Great-grandma', 'f'));
  const dad = withParents('dad', 'Dad’s', 'm', 'Dad');
  Object.assign(people.find((p) => p.id === 'dad-f'), { parents: ['great-f', 'great-m'], birthOrder: 1 });
  const mum = withParents('mum', 'Mum’s', 'f', 'Mum');
  marry('dad', 'mum');
  add('dad-b1-c1', 'Cousin', 'm', dad.older[0], 1);
  add('dad-z2-c1', 'Cousin', 'f', dad.younger[1], 1);
  add('mum-b1-c1', 'Cousin', 'f', mum.older[0], 1);
  add('mum-z2-c1', 'Cousin', 'm', mum.younger[1], 1);
  const mine = siblings('me', 'Your', ['dad', 'mum']);
  const elders = mine.before();
  add('me', 'You', me, ['dad', 'mum'], 3);
  const younger = mine.after();
  add('me-b1-c1', 'Nephew', 'm', elders[0], 1);
  add('me-z2-c1', 'Niece', 'f', younger[1], 1);
  withParents('spouse', theirs, me === 'm' ? 'f' : 'm', spouse);
  marry('me', 'spouse');
  const son = partner(add('son', 'Your son', 'm', ['me', 'spouse'], 1), 'm');
  const daughter = partner(add('daughter', 'Your daughter', 'f', ['me', 'spouse'], 2), 'f');
  add('son-c1', 'Grandson', 'm', son, 1);
  add('daughter-c1', 'Granddaughter', 'f', daughter, 1);
  const older = [['dad-b1-c1', 'me'], ['mum-b1-c1', 'me'], ['me', 'dad-z2-c1'], ['me', 'mum-z2-c1']];
  return { people, couples, older, titles: [] };
}

// Names one line of a title file. It has the word in it, so a changed word starts again from nothing.
export const titleKey = (rule) => [rule.paths[0], rule.by, rule.age, rule.married && 'married', rule.text].filter(Boolean).join('|');

export const ANSWERS = ['right', 'other', 'unsure'];
export const AGREE_FROM = 5;
// Enough people agree, and hardly anybody says otherwise.
export const agreed = ({ right, other }) => right >= AGREE_FROM && right >= other * 5;
