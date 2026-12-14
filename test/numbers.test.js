#!/usr/bin/env node
/*
 * numbers.test.js — checks the number rules of SOURCE-OF-TRUTH 6:
 *
 *   - every number that is said is written in digits, apart from the word
 *     "one" by itself, ordinals, names, and anything inside a quotation;
 *   - a Bible reference is in digits, and a chapter and verse said as a bare
 *     pair of numbers is a reference, whatever the written script has;
 *   - a numbered book is 1st John on its own and 1 John 2:3 with its chapter;
 *   - a verse read in part closes with three periods where the teacher
 *     stopped in the middle of a sentence.
 *
 *   node test/numbers.test.js
 *
 * No dependencies and no call to Claude. Every transcript, written script and
 * "verse" here is made up.
 */
const assert = require('assert');
const { makeStore, makePage } = require('./whole-page');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const logged = [], say = { log: console.log.bind(console) };
console.warn = console.error = (...args) => { logged.push(args.map((a) => (a && a.message) || String(a)).join(' ')); };

const P = makePage(makeStore());
const writeNumbers = P.ev('writeNumbers'), fixBookNumbers = P.ev('fixBookNumbers'), wordingProblem = P.ev('wordingProblem');
const applyEdits = P.ev('applyEdits'), scriptPunctuation = P.ev('scriptPunctuation'), parseAnswer = P.ev('parseAnswer');
const layoutBlocks = P.ev('layoutBlocks'), blocksToPlain = P.ev('blocksToPlain');

const digits = (text, verses) => writeNumbers(text, verses || [], []);
const same = (text, verses) => assert.strictEqual(digits(text, verses), text);
const books = (text) => fixBookNumbers(text, []);

/* ---- Numbers that are said are written in digits ---- */

test('6: a number that is said is written in digits', () => {
  assert.strictEqual(digits('There are ten verses here, and forty-five thousand people came over three days.'), 'There are 10 verses here, and 45,000 people came over 3 days.');
  assert.strictEqual(digits('He waited twenty-one days, then twenty one more, then ninety-nine.'), 'He waited 21 days, then 21 more, then 99.');
  assert.strictEqual(digits('About a hundred came, then three hundred and five, then twelve hundred.'), 'About 100 came, then 305, then 1,200.');
  assert.strictEqual(digits('It held a thousand, or two thousand five hundred, or two thousand and five.'), 'It held 1,000, or 2,500, or 2,005.');
  assert.strictEqual(digits('One hundred and forty-four thousand were sealed.'), '144,000 were sealed.');
  assert.strictEqual(digits('Some two million people, or one million, lived there.'), 'Some 2 million people, or 1 million, lived there.');
  assert.strictEqual(digits('Three things stand out. Seven of them left.'), '3 things stand out. 7 of them left.', 'at the start of a sentence too');
  assert.strictEqual(digits('In the year two thousand, and around one thousand BC, two thousand people came.'), 'In the year 2000, and around 1000 BC, 2,000 people came.', 'a year has no comma');
  assert.strictEqual(digits('A forty-year-old man walked the three-day road at fifty percent.'), 'A 40-year-old man walked the 3-day road at 50 percent.');
});

test('6: each distinct change is one row in the change table, and a long guide does not flood it', () => {
  const rows = [];
  writeNumbers('He took ten loaves and ten fish and forty jars.', [], rows);
  assert.deepStrictEqual(rows, [{ find: 'ten', replace: '10', kind: 'number', note: 'number written in digits' }, { find: 'forty', replace: '40', kind: 'number', note: 'number written in digits' }]);
  const many = [], words = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
    'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven', 'twenty-eight'];
  writeNumbers(words.map((w) => 'He counted ' + w + ' jars.').join(' '), [], many);
  assert.strictEqual(many.length, 31, 'thirty rows and a line for the rest');
  assert.deepStrictEqual(many[30], { find: '(3 more)', replace: '', kind: 'number', note: 'further numbers written in digits' });
});

test('6: the word "one" by itself stays a word — but not in a reference, a larger number, or beside another number', () => {
  same('No one knew, and one day one of them told one another the one thing that mattered.');
  same('It was a one-time gift, one to one, and one by one they left.');
  assert.strictEqual(digits('Take one or two, or from one to twelve, or two to one.'), 'Take 1 or 2, or from 1 to 12, or 2 to 1.');
  assert.strictEqual(digits('In chapter one, verse one, he is number one.'), 'In chapter 1, verse 1, he is number 1.');
  assert.strictEqual(digits('There were twenty-one, then one hundred, then one thousand.'), 'There were 21, then 100, then 1,000.');
  assert.strictEqual(digits('Then he counted: one, two, three. Which one, two days later, he forgot.'), 'Then he counted: 1, 2, 3. Which one, 2 days later, he forgot.', 'counting aloud is a list of numbers');
});

test('6: ordinals, fractions and words that are not a count stay as they were said', () => {
  same('In first grade, for the second time, in the twenty-first century, on the twentieth day, at the one hundred and first try.');
  same('About two thirds of them, three quarters of the rest, and hundreds and thousands more, a couple of dozen.');
  same('Maybe five or six thousand came.');
  assert.strictEqual(digits('He was the third of four sons.'), 'He was the third of 4 sons.');
});

test('6: a number with a capital inside a sentence is part of a name, and one said in capitals is emphasis', () => {
  same('He sent out the Twelve and gave them the Ten Commandments.');
  same('I said TEN, not nine hundred.'.replace('nine hundred', 'NINE'));
  assert.strictEqual(digits('He chose twelve, the Twelve.'), 'He chose 12, the Twelve.');
});

test('6: two numbers said back to back are left for the edit pass — a chapter and verse, a year, a time', () => {
  same('Turn to three twenty-four, written in nineteen eighty-four, at nine thirty.');
  same('That was in two thousand five.');
  same('He read 3 sixteen and then five 2.');
});

/* ---- Nothing inside a quotation is rewritten ---- */

const FAST = { startsWith: 'After the miller had worked', endsWith: 'he was hungry.', canonical: 'Matthew 4:2', confidence: 'high' };

test('4.2, 6: numbers inside a quoted verse stay as the Bible prints them; around it they are digits', () => {
  const text = 'For forty days he waited. Verse two, "After the miller had worked forty days and forty nights, he was hungry." And after those forty days, three men came.';
  assert.strictEqual(digits(text, [FAST]), 'For 40 days he waited. Verse 2, "After the miller had worked forty days and forty nights, he was hungry." And after those 40 days, 3 men came.');
  // The edit pass found the verse but the transcript has no quotation marks round it: it is still left alone.
  const bare = 'Verse two. After the miller had worked forty days and forty nights, he was hungry. Then three men came.';
  assert.strictEqual(digits(bare, [FAST]), 'Verse 2. After the miller had worked forty days and forty nights, he was hungry. Then 3 men came.');
});

test('6: anything else in double quotation marks is left alone too, and a mark with no partner covers the rest of its paragraph', () => {
  assert.strictEqual(digits('He said, "I have three points," and then gave four.'), 'He said, "I have three points," and then gave 4.');
  assert.strictEqual(digits('He said, "I have three points and four more.\n\nThen five men came.'), 'He said, "I have three points and four more.\n\nThen 5 men came.');
  assert.strictEqual(digits('He said, \u201cI have three points,\u201d and then gave four.'), 'He said, \u201cI have three points,\u201d and then gave 4.');
});

/* ---- A chapter and verse said as a bare pair ---- */

const LINES = ['Then the miller rose early and', 'And his son went with him when', 'So they came to the mill because'];
const listed = (said) => 'In fact, there are ten lines about the mill in this whole letter. ' + said.map((ref, i) => ref + ', "' + LINES[i] + ',"').join(' ') + ' And that is the list.';
const versesFor = (refs, more) => refs.map((canonical, i) => Object.assign({ startsWith: LINES[i].split(' ').slice(0, 4).join(' '), endsWith: LINES[i].split(' ').slice(-3).join(' '), canonical, confidence: 'high', partial: true }, more || {}));

test('6: "two three" right before the verse it names is written 2:3 — the case that was missed', () => {
  const rows = [];
  const out = writeNumbers(listed(['Two three', 'two five', 'three twenty-four']), versesFor(['1 John 2:3', '1 John 2:5', '1 John 3:24']), rows);
  assert.strictEqual(out, 'In fact, there are 10 lines about the mill in this whole letter. 2:3, "Then the miller rose early and," 2:5, "And his son went with him when," 3:24, "So they came to the mill because," And that is the list.');
  assert.deepStrictEqual(rows.filter((r) => r.kind === 'reference'), [
    { find: 'Two three', replace: '2:3', kind: 'reference', note: 'chapter and verse written as a reference' },
    { find: 'two five', replace: '2:5', kind: 'reference', note: 'chapter and verse written as a reference' },
    { find: 'three twenty-four', replace: '3:24', kind: 'reference', note: 'chapter and verse written as a reference' }]);
});

test('6: the pair may already be in digits, or half in digits, or have a comma or a hyphen in it', () => {
  const v = versesFor(['1 John 2:3', '1 John 2:5', '1 John 3:24']);
  assert.ok(/letter\. 2:3, "Then .* 2:5, "And .* 3:24, "So/.test(digits(listed(['2 3', 'two, five', '3-24']), v)));
  assert.ok(/letter\. 2:3, "Then .* 2:5, "And .* 3:24, "So/.test(digits(listed(['2:3', '2.5', 'three 24']), v)), 'and one already right is left right');
});

test('6: a pair is written as a reference only where it is the chapter and verse of the verse that follows', () => {
  // Not the reference the edit pass worked out: left as it was said, for a person to look at.
  assert.ok(/letter\. Two three, "Then/.test(digits(listed(['Two three', 'two five', 'three twenty-four']), versesFor(['1 John 4:3', '1 John 2:5', '1 John 3:24']))));
  // A reference the edit pass was not sure of settles nothing.
  assert.ok(/letter\. Two three, "Then/.test(digits(listed(['Two three', 'two five', 'three twenty-four']), versesFor(['1 John 2:3', '1 John 2:5', '1 John 3:24'], { confidence: 'low' }))));
  // "verses two, three" is a list of verses, not a chapter and a verse.
  const text = 'Look at verses two, three, "Then the miller rose early and," and stop.';
  assert.strictEqual(digits(text, versesFor(['1 John 2:3'])), 'Look at verses 2, 3, "Then the miller rose early and," and stop.');
  // With no verse after it, a pair is left for the edit pass.
  same('He turned to two three and read it to himself.');
});

/* ---- Numbered books ---- */

test('6: a numbered book is 1st John on its own or before "chapter", and 1 John 2:3 with its chapter straight after', () => {
  assert.strictEqual(books('We are in First John today, and then Second Timothy and Third John.'), 'We are in 1st John today, and then 2nd Timothy and 3rd John.');
  assert.strictEqual(books('Turn to First John 2:3, or 1st John 2:3, or 1 John 2:3, or Second Peter 3.'), 'Turn to 1 John 2:3, or 1 John 2:3, or 1 John 2:3, or 2 Peter 3.');
  assert.strictEqual(books('In First John chapter 2, and first john chapter two, and Second Timothy, verse 3.'), 'In 1st John chapter 2, and 1st John chapter two, and 2nd Timothy, verse 3.');
  assert.strictEqual(books('Second Timothy three sixteen says so. And first John 2:3 says so, and first John chapter 2.'), '2nd Timothy three sixteen says so. And 1 John 2:3 says so, and 1st John chapter 2.');
  assert.strictEqual(books('In 1 John, the apostle writes. 2 Peter was written later. See 1 Corinthians.'), 'In 1st John, the apostle writes. 2nd Peter was written later. See 1st Corinthians.');
  assert.strictEqual(books('It is in 1st Samuel and 2nd Kings and 1st Chronicles and 2nd Thessalonians.'), 'It is in 1st Samuel and 2nd Kings and 1st Chronicles and 2nd Thessalonians.');
  const rows = [];
  fixBookNumbers('In First John and First John again, then First John 2:3.', rows);
  assert.deepStrictEqual(rows, [{ find: 'First John', replace: '1st John', kind: 'reference', note: 'numbered book' }, { find: 'First John', replace: '1 John', kind: 'reference', note: 'numbered book' }]);
});

test('6: where "first John" may not be the book at all, the page leaves it for the edit pass', () => {
  ['At first John refused to go.', 'First Peter denied him, then he wept.', 'At first Peter three times denied him.', 'At first John 3 times said no.', 'In first Peter one we read it.', 'In Acts 2 Peter stands up to speak.', 'In chapter 1 John says who he is.', 'In verse 2 Peter answers him.',
   'In verses 1 and 2 Peter answers him.', 'In John 3:1 John tells us more.', 'Those 2 kings went to war, the first kings of that land.', 'There is no Third Peter.', 'The first Johns and the second Peters.']
    .forEach((text) => assert.strictEqual(books(text), text));
});

test('6: after the numbers are written, a book is put in its form again — "1st John 2:3" cannot be left behind', () => {
  // As it stands after the edit pass wrote the chapter and verse in digits.
  assert.strictEqual(books(digits('We read 1st John 2:3 and then 2nd Timothy 3:16, in forty minutes.')), 'We read 1 John 2:3 and then 2 Timothy 3:16, in 40 minutes.');
  assert.strictEqual(books(digits('In Acts two Peter stands up, and in chapter two Peter speaks.')), 'In Acts 2 Peter stands up, and in chapter 2 Peter speaks.');
  // The chapter after a numbered book is a number even when it is "one".
  assert.strictEqual(books(digits('We saw it in Second Corinthians five and in First Peter one, and in 1st John one.')), 'We saw it in 2 Corinthians 5 and in 1 Peter 1, and in 1 John 1.');
});

/* ---- The page's own check lets these changes through ---- */

test('4.1: writing a number, a reference or a numbered book in digits is not a change to the speaker\'s words', () => {
  [['two three', '2:3'], ['three twenty-four', '3:24'], ['forty-five thousand', '45,000'], ['a hundred', '100'], ['two thousand years', '2,000 years'], ['two million', '2 million'],
   ['First John', '1st John'], ['First John two three', '1 John 2:3'], ['second Timothy three sixteen', '2 Timothy 3:16'], ['in First John we read that God is light', 'In 1st John, we read that God is light.'],
   ['nineteen eighty-four', '1984'], ['Psalm one nineteen', 'Psalm 119'], ['in two thousand five', 'in 2005'], ['nine thirty', '9:30'], ['John three sixteen', 'John 3:16'], ['verse one', 'verse 1']]
    .forEach(([find, replace]) => assert.strictEqual(wordingProblem({ find, replace }), '', find + ' → ' + replace));
});

test('4.1: but a different number, or different words, is still held back', () => {
  [['two three', '3:2'], ['John three sixteen', 'John 31:6'], ['forty-five thousand', '54,000'], ['a hundred', '1,000'], ['First John', '2nd John'], ['First John', 'first Peter'],
   ['nineteen eighty-four', '1948'], ['ten verses', '10 lines'], ['first grade', '1 grade'], ['two three', '2:3 and 4']]
    .forEach(([find, replace]) => assert.ok(wordingProblem({ find, replace }), find + ' → ' + replace + ' must not be applied'));
});

/* ---- The written script never holds a reference back ---- */

test('4.9, 6: a written script that spells the reference in words does not keep the colon out', () => {
  const said = 'There are ten lines about the mill. Two three, "Then the miller rose early," two five, "And his son went with him."';
  const r = applyEdits(said, [{ find: 'Two three,', replace: '2:3,' }, { find: 'two five,', replace: '2:5,' }], scriptPunctuation(said));
  assert.strictEqual(r.text, 'There are ten lines about the mill. 2:3, "Then the miller rose early," 2:5, "And his son went with him."');
  assert.deepStrictEqual(r.held, []);
  assert.strictEqual(r.applied.length, 2);
});

/* ---- A verse read in part ---- */

const part = (corrected, verse) => blocksToPlain(layoutBlocks({ corrected, verses: [Object.assign({ canonical: '1 John 2:3', confidence: 'high' }, verse)] }));
const OPEN = { startsWith: 'Then the miller rose', endsWith: 'rose early and', partial: true };

test('6: a verse read in part closes with three periods where the teacher stopped mid-sentence', () => {
  assert.strictEqual(part('He reads. 2:3, "Then the miller rose early and," and he stops there.', OPEN), 'He reads. 2:3,\n\n"Then the miller rose early and..." (1 John 2:3)\n\nand he stops there.');
  assert.strictEqual(part('He reads. "Then the miller rose early and" and he stops.', OPEN), 'He reads.\n\n"Then the miller rose early and..." (1 John 2:3)\n\nand he stops.', 'with no mark at all');
  assert.strictEqual(part('He reads. "Then the miller rose early and;" He stops.', OPEN), 'He reads.\n\n"Then the miller rose early and..." (1 John 2:3)\n\nHe stops.', 'a semicolon');
  assert.strictEqual(part('He reads. "Then the miller rose early and\u2026" He stops.', OPEN), 'He reads.\n\n"Then the miller rose early and..." (1 John 2:3)\n\nHe stops.', 'dots the transcript already had are not doubled');
  assert.strictEqual(part('He reads. "Then the miller rose early and said, \'Come with me,\'" He stops.', { startsWith: 'Then the miller rose', endsWith: 'Come with me', partial: true }),
    'He reads.\n\n"Then the miller rose early and said, \'Come with me...\'" (1 John 2:3)\n\nHe stops.', 'speech inside the verse still closes');
});

test('6: a quotation that ends on a full stop gets none, and neither does a whole verse that happens to end on a comma', () => {
  const stop = 'He reads. "Then the miller rose early." He stops.';
  assert.strictEqual(part(stop, { startsWith: 'Then the miller rose', endsWith: 'rose early.', partial: true }), 'He reads.\n\n"Then the miller rose early." (1 John 2:3)\n\nHe stops.');
  assert.strictEqual(part(stop.replace('early.', 'early?'), { startsWith: 'Then the miller rose', endsWith: 'rose early?', partial: true }), 'He reads.\n\n"Then the miller rose early?" (1 John 2:3)\n\nHe stops.');
  // Read to its end, as far as the edit pass could tell: the comma is the Bible's own, and stays.
  assert.strictEqual(part('He reads. "Then the miller rose early and," He stops.', { startsWith: 'Then the miller rose', endsWith: 'rose early and' }), 'He reads.\n\n"Then the miller rose early and," (1 John 2:3)\n\nHe stops.');
});

test('6: the three periods are layout only — the saved transcript does not carry them', () => {
  const s = { corrected: 'He reads. "Then the miller rose early and," He stops.', verses: [Object.assign({ canonical: '1 John 2:3', confidence: 'high' }, OPEN)] };
  const before = JSON.stringify(s);
  layoutBlocks(s);
  assert.strictEqual(JSON.stringify(s), before);
});

test('the answer: a P row is a verse read in part, and everything else about it is a V row', () => {
  const got = parseAnswer(['V | Verse 1 | Then the miller rose | rose early. | 1 John 2:1', 'P | 2:3 | And his son went | with him when | 1 John 2:3', 'P | | So they came to | the mill because | 1 John 2:5 | may be verse 6', 'END'].join('\n'));
  assert.strictEqual(got.complete, true);
  assert.deepStrictEqual(got.verses, [
    { reference: 'Verse 1', startsWith: 'Then the miller rose', endsWith: 'rose early.', canonical: '1 John 2:1', confidence: 'high', note: '' },
    { reference: '2:3', startsWith: 'And his son went', endsWith: 'with him when', canonical: '1 John 2:3', confidence: 'high', note: '', partial: true },
    { reference: '', startsWith: 'So they came to', endsWith: 'the mill because', canonical: '1 John 2:5', confidence: 'low', note: 'may be verse 6', partial: true }]);
});

/* ---- Through the edit pass ---- */

const GUIDE = ['Welcome back my friends to First John.',
  'In fact, there are ten lines about the mill that anchor the whole letter. Two three, "Then the miller rose early and," two five, "And his son went with him when," three twenty-four, "So they came to the mill because." And there were forty-five thousand of them in the first place.',
  'So turn to First John chapter two, where no one is left out. Verse one. "The grain was ground for forty days." That is twelve words about one thing.'].join('\n\n');
const ANSWER = ['E | Welcome back my friends to | Welcome back, my friends, to',
  'P | Two three | Then the miller rose | rose early and | 1 John 2:3',
  'P | two five | And his son went | with him when | 1 John 2:5',
  'P | three twenty-four | So they came to | the mill because | 1 John 3:24',
  'V | Verse one | The grain was ground | for forty days. | 1 John 2:1',
  'END'].join('\n');

async function edit(answer, written) {
  const Q = makePage(makeStore());
  Q.ev('state').bookTitle = '1 John';
  const s = Object.assign(Q.ev('newSection')(), { name: '1 John – Chapter 2', raw: GUIDE });
  const prompts = [];
  await Q.ev('runEditOnSection')(s, (prompt) => { prompts.push(prompt); return Promise.resolve({ text: answer, truncated: false, modelTierApplied: 'default' }); }, null, null, written || null);
  return { Q, s, prompt: prompts[0] };
}

const WANT = ['Welcome back, my friends, to 1st John.',
  'In fact, there are 10 lines about the mill that anchor the whole letter. 2:3, "Then the miller rose early and," 2:5, "And his son went with him when," 3:24, "So they came to the mill because." And there were 45,000 of them in the first place.',
  'So turn to 1st John chapter 2, where no one is left out. Verse 1. "The grain was ground for forty days." That is 12 words about one thing.'].join('\n\n');

test('through the edit pass: numbers, references and the numbered book are written by the page, with the edit pass only naming the verses', async () => {
  const { Q, s, prompt } = await edit(ANSWER);
  assert.deepStrictEqual(logged, [], 'nothing went wrong on the way');
  assert.strictEqual(s.status, 'edited');
  assert.strictEqual(s.corrected, WANT);
  assert.ok(/First John\.\n/.test(prompt) === false && /to 1st John\./.test(prompt), 'the numbered book is already in its form when the transcript is sent');
  assert.ok(/numbers? written in digits/.test(s.summary), s.summary);
  assert.deepStrictEqual(s.suggested, [], 'nothing was held back');
  assert.deepStrictEqual(s.edits.filter((e) => e.kind === 'number').map((e) => [e.find, e.replace]), [['ten', '10'], ['forty-five thousand', '45,000'], ['two', '2'], ['one', '1'], ['twelve', '12']]);
  assert.deepStrictEqual(s.edits.filter((e) => e.kind === 'reference').map((e) => [e.find, e.replace]), [['First John', '1st John'], ['Two three', '2:3'], ['two five', '2:5'], ['three twenty-four', '3:24']]);
  assert.strictEqual(s.changeCount, s.edits.length);
  assert.deepStrictEqual(s.verses.map((v) => !!v.partial), [true, true, true, false]);
  // And as it is laid out: each part-read verse set off with its reference, three periods where the teacher stopped mid-sentence.
  const plain = blocksToPlainOf(Q, s);
  assert.ok(plain.indexOf('2:3,\n\n"Then the miller rose early and..." (1 John 2:3)\n\n2:5,\n\n"And his son went with him when..." (1 John 2:5)\n\n3:24,\n\n"So they came to the mill because." (1 John 3:24)') !== -1, plain);
  assert.ok(plain.indexOf('Verse 1.\n\n"The grain was ground for forty days." (1 John 2:1)\n\nThat is 12 words about one thing.') !== -1, plain);
  const html = Q.ev('renderSection')(s, 0);
  assert.ok(/early and\.\.\.(?:&quot;|") \(1 John 2:3\)/.test(html), 'and on the card');
});
function blocksToPlainOf(Q, s) { return Q.ev('blocksToPlain')(Q.ev('layoutBlocks')(s)); }

test('through the edit pass: where the edit pass writes the reference itself, a written script that spells it out does not stop it', async () => {
  const answer = ['E | Two three, | 2:3,', 'E | two five, | 2:5,', 'E | three twenty-four, | 3:24,'].concat(ANSWER.split('\n').slice(1)).join('\n');
  const { s } = await edit(answer, { id: 'w1', title: '1 John 2 — Jones', text: GUIDE });
  assert.deepStrictEqual(logged, []);
  assert.strictEqual(s.corrected, WANT.replace('Welcome back, my friends, to', 'Welcome back my friends to'), 'the written script has the opening as the transcript does, and nothing else is different');
  assert.deepStrictEqual(s.suggested.filter((e) => /\d:\d/.test(e.replace)), [], 'no reference was held back for the written script');
});

test('a fault in writing the numbers leaves the guide edited, with its numbers as they were said', async () => {
  const Q = makePage(makeStore());
  Q.ev('state').bookTitle = '1 John';
  Q.ev('writeNumbers = function () { throw new Error("boom"); }');
  const s = Object.assign(Q.ev('newSection')(), { name: '1 John – Chapter 2', raw: GUIDE });
  await Q.ev('runEditOnSection')(s, () => Promise.resolve({ text: ANSWER, truncated: false, modelTierApplied: 'default' }), null, null, null);
  assert.strictEqual(s.status, 'edited');
  assert.ok(/there are ten lines/.test(s.corrected) && /Welcome back, my friends, to 1st John\./.test(s.corrected));
  assert.ok(logged.some((l) => /numbers in this guide could not be written in digits/.test(l)));
  logged.length = 0;
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); say.log('  ok  ' + name); }
    catch (err) { failed += 1; say.log('FAIL  ' + name + '\n      ' + String(err && err.stack || err).split('\n').slice(0, 9).join('\n      ')); }
  }
  say.log('\n' + (tests.length - failed) + ' checks passed' + (failed ? ', ' + failed + ' FAILED' : ''));
  process.exit(failed ? 1 : 0);
})();
