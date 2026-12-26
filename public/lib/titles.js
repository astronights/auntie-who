// Matches a relation against one language's title file.
//
// In a title file, "paths" are written with the tokens in kinship.js plus these
// shorthands: P parent, B brother, Z sister, G any sibling, C child, E spouse.
import { possiblePaths, fromSpouse, siblingPositions } from './kinship.js';

const SHORTHAND = {
  P: ['F', 'M'], B: ['oB', 'yB'], Z: ['oZ', 'yZ'], G: ['oB', 'yB', 'oZ', 'yZ'], C: ['S', 'D'], E: ['H', 'W'],
};

function matches(rule, { tokens, age }) {
  if (rule.age && rule.age !== age) return false;
  return rule.paths.some((path) => {
    const pattern = path.split(' ');
    return pattern.length === tokens.length
      && pattern.every((p, i) => p === tokens[i] || SHORTHAND[p]?.includes(tokens[i]));
  });
}

// status 'known': one title.
// status 'ask':   several possible titles, and `missing` says which facts decide.
// status 'none':  this language file does not cover the relation.
export function findTitle(language, relation) {
  const { paths, missing } = possiblePaths(relation);
  const found = paths.map((p) => language.titles.find((rule) => matches(rule, p)) ?? null);

  if (found.every((t) => !t)) {
    const viaSpouse = language.followSpouse && fromSpouse(relation);
    if (viaSpouse) {
      const result = findTitle(language, viaSpouse);
      return result.status === 'none' ? result : { ...result, sameAs: result.sameAs ?? viaSpouse.viewer };
    }
    return { status: 'none', options: [], missing: [] };
  }

  // Listed in the order of the title file, so older always comes before younger.
  const options = [...new Map(language.titles.filter((t) => found.includes(t)).map((t) => [t.text, t])).values()];
  if (new Set(found.map((t) => t?.text)).size === 1) {
    return { status: 'known', title: options[0], options, missing: [], numbered: numbered(language, options[0], relation) };
  }
  // Only ask for facts that would change the answer.
  const decides = (fact) => paths.some((p, i) => paths.some((q, j) => found[i]?.text !== found[j]?.text
    && missing.every((m) => (m.key === fact.key) === (p.answers[m.key] !== q.answers[m.key]))));
  const deciding = missing.filter(decides);
  return { status: 'ask', options, missing: deciding.length ? deciding : missing };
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
  const greeting = set[tier];
  const fill = (template, value) => template.replace('{who}', value);
  return {
    text: fill(greeting.text, title.useName ? name : title.text),
    roman: fill(greeting.roman, title.useName ? name : title.roman),
    english: greeting.english,
    status: greeting.status,
  };
}
