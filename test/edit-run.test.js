#!/usr/bin/env node
/*
 * edit-run.test.js — checks the edit pass as a whole: one call per guide and
 * never a second one behind the reader's back, an answer that stops part-way
 * kept and carried on, every attempt written down, and one queue for every
 * way of asking (SOURCE-OF-TRUTH 4.5, 4.6 and 4.13).
 *
 *   node test/edit-run.test.js
 *
 * No dependencies and no call to Claude. The whole page is loaded against a
 * stand-in store, and a stand-in for the edit call does what each check tells
 * it to: answer in rows, answer in JSON, be cut short, fail with a code, or
 * never answer at all. Every transcript here is made up.
 */
const assert = require('assert');
const { makeStore, makePage } = require('./whole-page');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const now = 1795800000000;
// Everything the page does here hangs on promises, not timers, so letting them all run takes no real time.
const settle = async () => { for (let i = 0; i < 60; i++) await new Promise((r) => setImmediate(r)); };
// What the page writes to the console is kept instead of printed: these checks fail calls on purpose, many times over.
const logged = [], say = { log: console.log.bind(console), error: console.error.bind(console) };
console.warn = console.error = (...args) => { logged.push(args.map((a) => (a && a.message) || String(a)).join(' ')); };

/* ---- A made-up guide, written so the page's own tidying changes nothing: what is sent is what is here ---- */

const PARAS = [
  'Welcome back my friends to the valley of the windmills.',
  'Today we look at how the miller kept his word. Verse 3 says, blessed are the meek for they will inherit the earth. He rose early and he ground the grain.',
  'Then the miller went up to the land of us. And his son went with him.',
  'So what do we learn from the miller. We learn that small things matter.',
  'Its the millers word that counts. Thank you for listening and we will see you next time.'
];
const RAW = PARAS.join('\n\n');
const at = (n) => RAW.indexOf(PARAS[n]);            // where paragraph n starts

// The editor's answer, paragraph by paragraph, in the order of the transcript.
const ROWS = [
  ['E | Welcome back my friends | Welcome back, my friends'],
  ['E | Verse 3 says, blessed are the meek for they will inherit the earth. | Verse 3 says, "Blessed are the meek, for they will inherit the earth."',
   'V | Verse 3 | Blessed are the meek, | will inherit the earth. | Matthew 5:5',
   'Q | blessed are the meek for they will inherit the earth | Blessed are the gentle, for they shall inherit the earth | Matthew 5:5',
   'E | He rose early and he ground | He rose early, and he ground'],
  ['M | the land of us | the land of Uz | a place name',
   'J | his son went with him. | So what do we learn'],
  ['E | So what do we learn from the miller. | So what do we learn from the miller?',
   'N | We learn that small things matter. | it is not said which small things'],
  ['E | Its the millers word | It\'s the miller\'s word',
   'E | Thank you for listening and | Thank you for listening, and',
   'E | we will see you | we shall see you']         // changes a word: the page must hold this one back (4.1)
];
const rowsFrom = (n, to) => ROWS.slice(n, to).map((p) => p.join('\n')).join('\n');
const COMPLETE = rowsFrom(0) + '\nEND';
const AS_JSON = {
  edits: [{ find: 'Welcome back my friends', replace: 'Welcome back, my friends' },
          { find: 'Verse 3 says, blessed are the meek for they will inherit the earth.', replace: 'Verse 3 says, "Blessed are the meek, for they will inherit the earth."' },
          { find: 'He rose early and he ground', replace: 'He rose early, and he ground' },
          { find: 'the land of us', replace: 'the land of Uz', kind: 'misheard', note: 'a place name' },
          { find: 'So what do we learn from the miller.', replace: 'So what do we learn from the miller?' },
          { find: 'Its the millers word', replace: 'It\'s the miller\'s word' },
          { find: 'Thank you for listening and', replace: 'Thank you for listening, and' },
          { find: 'we will see you', replace: 'we shall see you' }],
  verses: [{ reference: 'Verse 3', startsWith: 'Blessed are the meek,', endsWith: 'will inherit the earth.', canonical: 'Matthew 5:5', confidence: 'high', note: '' }],
  joins: [{ endsWith: 'his son went with him.', startsWith: 'So what do we learn' }],
  misquotes: [{ said: 'blessed are the meek for they will inherit the earth', verse: 'Blessed are the gentle, for they shall inherit the earth', reference: 'Matthew 5:5' }],
  nonsensical: [{ original: 'We learn that small things matter.', issue: 'it is not said which small things' }],
  summary: 'Fixed the punctuation.'
};
const EXPECTED = 'Welcome back, my friends to the valley of the windmills.\n\n' +
  'Today we look at how the miller kept his word. Verse 3 says, "Blessed are the meek, for they will inherit the earth." He rose early, and he ground the grain.\n\n' +
  'Then the miller went up to the land of Uz. And his son went with him. So what do we learn from the miller? We learn that small things matter.\n\n' +
  'It\'s the miller\'s word that counts. Thank you for listening, and we will see you next time.';

/* ---- The stand-in for the edit call ----
   Each call is kept, and stays open until the check settles it. `script(call)` may settle it at once.
   A call whose signal is aborted rejects "cancelled", as the platform's does. */
function makeSample(script) {
  const calls = [];
  const ask = (prompt, options) => {
    const call = { prompt, options: options || {}, n: calls.length, open: true };
    calls.push(call);
    ask.most = Math.max(ask.most, calls.filter((c) => c.open).length);
    return new Promise((resolve, reject) => {
      const close = (fn) => (v) => { if (call.open) { call.open = false; fn(v); } };
      call.answer = (text, more) => close(resolve)(Object.assign({ text, truncated: false, modelTierApplied: 'quick' }, more || {}));
      call.fail = (code, text) => close(reject)(text == null ? { code, message: 'DEVELOPER MESSAGE for ' + code } : { code, message: 'DEVELOPER MESSAGE for ' + code, text });
      call.say = (text) => call.options.onText({ text, delta: text });
      if (call.options.signal) call.options.signal.addEventListener('abort', () => call.fail('cancelled'));
      if (script) script(call);
    });
  };
  ask.calls = calls; ask.most = 0;
  ask.open = () => calls.filter((c) => c.open);
  return ask;
}
const transcriptIn = (prompt) => /TRANSCRIPT:\n"""\n([\s\S]*)\n"""$/.exec(prompt)[1];

const draft = (name, more) => Object.assign({ name, raw: RAW, corrected: '', editedFromRaw: '', hasEditedFrom: false, summary: '', changeCount: 0, misheard: [], nonsensical: [],
  edits: [], unapplied: [], verses: [], method: '', status: 'draft', error: '', editedAt: 0, descriptId: '', descriptName: '', suggested: [], misquotes: [], approvedAt: 0, writtenId: '', writtenUsed: null }, more || {});
const edited = (name, more) => draft(name, Object.assign({ corrected: 'The earlier Edited Transcript of ' + name + '.', editedFromRaw: RAW, hasEditedFrom: true, status: 'edited', method: 'edits', editedAt: now }, more || {}));

// A book of guides, open, with the stand-in edit call in place.
async function bookWith(docs, sample, S) {
  S = S || makeStore();
  S.store.set('books/b1', { bookTitle: 'Matthew', wordsToSearchFor: '', order: Object.keys(docs), nextId: 99, lastEditAt: 0, createdAt: now, touchedAt: now, lastDoc: null });
  Object.keys(docs).forEach((id) => S.store.set('books/b1/scripts/' + id, docs[id]));
  const P = makePage(S, { caps: { sample } });
  P.ev('initStore')(); await settle(); await P.ev('openBook')('b1'); await settle();
  P.sample = sample;
  return P;
}
const drafts = (n) => { const out = {}; for (let i = 1; i <= n; i++) out['g' + i] = draft('Matthew – Chapter ' + i); return out; };
const guide = (P, id) => P.ev('findSection')(id);
const stored = (P, id) => P.S.store.get('books/b1/scripts/' + id);
const statuses = (P) => P.ev('state').sections.map((s) => s.status);
const card = (P, id) => (new RegExp('<article class="section-card[^"]*" data-section="' + id + '">([\\s\\S]*?)</article>').exec(P.root.innerHTML) || [])[1] || '';
const bar = (P) => /<div class="action-bar-end">([\s\S]*?)<\/div>/.exec(P.root.innerHTML)[1];
const text = (html) => html.replace(/<[^>]+>/g, '');
// One guide edited by itself, outside the queue, for the checks that are about the call and not the run.
async function editOne(sample, s, written) {
  const P = makePage(makeStore());
  P.ev('state').bookTitle = 'Matthew';
  s = s || Object.assign(P.ev('newSection')(), { name: 'Matthew – Chapter 5', raw: RAW });
  const result = await P.ev('runEditOnSection')(s, sample, null, null, written || null);
  return { P, s, result };
}

/* ---- The answer as rows ---- */

test('a finished answer in rows edits the guide — and the same answer sent as JSON gives the same result', async () => {
  const sample = makeSample((call) => call.answer(COMPLETE));
  const { s, result } = await editOne(sample);
  assert.strictEqual(transcriptIn(sample.calls[0].prompt), RAW, 'this made-up guide is sent exactly as written, so the rows above can quote it');
  assert.deepStrictEqual([result.outcome, result.halt], ['ok', false]);
  assert.strictEqual(s.status, 'edited');
  assert.strictEqual(s.corrected, EXPECTED);
  assert.deepStrictEqual(s.verses.map((v) => [v.reference, v.startsWith, v.endsWith, v.canonical, v.confidence]), [['Verse 3', 'Blessed are the meek,', 'will inherit the earth.', 'Matthew 5:5', 'high']]);
  assert.deepStrictEqual(s.misquotes, [{ said: 'blessed are the meek for they will inherit the earth', verse: 'Blessed are the gentle, for they shall inherit the earth', reference: 'Matthew 5:5' }]);
  assert.deepStrictEqual(s.nonsensical, [{ original: 'We learn that small things matter.', issue: 'it is not said which small things' }]);
  assert.deepStrictEqual(s.misheard, [{ heard: 'the land of us', likely: 'the land of Uz', note: 'a place name' }]);
  // 4.1: the wording guard still holds a change to the speaker's words, now that it arrives as a row.
  assert.deepStrictEqual(s.suggested.map((e) => [e.find, e.replace]), [['we will see you', 'we shall see you']]);
  assert.ok(/we will see you next time/.test(s.corrected) && !/shall see/.test(s.corrected));
  assert.strictEqual(s.partial, null);
  assert.deepStrictEqual(s.unread, []);

  const json = await editOne(makeSample((call) => call.answer(JSON.stringify(AS_JSON))));
  ['corrected', 'verses', 'misquotes', 'nonsensical', 'misheard', 'suggested', 'edits', 'unapplied', 'summary', 'changeCount'].forEach((k) => assert.deepStrictEqual(json.s[k], s[k], 'the same ' + k));
});

test('the one-line summary is counted by the page from the result; the editor is never asked for one', async () => {
  const { s } = await editOne(makeSample((call) => call.answer(COMPLETE)));
  assert.strictEqual(s.summary, '6 punctuation and grammar fixes, 1 misheard word or name, 1 paragraph break closed, 1 verse found, 1 quotation for the teacher, 1 sentence to double-check.' +
    ' 1 suggested change would have altered the speaker’s words and was not applied — listed below.');
  const none = await editOne(makeSample((call) => call.answer('END')));
  assert.strictEqual(none.s.status, 'edited');
  assert.strictEqual(none.s.summary, 'The edit pass found nothing to change.');
  assert.strictEqual(none.s.corrected, RAW);
});

test('4.13: a row that cannot be read costs that row — the card says how many, and shows them', async () => {
  const answer = [ROWS[0][0], 'E | only a find', 'X | not | a row', ROWS[1][3], 'END'].join('\n');
  const sample = makeSample((call) => call.answer(answer));
  const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
  P.ev('editAll')(); await settle();
  const s = guide(P, 'g1');
  assert.strictEqual(s.status, 'edited', 'the answer reached its end, so the guide is edited');
  assert.ok(/Welcome back, my friends/.test(s.corrected) && /He rose early, and he ground/.test(s.corrected), 'the rows that could be read were applied');
  assert.deepStrictEqual(s.unread, [{ text: 'E | only a find' }, { text: 'X | not | a row' }]);
  assert.ok(/2 lines of the answer could not be read and were not applied — listed below\./.test(s.summary));
  assert.strictEqual(s.attempts[0].unreadable, 2);
  assert.strictEqual(s.attempts[0].rows, 2);
  const html = card(P, 'g1');
  assert.ok(/Lines of the answer the page could not read — not applied/.test(html) && /E \| only a find/.test(html) && /X \| not \| a row/.test(html));
  assert.deepStrictEqual(stored(P, 'g1').unread, [{ text: 'E | only a find' }, { text: 'X | not | a row' }], 'and they are saved with the guide');
});

/* ---- The call itself ---- */

test('the call is the text form, on the balanced model tier, uncached, with the answer streamed — and nothing sets a time limit', async () => {
  const sample = makeSample((call) => call.answer(COMPLETE));
  const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
  let timers = 0;
  const realTimeout = global.setTimeout;
  global.setTimeout = function (fn, ms) { if (ms >= 5000) timers += 1; return realTimeout.apply(this, arguments); };
  try { P.ev('editAll')(); await settle(); } finally { global.setTimeout = realTimeout; }
  assert.strictEqual(sample.calls.length, 1);
  const o = sample.calls[0].options;
  assert.deepStrictEqual(Object.keys(o).sort(), ['cache', 'effort', 'modelTier', 'onText', 'signal']);
  assert.strictEqual(o.effort, 'low', 'the least thinking: a call still thinking when its time runs out returns nothing');
  assert.strictEqual(o.modelTier, 'default', 'the quick tier ran out of its time on half the guides of a live pass');
  assert.strictEqual(o.cache, false);
  assert.strictEqual(typeof o.onText, 'function');
  assert.ok(o.signal && typeof o.signal.aborted === 'boolean', 'a signal of its own, so Stop can reach it');
  assert.strictEqual(typeof sample.calls[0].prompt, 'string');
  assert.strictEqual(timers, 0, 'the page never times a call out: the platform ends one that runs too long');
});

const EVERY_CODE = ['invalid_request', 'prompt_too_large', 'images_unavailable', 'tools_unavailable', 'image_rejected', 'not_granted', 'session_expired', 'sampling_disabled', 'not_declared',
  'rate_limited', 'refused', 'empty_completion', 'invalid_json', 'upstream_error', 'capability_disabled', 'capability_removed', 'transform_error', 'queue_overflow', 'a_code_from_the_future'];

test('4.13: whatever the failure, the page asks ONCE — no code is followed by a second call', async () => {
  for (const code of EVERY_CODE) {
    const sample = makeSample((call) => call.fail(code));
    const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
    P.ev('editAll')(); await settle(); await settle();
    assert.strictEqual(sample.calls.length, 1, code + ': one call, and no second one behind the reader\'s back');
    const s = guide(P, 'g1');
    assert.strictEqual(s.status, 'error', code);
    assert.strictEqual(P.ev('editState'), null, code);
    assert.strictEqual(s.attempts.length, 1, code);
    assert.strictEqual(s.attempts[0].outcome, code, 'the code is written down');
    assert.strictEqual(s.attempts[0].message, 'DEVELOPER MESSAGE for ' + code, 'and so is the platform\'s own message, for whoever looks after the page');
    assert.ok(!/DEVELOPER MESSAGE/.test(P.root.innerHTML), code + ': the platform\'s message is never shown to the reader');
    assert.ok(!/DEVELOPER MESSAGE/.test(s.error), code);
    assert.ok(/Couldn’t edit this one: /.test(card(P, 'g1')), code);
  }
  // An answer that resolves but is unusable is not asked for again either — and one that says END with nothing in it
  // the page could read is a failure too, not a guide with "nothing to change".
  for (const answer of ['I could not find anything to do here.', '', '   \n', 'Edit: Welcome back my friends -> Welcome back, my friends\nEdit: he rose -> He rose\nEND']) {
    const sample = makeSample((call) => call.answer(answer));
    const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
    P.ev('editAll')(); await settle();
    assert.strictEqual(sample.calls.length, 1);
    assert.deepStrictEqual([guide(P, 'g1').status, guide(P, 'g1').attempts[0].outcome], ['error', 'unreadable']);
  }
});

test('4.13: each failure is said in plain words of its own, and a fault in the page is not blamed on Claude', async () => {
  const said = async (code) => { const { s } = await editOne(makeSample((call) => call.fail(code))); return s.error; };
  assert.ok(/connection to Claude dropped/.test(await said('upstream_error')));
  assert.ok(/connection to Claude dropped/.test(await said('a_code_from_the_future')));
  assert.ok(/signed out of Claude/.test(await said('session_expired')));
  assert.ok(/usage limit/.test(await said('rate_limited')));
  assert.ok(/declined to work on this transcript/.test(await said('refused')));
  assert.ok(/returned nothing/.test(await said('empty_completion')));
  assert.ok(/permission to use Claude was not given/.test(await said('not_granted')));
  assert.ok(/too long to send together/.test(await said('prompt_too_large')));
  // The page's own apply step throws: reported as the page's problem, and the guide is left exactly as it was.
  const P = makePage(makeStore());
  P.ev('applyEdits = function () { throw new Error("boom in the page"); }');
  const s = Object.assign(P.ev('newSection')(), { name: 'Matthew – Chapter 5', raw: RAW });
  const result = await P.ev('runEditOnSection')(s, makeSample((call) => call.answer(COMPLETE)), null, null, null);
  assert.strictEqual(result.outcome, 'page_problem');
  assert.ok(/the page hit a problem of its own/.test(s.error) && /Claude did not fail/.test(s.error));
  assert.strictEqual(s.corrected, '', 'nothing half-applied');
  assert.strictEqual(s.attempts[0].message, 'boom in the page');
  // A call that is not there to make is the page's problem too.
  const none = await editOne(null);
  assert.strictEqual(none.result.outcome, 'page_problem');
  // A transcript too long for one pass is refused before anything is sent.
  const long = makeSample();
  const big = await editOne(long, Object.assign({ id: 's9', name: 'Long', raw: 'word '.repeat(12000), status: 'draft', error: null }, {}));
  assert.strictEqual(long.calls.length, 0);
  assert.ok(/too long for one pass/.test(big.s.error));
});

/* ---- An answer that stops part-way ---- */

const UP_TO_P3 = rowsFrom(0, 3) + '\nE | So what do we le';          // every row of the first three paragraphs, then half a row

test('4.13: an answer cut off by a dropped connection is kept — the guide is not marked Edited, and the card says how far it got', async () => {
  const sample = makeSample((call) => { call.say(UP_TO_P3.slice(0, 40)); call.say(UP_TO_P3); call.fail('upstream_error', UP_TO_P3); });
  const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
  P.ev('editAll')(); await settle();
  const s = guide(P, 'g1');
  assert.strictEqual(sample.calls.length, 1);
  assert.strictEqual(s.status, 'error', 'not Edited: the answer never reached the end of the transcript');
  assert.strictEqual(s.corrected, '');
  // The last two rows the page could place are both in the third paragraph, so that paragraph is asked for again.
  assert.strictEqual(s.partial.at, at(2));
  assert.strictEqual(s.partial.of, RAW.length);
  assert.deepStrictEqual(s.partial.rows.map((r) => r.k + ':' + r.a.slice(0, 12)), ['E:Welcome back', 'E:Verse 3 says', 'V:Verse 3', 'Q:blessed are ', 'E:He rose earl']);
  assert.deepStrictEqual([s.attempts[0].outcome, s.attempts[0].why, s.attempts[0].rows, s.attempts[0].kept, s.attempts[0].part], ['partial', 'upstream_error', 7, 5, 1]);
  assert.strictEqual(s.attempts[0].got, UP_TO_P3.length);
  const pct = Math.round(100 * at(2) / RAW.length);
  assert.strictEqual(s.attempts[0].reach, pct);
  const html = text(card(P, 'g1'));
  assert.ok(html.indexOf('Stopped part-way (about ' + pct + '% done): the connection to Claude dropped, or Claude had a problem, before the answer was finished. Try again picks up from where it stopped.') !== -1, html.slice(-400));
  assert.ok(P.ev('needsEdit')(s), 'a guide left unfinished counts as needing an edit');
  assert.ok(/>Edit All Guides<|>Edit 1 Guide</.test(bar(P)) && !/data-action="edit-all" disabled/.test(bar(P)), 'so the main button will finish it');
  // What was kept is saved with the guide, small, and comes back the same.
  const doc = stored(P, 'g1');
  assert.strictEqual(doc.status, 'error');
  assert.strictEqual(doc.partial.at, at(2));
  const back = P.ev('docToSection')('g1', JSON.parse(JSON.stringify(doc)), '');
  assert.deepStrictEqual(back.partial, JSON.parse(JSON.stringify(s.partial)));
});

test('4.6: asking again sends ONLY the part not yet covered, and the merged result equals one finished answer', async () => {
  const sample = makeSample((call) => {
    if (call.n === 0) call.fail('upstream_error', UP_TO_P3);
    else call.answer(rowsFrom(2) + '\nEND');
  });
  const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
  P.ev('editAll')(); await settle();
  assert.strictEqual(sample.calls.length, 1, 'nothing is asked again until a person asks');
  P.ev('redoSection')('g1'); await settle();
  assert.strictEqual(sample.calls.length, 2);
  const second = sample.calls[1].prompt;
  assert.strictEqual(transcriptIn(second), PARAS.slice(2).join('\n\n'), 'only the paragraphs from where the answer stopped');
  assert.ok(second.indexOf(PARAS[0]) === -1 && second.indexOf(PARAS[1]) === -1, 'the part already covered is not sent again');
  assert.ok(/This is the LATER PART of a longer transcript; the part before it is already done\. The rules are unchanged\./.test(second));
  assert.ok(!/LATER PART/.test(sample.calls[0].prompt));
  assert.ok(second.length < sample.calls[0].prompt.length);
  const s = guide(P, 'g1');
  assert.strictEqual(s.status, 'edited');
  assert.strictEqual(s.partial, null);
  const whole = (await editOne(makeSample((call) => call.answer(COMPLETE)))).s;
  ['corrected', 'verses', 'misquotes', 'nonsensical', 'misheard', 'suggested', 'edits', 'unapplied'].forEach((k) => assert.deepStrictEqual(s[k], whole[k], 'the same ' + k + ' as one finished answer'));
  assert.strictEqual(s.corrected, EXPECTED);
  assert.strictEqual(s.summary, whole.summary + ' The answer came in 2 parts, because an earlier call stopped part-way.', 'and the card says the guide was put together from two answers (4.4)');
  // The record of both calls stays, and the card says so quietly.
  assert.deepStrictEqual(s.attempts.map((a) => [a.outcome, a.part]), [['partial', 1], ['ok', 2]]);
  assert.ok(/Edited in \d+ s, carrying on from where an earlier try stopped\. 1 earlier try stopped part-way: the connection to Claude dropped/.test(text(card(P, 'g1'))));
  assert.strictEqual(stored(P, 'g1').partial, null);
  assert.strictEqual(stored(P, 'g1').attempts.length, 2);
});

test('4.13: a call that carries on and stops part-way itself extends what is kept; a cut-short answer is treated the same', async () => {
  const sample = makeSample((call) => {
    if (call.n === 0) call.answer(UP_TO_P3, { truncated: true });                                                   // resolves, but cut short
    else if (call.n === 1) call.answer(rowsFrom(2, 4) + '\n');                                                      // resolves, never says END
    else call.answer(rowsFrom(3) + '\nEND');
  });
  const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
  P.ev('editAll')(); await settle();
  let s = guide(P, 'g1');
  assert.deepStrictEqual([s.status, s.attempts[0].outcome, s.attempts[0].why, s.partial.at], ['error', 'partial', 'truncated', at(2)]);
  assert.ok(/the answer was cut short before it reached the end of the transcript/.test(s.error));
  P.ev('editAll')(); await settle();                                                                                // the main button finishes an unfinished guide
  s = guide(P, 'g1');
  assert.deepStrictEqual([s.status, s.attempts[1].outcome, s.attempts[1].why, s.attempts[1].part, s.partial.at, s.partial.part], ['error', 'partial', 'no_end', 2, at(3), 2]);
  assert.strictEqual(s.partial.rows.length, 7, 'the rows of the third paragraph are added to the five already kept');
  P.ev('redoSection')('g1'); await settle();
  s = guide(P, 'g1');
  assert.strictEqual(transcriptIn(sample.calls[2].prompt), PARAS.slice(3).join('\n\n'));
  assert.strictEqual(s.status, 'edited');
  assert.strictEqual(s.corrected, EXPECTED);
  assert.deepStrictEqual(s.attempts.map((a) => a.part), [1, 2, 3]);
  assert.strictEqual(sample.calls.length, 3, 'three calls, each one asked for by a person');
});

test('4.13: if the transcript has changed, what an unfinished answer left is dropped and the next call starts from the top', async () => {
  const sample = makeSample((call) => { if (call.n === 0) call.fail('upstream_error', UP_TO_P3); else call.answer('END'); });
  const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
  P.ev('editAll')(); await settle();
  const s = guide(P, 'g1');
  assert.ok(s.partial);
  s.raw = RAW + ' And one more thing.';
  P.ev('paint')();
  assert.ok(/Try again starts again from the top, because the transcript or its written script has changed since\./.test(text(card(P, 'g1'))), 'the card does not promise to pick up where it cannot');
  P.ev('redoSection')('g1'); await settle();
  assert.strictEqual(transcriptIn(sample.calls[1].prompt), RAW + ' And one more thing.', 'the whole transcript again');
  assert.ok(!/LATER PART/.test(sample.calls[1].prompt));
  assert.strictEqual(s.partial, null);
  assert.strictEqual(s.attempts[1].part, 1);
  assert.strictEqual(s.status, 'edited');
});

test('rows read out of a damaged JSON answer cannot say how far it got, so nothing from it is kept', async () => {
  const slip = JSON.stringify(AS_JSON).replace('"replace":"the land of Uz"', '"replace":"the land of "Uz""');
  const { s, result } = await editOne(makeSample((call) => call.answer(slip)));
  assert.deepStrictEqual([result.outcome, s.status, s.partial, s.corrected], ['damaged', 'error', null, '']);
  assert.ok(/came back damaged/.test(s.error));
  assert.deepStrictEqual([s.attempts[0].rows, s.attempts[0].unreadable], [11, 1], 'what could be read is still counted in the record');
});

test('a refusal keeps nothing, even when some text had arrived first', async () => {
  const { s } = await editOne(makeSample((call) => { call.say(UP_TO_P3); call.fail('refused', UP_TO_P3); }));
  assert.deepStrictEqual([s.status, s.partial, s.attempts[0].outcome, s.attempts[0].rows], ['error', null, 'refused', 0]);
});

/* ---- The attempt record ---- */

test('4.13: a try after a call that returned nothing sends the same request — the written script still goes with it', async () => {
  let n = 0;
  const sample = makeSample((call) => { n += 1; if (n === 1) call.fail('empty_completion'); else call.answer(COMPLETE); });
  const W = { id: 'w1', title: 'Matthew 5 — Jones', text: 'What the teacher wrote before recording.' };
  const block = /WRITTEN SCRIPT \(reference only/;
  const { P, s } = await editOne(sample, null, W);
  assert.ok(block.test(sample.calls[0].prompt), 'the first call carries the written script');
  assert.strictEqual(s.status, 'error');
  assert.ok(/ran out of time while still thinking/.test(s.error));
  await P.ev('runEditOnSection')(s, sample, null, null, W);
  assert.ok(block.test(sample.calls[1].prompt), 'and so does the next one: the page never leaves it out on its own');
  assert.strictEqual(sample.calls[1].prompt, sample.calls[0].prompt, 'the very same request');
  assert.strictEqual(s.status, 'edited');
  assert.deepStrictEqual(s.writtenUsed, { id: 'w1', title: 'Matthew 5 — Jones' });
  assert.ok(!/without its written script/.test(s.summary));
  assert.ok(!s.attempts[1].lite);
});

test('4.13: every attempt is written down — and a later success does not erase the failures before it', async () => {
  const sample = makeSample((call) => {
    if (call.n === 0) call.fail('upstream_error');
    else if (call.n === 1) { call.say(UP_TO_P3); call.fail('rate_limited', UP_TO_P3); }
    else { call.say('E'); call.answer(rowsFrom(2) + '\nEND'); }
  });
  const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
  P.ev('editAll')(); await settle();
  P.ev('redoSection')('g1'); await settle();
  P.ev('redoSection')('g1'); await settle();
  const s = guide(P, 'g1');
  assert.strictEqual(s.status, 'edited');
  assert.deepStrictEqual(s.attempts.map((a) => a.outcome), ['upstream_error', 'partial', 'ok']);
  const ok = s.attempts[2];
  assert.deepStrictEqual(Object.keys(ok).sort(), ['applied', 'at', 'got', 'held', 'kept', 'message', 'ms', 'outcome', 'part', 'reach', 'rows', 'sent', 'tier', 'unplaced', 'unreadable', 'waitMs', 'why']);
  assert.ok(ok.at >= now - 1e12 && ok.ms >= 0 && ok.waitMs >= 0 && ok.waitMs <= ok.ms);
  assert.strictEqual(ok.sent, sample.calls[2].prompt.length);
  assert.strictEqual(ok.got, (rowsFrom(2) + '\nEND').length);
  assert.deepStrictEqual([ok.rows, ok.applied, ok.held, ok.unplaced, ok.unreadable, ok.part, ok.tier], [7, 7, 1, 0, 0, 2, 'quick']);
  assert.strictEqual(s.attempts[1].message, 'DEVELOPER MESSAGE for rate_limited');
  // Through the store and back, unchanged.
  const back = P.ev('docToSection')('g1', JSON.parse(JSON.stringify(P.ev('sectionToDoc')(s))), '');
  assert.deepStrictEqual(back.attempts, s.attempts);
  assert.deepStrictEqual(P.ev('docToSection')('g1', JSON.parse(JSON.stringify(stored(P, 'g1'))), '').attempts, s.attempts, 'and it was saved');
  // The card: a quiet line, and every call listed in a fold.
  const html = card(P, 'g1');
  assert.ok(/class="attempt-line">Edited in \d+ s, carrying on from where an earlier try stopped\. 2 earlier tries did not finish\. The last of them: Claude is not taking more requests/.test(html));
  assert.ok(/3 edit calls on record for this guide/.test(html));
  assert.ok(/class="attempt-code">upstream_error</.test(html) && /class="attempt-code">rate_limited</.test(html));
  assert.ok(!/DEVELOPER MESSAGE/.test(html));
});

test('only the last 8 attempts are kept, what the store holds is read as plain numbers and short words, and a guide stays far below the size limit', async () => {
  const sample = makeSample((call) => call.fail('upstream_error'));
  const P = await bookWith({ g1: draft('Matthew – Chapter 5') }, sample);
  for (let i = 0; i < 11; i++) { P.ev('redoSection')('g1'); await settle(); }
  const s = guide(P, 'g1');
  assert.strictEqual(sample.calls.length, 11);
  assert.strictEqual(s.attempts.length, 8);
  assert.strictEqual(stored(P, 'g1').attempts.length, 8);
  // Whatever is in the store is not trusted.
  const hostile = P.ev('docToSection')('g1', { raw: 'x', attempts: [{ at: 'soon', ms: -5, outcome: { toString: 1 }, message: 'm'.repeat(900), rows: '7', tier: ['a'] }, 'junk', null],
    partial: { key: 'k', at: 12, of: 40, rows: [{ k: 'E', a: 'x', b: { nested: 1 } }, 'junk'], unread: [5, 'kept'] }, unread: [{ text: 'u'.repeat(900) }, 3] }, '');
  assert.deepStrictEqual(hostile.attempts.map((a) => [a.at, a.ms, a.outcome, a.message.length, a.rows, a.tier, a.part]), [[0, 0, '', 200, 7, '', 1]]);
  assert.deepStrictEqual(hostile.partial, { key: 'k', at: 12, of: 40, part: 1, rows: [{ k: 'E', a: 'x' }], unread: ['kept'] });
  assert.strictEqual(hostile.unread[0].text.length, 200);
  assert.strictEqual(P.ev('docToSection')('g1', { raw: 'x', partial: { at: 5 } }, '').partial, null);
  // A long guide with a full record and an unfinished answer in hand.
  const big = Object.assign(P.ev('newSection')(), { raw: 'word '.repeat(10900), attempts: s.attempts,
    partial: { key: 'k', at: 9, of: 99, part: 2, rows: Array.from({ length: 150 }, (_, i) => ({ k: 'E', a: 'some words that were heard ' + i, b: 'some words that were heard, ' + i })), unread: [] } });
  const bytes = P.ev('jsonBytes')(P.ev('sectionToDoc')(big));
  assert.ok(bytes < P.ev('DOC_MAX_BYTES') / 2, bytes + ' bytes');
});

/* ---- One run, one queue ---- */

test('the Speed setting is a ceiling: clicks on cards during a run join the queue, and no guide is called twice', async () => {
  const sample = makeSample();
  const P = await bookWith(drafts(6), sample);
  P.ev('editAll')(); await settle();
  assert.strictEqual(sample.open().length, 2, 'two at a time, the default');
  assert.deepStrictEqual(statuses(P), ['editing', 'editing', 'draft', 'draft', 'draft', 'draft'], 'a guide waiting its turn has not been touched');
  assert.strictEqual((P.root.innerHTML.match(/>Waiting its turn</g) || []).length, 4);
  assert.ok(/0 of 6 done in this pass — editing 2 now, 4 waiting their turn…/.test(P.root.innerHTML));
  // The first fails; its card says so while the run goes on, and the reader clicks Try again — twice — and Redo on one that is waiting.
  sample.calls[0].fail('upstream_error'); await settle();
  assert.strictEqual(guide(P, 'g1').status, 'error');
  P.ev('redoSection')('g1'); P.ev('redoSection')('g1'); P.ev('redoSection')('g5'); P.ev('editAll')(); await settle();
  assert.strictEqual(sample.open().length, 2);
  assert.ok(/1 of 7 done in this pass/.test(P.root.innerHTML), 'the retry was added to the same run');
  assert.ok(/>Waiting its turn</.test(card(P, 'g1')) && /It is waiting its turn to be tried again\./.test(card(P, 'g1')));
  for (let i = 0; i < 12 && sample.open().length; i++) { sample.open().forEach((c) => c.answer('END')); await settle(); }
  assert.strictEqual(sample.most, 2, 'never more than two out at once');
  assert.strictEqual(sample.calls.length, 7, 'six guides, plus the one retry a person asked for');
  assert.deepStrictEqual(statuses(P), ['edited', 'edited', 'edited', 'edited', 'edited', 'edited']);
  assert.strictEqual(P.ev('editState'), null);
  assert.deepStrictEqual(guide(P, 'g1').attempts.map((a) => a.outcome), ['upstream_error', 'ok']);
  // One at a time means one.
  const one = makeSample();
  const Q = await bookWith(drafts(4), one);
  Q.ev('concurrency = 1');
  Q.ev('editAll')(); await settle();
  Q.ev('redoSection')('g3'); await settle();
  for (let i = 0; i < 8 && one.open().length; i++) { one.open().forEach((c) => c.answer('END')); await settle(); }
  assert.strictEqual(one.most, 1);
  assert.strictEqual(one.calls.length, 4);
});

test('starting or queueing from a card redraws the bar: the main button, Stop and the status line are true', async () => {
  const sample = makeSample((call) => { if (call.n === 0) call.fail('upstream_error'); });
  const P = await bookWith(drafts(1), sample);
  P.ev('editAll')(); await settle();
  assert.ok(!/data-action="stop-edit"/.test(bar(P)) && !/data-action="edit-all" disabled/.test(bar(P)));
  P.ev('redoSection')('g1'); await settle();
  assert.ok(/data-action="edit-all" disabled>Editing…</.test(bar(P)), 'the main button cannot start a second run over a card\'s retry');
  assert.ok(/data-action="stop-edit">Stop</.test(bar(P)), 'and Stop is there to stop it');
  assert.ok(/0 of 1 done in this pass — editing 1 now…/.test(P.root.innerHTML));
  P.ev('stopEdit')(); await settle();
  assert.ok(sample.calls[1].options.signal.aborted, 'Stop reached the card\'s call');
  assert.strictEqual(P.ev('editState'), null);
  assert.ok(!/data-action="stop-edit"/.test(bar(P)) && !/data-action="edit-all" disabled/.test(bar(P)));
});

test('a second click on the main button before the first takes hold does not start a second run', async () => {
  const sample = makeSample();
  const P = await bookWith(drafts(5), sample);
  // The first use of Claude in a visit can take a moment to come back. Both clicks land inside it.
  P.window.claude.use = (name) => new Promise((resolve) => setTimeout(() => resolve(name === 'sample' ? sample : null), 30));
  P.ev('editAll')(); P.ev('editAll')();
  await new Promise((r) => setTimeout(r, 60)); await settle();
  assert.strictEqual(sample.open().length, 2);
  P.ev('editAll')(); await settle();                 // and a third, once the run is going
  for (let i = 0; i < 10 && sample.open().length; i++) { sample.open().forEach((c) => c.answer('END')); await settle(); }
  assert.strictEqual(sample.calls.length, 5, 'one call for each guide');
  assert.strictEqual(sample.most, 2);
  assert.strictEqual(P.ev('editState'), null);
  assert.deepStrictEqual(statuses(P), ['edited', 'edited', 'edited', 'edited', 'edited']);
  P.ev('state').sections.forEach((s) => assert.strictEqual(stored(P, s.id).status, 'edited', 'every result was saved'));
});

/* ---- Stop ---- */

test('Stop: calls that are out are told to stop, waiting guides are let go, and every guide goes back to what it was', async () => {
  const sample = makeSample();                                       // never answers by itself
  const P = await bookWith(Object.assign(drafts(3), { g4: draft('Matthew – Chapter 4', { status: 'error', error: 'an earlier failure' }) }), sample);
  P.ev('concurrency = 2');
  P.ev('state').sections.reverse();                                  // the one that had failed before goes first
  P.ev('editAll')(); await settle();
  assert.strictEqual(sample.open().length, 2);
  assert.strictEqual(guide(P, 'g4').status, 'editing');
  P.ev('stopEdit')();
  assert.ok(sample.calls[0].options.signal.aborted && sample.calls[1].options.signal.aborted, 'each call has its own signal, and both were told');
  await settle();
  assert.strictEqual(sample.calls.length, 2, 'nothing new was started');
  assert.strictEqual(P.ev('editState'), null);
  assert.deepStrictEqual([guide(P, 'g4').status, guide(P, 'g4').error], ['error', 'an earlier failure'], 'a guide that had failed before is as it was');
  assert.deepStrictEqual([guide(P, 'g3').status, guide(P, 'g3').error, guide(P, 'g3').partial], ['draft', null, null], 'a draft is a draft again: stopping is not an error');
  assert.deepStrictEqual([guide(P, 'g1').status, guide(P, 'g1').attempts.length], ['draft', 0], 'a guide that never started is untouched');
  assert.strictEqual(guide(P, 'g3').attempts[0].outcome, 'cancelled');
  assert.ok(!/Needs attention/.test(card(P, 'g3')) && !/Stopped before/.test(card(P, 'g3')));
  assert.ok(!/Editing…/.test(P.root.innerHTML), 'nothing is left on "Editing…"');
});

test('Stop pressed between calls, while finished guides are being saved, still stops the run', async () => {
  const S = makeStore(), held = [];
  const sample = makeSample((call) => call.answer('END'));
  const P = await bookWith(drafts(6), sample, S);
  const doc = S.db.doc;                                              // from here on, a guide's save does not come back until it is let through
  S.db.doc = (p) => { const d = doc(p); return /\/scripts\//.test(p) ? Object.assign({}, d, { set: (data) => new Promise((resolve) => held.push(() => d.set(data).then(resolve))) }) : d; };
  P.ev('editAll')(); await settle();
  assert.strictEqual(sample.calls.length, 2);
  assert.strictEqual(sample.open().length, 0, 'both calls are back, and both guides are being saved: nothing is out to abort');
  assert.ok(P.ev('editState'));
  P.ev('stopEdit')(); await settle();
  assert.strictEqual(P.ev('editState'), null, 'Stop brings the page back at once');
  held.splice(0).forEach((land) => land()); await settle();
  assert.strictEqual(sample.calls.length, 2, 'and no further guide was started, then or when the saves landed');
  assert.deepStrictEqual(statuses(P), ['edited', 'edited', 'draft', 'draft', 'draft', 'draft']);
  assert.strictEqual(stored(P, 'g1').status, 'edited', 'what had finished is saved');
});

test('a call that does not stop when told is let go of by a second Stop, and whatever it sends later is not used', async () => {
  const calls = [];
  const stubborn = (prompt, options) => new Promise((resolve) => calls.push({ options, resolve }));          // ignores its signal
  const P = await bookWith({ g1: edited('Matthew – Chapter 1', { approvedAt: now }), g2: draft('Matthew – Chapter 2') }, stubborn);
  P.ev('editAll')(); await settle();                                 // only g2 needs an edit
  P.ev('redoSection')('g1'); await settle();
  assert.strictEqual(calls.length, 2);
  P.ev('stopEdit')(); await settle();
  assert.ok(P.ev('editState'), 'still waiting on the calls');
  assert.ok(/>Stopping…</.test(bar(P)));
  P.ev('stopEdit')(); await settle();
  assert.strictEqual(P.ev('editState'), null);
  assert.deepStrictEqual(statuses(P), ['edited', 'draft']);
  calls.forEach((c) => c.resolve({ text: COMPLETE, truncated: false })); await settle();
  assert.strictEqual(guide(P, 'g1').corrected, 'The earlier Edited Transcript of Matthew – Chapter 1.', 'a late answer does not overwrite a guide the reader took back');
  assert.strictEqual(guide(P, 'g2').corrected, '');
  assert.ok(P.ev('isFinal')(guide(P, 'g1')));
});

/* ---- A cause that would fail every guide ends the pass ---- */

test('4.13: a code that would fail every remaining guide ends the pass — the rest are untouched, and ONE message says why and what to do', async () => {
  for (const code of ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'session_expired', 'rate_limited', 'queue_overflow']) {
    const sample = makeSample((call) => { if (call.n === 2) call.fail(code); else if (call.n < 2) call.answer('END'); });
    const P = await bookWith(drafts(12), sample);
    P.ev('editAll')(); await settle(); await settle();
    // The third call is the one that fails. The fourth was already out beside it, and is left to finish.
    assert.strictEqual(sample.calls.length, 4, code + ': no call was made for the eight guides left');
    assert.ok(P.ev('editState'), code + ': the run waits for the call that is still out');
    sample.calls[3].answer('END'); await settle();
    assert.strictEqual(P.ev('editState'), null, code);
    assert.strictEqual(sample.calls.length, 4, code);
    assert.deepStrictEqual(statuses(P), ['edited', 'edited', 'error', 'edited'].concat(new Array(8).fill('draft')), code);
    P.ev('state').sections.slice(4).forEach((s) => { assert.strictEqual(stored(P, s.id).status, 'draft'); assert.strictEqual(s.attempts.length, 0); });
    const flash = P.ev('flash');
    assert.ok(/^The edit pass ended early\. /.test(flash) && / 8 guides were not started and are as they were\.$/.test(flash), code + ': ' + flash);
    assert.ok(!/DEVELOPER MESSAGE/.test(flash));
    assert.strictEqual((P.root.innerHTML.match(/The edit pass ended early/g) || []).length, 1, 'one message, not one per guide');
    assert.ok(/the pass ended early: /.test(P.root.innerHTML), 'and the overview says so');
  }
  const advice = async (code) => { const P = await bookWith(drafts(2), makeSample((call) => call.fail(code))); P.ev('concurrency = 1'); P.ev('editAll')(); await settle(); return P.ev('flash'); };
  assert.ok(/Sign in again, reload this page, then click Edit to carry on\./.test(await advice('session_expired')));
  assert.ok(/Close any other open copy of the Scriptorium, wait a while, then click Edit to carry on\./.test(await advice('rate_limited')));
  assert.ok(/Reload the page and choose to allow it when you are asked\./.test(await advice('not_granted')));
});

test('a failure that belongs to one guide does not end the pass: it is written down, and the next guide is taken', async () => {
  for (const code of ['upstream_error', 'refused', 'empty_completion', 'prompt_too_large', 'invalid_request', 'a_code_from_the_future']) {
    const sample = makeSample((call) => { if (call.n === 1) call.fail(code); else call.answer('END'); });
    const P = await bookWith(drafts(5), sample);
    P.ev('editAll')(); await settle(); await settle();
    assert.strictEqual(sample.calls.length, 5, code);
    assert.deepStrictEqual(statuses(P), ['edited', 'error', 'edited', 'edited', 'edited'], code);
    assert.strictEqual(P.ev('flash'), null, code);
    assert.strictEqual(P.ev('editState'), null, code);
  }
});

/* ---- 4.5: a redo that does not finish leaves the guide as it was ---- */

test('4.5: a redo that fails, stops part-way or is stopped leaves an Edited and a Final guide exactly as they were', async () => {
  const outcomes = {
    'fails': (call) => call.fail('upstream_error'),
    'stops part-way': (call) => call.fail('upstream_error', UP_TO_P3),
    'is cut short': (call) => call.answer(UP_TO_P3, { truncated: true }),
    'is stopped': null,
    'hits a fault in the page': 'throw'
  };
  for (const how of Object.keys(outcomes)) {
    const sample = makeSample(typeof outcomes[how] === 'function' ? outcomes[how] : how === 'hits a fault in the page' ? (call) => call.answer(COMPLETE) : null);
    const P = await bookWith({ g1: edited('Matthew – Chapter 1'), g2: edited('Matthew – Chapter 2', { approvedAt: now - 5000 }) }, sample);
    if (outcomes[how] === 'throw') P.ev('applyEdits = function () { throw new Error("boom"); }');
    P.ev('redoSection')('g1'); P.ev('redoSection')('g2'); await settle();
    if (how === 'is stopped') {
      assert.deepStrictEqual(statuses(P), ['editing', 'editing']);
      assert.strictEqual(stored(P, 'g2').status, 'edited', 'even while its call is out, a Final guide is not saved as anything else');
      P.ev('stopEdit')(); await settle();
    }
    const a = guide(P, 'g1'), b = guide(P, 'g2');
    assert.deepStrictEqual([a.status, a.error, a.corrected], ['edited', null, 'The earlier Edited Transcript of Matthew – Chapter 1.'], how);
    assert.deepStrictEqual([b.status, b.error, b.corrected, b.approvedAt], ['edited', null, 'The earlier Edited Transcript of Matthew – Chapter 2.', now - 5000], how);
    assert.ok(P.ev('isFinal')(b), how + ': still Final');
    assert.strictEqual(P.ev('finalSections')().length, 1, how + ': still in the Google Doc');
    assert.deepStrictEqual([stored(P, 'g2').status, stored(P, 'g2').approvedAt, stored(P, 'g2').corrected], ['edited', now - 5000, 'The earlier Edited Transcript of Matthew – Chapter 2.'], how);
    assert.strictEqual(P.ev('editState'), null, how);
    const html = text(card(P, 'g2'));
    assert.ok(/The last redo (did not finish|stopped part-way|was stopped before it finished)/.test(html), how + ': the card says the redo did not finish — ' + html.slice(-300));
    assert.ok(/The Final Transcript here is the earlier one, kept as it was\./.test(html), how);
    assert.ok(/Final · approved/.test(html) && !/Needs attention/.test(html), how);
    assert.ok(/Undo approval/.test(html), how);
    if (how === 'stops part-way' || how === 'is cut short') {
      assert.ok(b.partial && b.partial.at === at(2), how);
      assert.ok(P.ev('needsEdit')(b), 'the main button will finish it');
      assert.ok(/Redo this one picks up from where it stopped, or keep this one as it is\./.test(html), how);
      P.ev('dropPartial')('g2'); await settle();
      assert.strictEqual(b.partial, null);
      assert.ok(!P.ev('needsEdit')(b) && P.ev('isFinal')(b), 'or the reader keeps the guide as it is');
      assert.strictEqual(stored(P, 'g2').partial, null);
    }
  }
});

test('a guide whose 1st Draft changed is re-edited by the main button, and keeps its earlier transcript if that fails', async () => {
  const sample = makeSample((call) => call.fail('upstream_error'));
  const P = await bookWith({ g1: edited('Matthew – Chapter 1', { raw: RAW + ' More.', approvedAt: now }) }, sample);
  assert.ok(P.ev('needsEdit')(guide(P, 'g1')));
  P.ev('editAll')(); await settle();
  assert.strictEqual(sample.calls.length, 1);
  const s = guide(P, 'g1');
  assert.deepStrictEqual([s.status, s.corrected, s.approvedAt], ['edited', 'The earlier Edited Transcript of Matthew – Chapter 1.', now]);
  assert.ok(/1st Draft changed since/.test(card(P, 'g1')) && /The last redo did not finish/.test(card(P, 'g1')));
  // A guide saved by an earlier version while its call was out comes back as what it was.
  const S = makeStore();
  const Q = await bookWith({ g1: edited('Matthew – Chapter 1', { status: 'editing', approvedAt: now }), g2: draft('Matthew – Chapter 2', { status: 'editing' }) }, makeSample(), S);
  assert.deepStrictEqual(statuses(Q), ['edited', 'draft']);
  assert.ok(Q.ev('isFinal')(guide(Q, 'g1')));
});

test('the hand-corrections confirm still stands in front of a re-edit, from a card or from the main button', async () => {
  const sample = makeSample((call) => call.answer('END'));
  const hand = { edits: [{ find: 'a', replace: 'b', kind: 'hand', note: 'changed by hand' }] };
  const P = await bookWith({ g1: edited('Matthew – Chapter 1', hand), g2: edited('Matthew – Chapter 2', Object.assign({ raw: RAW + ' More.' }, hand)) }, sample);
  P.ev('askRedo')('g1'); await settle();
  assert.strictEqual(sample.calls.length, 0);
  assert.strictEqual(P.ev('confirmState').confirmLabel, 'Redo and replace');
  P.ev('closeConfirm')();
  P.ev('editAll')(); await settle();
  assert.strictEqual(sample.calls.length, 0, 'nothing is sent until the reader says so');
  assert.strictEqual(P.ev('confirmState').confirmLabel, 'Edit and replace');
  P.ev('confirmState').onConfirm(); await settle();
  assert.strictEqual(sample.calls.length, 1);
  assert.strictEqual(guide(P, 'g2').status, 'edited');
  assert.strictEqual(guide(P, 'g2').edits.filter((e) => e.kind === 'hand').length, 0);
});

/* ---- Nothing may leave the page on "Editing…" ---- */

test('a fault in the page, a save that fails, a glossary that cannot be re-read: the run still ends, and no guide is left on "Editing…"', async () => {
  // The apply step throws for every guide.
  let sample = makeSample((call) => call.answer(COMPLETE));
  let P = await bookWith(drafts(4), sample);
  P.ev('applyEdits = function () { throw new Error("boom"); }');
  P.ev('editAll')(); await settle(); await settle();
  assert.strictEqual(sample.calls.length, 4, 'a fault in the page does not end the pass: each guide is tried');
  assert.deepStrictEqual(statuses(P), ['error', 'error', 'error', 'error']);
  assert.strictEqual(P.ev('editState'), null);
  assert.ok(/the page hit a problem of its own while working on this guide\. Claude did not fail/.test(card(P, 'g1')));
  assert.deepStrictEqual(guide(P, 'g1').attempts.map((a) => [a.outcome, a.message]), [['page_problem', 'boom']]);
  // Every save is turned away by the store.
  let S = makeStore();
  sample = makeSample((call) => call.answer('END'));
  P = await bookWith(drafts(4), sample, S);
  S.ctl.failSet = (p) => (/\/scripts\//.test(p) ? { code: 'unavailable' } : null);
  P.ev('editAll')(); await settle(); await settle();
  assert.deepStrictEqual(statuses(P), ['edited', 'edited', 'edited', 'edited'], 'the run goes on: the work is on screen, and the save is retried by the store\'s own code');
  assert.strictEqual(P.ev('editState'), null);
  // The save itself throws, and then rejects.
  for (const broken of ['function () { throw new Error("no save"); }', 'function () { return Promise.reject(new Error("no save")); }']) {
    sample = makeSample((call) => call.answer('END'));
    P = await bookWith(drafts(3), sample);
    P.ev('saveSection = ' + broken);
    P.ev('editAll')(); await settle(); await settle();
    assert.strictEqual(sample.calls.length, 3);
    assert.deepStrictEqual(statuses(P), ['edited', 'edited', 'edited']);
    assert.strictEqual(P.ev('editState'), null);
  }
  // The glossary cannot be re-read, and finding the written script throws.
  sample = makeSample((call) => call.answer('END'));
  P = await bookWith(drafts(3), sample);
  P.ev('freshGlossary = function () { return Promise.reject(new Error("no glossary")); }');
  P.ev('editAll')(); await settle();
  assert.deepStrictEqual(statuses(P), ['edited', 'edited', 'edited'], 'a guide is edited with the glossary as it stands');
  sample = makeSample((call) => call.answer('END'));
  P = await bookWith(drafts(3), sample);
  P.ev('writtenFor = function () { throw new Error("no match"); }');
  P.ev('editAll')(); await settle();
  assert.strictEqual(sample.calls.length, 0);
  assert.deepStrictEqual(statuses(P), ['error', 'error', 'error']);
  assert.strictEqual(P.ev('editState'), null);
  assert.ok(/the page hit a problem of its own/.test(guide(P, 'g1').error));
  // Permission to use Claude cannot be had at all.
  P = await bookWith(drafts(2), null);
  P.ev('editAll')(); await settle();
  assert.ok(/needs permission to use Claude/.test(P.ev('flash')));
  assert.deepStrictEqual(statuses(P), ['draft', 'draft']);
  P.ev('editAll')(); await settle();
  assert.ok(/needs permission to use Claude/.test(P.ev('flash')), 'and the button is not left dead');
});

/* ---- Progress and the overview ---- */

test('while a call is out the card shows seconds and characters received by changing one line of text — the card is not redrawn', async () => {
  const sample = makeSample();
  const P = await bookWith(drafts(2), sample);
  P.ev('concurrency = 1');
  P.ev('editAll')(); await settle();
  assert.ok(/class="edit-progress" data-edit-progress="g1">Asked Claude\. Waiting for the first words — \d+ s so far\.</.test(card(P, 'g1')));
  assert.ok(/>Waiting its turn</.test(card(P, 'g2')));
  const line = { textContent: '' };
  P.root.querySelector = (sel) => (sel === '[data-edit-progress="g1"]' ? line : null);
  let drawn = 0, html = P.root.innerHTML;
  Object.defineProperty(P.root, 'innerHTML', { get: () => html, set: (v) => { drawn += 1; html = v; }, configurable: true });
  sample.calls[0].say('E | Welcome back my friends | Welcome');
  assert.ok(/^Claude is writing: 37 characters received, \d+ s so far\.$/.test(line.textContent), line.textContent);
  sample.calls[0].say(COMPLETE);
  assert.ok(new RegExp('^Claude is writing: ' + COMPLETE.length.toLocaleString('en-US') + ' characters received, \\d+ s so far\\.$').test(line.textContent));
  line.textContent = '';
  await new Promise((r) => setTimeout(r, 1150));                     // the page's own light clock ticks once a second
  assert.ok(/^Claude is writing: .* [1-9]\d* s so far\.$/.test(line.textContent), 'the seconds move on by themselves: ' + line.textContent);
  assert.strictEqual(drawn, 0, 'none of that drew the page or the card again');
  sample.calls[0].answer(COMPLETE); await settle();
  assert.ok(guide(P, 'g1').attempts[0].waitMs <= guide(P, 'g1').attempts[0].ms);
  sample.calls[1].answer('END'); await settle();
  assert.strictEqual(P.ev('editState'), null);
});

test('the overview says how the pass went as a whole, and it is saved with the book', async () => {
  const sample = makeSample((call) => { if (call.n === 1) call.fail('upstream_error', UP_TO_P3); else if (call.n === 3) call.fail('refused'); else call.answer('END'); });
  const P = await bookWith(drafts(5), sample);
  P.ev('editAll')(); await settle(); await settle();
  const pass = P.ev('state').lastPass;
  assert.deepStrictEqual([pass.guides, pass.ok, pass.partial, pass.failed, pass.stopped, pass.halted], [5, 3, 1, 1, 0, '']);
  assert.ok(pass.ms >= 0 && pass.median >= 0 && pass.at === P.ev('state').lastEditAt);
  assert.ok(/class="overview-pass">That pass: 5 guides in \d+ s · 3 edited · (a typical guide took \d+ s \(the median\) · )?1 stopped part-way · 1 failed\.</.test(P.root.innerHTML), /overview-pass">[^<]*/.exec(P.root.innerHTML));
  assert.ok(/stopped part-way, about \d+% done \(the connection to Claude dropped/.test(P.root.innerHTML));
  assert.deepStrictEqual(P.S.store.get('books/b1').lastPass, JSON.parse(JSON.stringify(pass)));
  // And read back as numbers only.
  assert.deepStrictEqual(P.ev('passFromDoc')({ at: '5', guides: 'x', ok: 2, ms: -1, halted: 7 }), { at: 5, guides: 0, ok: 2, partial: 0, failed: 0, stopped: 0, ms: 0, median: 0, halted: '7' });
  // A run that never started a call does not claim a pass happened.
  const Q = await bookWith({ g1: draft('Empty', { raw: '' }) }, makeSample());
  Q.ev('editAll')(); await settle();
  assert.strictEqual(Q.ev('state').lastEditAt, null);
});

test('the platform\'s message goes to the console for whoever looks after the page — and no word of a transcript or an answer ever does', async () => {
  assert.ok(logged.some((line) => /an edit call did not finish — upstream_error: DEVELOPER MESSAGE for upstream_error/.test(line)));
  assert.ok(logged.some((line) => /the page could not apply an answer/.test(line)));
  logged.forEach((line) => assert.ok(!/windmills|miller|meek|Welcome back/.test(line), 'logged: ' + line));
});

/* ---- 4.9: a guide with no written script is still edited, and the main button asks first ---- */

// A store that already holds written scripts for the chapters named, so some guides match one and some do not.
function storeWithScripts(chapters) {
  const S = makeStore();
  chapters.forEach((n) => {
    S.store.set('written/w' + n, { title: 'Matthew ' + n + ' — Jones', chars: 100, at: now, source: 'paste', sourceName: '', sourceId: '', sketch: [], terms: [] });
    S.store.set('writtenText/w' + n, { text: 'What the teacher wrote for chapter ' + n + '.' });
  });
  return S;
}
const question = (P) => P.ev('confirmState');

test('4.9: the main button names the guides with no written script and asks before anything starts', async () => {
  const sample = makeSample((call) => call.answer('END'));
  const P = await bookWith(drafts(4), sample, storeWithScripts([1, 3]));
  P.ev('askEditAll')(); await settle();
  const q = question(P);
  assert.ok(q, 'the page asks');
  assert.strictEqual(q.title, 'Edit 2 guides with no written script?');
  assert.ok(/^2 of the 4 guides about to be edited have no written script: Matthew – Chapter 2; Matthew – Chapter 4\. /.test(q.body), q.body);
  assert.ok(/They will still be edited in full/.test(q.body) && /choose Not yet and open Written Scripts/.test(q.body));
  assert.strictEqual(q.confirmLabel, 'Edit all 4 guides');
  assert.strictEqual(q.cancelLabel, 'Not yet');
  assert.ok(/class="btn btn-edit" data-action="confirm-ok"/.test(P.root.innerHTML), 'going ahead is not drawn as a deletion');
  assert.strictEqual(sample.calls.length, 0, 'nothing is sent while the question is open');
  assert.deepStrictEqual(statuses(P), ['draft', 'draft', 'draft', 'draft']);
});

test('4.9: saying no starts nothing, and going ahead edits every guide, with or without a written script', async () => {
  const sample = makeSample((call) => call.answer('END'));
  const P = await bookWith(drafts(4), sample, storeWithScripts([1, 3]));
  P.ev('askEditAll')(); await settle();
  P.ev('closeConfirm')(); await settle();                                  // Not yet
  assert.strictEqual(sample.calls.length, 0);
  assert.deepStrictEqual(statuses(P), ['draft', 'draft', 'draft', 'draft'], 'every guide is as it was');
  P.ev('askEditAll')(); await settle();                                    // asked again the next time: it is never passed over
  question(P).onConfirm(); await settle();
  assert.strictEqual(question(P), null);
  assert.strictEqual(sample.calls.length, 4, 'one call for each guide: none is left out');
  assert.deepStrictEqual(statuses(P), ['edited', 'edited', 'edited', 'edited']);
  const withScript = sample.calls.filter((c) => /WRITTEN SCRIPT \(reference only/.test(c.prompt)), without = sample.calls.filter((c) => !/WRITTEN SCRIPT/.test(c.prompt));
  assert.strictEqual(withScript.length, 2);
  assert.strictEqual(without.length, 2, 'a guide with no written script is told nothing about one');
  without.forEach((c) => {
    assert.ok(/Never "First John"/.test(c.prompt) && /^TRANSCRIPT:$/m.test(c.prompt), 'and is sent the same rules for the edit');
    assert.strictEqual(transcriptIn(c.prompt).length > 0, true);
  });
  assert.deepStrictEqual(['g1', 'g2', 'g3', 'g4'].map((id) => !!guide(P, id).writtenUsed), [true, false, true, false], 'each guide says whether a written script was used');
});

test('4.9: no question when nothing is missing, when "none" was chosen, or for a guide already edited', async () => {
  const all = makeSample((call) => call.answer('END'));
  const P = await bookWith(drafts(2), all, storeWithScripts([1, 2]));
  P.ev('askEditAll')(); await settle();
  assert.strictEqual(question(P), null, 'every guide has one: the run starts');
  assert.strictEqual(all.calls.length, 2);

  const chosen = makeSample((call) => call.answer('END'));
  const Q = await bookWith({ g1: draft('Matthew – Chapter 1'), g2: draft('Matthew – Chapter 2', { writtenId: 'none' }), g3: edited('Matthew – Chapter 3') }, chosen, storeWithScripts([1]));
  Q.ev('askEditAll')(); await settle();
  assert.strictEqual(question(Q), null, 'a guide set to none was a choice, and an edited guide is not in the run');
  assert.strictEqual(chosen.calls.length, 2);
  assert.deepStrictEqual(statuses(Q), ['edited', 'edited', 'edited']);
});

test('4.9: the question fits one guide, a whole book with none, and a long list', async () => {
  const sample = makeSample((call) => call.answer('END'));
  const one = await bookWith(drafts(1), sample, storeWithScripts([9]));
  one.ev('askEditAll')(); await settle();
  assert.strictEqual(question(one).title, 'Edit 1 guide with no written script?');
  assert.ok(/^The guide about to be edited has no written script: Matthew – Chapter 1\. It will still be edited in full/.test(question(one).body), question(one).body);
  assert.strictEqual(question(one).confirmLabel, 'Edit it anyway');

  const none = await bookWith(drafts(3), sample);                           // no written scripts in the library at all
  none.ev('askEditAll')(); await settle();
  assert.ok(/^None of the 3 guides about to be edited has a written script: /.test(question(none).body), question(none).body);
  assert.strictEqual(question(none).confirmLabel, 'Edit all 3 anyway');

  const many = await bookWith(drafts(20), sample, storeWithScripts([1]));
  many.ev('askEditAll')(); await settle();
  assert.strictEqual(question(many).title, 'Edit 19 guides with no written script?');
  assert.ok(/Matthew – Chapter 13; and 7 more\. /.test(question(many).body) && !/Chapter 14/.test(question(many).body), question(many).body);
});

test('4.9: clicked before the written scripts were read, the page reads them first; if they cannot be read it claims nothing', async () => {
  const sample = makeSample((call) => call.answer('END'));
  const P = await bookWith(drafts(2), sample, storeWithScripts([1]));
  P.ev('writtenReady = false; writtenIndex = []');
  P.ev('askEditAll')(); P.ev('askEditAll')(); await settle();                // and a second click is the same request
  assert.ok(question(P), 'the library was read, and the question asked');
  assert.ok(/^1 of the 2 guides about to be edited has no written script: Matthew – Chapter 2\. /.test(question(P).body), question(P).body);
  assert.strictEqual(sample.calls.length, 0);

  const Q = await bookWith(drafts(2), sample, storeWithScripts([1]));
  Q.ev('writtenReady = false; writtenIndex = []; loadWrittenIndex = function () { return Promise.reject(new Error("the store is away")); }');
  Q.ev('askEditAll')(); await settle();
  assert.strictEqual(question(Q), null);
  assert.deepStrictEqual(statuses(Q), ['edited', 'edited'], 'the guides are still edited');
});

(async () => {
  let passed = 0, failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); passed += 1; say.log('  ok  ' + name); }
    catch (err) { failed += 1; say.error('FAIL  ' + name + '\n      ' + (err && err.message)); }
  }
  say.log('\n' + passed + ' checks passed' + (failed ? ', ' + failed + ' FAILED' : ''));
  process.exit(failed ? 1 : 0);                // the page keeps a clock ticking; a test run does not wait for it
})();
