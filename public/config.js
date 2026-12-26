// Everything the owner may want to change in one place.
export const config = {
  // Working name. This is the only place the name is written.
  name: 'What do I call you?',
  // Shown under the name when a link is shared, for example in WhatsApp.
  description: 'See what to call everyone in the family, in Mandarin and Hokkien.',
  familyDescription: 'Tap your name to see what to call everyone in our family.',
  // Shown in the privacy notice. Use an address made for this site, not a personal one.
  // Fill this in before real families join.
  contact: '',
  privacyDate: '26 December 2026',
};

// Everything that belongs to one culture. To add another: write its title files, its
// made-up family, and an entry here. Nothing in the logic or the tree names a culture.
export const cultures = [
  {
    id: 'chinese',
    // Title languages, in the order they are shown. Each one is a file in data/titles/.
    languages: ['zh', 'nan'],
    // The family on the front page, and who is speaking when it opens.
    sample: { path: '/data/demo-family.json', speaker: 'ryan' },
    // Which greetings to show, in order. Each language file has a set for each occasion.
    occasions: [
      { id: 'everyday', label: 'Any day' },
      { id: 'cny', label: 'Chinese New Year' },
    ],
  },
];
// A family is saved with its languages, which is enough to tell its culture.
export const cultureOf = (languages) => cultures.find((c) => c.languages.some((l) => languages?.includes(l))) ?? cultures[0];
