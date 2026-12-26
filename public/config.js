// Everything the owner may want to change in one place.
export const config = {
  // Working name. This is the only place the name is written.
  name: 'What do I call you?',
  // Title languages, in the order they are shown. Each one is a file in data/titles/.
  languages: ['zh', 'nan'],
  // Which greetings to show, in order. Each language file has a set for each occasion.
  occasions: [
    { id: 'everyday', label: 'Any day' },
    { id: 'cny', label: 'Chinese New Year' },
  ],
};
