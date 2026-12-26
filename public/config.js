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
  // Title languages, in the order they are shown. Each one is a file in data/titles/.
  languages: ['zh', 'nan'],
  // Which greetings to show, in order. Each language file has a set for each occasion.
  occasions: [
    { id: 'everyday', label: 'Any day' },
    { id: 'cny', label: 'Chinese New Year' },
  ],
};
