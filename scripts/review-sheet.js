// Writes docs/title-review.md: every title and greeting in one page, to be
// pasted into another AI (or read by a person) for checking. Run: npm run review-sheet
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cultures } from '../public/config.js';

const WORDS = {
  F: 'father', M: 'mother', S: 'son', D: 'daughter', H: 'husband', W: 'wife',
  oB: 'older brother', yB: 'younger brother', oZ: 'older sister', yZ: 'younger sister',
  P: 'parent (either)', B: 'brother', Z: 'sister', G: 'sibling', C: 'child', E: 'spouse',
};
const cell = (text) => String(text ?? '').replaceAll('|', '/');
const table = (heads, rows) => [heads, heads.map(() => '---'), ...rows].map((r) => `| ${r.map(cell).join(' | ')} |`).join('\n');
const inEnglish = (rule) => rule.paths.map((p) => p.split(' ').map((t) => WORDS[t]).join('’s ')).join('; or ')
  + (rule.age ? ` (${rule.age} than the person of the same generation on the speaker’s own line)` : '')
  + (rule.by ? ` (when a ${rule.by === 'm' ? 'man' : 'woman'} is speaking)` : '') + (rule.married ? ' (once married)' : '');

const root = new URL('../', import.meta.url);
let page = `# Titles for review

You are checking the words families use for their relatives: ${cultures.map((c) => `${c.name} (${c.people})`).join('; ')}. Everything below is an unchecked draft.

For each row, decide whether it is right for everyday speech in those families, not textbook usage. Look for:

1. The wrong word for that relationship
2. Writing and romanisation that do not match each other: tones in pinyin and Hokkien Pe̍h-ōe-jī, Jyutping in Cantonese, everyday English spelling in Hindi and Bengali, Revised Romanisation in Korean
3. Hokkien and Cantonese "everyday spelling" that a Singaporean or Malaysian would not recognise
4. A missing alternative that many families use, and where it is used: Singapore, Penang or southern Malaysia; which part of India or Bangladesh, or which part of Korea
5. Greetings that sound unnatural, or are wrong for that person's age and position

Reply only with rows that need a change: row number, what is wrong, your correction, how sure you are (high, medium or low), and a source if you have one. If you are not sure, say so. Do not invent sources. Finish with the row numbers you could not judge.

"Called by name" means the site tells people to use the person's name, and shows the word only to explain the relationship.
`;

for (const id of cultures.flatMap((c) => c.languages)) {
  const language = JSON.parse(await readFile(new URL(`public/data/titles/${id}.json`, root)));
  const code = language.code ?? language.name[0];
  const name = language.choice ? `${language.name} (${language.choice})` : language.name;
  const hasSpelling = language.titles.some((t) => t.say);
  page += `\n## ${name} titles\n\n${table(
    ['Row', 'Speaker’s…', 'Title', 'Romanisation', ...(hasSpelling ? ['Everyday spelling'] : []), 'With a number', 'Alternatives', 'Called by name'],
    language.titles.map((t, i) => [
      `${code}${i + 1}`, inEnglish(t), t.text, t.roman, ...(hasSpelling ? [t.say] : []),
      t.numbered ? `${t.numbered.text} (${t.numbered.roman})` : '',
      (t.alternatives ?? []).map((a) => `${a.afterName ? 'name + ' : ''}${a.text} ${a.roman ?? ''}${a.say ? ` “${a.say}”` : ''}${a.note ? ` (${a.note})` : ''}`).join('; '),
      [t.byName ? 'yes, always; the word is only for talking about them' : t.useName ? 'yes' : '', t.note, t.instead].filter(Boolean).join('; '),
    ]),
  )}\n${language.numbers.length ? `\nNumbers used in place of {n}: ${language.numbers.map((n) => `${n.text} ${n.roman}`).join(', ')}\n` : ''}`;

  const greetings = Object.entries(language.greetings).flatMap(([occasion, set]) => Object.entries(set).map(([who, g]) => [occasion, who, g]));
  page += `\n## ${name} greetings\n\n{who} is the title, or the name for people called by name.\n\n${table(
    ['Row', 'Occasion', 'Said to', 'Greeting', 'Romanisation', 'Meaning'],
    greetings.map(([occasion, who, g], i) => [
      `${code}G${i + 1}`, cultures.flatMap((c) => c.occasions).find((o) => o.id === occasion)?.label ?? occasion,
      { grandparents: 'grandparents’ generation and above', parents: 'parents’ generation', peers: 'older people in the speaker’s generation', byName: 'anyone called by name', byNamePolite: 'grown-ups who married in and are called by name', close: 'husband, wife, older brothers, sisters and cousins', polite: 'in-laws and others spoken to politely', equals: 'in-laws of the same generation, politely' }[who],
      g.text, g.roman, g.english,
    ]),
  )}\n`;
}
await mkdir(new URL('docs/', root), { recursive: true });
await writeFile(new URL('docs/title-review.md', root), page);
console.log('Wrote docs/title-review.md');
