// Matches a relation against one language's title file.
//
// In a title file, "paths" are written with the tokens in kinship.js plus these
// shorthands: P parent, B brother, Z sister, G any sibling, C child, E spouse.
// A rule can also ask for: age, whether the relative is 'older' or 'younger'; by, whether a
// man ('m') or a woman ('f') is speaking; married, true when the relative is known to be.
import { possiblePaths, fromSpouse, siblingPositions } from './kinship.js';

const SHORTHAND = {
  P: ['F', 'M'], B: ['oB', 'yB'], Z: ['oZ', 'yZ'], G: ['oB', 'yB', 'oZ', 'yZ'], C: ['S', 'D'], E: ['H', 'W'],
};

function matches(rule, { tokens, age, by, married }) {
  if (rule.age && rule.age !== age) return false;
  if (rule.by && rule.by !== by) return false;
  if (rule.married && !married) return false;
  return samePath(rule, tokens);
}

function samePath(rule, tokens) {
  return rule.paths.some((path) => {
    const pattern = path.split(' ');
    return pattern.length === tokens.length
      && pattern.every((p, i) => p === tokens[i] || SHORTHAND[p]?.includes(tokens[i]));
  });
}

const minds = (language) => language.titles.some((rule) => rule.by);
const ruleFor = (language, path) => language.titles.findIndex((rule) => matches(rule, path));

// A family's own word. It is either for one pair of people (from, to) or for
// everyone related in the same way (path, age).
const asTitle = (own) => ({ text: own.text, roman: own.roman, status: 'family' });

function ownWordForPath(language, own, path, rule) {
  return own.find((o) => {
    if (!o.path) return false;
    const other = { tokens: o.path.split(' '), age: o.age };
    // The word for one uncle on mum's side covers them all, as in the title file.
    if (rule >= 0) {
      const { by, age } = language.titles[rule];
      // Saved without saying who was speaking, from before this rule asked, so it is for both.
      return ruleFor(language, other) === rule || Boolean(by && (!age || age === o.age) && samePath(language.titles[rule], other.tokens));
    }
    return o.path === path.tokens.join(' ') && o.age === path.age;
  });
}

// status 'known': one title.
// status 'ask':   several possible titles, and `missing` says which facts decide.
// status 'none':  this language file does not cover the relation.
// `familyTitles` are the family's own words, which always win.
export function findTitle(language, relation, familyTitles = []) {
  const own = familyTitles.filter((t) => t.language === language.id);
  const forPair = own.find((t) => t.from === relation.viewer && t.to === relation.relative);
  if (forPair) return { status: 'known', title: asTitle(forPair), options: [asTitle(forPair)], missing: [], own: forPair };

  const { paths, missing } = possiblePaths(relation, { speaker: minds(language) });
  const found = paths.map((path) => {
    const rule = ruleFor(language, path);
    const word = ownWordForPath(language, own, path, rule);
    if (word) return { rule, title: asTitle(word), own: word };
    return rule >= 0 ? { rule, title: language.titles[rule] } : null;
  });

  if (found.every((f) => !f)) {
    const viaSpouse = language.followSpouse && fromSpouse(relation);
    if (viaSpouse) {
      const { own: _, ...result } = findTitle(language, viaSpouse, familyTitles);
      return result.status === 'none' ? result : { ...result, sameAs: result.sameAs ?? viaSpouse.viewer };
    }
    return { status: 'none', options: [], missing: [] };
  }

  const text = (f) => f?.title.text;
  if (new Set(found.map(text)).size === 1) {
    const [{ title, own: word }] = found;
    return { status: 'known', title, options: [title], missing: [], own: word, numbered: numbered(language, title, relation) };
  }
  // Listed in the order of the title file, so older always comes before younger.
  const ordered = found.filter(Boolean).sort((a, b) => a.rule - b.rule);
  const options = [...new Map(ordered.map((f) => [f.title.text, f.title])).values()];
  // Only ask for facts that would change the answer.
  const signature = (answers) => missing.map((m) => String(answers[m.key])).join();
  const byAnswers = new Map(paths.map((p, i) => [signature(p.answers), text(found[i])]));
  const flip = (fact, value) => (fact.type === 'sex' ? (value === 'm' ? 'f' : 'm') : !value);
  const deciding = missing.filter((fact) => paths.some((p, i) => text(found[i])
    !== byAnswers.get(signature({ ...p.answers, [fact.key]: flip(fact, p.answers[fact.key]) }))));
  return { status: 'ask', options, missing: deciding };
}

// How to store a family's own word so that it covers everyone related in the
// same way. Null when a missing fact means we cannot say which way that is, or when the
// word also depends on who is speaking or on marriage, which a path does not say.
export function sharedPath(relation, language) {
  const { paths } = possiblePaths(relation);
  const depends = language?.titles.some((rule) => (rule.by || rule.married) && samePath(rule, paths[0]?.tokens ?? []));
  return paths.length === 1 && !depends ? { path: paths[0].tokens.join(' '), age: paths[0].age } : null;
}

function numbered(language, title, relation) {
  if (!title.numbered) return [];
  return siblingPositions(relation).filter((n) => language.numbers[n - 1]).map((n) => {
    const number = language.numbers[n - 1];
    const fill = (template, value) => template.replace('{n}', value);
    return { text: fill(title.numbered.text, number.text), roman: fill(title.numbered.roman, number.roman) };
  });
}

// A greeting that uses the title, or the name for people you call by name.
export function findGreeting(language, occasion, title, generation, name) {
  const set = language.greetings[occasion];
  if (!set) return null;
  const tier = title.useName ? 'byName' : generation >= 2 ? 'grandparents' : generation === 1 ? 'parents' : 'peers';
  // A title file can have a greeting of its own for some, such as a husband or wife.
  const greeting = set[title.greet] ?? set[tier];
  const fill = (template, value) => template.replace('{who}', value);
  return {
    text: fill(greeting.text, title.useName ? name : title.text),
    roman: fill(greeting.roman, title.useName ? name : title.roman || title.text),
    english: greeting.english,
    status: greeting.status,
  };
}
