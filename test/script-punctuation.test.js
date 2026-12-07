#!/usr/bin/env node
/*
 * script-punctuation.test.js — checks the last part of SOURCE-OF-TRUTH 4.9:
 * where the transcript follows the written script word for word and is
 * already punctuated as the script is, a change the edit pass proposes to
 * that punctuation is not made. It is listed as a suggestion instead.
 *
 *   node test/script-punctuation.test.js
 *
 * No dependencies and no call to Claude. Every transcript and written script
 * here is made up.
 */
const assert = require('assert');
const { makeStore, makePage } = require('./whole-page');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const logged = [], say = { log: console.log.bind(console) };
console.warn = console.error = (...args) => { logged.push(args.map((a) => (a && a.message) || String(a)).join(' ')); };

const P = makePage(makeStore());
const applyEdits = P.ev('applyEdits'), scriptPunctuation = P.ev('scriptPunctuation'), wordingKey = P.ev('wordingKey'), sentenceMarks = P.ev('sentenceMarks');
const KEPT = P.ev('SCRIPT_KEPT');
// Apply one or more edits to a transcript with a written script standing behind it.
const run = (transcript, script, edits) => applyEdits(transcript, edits.map(([find, replace, more]) => Object.assign({ find, replace }, more || {})), scriptPunctuation(script));

const POINT = 'Paul is not done yet and he is making a point. So in verse 11 he turns to the crowd and he speaks.';

/* ---- The rule itself ---- */

test('the transcript has the script\'s full stop: a suggested comma there is not made, and is listed', () => {
  const r = run(POINT, POINT, [['making a point. So in verse 11', 'making a point, so in verse 11']]);
  assert.strictEqual(r.text, POINT, 'the transcript is left exactly as it was');
  assert.deepStrictEqual(r.applied, []);
  assert.deepStrictEqual(r.held, [{ find: 'a point. So in', replace: 'a point, so in', kind: KEPT, note: 'the written script punctuates this the way the transcript already does' }]);
});

test('and the other way round: the transcript has the script\'s comma, so a suggested full stop is not made', () => {
  const comma = POINT.replace('point. So', 'point, so');
  const r = run(comma, comma, [['a point, so in', 'a point. So in']]);
  assert.strictEqual(r.text, comma);
  assert.strictEqual(r.held.length, 1);
  assert.strictEqual(r.held[0].replace, 'a point. So in');
});

test('the transcript differs from the script: the suggestion is kept, and says the script supports it', () => {
  const script = POINT.replace('point. So', 'point, so');
  const r = run(POINT, script, [['making a point. So in verse 11', 'making a point, so in verse 11']]);
  assert.strictEqual(r.text, script, 'the change is made');
  assert.deepStrictEqual(r.held, []);
  assert.strictEqual(r.applied[0].source, 'script', 'and its row can say the written script supports it');
});

test('the script punctuates it a third way: the suggestion is made as given, and nothing is claimed for it', () => {
  const r = run(POINT, POINT.replace('point. So', 'point; so'), [['a point. So in', 'a point, so in']]);
  assert.strictEqual(r.text, POINT.replace('point. So', 'point, so'));
  assert.deepStrictEqual([r.held.length, r.applied.length, r.applied[0].source], [0, 1, undefined]);
});

test('an ad-lib: the words are not in the script, so the script says nothing and the suggestion stands', () => {
  const script = 'Paul is making an argument here. In verse 11 he addresses the people gathered around him.';
  const r = run(POINT, script, [['a point. So in', 'a point, so in']]);
  assert.strictEqual(r.text, POINT.replace('point. So', 'point, so'));
  assert.deepStrictEqual(r.held, []);
});

test('word for word means three words on each side: one word different beside the mark and the script says nothing', () => {
  const near = POINT.replace('So in verse 11', 'So in chapter 11');
  assert.strictEqual(run(POINT, near, [['a point. So in', 'a point, so in']]).held.length, 0, 'a different word after the mark');
  const before = POINT.replace('is making a point', 'was making a point');
  assert.strictEqual(run(POINT, before, [['a point. So in', 'a point, so in']]).held.length, 1, 'the fourth word back may differ: the three beside the mark still match');
  const closer = POINT.replace('making a point', 'making his point');
  assert.strictEqual(run(POINT, closer, [['a point. So in', 'a point, so in']]).held.length, 0, 'a different word two back from the mark');
});

test('the script has the passage twice, punctuated differently: it settles nothing', () => {
  const twice = POINT + '\n\n' + POINT.replace('point. So', 'point, so');
  const r = run(POINT, twice, [['a point. So in', 'a point, so in']]);
  assert.deepStrictEqual([r.held.length, r.applied.length, r.applied[0].source], [0, 1, undefined]);
  const same = POINT + '\n\n' + POINT;
  assert.strictEqual(run(POINT, same, [['a point. So in', 'a point, so in']]).held.length, 1, 'twice the same way does');
});

test('a question mark the script does not have is not added; one the script has is', () => {
  const said = 'So what do we learn from the miller. We learn that small things matter to the Lord.';
  const edit = [['from the miller. We learn', 'from the miller? We learn']];
  assert.strictEqual(run(said, said, edit).text, said);
  const asked = said.replace('miller.', 'miller?');
  const r = run(said, asked, edit);
  assert.deepStrictEqual([r.text, r.applied[0].source], [asked, 'script']);
});

/* ---- One edit, several marks ---- */

test('an edit that changes two marks: the one the script agrees with stays, the other is made', () => {
  const said = 'Welcome back my friends to the valley and he is making a point. So in verse 11 he turns to the crowd.';
  const script = 'Welcome back, my friends, to the valley and he is making a point. So in verse 11 he turns to the crowd.';
  const r = run(said, script, [[said, 'Welcome back, my friends, to the valley and he is making a point, so in verse 11 he turns to the crowd.']]);
  assert.strictEqual(r.text, 'Welcome back, my friends, to the valley and he is making a point. So in verse 11 he turns to the crowd.');
  assert.strictEqual(r.applied.length, 1);
  assert.strictEqual(r.applied[0].replace, r.text, 'the row shows what was really put there');
  assert.strictEqual(r.applied[0].source, undefined, 'a mixed edit is not called supported');
  assert.deepStrictEqual(r.held.map((h) => [h.find, h.replace]), [['a point. So in', 'a point, so in']]);
});

test('edits after one that was left out still land in the right place', () => {
  const said = POINT + ' Then the crowd listens to him and they are quiet.';
  const r = run(said, said.replace('to him and', 'to him, and'), [['a point. So in', 'a point, so in'], ['listens to him and they', 'listens to him, and they']]);
  assert.strictEqual(r.text, said.replace('to him and', 'to him, and'));
  assert.deepStrictEqual([r.held.length, r.applied.length, r.unapplied.length], [1, 1, 0]);
});

/* ---- What it leaves alone ---- */

test('hyphens, apostrophes, quotation marks and capitals are not the script\'s to settle', () => {
  const said = 'Then the so called prophet said i am the one and its the millers word that counts today.';
  const fixed = 'Then the so-called prophet said, "I am the one," and it\'s the miller\'s word that counts today.';
  const r = run(said, said, [['so called prophet', 'so-called prophet'], ['its the millers word', 'it\'s the miller\'s word']]);
  assert.strictEqual(r.text, said.replace('so called', 'so-called').replace('its the millers', 'it\'s the miller\'s'));
  assert.deepStrictEqual(r.held, []);
  // Quotation marks go in; the commas that came with them are marks the script agrees are not there.
  const q = run(said, said, [[said, fixed]]);
  assert.ok(/"I am the one"/.test(q.text) && /so-called/.test(q.text) && /it's the miller's/.test(q.text), q.text);
  assert.strictEqual(q.text, "Then the so-called prophet said \"I am the one\" and it's the miller's word that counts today.", 'the commas the script does not have are not added');
  assert.strictEqual(q.held.length, 2);
  assert.strictEqual(wordingKey(q.text), wordingKey(said));
});

test('an edit that changes a word is none of its business: a mishearing is corrected as before', () => {
  const said = 'Then the miller went up to the land of us and his son went with him that day.';
  const r = run(said, said, [['the land of us', 'the land of Uz', { kind: 'misheard' }]]);
  assert.strictEqual(r.text, said.replace('of us', 'of Uz'));
  assert.deepStrictEqual(r.held, []);
});

test('a line in the script that ends with no mark says nothing about the sentence', () => {
  const said = 'Today we look at the miller and his word then he rose early and ground the grain.';
  const script = 'Today we look at the miller and his word\nthen he rose early and ground the grain.';
  const r = run(said, script, [['his word then he', 'his word. Then he']]);
  assert.strictEqual(r.text, said.replace('word then', 'word. Then'));
  assert.deepStrictEqual(r.held, []);
  // A line that ends with a mark does say something.
  const ended = script.replace('his word\n', 'his word.\n\n').replace('then he', 'Then he');
  assert.strictEqual(run(said.replace('word then', 'word. Then'), ended, [['his word. Then he', 'his word, then he']]).held.length, 1);
});

test('numbers and references are left to the reference rules', () => {
  const said = 'Now turn with me to John 3 16 and read it aloud with me today.';
  const r = run(said, said, [['John 3 16', 'John 3:16']]);
  assert.strictEqual(r.text, said.replace('3 16', '3:16'));
});

test('too near the start or the end of the transcript to be sure of the place: the suggestion stands', () => {
  const said = 'A point. So in verse 11 he turns to the crowd.';
  assert.strictEqual(run(said, said, [['A point. So in', 'A point, so in']]).held.length, 0);
});

test('with no written script nothing changes, and a fault in the check costs nothing', () => {
  const edits = [{ find: 'a point. So in', replace: 'a point, so in' }];
  assert.strictEqual(applyEdits(POINT, edits).text, POINT.replace('point. So', 'point, so'));
  assert.deepStrictEqual(applyEdits(POINT, edits).held, []);
  const broken = applyEdits(POINT, edits, () => { throw new Error('made to fail'); });
  assert.strictEqual(broken.text, POINT.replace('point. So', 'point, so'), 'the edit is made as it was given');
  assert.ok(logged.some((l) => /could not be checked/.test(l)));
});

/* ---- Found by trying to break it: each of these went wrong in the first version ---- */

const SAME = null;      // the written script is the transcript, word for word and mark for mark
// [what it shows, transcript, written script, [find, replace], the text afterwards (SAME: unchanged), marks listed as left alone]
const BROKE = [
  ['an accent typed as its own character stays on its letter: the comma is never put between them',
   'We saw that Jose' + String.fromCharCode(0x301) + ', the miller of the valley, rose early and went to the mill.', SAME,
   ['that Jose' + String.fromCharCode(0x301) + ', the miller of', 'that Jose' + String.fromCharCode(0x301) + ' the miller of'], SAME, 1],
  ['a dash typed as a hyphen between spaces is a mark: it is not left standing beside the comma that stays',
   'Then the miller rose early and ground the grain, then he went home to rest for the night.', SAME,
   ['ground the grain, then he went', 'ground the grain - then he went'], SAME, 1],
  ['the same where the transcript had no mark: the dash is not made',
   'Then the miller rose early and he ground the grain all day long in the mill.', SAME,
   ['rose early and he ground', 'rose early - and he ground'], SAME, 1],
  ['and where the transcript had a full stop',
   'He is making a point. So in verse 11 he turns to the crowd.', SAME,
   ['making a point. So in verse', 'making a point - so in verse'], SAME, 1],
  ['a full stop that stays does not move inside the bracket before it',
   'He kept his word to them (as in verse 11). So in the next verse he turns to the crowd.', SAME,
   ['in verse 11). So in the next', 'in verse 11), so in the next'], SAME, 1],
  ['nor inside a quotation mark',
   'Then the miller told them to "go home". Then he went back to the mill alone.', SAME,
   ['to "go home". Then he went', 'to "go home", then he went'], SAME, 1],
  ['the capital that came with a colon goes when the colon is not made',
   'So here is the whole point, grace is free for all of us today.', SAME,
   ['the whole point, grace is free', 'the whole point: Grace is free'], SAME, 1],
  ['the capital that came with a full stop goes too, though the apostrophe the edit straightened stays',
   'He is making a point, it’s clear in verse 11 that he means it.', SAME,
   ['making a point, it’s clear in', 'making a point. It\'s clear in'], 'He is making a point, it\'s clear in verse 11 that he means it.', 1],
  ['the transcript\'s own dash keeps its characters and its spaces when a quotation mark is added after it',
   'Then he said to them - go now and tell the others today my friends.', 'Then he said to them — go now and tell the others today my friends.',
   ['said to them - go now and tell', 'said to them, "Go now and tell'], 'Then he said to them - "Go now and tell the others today my friends.', 1],
  ['an edit that takes out a pair of quotation marks is made whole or not at all: here, as it was given',
   'Then the miller said "we rise early." So in verse 11 he turns to the crowd.', 'Then the miller said we rise early. So in verse 11 he turns to the crowd.',
   ['said "we rise early." So in verse', 'said we rise early, so in verse'], 'Then the miller said we rise early, so in verse 11 he turns to the crowd.', 0],
  ['a full stop between two numbers that ends a sentence is checked like any other',
   'We have seen this before in Romans 8. 1 Corinthians 13 says the same thing to us today.', SAME,
   ['in Romans 8. 1 Corinthians 13', 'in Romans 8, 1 Corinthians 13'], SAME, 1],
  ['an edit that also puts a number in digits still has its marks checked',
   'Paul is not done yet and he is making a point. So in verse eleven he turns to the crowd and he speaks.', 'Paul is not done yet and he is making a point. So in verse 11 he turns to the crowd and he speaks.',
   ['making a point. So in verse eleven', 'making a point, so in verse 11'], 'Paul is not done yet and he is making a point. So in verse 11 he turns to the crowd and he speaks.', 1],
  // Where the script does NOT say the sentence runs straight on, the suggestion stands.
  ['lines a PDF ran together: a capital in the script where the transcript has a small letter is a sentence starting',
   'The miller knows that grace is free for everyone mercy is new every morning peace is kept for the humble.', 'Three things the miller knows Grace is free for everyone Mercy is new every morning Peace is kept for the humble',
   ['free for everyone mercy is new every morning peace is kept', 'free for everyone. Mercy is new every morning. Peace is kept'], 'The miller knows that grace is free for everyone. Mercy is new every morning. Peace is kept for the humble.', 0],
  ['an aside the script sets in brackets is not "no punctuation"',
   'Jesus knew that he loved them all of them to the very end of it.', 'Jesus knew that he loved them (all of them) to the very end of it.',
   ['loved them all of them to the', 'loved them, all of them, to the'], 'Jesus knew that he loved them, all of them, to the very end of it.', 0],
  ['a hyphen hung on a word in the script is a dash, not nothing',
   'Paul is not done yet and he is making a point so in verse 11 he turns to the crowd.', 'Paul is not done yet and he is making a point- so in verse 11 he turns to the crowd.',
   ['making a point so in verse 11', 'making a point. So in verse 11'], 'Paul is not done yet and he is making a point. So in verse 11 he turns to the crowd.', 0],
  ['a tab or a table bar between two lines of the script is a break, like a new line',
   'Today the miller kept his word then he rose early and ground the grain.', 'Today the miller kept his word\tthen he rose early and ground the grain.',
   ['his word then he', 'his word. Then he'], 'Today the miller kept his word. Then he rose early and ground the grain.', 0],
];
BROKE.forEach(([name, transcript, script, [find, replace], after, kept]) => test('found in review: ' + name, () => {
  const r = run(transcript, script === SAME ? transcript : script, [[find, replace]]);
  assert.strictEqual(r.text, after === SAME ? transcript : after);
  assert.strictEqual(r.held.length, kept);
  assert.strictEqual(r.applied.length, r.text === transcript ? 0 : 1, 'a row is listed as applied only when something was');
  r.held.forEach((h) => assert.ok(r.text.indexOf(h.find) !== -1, 'the listed row quotes the passage as it stands: ' + h.find));
}));

test('found in review: nothing is claimed for an edit when one of its marks was never looked at', () => {
  // The last mark of the transcript is too near the end to check: the row may not say the script supports it.
  const said = 'Welcome back to the valley. Thanks for listening today and I will see you next time my friends.';
  const a = run(said, said.replace('today and', 'today, and'), [['Thanks for listening today and I will see you next time my friends.', 'Thanks for listening today, and I will see you next time my friends!']]);
  assert.deepStrictEqual([/friends!$/.test(a.text), a.applied[0].source], [true, undefined]);
  // A mark between two numbers that the script contradicts: the full stop stays, and the row claims nothing.
  const nums = 'Now that brings us to the end of verse 11. 12 men were sent out by him that day and they went gladly.';
  const b = run(nums, nums.replace('day and', 'day, and'), [['of verse 11. 12 men were sent out by him that day and they went', 'of verse 11, 12 men were sent out by him that day, and they went']]);
  assert.deepStrictEqual([b.text, b.applied[0].source, b.held.length], [nums.replace('day and', 'day, and'), undefined, 1]);
  const ref = 'Now turn with me to John 3 16 and read it aloud with me today.';
  const c = run(ref, ref.replace('3 16', '3.16').replace('aloud with', 'aloud, with'), [['John 3 16 and read it aloud with me', 'John 3:16 and read it aloud, with me']]);
  assert.deepStrictEqual([c.text, c.applied[0].source], ['Now turn with me to John 3:16 and read it aloud, with me today.', undefined]);
});

/* ---- It may leave marks alone; it may never change a word ---- */

test('SAFETY: whatever the edit and whatever the script, the words never change, and every mark is the transcript\'s or the edit\'s', () => {
  const words = 'so in verse the miller kept his word and he rose early then we learn that small things matter to him'.split(' ');
  const marks = ['', '', '', ',', '.', '?', ';', ' —', ':', '!'];
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const punctuate = (list) => list.map((w, i) => (i && /[.?!]$/.test(out[out.length - 1] || '') ? w[0].toUpperCase() + w.slice(1) : w) + (out.push(marks[rnd(marks.length)]), out[out.length - 1])).join(' ');
  var out = [];
  const gaps = (text) => { const w = P.ev('wordsWithPlaces')(text); return w.slice(1).map((x, i) => sentenceMarks(text.slice(w[i].end, x.start))); };
  let keptSome = 0, changedSome = 0;
  for (let round = 0; round < 400; round++) {
    const list = []; for (let i = 0; i < 30; i++) list.push(words[rnd(words.length)]);
    out = []; const transcript = punctuate(list);
    out = []; const proposal = punctuate(list);
    // The script: the transcript's own punctuation in places, the proposal's in others, something else in the rest, and a few words changed.
    out = []; let script = punctuate(list.map((w) => (rnd(9) ? w : 'adlib')));
    if (rnd(2)) script = rnd(2) ? transcript : transcript.slice(0, 80) + proposal.slice(80);
    // The edit pass gives the change as a handful of edits, each a stretch of the transcript.
    const tw = P.ev('wordsWithPlaces')(transcript), pw = P.ev('wordsWithPlaces')(proposal), edits = [];
    for (let i = 0; i + 6 <= tw.length; i += 6 + rnd(3)) {
      const find = transcript.slice(tw[i].start, tw[i + 5].end), replace = proposal.slice(pw[i].start, pw[i + 5].end);
      if (find !== replace) edits.push({ find, replace });
    }
    const plain = applyEdits(transcript, edits.map((e) => Object.assign({}, e)));
    const checked = applyEdits(transcript, edits.map((e) => Object.assign({}, e)), scriptPunctuation(script));
    assert.strictEqual(wordingKey(checked.text), wordingKey(transcript), 'round ' + round + ': the words changed');
    assert.strictEqual(checked.text.toLowerCase().replace(/[^a-z]+/g, ' ').trim(), transcript.toLowerCase().replace(/[^a-z]+/g, ' ').trim());
    const gt = gaps(transcript), gp = gaps(plain.text), gc = gaps(checked.text);
    gc.forEach((g, i) => assert.ok(g === gt[i] || g === gp[i], 'round ' + round + ': a mark that neither the transcript nor the edit had'));
    if (checked.held.length) keptSome += 1;
    if (checked.text !== transcript) changedSome += 1;
    checked.held.forEach((h) => { assert.strictEqual(h.kind, KEPT); assert.strictEqual(wordingKey(h.find), wordingKey(h.replace)); assert.ok(checked.text.toLowerCase().indexOf(h.find.toLowerCase()) !== -1, 'a listed row quotes the passage as it now stands (a later edit may still change the capital of its last word)'); });
  }
  assert.ok(keptSome > 40 && changedSome > 40, 'the rounds really exercised both outcomes (' + keptSome + ' kept, ' + changedSome + ' changed)');
});

/* ---- Through the edit pass, and on the card ---- */

const GUIDE = ['Welcome back my friends to the valley of the windmills.',
  'Paul is not done yet and he is making a point. So in verse 11 he turns to the crowd and he speaks.',
  'So what do we learn from the miller. We learn that small things matter to the Lord.'].join('\n\n');
const WRITTEN = { id: 'w1', title: 'Matthew 5 — Jones', text: ['Welcome back, my friends, to the valley of the windmills.',
  'Paul is not done yet and he is making a point. So in verse 11 he turns to the crowd and he speaks.',
  'So what do we learn from the miller? We learn that small things matter to the Lord.'].join('\n\n') };
const ANSWER = ['E | Welcome back my friends to the valley | Welcome back, my friends, to the valley',
  'E | making a point. So in verse 11 | making a point, so in verse 11',
  'E | learn from the miller. We learn | learn from the miller? We learn', 'END'].join('\n');

async function edit(written) {
  const Q = makePage(makeStore());
  Q.ev('state').bookTitle = 'Matthew';
  const s = Object.assign(Q.ev('newSection')(), { name: 'Matthew – Chapter 5', raw: GUIDE });
  const prompts = [];
  await Q.ev('runEditOnSection')(s, (prompt) => { prompts.push(prompt); return Promise.resolve({ text: ANSWER, truncated: false, modelTierApplied: 'default' }); }, null, null, written || null);
  return { Q, s, prompt: prompts[0] };
}

test('through the edit pass: the mark the script agrees with stays, the rest are made, and the card says which was which', async () => {
  const { Q, s, prompt } = await edit(WRITTEN);
  assert.strictEqual(s.status, 'edited');
  assert.strictEqual(s.corrected, WRITTEN.text, 'two changes made, and the full stop before "So" left as the teacher wrote it');
  assert.deepStrictEqual(s.suggested, [{ find: 'a point. So in', replace: 'a point, so in', kind: KEPT, note: 'the written script punctuates this the way the transcript already does' }]);
  assert.ok(/ 1 suggested punctuation change was not applied, because the written script punctuates the passage the way the transcript already does — listed below\./.test(s.summary), s.summary);
  assert.ok(!/would have altered the speaker/.test(s.summary), 'it is not called a change to the speaker\'s words');
  assert.deepStrictEqual(s.edits.filter((e) => /supported by the written script/.test(e.note)).map((e) => e.find), ['learn from the miller. We learn'], 'the question mark says the script supports it; the commas in the first three words are too near the start to be sure of');
  assert.deepStrictEqual([s.attempts[0].applied, s.attempts[0].held], [2, 1]);
  assert.ok(/Where the transcript matches it word for word and is punctuated the same way, keep that punctuation\./.test(prompt), 'and the editor is told the rule');
  const html = Q.ev('renderSection')(s, 0);
  assert.ok(/Punctuation left as it was — the written script has it the same way/.test(html));
  assert.ok(!/it would change the speaker’s words/.test(html), 'the other heading is for the other reason');
});

test('through the edit pass with no written script: every suggestion is made, as before', async () => {
  const { s, prompt } = await edit(null);
  assert.strictEqual(s.corrected, WRITTEN.text.replace('point. So', 'point, so'));
  assert.deepStrictEqual(s.suggested, []);
  assert.ok(!/keep that punctuation/.test(prompt));
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); say.log('  ok  ' + name); }
    catch (err) { failed += 1; say.log('FAIL  ' + name + '\n      ' + String(err && err.stack || err).split('\n').slice(0, 7).join('\n      ')); }
  }
  say.log('\n' + (tests.length - failed) + ' checks passed' + (failed ? ', ' + failed + ' FAILED' : ''));
  process.exit(failed ? 1 : 0);
})();
