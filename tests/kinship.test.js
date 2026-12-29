import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  indexFamily, findRelation, possiblePaths, answerFact, describeInEnglish, sideOf, isOlder,
} from '../public/lib/kinship.js';
import { findTitle, findGreeting, sharedPath } from '../public/lib/titles.js';
import { cultures } from '../public/config.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url)));
const demo = load('demo-family.json');
const languages = cultures.flatMap((c) => c.languages).map((id) => load(`titles/${id}.json`));
const { zh, nan, yue, hi, bn, bnk, ko } = Object.fromEntries(languages.map((l) => [l.id, l]));

const relate = (from, to, family = demo) => findRelation(indexFamily(family), from, to);
const title = (from, to, family = demo, language = zh) => {
  const found = findTitle(language, relate(from, to, family));
  return found.status === 'known' ? found.title.text : found.status === 'ask' ? found.options.map((o) => o.text) : null;
};

// Small families built for one test: "id sex parents order"
const make = (lines, couples = [], older = []) => ({
  people: lines.map((line) => {
    const [id, sex, parents, order] = line.split(' ');
    return {
      id, name: id, sex: sex === '?' ? null : sex, parents: !parents || parents === '-' ? [] : parents.split('+'), birthOrder: Number(order) || null,
    };
  }),
  couples,
  older,
});

const cases = {
  ryan: {
    weiming: '爸爸', siewting: '妈妈', chloe: '妹妹', boonkeng: '爷爷', meilan: '奶奶', siokhwa: '太婆',
    weiliang: '伯伯', lifang: '伯母', huiling: '姑姑', daniel: '姑丈', ethan: '堂哥', sophie: '表妹',
    kokwah: '外公', geokchoo: '外婆', junhao: '舅舅',
  },
  chloe: { ryan: '哥哥', ethan: '堂哥', sophie: ['表姐', '表妹'] },
  ethan: { weiming: '叔叔', siewting: '婶婶', huiling: '姑姑', ryan: '堂弟', chloe: '堂妹', sophie: '表妹', kokwah: null },
  sophie: { weiliang: '舅舅', weiming: '舅舅', lifang: '舅母', boonkeng: '外公', meilan: '外婆', siokhwa: '太婆', ethan: '表哥', ryan: '表哥' },
  weiming: { weiliang: '哥哥', lifang: '嫂嫂', huiling: '妹妹', daniel: '妹夫', kokwah: '爸爸', geokchoo: '妈妈', junhao: '弟弟', ethan: '侄子', sophie: '外甥女', siokhwa: '奶奶', siewting: '老婆' },
  siewting: { weiliang: '哥哥', lifang: '嫂嫂', huiling: '妹妹', daniel: '妹夫', boonkeng: '爸爸', siokhwa: '奶奶', ethan: '侄子', weiming: '老公' },
  lifang: { siewting: '弟妹', ryan: '侄子', chloe: '侄女', kokwah: null },
  junhao: { siewting: '姐姐', weiming: '姐夫', ryan: '外甥', chloe: '外甥女', weiliang: null },
  huiling: { weiliang: '哥哥', siewting: '嫂嫂', ethan: '侄子' },
  boonkeng: { weiliang: '儿子', lifang: '媳妇', daniel: '女婿', ryan: '孙子', chloe: '孙女', sophie: '外孙女', kokwah: '亲家公', geokchoo: '亲家母', siokhwa: '妈妈' },
  kokwah: { weiming: '女婿', ryan: '外孙', chloe: '外孙女', boonkeng: '亲家公' },
  siokhwa: { boonkeng: '儿子', meilan: '媳妇', weiliang: '孙子', lifang: '孙媳妇', huiling: '孙女', daniel: '孙女婿', ethan: '曾孙', chloe: '曾孙女', sophie: '外曾孙女' },
};
for (const [viewer, expected] of Object.entries(cases)) {
  test(`Mandarin titles for ${viewer}`, () => {
    for (const [relative, text] of Object.entries(expected)) assert.deepEqual(title(viewer, relative), text, `${viewer} to ${relative}`);
  });
}

test('Hokkien titles on both sides', () => {
  const expected = { boonkeng: '阿公', meilan: '阿嬷', kokwah: '外公', weiliang: '阿伯', lifang: '阿姆', huiling: '阿姑', daniel: '姑丈', junhao: '阿舅', siokhwa: '阿祖' };
  for (const [relative, text] of Object.entries(expected)) assert.equal(title('ryan', relative, demo, nan), text);
  assert.equal(title('ethan', 'weiming', demo, nan), '阿叔');
  assert.equal(title('ethan', 'siewting', demo, nan), '阿婶');
});

const hindi = load('demo-family-hindi.json');
const hindiCases = {
  aarav: {
    rajesh: 'पापा', meera: 'मम्मी', diya: 'बहन', ramesh: 'दादाजी', kamla: 'दादी', savitri: 'परदादी', suresh: 'ताऊजी', sunita: 'ताईजी', anita: 'बुआ', vikram: 'फूफाजी', rohan: 'भैया', kavya: 'बहन',
    mohan: 'नानाजी', usha: 'नानी', amit: 'मामा', pooja: 'मौसी',
  },
  rohan: { rajesh: 'चाचा', meera: 'चाची', anita: 'बुआ', aarav: 'भाई' },
  kavya: { suresh: 'मामा', rajesh: 'मामा', sunita: 'मामी', ramesh: 'नानाजी', aarav: 'भैया' },
  meera: { ramesh: 'पापाजी', kamla: 'मम्मीजी', suresh: 'जेठजी', sunita: 'जेठानीजी', anita: 'ननद', vikram: 'नंदोईजी', aarav: 'बेटा', rohan: 'भतीजा' },
  sunita: { rajesh: 'देवर', meera: 'देवरानी' },
  rajesh: { mohan: 'पापाजी', amit: 'साला', pooja: 'साली', kavya: 'भांजी', suresh: 'भैया', sunita: 'भाभी', vikram: 'बहनोई' },
  ramesh: { meera: 'बहू', vikram: 'दामाद', aarav: 'पोता', kavya: 'नातिन', mohan: 'समधीजी', usha: 'समधनजी' },
};
for (const [viewer, expected] of Object.entries(hindiCases)) {
  test(`Hindi titles for ${viewer}`, () => {
    for (const [relative, text] of Object.entries(expected)) assert.equal(title(viewer, relative, hindi, hi), text, `${viewer} to ${relative}`);
  });
}

const korean = load('demo-family-korean.json');
const koreanCases = {
  minjun: {
    minho: '아빠', jiyoung: '엄마', seoyeon: '동생', youngsoo: '할아버지', jungsook: '할머니', sunja: '증조할머니', donghyun: '큰아버지', eunji: '큰어머니', sora: '고모', taehun: '고모부', jihoon: '형', haeun: '동생',
    byungho: '외할아버지', kyunghee: '외할머니', junseo: '외삼촌', yuna: '이모',
  },
  seoyeon: { minjun: '오빠', jihoon: '오빠' },
  jihoon: { minho: '작은아버지', jiyoung: '작은어머니' },
  jiyoung: { youngsoo: '아버님', jungsook: '어머님', donghyun: '아주버님', eunji: '형님', sora: '아가씨', junseo: '동생' },
  eunji: { minho: '서방님', jiyoung: '동서' },
  sora: { donghyun: '오빠', eunji: '새언니' },
  minho: { byungho: '장인어른', kyunghee: '장모님', junseo: '처남', yuna: '처제', donghyun: '형', eunji: '형수님', taehun: '매제' },
  taehun: { donghyun: '형님', minho: '형님', youngsoo: '장인어른' },
};
for (const [viewer, expected] of Object.entries(koreanCases)) {
  test(`Korean titles for ${viewer}`, () => {
    for (const [relative, text] of Object.entries(expected)) assert.equal(title(viewer, relative, korean, ko), text, `${viewer} to ${relative}`);
  });
}

test('Cantonese titles, with older and younger aunts told apart', () => {
  const expected = { boonkeng: '爷爷', meilan: '嫲嫲', kokwah: '公公', geokchoo: '婆婆', siokhwa: '太嫲', weiliang: '伯父', lifang: '伯娘', weijie: '叔叔', huiling: '姑姐', daniel: '姑丈', junhao: '舅父', ethan: '堂哥', sophie: '表妹' };
  for (const [relative, text] of Object.entries(expected)) assert.equal(title('ryan', relative, demo, yue), text, relative);
  assert.equal(title('sophie', 'weiliang', demo, yue), '舅父');
  // Neither is numbered, so both words are shown and their ages are asked for.
  assert.deepEqual(title('me', 'aunt', make(['gran f', 'dad m gran', 'aunt f gran', 'me f dad']), yue), ['姑妈', '姑姐']);
});

const bengali = load('demo-family-bengali.json');
const bengaliCases = {
  arif: {
    kamal: ['আব্বু', 'বাবা'], shirin: ['আম্মু', 'মা'], abdul: ['দাদা', 'দাদু'], fatema: ['দাদি', 'ঠাকুমা'], karim: ['নানা', 'দাদু'], salma: ['নানি', 'দিদা'], hasan: ['চাচা', 'জেঠু'], nasreen: ['চাচি', 'জেঠিমা'], rafiq: ['চাচা', 'কাকু'],
    ayesha: ['ফুপু', 'পিসি'], jamal: ['ফুপা', 'পিসেমশাই'], tareq: ['মামা', 'মামা'], nadia: ['খালা', 'মাসি'], imran: ['ভাইয়া', 'দাদা'], tania: ['বোন', 'বোন'], rahima: ['পরদাদি', 'বড় মা'],
  },
  shirin: { abdul: ['আব্বা', 'বাবা'], hasan: ['ভাইয়া', 'দাদা'], ayesha: ['ননদ', 'ননদ'], rafiq: ['দেবর', 'দেওর'], imran: ['ভাতিজা', 'ভাইপো'] },
  ayesha: { arif: ['ভাতিজা', 'ভাইপো'], nasreen: ['ভাবি', 'বৌদি'] },
};
for (const [viewer, expected] of Object.entries(bengaliCases)) {
  test(`Bengali titles for ${viewer}, in both sets`, () => {
    for (const [relative, texts] of Object.entries(expected)) assert.deepEqual([bn, bnk].map((l) => title(viewer, relative, bengali, l)), texts, `${viewer} to ${relative}`);
  });
}

test('a rude word is never what to say to someone', () => {
  for (const { id, titles } of languages) for (const t of titles) {
    if (/rude/.test(t.note ?? '')) assert.ok(t.useName, `${id} ${t.text}`);
    if (/^(শালা|শালি|साला)$/.test(t.text)) assert.match(t.note, /rude/, `${id} ${t.text}`);
  }
});

test('a word can depend on who is speaking', () => {
  const family = (sex) => make(['dad m', 'mum f', `me ${sex} dad+mum 2`, 'bro m dad+mum 1', 'kid m dad+mum 3', 'wife f'], [['dad', 'mum'], ['kid', 'wife']]);
  assert.equal(title('me', 'bro', family('m'), ko), '형');
  assert.equal(title('me', 'bro', family('f'), ko), '오빠');
  assert.equal(title('me', 'wife', family('m'), hi), 'बहू');
  assert.equal(title('me', 'wife', family('f'), hi), 'भाभी');
  // Not known, so both are shown and only that is asked. Mandarin does not mind who speaks.
  const unknown = findTitle(ko, relate('me', 'bro', family('?')));
  assert.deepEqual([unknown.status, unknown.options.map((o) => o.text), unknown.missing.map((f) => f.person)], ['ask', ['형', '오빠'], ['me']]);
  assert.equal(title('me', 'bro', family('?'), zh), '哥哥');
  // A path does not say who is speaking, so such a word is saved for one pair only.
  assert.equal(sharedPath(relate('me', 'bro', family('m')), ko), null);
  assert.deepEqual(sharedPath(relate('me', 'bro', family('m')), zh), { path: 'oB', age: null });
  // One saved before Hindi asked who is speaking still covers both.
  const own = [{ language: 'hi', text: 'छोटी', roman: '', path: 'yB W', age: null }];
  for (const sex of ['m', 'f']) assert.equal(findTitle(hi, relate('me', 'wife', family(sex)), own).title.text, 'छोटी');
});

test('a Korean uncle’s word changes once he is married', () => {
  const lines = ['gran f', 'dad m gran 1', 'uncle m gran 2', 'me m dad 1', 'aunt f'];
  assert.equal(title('me', 'uncle', make(lines), ko), '삼촌');
  assert.equal(title('me', 'uncle', make(lines, [['uncle', 'aunt']]), ko), '작은아버지');
});

test('a long Korean word breaks between its parts, and says when a name is used', () => {
  for (const t of ko.titles) {
    if (t.lines) assert.equal(t.lines.join(''), t.text);
    if ([...t.text].length > 5) assert.ok(t.lines, t.text);
    if (['할아버지', '할아버님'].includes(t.text)) assert.equal(t.lines, undefined);
    if (t.text === '동생') assert.ok(t.byName && t.useName);
    if (t.byName) assert.ok(t.useName, 'the greeting uses the name too');
  }
  const names = (text) => ko.titles.filter((t) => t.text === text).flatMap((t) => t.alternatives).filter((a) => a.afterName).length;
  assert.deepEqual(['도련님', '아가씨'].map(names), [1, 1]);
});

test('the lettering has every letter in the title files', () => {
  // The fonts are cut down to these, so a new word means running scripts/letters.py.
  const chinese = JSON.stringify([zh, nan, yue]).match(/\p{Script=Han}/gu);
  const kai = new Set(readFileSync(new URL('fonts/kai.txt', import.meta.url), 'utf8'));
  assert.deepEqual([...new Set(chinese)].filter((c) => !kai.has(c)), []);
  const used = new Set(readFileSync(new URL('../public/data/titles/ko.json', import.meta.url), 'utf8').match(/\p{Script=Hangul}/gu));
  const have = new Set(readFileSync(new URL('fonts/hangul.txt', import.meta.url), 'utf8').trim());
  assert.deepEqual([...used].filter((c) => !have.has(c)), []);
});

test('everyone on the English sample has a title in every language', () => {
  const family = load('demo-family-english.json');
  const en = load('titles/en.json');
  assert.equal(title('leo', 'julia', family, en), 'Aunt');
  assert.equal(title('leo', 'rose', family, en), 'Great-grandma');
  assert.equal(title('sarah', 'george', family, en), 'Dad');
  for (const { id } of family.people) {
    if (id === 'leo') continue;
    for (const language of [en, ...languages]) assert.notEqual(findTitle(language, relate('leo', id, family)).status, 'none', `${language.id}: ${id}`);
  }
  // Tapping round the whole sample never finds more gaps in English than in Mandarin.
  for (const a of family.people) for (const b of family.people) {
    if (a !== b && findTitle(zh, relate(a.id, b.id, family)).status !== 'none') assert.notEqual(findTitle(en, relate(a.id, b.id, family)).status, 'none', `${a.id} to ${b.id}`);
  }
});

test('changing culture keeps the family and changes only the words', () => {
  assert.equal(title('ryan', 'huiling', demo, hi), 'बुआ');
  assert.equal(title('aarav', 'anita', hindi, zh), '姑姑');
  // Hindi has one word for mum's older and younger brothers, so it does not ask.
  assert.equal(title('ryan', 'junhao', demo, hi), 'मामा');
});

test('every pair in the demo is connected, and the two directions mirror each other', () => {
  const mirror = { up: 'down', down: 'up', spouse: 'spouse', sibling: 'sibling' };
  for (const a of demo.people) {
    for (const b of demo.people) {
      if (a === b) continue;
      const there = relate(a.id, b.id);
      const back = relate(b.id, a.id);
      assert.ok(there && back, `${a.id} to ${b.id}`);
      assert.deepEqual(there.hops.map((h) => h.step), back.hops.map((h) => mirror[h.step]).reverse(), `${a.id} to ${b.id}`);
      for (const language of [zh, nan]) {
        const x = findTitle(language, there);
        const y = findTitle(language, back);
        assert.equal(x.status === 'none', y.status === 'none', `${language.id}: ${a.id} to ${b.id} covered one way only`);
        assert.equal(x.status === 'ask', y.status === 'ask');
      }
      const age = (r) => possiblePaths(r).paths[0].age;
      if (there.compare?.line === a.id && findTitle(zh, there).status === 'known') assert.notEqual(age(there), age(back));
    }
  }
});

test('a missing age is asked for, and the answer settles both directions', () => {
  const found = findTitle(zh, relate('chloe', 'sophie'));
  assert.equal(found.status, 'ask');
  assert.deepEqual(found.missing.map((f) => f.type), ['older']);
  const answered = answerFact(demo, found.missing[0], 'sophie');
  assert.equal(title('chloe', 'sophie', answered), '表姐');
  assert.equal(title('sophie', 'chloe', answered), '表妹');
});

test('a missing fact that does not change the title is not asked for', () => {
  const family = make(['gran f', 'dad m gran', 'aunt f gran', 'me f dad']);
  assert.equal(title('me', 'aunt', family), '姑姑');
});

test('missing birth order and missing sex list every possible title', () => {
  const family = make(['gran f', 'dad m gran', 'uncle m gran', 'someone ? gran', 'me f dad']);
  assert.deepEqual(title('me', 'uncle', family), ['伯伯', '叔叔']);
  const found = findTitle(zh, relate('me', 'someone', family));
  assert.deepEqual(new Set(found.options.map((o) => o.text)), new Set(['伯伯', '叔叔', '姑姑']));
  assert.deepEqual(found.missing.map((f) => f.type).sort(), ['older', 'sex']);
  const male = answerFact(family, found.missing.find((f) => f.type === 'sex'), 'm');
  assert.deepEqual(title('me', 'someone', male), ['伯伯', '叔叔']);
});

test('half siblings need an explicit age fact, not two separate birth orders', () => {
  const family = make(['dad m', 'w1 f', 'w2 f', 'a m dad+w1 1', 'b f dad+w2 2']);
  assert.equal(isOlder(indexFamily(family), 'a', 'b'), null);
  assert.deepEqual(title('b', 'a', family), ['哥哥', '弟弟']);
});

test('contradictory ages count as unknown', () => {
  const family = make(['a m', 'b m'], [], [['a', 'b'], ['b', 'a']]);
  assert.equal(isOlder(indexFamily(family), 'a', 'b'), null);
});

test('mother’s side, great-aunts and uncles, and parents’ cousins', () => {
  const family = make([
    'root m', 'grandpa m root 2', 'granduncle m root 1', 'grandaunt f root 3',
    'mum f grandpa 2', 'auntie f grandpa 1', 'auntiehus m', 'mumcousin m granduncle 1', 'dad m', 'me m dad+mum 1',
    'auntiekid m auntie+auntiehus 1',
  ], [['auntie', 'auntiehus'], ['dad', 'mum']], [['me', 'auntiekid']]);
  assert.equal(title('me', 'auntie', family), '阿姨');
  assert.equal(title('me', 'auntiehus', family), '姨丈');
  assert.equal(title('me', 'auntiekid', family), '表弟');
  assert.equal(title('auntiekid', 'me', family), '表哥');
  assert.equal(title('me', 'granduncle', family), '伯公');
  assert.equal(title('me', 'grandaunt', family), '姑婆');
  assert.equal(title('me', 'mumcousin', family), '舅舅');
});

test('a parent’s cousin is compared with the parent, not the viewer', () => {
  const family = make(['root m', 'gf m root 1', 'gu m root 2', 'dad m gf 1', 'cousin m gu 1', 'me m dad 1'], [], [['cousin', 'dad']]);
  assert.equal(title('me', 'cousin', family), '伯伯');
});

test('cousins’ spouses and children', () => {
  const family = make(['g m', 'dad m g 1', 'uncle m g 2', 'me f dad', 'cuz m uncle', 'cuzwife f', 'kid f cuz+cuzwife'], [['cuz', 'cuzwife']], [['cuz', 'me']]);
  assert.equal(title('me', 'cuzwife', family), '堂嫂');
  assert.equal(title('me', 'kid', family), '堂侄女');
});

test('number titles show both ways of counting, and only what the facts support', () => {
  const numbers = (from, to, family = demo) => findTitle(zh, relate(from, to, family)).numbered.map((n) => n.text);
  assert.deepEqual(numbers('ryan', 'weiliang'), ['大伯']);
  assert.deepEqual(numbers('ryan', 'huiling'), ['大姑', '三姑']);
  assert.deepEqual(numbers('ryan', 'daniel'), ['大姑丈', '三姑丈']);
  const gap = make(['g m', 'dad m g 1', 'aunt f g 3', 'me f dad']);
  assert.deepEqual(numbers('me', 'aunt', gap), ['三姑']);
});

test('people with no link are unrelated, and a step-parent is not guessed', () => {
  const family = make(['mum f', 'step m', 'me m mum', 'stranger f'], [['mum', 'step']]);
  assert.equal(relate('me', 'stranger', family), null);
  assert.equal(title('me', 'step', family), null);
});

test('plain English and side of the family', () => {
  assert.equal(describeInEnglish(relate('ryan', 'lifang')), 'Your dad’s older brother’s wife');
  assert.equal(describeInEnglish(relate('ryan', 'ethan')), 'Your dad’s older brother’s son, older than you');
  assert.equal(describeInEnglish(relate('chloe', 'sophie')), 'Your dad’s younger sister’s daughter');
  assert.equal(sideOf(relate('ryan', 'weiming')), 'close');
  assert.equal(sideOf(relate('ryan', 'daniel')), 'father');
  assert.equal(sideOf(relate('ryan', 'junhao')), 'mother');
  assert.equal(sideOf(relate('siewting', 'boonkeng')), 'spouse');
  assert.equal(sideOf(relate('boonkeng', 'kokwah')), 'marriage');
});

test('title files are complete and nothing claims to be checked yet', () => {
  const token = /^(F|M|S|D|H|W|oB|yB|oZ|yZ|P|B|Z|G|C|E)$/;
  for (const language of languages) {
    for (const t of language.titles) {
      assert.ok(t.text && t.roman && ['checked', 'unchecked'].includes(t.status), JSON.stringify(t));
      for (const path of t.paths) for (const part of path.split(' ')) assert.match(part, token);
      // Remove this line once a fluent speaker has confirmed some titles.
      assert.equal(t.status, 'unchecked');
    }
    for (const { id } of cultures.find((c) => c.languages.includes(language.id)).occasions) {
      // A language can leave out a festival its families do not keep, but never the everyday set.
      if (!language.greetings[id]) { assert.notEqual(id, 'everyday'); continue; }
      for (const tier of ['grandparents', 'parents', 'peers', 'byName']) assert.ok(language.greetings[id][tier].text.includes('{who}'));
    }
    for (const id of Object.keys(language.greetings)) assert.ok(cultures.find((c) => c.languages.includes(language.id)).occasions.some((o) => o.id === id), `${language.id} ${id} is never shown`);
  }
});

test('greetings use the title for elders and the name for juniors', () => {
  const t = (from, to) => findTitle(zh, relate(from, to)).title;
  assert.match(findGreeting(zh, 'everyday', t('ryan', 'boonkeng'), 2, 'Boon Keng').text, /^爷爷/);
  assert.match(findGreeting(zh, 'cny', t('ryan', 'chloe'), 0, 'Chloe').text, /^Chloe/);
});

test('no calculated title is stored in the family', () => {
  const allowed = ['id', 'name', 'sex', 'parents', 'birthOrder'];
  for (const p of demo.people) assert.deepEqual(Object.keys(p), allowed);
});
