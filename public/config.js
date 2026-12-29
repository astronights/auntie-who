// Everything the owner may want to change in one place.
export const config = {
  // Chosen by the owner. This is the only place the name is written.
  name: 'Auntie Who',
  // In the browser tab, and as the heading when a link is shared.
  title: 'Auntie Who?',
  // The front page says more, because search engines show it.
  frontTitle: 'Auntie Who? Family tree with Chinese, Hindi, Bengali and Korean titles',
  // Shown under the name when a link is shared, for example in WhatsApp.
  description: 'Make a family tree and see what to call every relative, in Mandarin, Hokkien, Cantonese, Hindi, Bengali or Korean. Free, no sign-up.',
  // The top of the front page. Name only languages that are really there.
  headline: 'Auntie… who?',
  intro: 'Know what to call every relative before they reach the door. In Mandarin, Hokkien, Cantonese, Hindi, Bengali and Korean, with more on the way.',
  demo: 'Try the demo below. Tap anyone.',
  familyDescription: 'Tap your name to see what to call everyone in our family.',
  checkDescription: 'Do you speak Mandarin, Hokkien, Cantonese, Hindi, Bengali or Korean? Tap through a family tree and tell us which titles sound right.',
  // The site's code at goatcounter.com, for counting visits to the public pages.
  // Left empty, nothing is counted.
  goatcounter: 'astronights',
  // Every visit is counted under this one name, whichever page it was.
  countedAs: 'auntiewho.fyi',
  privacyDate: '29 December 2026',
};

// Everything that belongs to one culture. To add another: write its title files, its
// made-up family, and an entry here. Nothing in the logic or the tree names a culture.
export const cultures = [
  {
    id: 'chinese',
    name: 'Chinese',
    // Title languages, in the order they are shown. Each one is a file in data/titles/.
    languages: ['zh', 'nan', 'yue'],
    // The family on the front page, and who is speaking when it opens.
    sample: { path: '/data/demo-family.json', speaker: 'ryan' },
    // Visitors from these countries see this family on the front page.
    countries: ['CN', 'SG', 'MY', 'TW', 'HK', 'MO'],
    // An example for the box that asks for the family's name.
    familyName: 'The Tan family',
    // The seals before anyone is speaking, and the flowers. The page colours and pattern
    // are in styles.css under the same id.
    theme: { seal: '#a3121b', petals: 5, flowers: ['#d2374b', '#efa3b0'], night: 'red' },
    font: '/fonts/kai.woff2',
    // Who the review sheet is about.
    people: 'Chinese families in Singapore and Malaysia',
    // Which greetings to show, in order. Each language file has a set for each occasion.
    occasions: [
      { id: 'everyday', label: 'Any day' },
      { id: 'cny', label: 'Chinese New Year' },
    ],
  },
  {
    id: 'hindi',
    name: 'Hindi',
    languages: ['hi'],
    sample: { path: '/data/demo-family-hindi.json', speaker: 'aarav' },
    countries: ['IN'],
    familyName: 'The Sharma family',
    theme: { seal: '#8a1550', petals: 9, flowers: ['#e58a12', '#f4bd45'], night: 'plum' },
    font: '/fonts/devanagari.woff2',
    people: 'Hindi-speaking Indian families, in India and abroad',
    occasions: [
      { id: 'everyday', label: 'Any day' },
      { id: 'diwali', label: 'Diwali' },
    ],
  },
  {
    id: 'bengali',
    name: 'Bengali',
    // Two sets of words for one language. `choice` in the title file names them on the switch.
    languages: ['bn', 'bnk'],
    sample: { path: '/data/demo-family-bengali.json', speaker: 'arif' },
    countries: ['BD'],
    familyName: 'The Rahman family',
    theme: { seal: '#0f5a43', petals: 8, flowers: ['#d8433f', '#f3b8a6'], night: 'green' },
    font: '/fonts/bengali.woff2',
    people: 'Bengali families in Bangladesh, India and abroad: one set for those who say Chacha and Khala, one for those who say Kaka and Mashi',
    occasions: [
      { id: 'everyday', label: 'Any day' },
      { id: 'eid', label: 'Eid' },
      { id: 'bijoya', label: 'Bijoya, after Durga Puja' },
    ],
  },
  {
    id: 'korean',
    name: 'Korean',
    languages: ['ko'],
    sample: { path: '/data/demo-family-korean.json', speaker: 'minjun' },
    countries: ['KR'],
    familyName: 'The Kim family',
    theme: { seal: '#1d3f80', petals: 5, flowers: ['#e27a9b', '#f6c9d6'], night: 'blue' },
    font: '/fonts/hangul.woff2',
    people: 'Korean families, in South Korea and abroad',
    occasions: [
      { id: 'everyday', label: 'Any day' },
      { id: 'seollal', label: 'Seollal, the Korean New Year' },
    ],
  },
];

// What everyone else sees on the front page: English words, with the words in all the
// other languages on tapping. It is only a sample, so nobody can choose it for their tree.
const everywhere = {
  id: 'english',
  languages: ['en'],
  sample: { path: '/data/demo-family-english.json', speaker: 'leo' },
  familyName: 'The Carter family',
  theme: cultures[0].theme,
  occasions: [],
  compare: true,
};
export const sampleFor = (country) => cultures.find((c) => c.countries.includes(country)) ?? everywhere;
export const sampleById = (id) => cultures.find((c) => c.id === id) ?? everywhere;

// A family is saved with its languages, which is enough to tell its culture.
export const cultureOf = (languages) => [...cultures, everywhere].find((c) => c.languages.some((l) => languages?.includes(l))) ?? cultures[0];
