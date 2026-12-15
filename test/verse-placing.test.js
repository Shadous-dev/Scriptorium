#!/usr/bin/env node
/*
 * verse-placing.test.js — checks SOURCE-OF-TRUTH 6: every verse the edit pass
 * found is set off, wherever its words are in the transcript. The edit pass
 * names a verse by its first and last few words as they would read after its
 * own changes; when the page holds a change back, or the speaker read the
 * verse a little differently, those words are not in the text exactly, and the
 * verse is placed by the closest match. One that still cannot be found says so
 * on the card, and a person can place it by hand.
 *
 *   node test/verse-placing.test.js
 *
 * No dependencies. The whole page is loaded against a stand-in store.
 */
const assert = require('assert');
const { makeStore, makePage } = require('./whole-page');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const say = { log: console.log.bind(console) }, logged = [];
console.warn = console.error = (...a) => { logged.push(a.map(String).join(' ')); };

const P = makePage(makeStore());
const layoutBlocks = P.ev('layoutBlocks'), verseSpan = P.ev('verseSpan'), nearWords = P.ev('nearWords'), writeNumbers = P.ev('writeNumbers');
const verseBlocks = (corrected, verses) => layoutBlocks({ corrected, verses }).filter((b) => b.type === 'verse');

// The two guides in the report of 2026-12-15, as they stood on the card.
const HEROD = 'In fact, we\'ll see fears and doubts make quite the cameo in this chapter, just like they do in our own lives. Let\'s get started in verse 1. ' +
  'At that time, Herod, the Trekarch heard the reports about Jesus. And he said to his attendants, this is John the Baptist. He\'s risen from the dead. That is why miraculous powers are at work in him.\n\n' +
  'Now Herod had arrested John and bound him and put him in prison.';
const HEROD_VERSE = { reference: 'verse 1', startsWith: 'At that time, Herod the tetrarch', endsWith: 'powers are at work in him.\'', canonical: 'Matthew 14:1-2', confidence: 'high', note: '' };

const WITNESS = 'Verse 16: "But if they will not listen, take one or two others along, so that every matter may be established by the testimony of two or three witnesses. ' +
  'If they still refuse to listen, tell it to the church. And if they refuse to listen even to the church, treat them as you would a pagan or a tax collector.\n\n' +
  'Truly I tell you, whatever you bind on earth will be bound in heaven, and whatever you loose on earth will be loosed in heaven. ' +
  'Again, truly I tell you that if 2 of you on earth agree about anything they ask for, it will be done for them by my Father in heaven. ' +
  'For where 2 or 3 gather in my name, there I am with them Okay, so Jesus is talking here about church discipline.';
const WITNESS_VERSE = { reference: 'Verse 16', startsWith: 'But if they will not listen', endsWith: 'there am I with them', canonical: 'Matthew 18:16-20', confidence: 'high', note: '' };

test('a verse whose first words carry a fix the page held back is still set off (Matthew 14:1-2, "Herod, the Trekarch")', () => {
  const blocks = layoutBlocks({ corrected: HEROD, verses: [HEROD_VERSE] }), verse = blocks.filter((b) => b.type === 'verse');
  assert.strictEqual(verse.length, 1, 'it is set off');
  assert.strictEqual(verse[0].text, '"At that time, Herod, the Trekarch heard the reports about Jesus. And he said to his attendants, this is John the Baptist. He\'s risen from the dead. That is why miraculous powers are at work in him."');
  assert.strictEqual(verse[0].ref, 'Matthew 14:1-2');
  assert.strictEqual(verse[0].loose, true, 'and marked as placed by the closest match');
  assert.ok(/verse 1\.$/.test(blocks[0].text) && /^Now Herod had arrested John/.test(blocks[2].text), 'the teacher\'s own words stay outside it');
});

test('a verse the speaker read a little differently is still set off, to its last word and no further (Matthew 18:16-20, "there I am with them")', () => {
  const blocks = layoutBlocks({ corrected: WITNESS, verses: [WITNESS_VERSE] }), verse = blocks.filter((b) => b.type === 'verse');
  assert.strictEqual(verse.length, 1);
  assert.ok(/^"But if they will not listen, take one or two others along/.test(verse[0].text), verse[0].text);
  assert.ok(/For where 2 or 3 gather in my name, there I am with them"$/.test(verse[0].text), verse[0].text);
  assert.strictEqual(verse[0].loose, true);
  assert.strictEqual(blocks[blocks.length - 1].text, 'Okay, so Jesus is talking here about church discipline.');
  assert.strictEqual(blocks[0].text, 'Verse 16:');
});

test('two more from a real guide: a quotation mark of the other kind, and a word the page did not let the edit pass add (Matthew 15)', () => {
  const text = 'Ooh. Verse 12: Then the disciples came to him and asked, "Do you know that the Pharisees were offended when they heard this?"\n\n' +
    'Jesus replied, "Every plant my Heavenly Father has not planted will be pulled up by the roots. Leave them. They are blind guides. If the blind lead the blind, both will fall into a pit." Peter said, "Explain the parable to us." Here we go again.\n\n' +
    'Jesus says it again so they can\'t miss it in verse 17. "Don\'t you see? Whatever enters the mouth goes into the stomach and then out of the body? But the things that come out of a person\'s mouth come from the heart, and these defile them.\n\n' +
    'These are what defile a person; but eating with unwashed hands does not defile them." I don\'t know about you.';
  const verses = [
    { startsWith: 'Then the disciples came to him', endsWith: 'the blind, both will fall into a pit.', canonical: 'Matthew 15:12-14', confidence: 'high' },
    { startsWith: 'Peter said, \'Explain the parable', endsWith: 'Explain the parable to us.', canonical: 'Matthew 15:15', confidence: 'high' },
    { startsWith: 'Don\'t you see that whatever enters', endsWith: 'does not defile them.', canonical: 'Matthew 15:17-20', confidence: 'high' }];
  const got = verseBlocks(text, verses);
  assert.deepStrictEqual(got.map((b) => b.index), [0, 1, 2], 'all three are set off; before this, only the first was');
  assert.strictEqual(got[1].text, '"Peter said, \'Explain the parable to us.\'"');
  assert.ok(/^"Don't you see\? Whatever enters the mouth/.test(got[2].text) && /unwashed hands does not defile them\."$/.test(got[2].text), got[2].text);
  assert.deepStrictEqual(got.map((b) => !!b.loose), [false, false, true], 'a different quotation mark is not a different word; a missing word is');
});

test('placing a verse never changes a word of the transcript', () => {
  const s = { corrected: WITNESS, verses: [WITNESS_VERSE] }, before = JSON.stringify(s);
  layoutBlocks(s);
  assert.strictEqual(JSON.stringify(s), before);
  const said = layoutBlocks(s).map((b) => b.text).join(' ').replace(/\(Matthew 18:16-20\)/, '').replace(/["']/g, '').replace(/\s+/g, ' ').trim();
  assert.strictEqual(said, WITNESS.replace(/["']/g, '').replace(/\s+/g, ' ').trim(), 'every word is still there, in order, and none is added');
});

test('punctuation, capitals and how a number is written are set aside, and that is not called a closest match', () => {
  const text = 'He said this. For where 2 or 3 gather in my Name — there am I with them. And then he went on.';
  const q = verseSpan(text, { startsWith: 'for where two or three gather', endsWith: 'there am I, with them' }, 0);
  assert.ok(q && !q.loose, 'placed, and exactly');
  assert.strictEqual(text.slice(q.start, q.end), 'For where 2 or 3 gather in my Name — there am I with them');
  const twenty = verseSpan('It rained forty days and forty nights on the earth.', { startsWith: 'It rained 40 days and', endsWith: 'nights on the earth' }, 0);
  assert.ok(twenty && !twenty.loose);
});

test('one word may differ, be missing, be added or change places; more than that is not a match', () => {
  const text = 'So he got up and went to his father. But while he was still a long way off, his father saw him.';
  const at = (needle) => { const hit = nearWords(text, needle, 0, text.length); return hit ? [text.slice(hit.start, hit.end), hit.missed] : null; };
  assert.deepStrictEqual(at('So he got up and went'), ['So he got up and went', 0]);
  assert.deepStrictEqual(at('So he rose up and went'), ['So he got up and went', 1], 'a different word');
  assert.deepStrictEqual(at('So he got up and then went'), ['So he got up and went', 1], 'a word the transcript does not have');
  assert.deepStrictEqual(at('So he got and went to'), ['So he got up and went to', 1], 'a word the transcript has and the anchor has not');
  assert.deepStrictEqual(at('he was still a way long off'), ['he was still a long way off', 1], 'two words that changed places');
  assert.deepStrictEqual(at('his father saw them'), ['his father saw him', 1], 'a misheard last word is kept inside the match');
  assert.strictEqual(at('So she rose up and went'), null, 'two of six');
  assert.strictEqual(at('his mother saw'), null, 'fewer than four words must all match');
  assert.deepStrictEqual(at('his father saw'), ['his father saw', 0]);
  assert.deepStrictEqual(at('But while he was yet a great way off his father saw him'), ['But while he was still a long way off, his father saw him', 2], 'two, of eight or more');
  assert.strictEqual(at('And while he was yet a great way off his father saw him'), null);
  assert.strictEqual(at(''), null);
  assert.strictEqual(at('— … —'), null);
});

test('words that are in the text exactly are used before any closest match, and the closest of several wins', () => {
  const text = 'And she said to him, wait. Later on. And he said to them, come. And he said to him, follow me and I will send you.';
  const exact = verseSpan(text, { startsWith: 'And he said to him', endsWith: 'I will send you' }, 0);
  assert.strictEqual(text.slice(exact.start, exact.start + 26), 'And he said to him, follow');
  assert.ok(!exact.loose);
  const near = nearWords('The boy ran home fast. The girl ran home fast too.', 'the girl ran home quick', 0, 99);
  assert.strictEqual(near.start, 23, 'one word off beats two words off, though it comes later');
});

test('verses are still taken in order: two that open alike are two places, and a closest match starts after the verse before', () => {
  const text = 'Jesus answered and said to them, go. Then this. Jesus answered and said to her, come and see the place.';
  const got = verseBlocks(text, [
    { startsWith: 'Jesus answered and said', endsWith: 'to them, go', canonical: 'John 1:1', confidence: 'high' },
    { startsWith: 'Jesus replied and said to her', endsWith: 'see the place', canonical: 'John 1:2', confidence: 'high' }]);
  assert.deepStrictEqual(got.map((b) => b.text), ['"Jesus answered and said to them, go."', '"Jesus answered and said to her, come and see the place."']);
  assert.deepStrictEqual(got.map((b) => !!b.loose), [false, true]);
});

test('a verse\'s last words are not looked for past the usual reach, and a verse that cannot be found is not set off', () => {
  const far = 'In the beginning was the Word here. ' + 'And more was said about it. '.repeat(120) + 'and the Word was with God in the end.';
  assert.strictEqual(verseSpan(far, { startsWith: 'In the beginning was the Word', endsWith: 'the Word was near God in the end' }, 0), null);
  assert.deepStrictEqual(verseBlocks(HEROD, [{ startsWith: 'Blessed are the poor in spirit', endsWith: 'theirs is the kingdom of heaven', canonical: 'Matthew 5:3', confidence: 'high' }]), []);
  assert.deepStrictEqual(verseBlocks(HEROD, [{ startsWith: 'At that time, Herod the tetrarch', endsWith: '', canonical: 'Matthew 14:1', confidence: 'high' }]), [], 'no last words, no guess at where it ends');
});

test('numbers inside a verse placed by the closest match stay as the Bible prints them', () => {
  const text = WITNESS.replace('if 2 of you', 'if two of you').replace('where 2 or 3 gather', 'where two or three gather') + ' He said it ten times.';
  const rows = [], out = writeNumbers(text, [WITNESS_VERSE], rows);
  assert.ok(/if two of you on earth/.test(out) && /where two or three gather/.test(out) && /two or three witnesses/.test(out), out);
  assert.ok(/He said it 10 times\./.test(out), 'and a number outside it is still written in digits');
});

function guide(Q, corrected, verses, more) {
  const s = Object.assign(Q.ev('newSection')(), { name: 'Matthew – Chapter 14', raw: corrected, corrected, editedFromRaw: corrected, status: 'edited', editedAt: 1, verses: verses.map((v) => Object.assign({}, v)), edits: [], changeCount: 0 }, more || {});
  Q.ev('state').bookTitle = 'Matthew';
  Q.ev('state').sections.push(s);
  return s;
}
const LOST = { reference: 'verse 3', startsWith: 'Now Herod had seized John and chained', endsWith: 'thrown him into the dungeon', canonical: 'Matthew 14:3', confidence: 'high', note: '' };

test('the card says which verses were placed by the closest match and which could not be placed, apart from anything about the reference', () => {
  const Q = makePage(makeStore());
  const s = guide(Q, HEROD, [HEROD_VERSE, LOST]);
  const html = Q.ev('renderSection')(s, 0);
  assert.ok(/Scripture used — 1 of 2 set in bold · 1 not placed, marked below · 1 placed by the closest match/.test(html), html.match(/Scripture used[^<]*/));
  assert.ok(!/could not be found in the text/.test(html), 'the old line, which did not say which, is gone');
  const rows = html.match(/<li[\s\S]*?<\/li>/g).filter((r) => /verse-quote/.test(r));
  assert.strictEqual(rows.length, 2);
  assert.ok(/Set in bold by its closest match/.test(rows[0]) && /data-action="span-edit"[^>]*data-i="0"[^>]*>Change its words</.test(rows[0]));
  assert.ok(/Not set in bold: the page could not find these words in the transcript\. This is separate from the reference\./.test(rows[1]) && /data-action="span-edit"[^>]*data-i="1"[^>]*>Place it by hand</.test(rows[1]));
  assert.ok(/<blockquote class="verse-block[^"]*"><strong>(?:&quot;|")At that time, Herod, the Trekarch/.test(html), 'and the verse is set off in the transcript on the card');
  // A verse found exactly says nothing more.
  const R = makePage(makeStore());
  const plain = R.ev('renderSection')(guide(R, HEROD, [Object.assign({}, HEROD_VERSE, { startsWith: 'At that time, Herod, the Trekarch', endsWith: 'powers are at work in him' })]), 0);
  assert.ok(/Scripture used — 1 of 1 set in bold</.test(plain) && !/span-edit/.test(plain) && !/closest match/.test(plain));
});

test('a person can place a verse by hand: it is listed as a change, the guide needs approving again, and no word of the transcript changes', () => {
  const Q = makePage(makeStore());
  const s = guide(Q, HEROD, [HEROD_VERSE, LOST], { approvedAt: 5 });
  const set = Q.ev('setVerseWords');
  assert.ok(/at least two of each/.test(set(s.id, 1, 'Now', 'prison')), 'too little to go on');
  assert.ok(/could not be found in the Edited Transcript/.test(set(s.id, 1, 'Blessed are the poor', 'kingdom of heaven')), 'words that are not there');
  assert.ok(/run into the verse before/.test(set(s.id, 1, 'And he said to his attendants', 'put him in prison')), 'words inside the verse before');
  assert.ok(/isn’t there any more/.test(set(s.id, 7, 'Now Herod had', 'him in prison')));
  assert.strictEqual(s.edits.length, 0); assert.strictEqual(s.approvedAt, 5, 'a refusal changes nothing');
  assert.strictEqual(set(s.id, 1, '  "Now Herod had arrested John', 'and put him in prison." '), '');
  assert.strictEqual(s.corrected, HEROD, 'the transcript is as it was');
  assert.deepStrictEqual([s.verses[1].startsWith, s.verses[1].endsWith, s.verses[1].placedByHand], ['Now Herod had arrested John', 'and put him in prison.', true]);
  assert.strictEqual(s.verses[1].canonical, 'Matthew 14:3', 'its reference is not touched');
  assert.deepStrictEqual(s.edits.map((e) => [e.kind, e.note, e.replace]), [['hand', 'verse — where it starts and ends, set by hand', 'Now Herod had arrested John … and put him in prison.']]);
  assert.strictEqual(s.changeCount, 1);
  assert.ok(!s.approvedAt, 'what is set off as Scripture is part of what is published');
  const verse = Q.ev('layoutBlocks')(s).filter((b) => b.type === 'verse');
  assert.deepStrictEqual(verse.map((b) => b.ref), ['', 'Matthew 14:1-3'], 'read back to back, so they share one reference (6)');
  assert.strictEqual(verse[1].text, '"Now Herod had arrested John and bound him and put him in prison."');
  assert.ok(/Scripture used — 2 of 2 set in bold · 1 placed by the closest match/.test(Q.ev('renderSection')(s, 0)));
  // The glossary learns only from words changed by hand, and this is not one.
  assert.deepStrictEqual(Q.ev('guideEvidence')(s).pairs, []);
});

test('the boxes for placing a verse by hand open on the row asked for, filled with the words the edit pass gave', () => {
  const Q = makePage(makeStore());
  const s = guide(Q, HEROD, [HEROD_VERSE, LOST]);
  Q.ev('spanEdit = { id: ' + JSON.stringify(s.id) + ', i: 1 }');
  const html = Q.ev('renderSection')(s, 0);
  assert.ok(/data-span-first type="text" value="Now Herod had seized John and chained"/.test(html) && /data-span-last type="text" value="thrown him into the dungeon"/.test(html));
  assert.ok(/data-action="span-save">Set in bold</.test(html) && /data-action="span-cancel">Cancel</.test(html));
  assert.strictEqual((html.match(/data-span-first/g) || []).length, 1, 'one row at a time');
});

test('through the edit pass: a change the page holds back no longer costs the verse its bolding', async () => {
  const Q = makePage(makeStore());
  Q.ev('state').bookTitle = 'Matthew';
  const raw = 'Welcome back my friends. Verse 20. For where two or three gather in my name, there I am with them. Okay, so Jesus is talking here about church discipline.';
  const s = Object.assign(Q.ev('newSection')(), { name: 'Matthew – Chapter 18', raw });
  const answer = ['E | Welcome back my friends. | Welcome back, my friends.',
    'F | there I am with them. | there am I with them." | matches the NIV',
    'V | Verse 20 | For where two or three | there am I with them. | Matthew 18:20',
    'END'].join('\n');
  await Q.ev('runEditOnSection')(s, () => Promise.resolve({ text: answer, truncated: false, modelTierApplied: 'default' }), null, null, null);
  assert.strictEqual(s.status, 'edited');
  assert.ok(/there I am with them/.test(s.corrected) && !/there am I/.test(s.corrected), 'the speaker\'s words stand: ' + s.corrected);
  assert.ok(/For where two or three gather/.test(s.corrected), 'and the numbers inside the verse stay words');
  const verse = Q.ev('layoutBlocks')(s).filter((b) => b.type === 'verse');
  assert.strictEqual(verse.length, 1, 'the verse is set off all the same');
  assert.strictEqual(verse[0].text.replace(/[.,]/g, ''), '"For where two or three gather in my name there I am with them"');
  assert.strictEqual(verse[0].ref, 'Matthew 18:20');
});

test('SECURITY: words given for a verse are shown as text, and a long hostile transcript is still quick', () => {
  const Q = makePage(makeStore());
  const s = guide(Q, HEROD, [Object.assign({}, LOST, { startsWith: '"><img src=x onerror=alert(1)> Now Herod', endsWith: '<script>alert(2)</script> the dungeon' })]);
  Q.ev('spanEdit = { id: ' + JSON.stringify(s.id) + ', i: 0 }');
  const html = Q.ev('renderSection')(s, 0);
  assert.ok(!/<img\b/i.test(html) && !/<script\b/i.test(html) && /&lt;img src=x/.test(html));
  assert.ok(/could not be found|at least two/.test(Q.ev('setVerseWords')(s.id, 0, '<b>', '__proto__ constructor')));
  const big = ('the the the and the of the and the the. ').repeat(12000);                  // about 480,000 characters of near-misses
  const verses = []; for (let i = 0; i < 40; i++) verses.push({ startsWith: 'the and the of a the and', endsWith: 'of the and the a the', canonical: 'Luke 1:' + (i + 1), confidence: 'high' });
  const t0 = Date.now();
  layoutBlocks({ corrected: big, verses });
  const ms = Date.now() - t0;
  assert.ok(ms < 4000, 'took ' + ms + ' ms');
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); say.log('  ok  ' + name); }
    catch (err) { failed += 1; say.log('FAIL  ' + name + '\n      ' + String(err && err.stack || err).split('\n').slice(0, 9).join('\n      ')); }
  }
  if (logged.length) { failed += 1; say.log('FAIL  something was logged that no test expected:\n      ' + logged.slice(0, 5).join('\n      ')); }
  say.log('\n' + (tests.length - failed) + ' checks passed' + (failed ? ', ' + failed + ' FAILED' : ''));
  process.exit(failed ? 1 : 0);
})();
