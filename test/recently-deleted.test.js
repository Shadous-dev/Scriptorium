#!/usr/bin/env node
/*
 * recently-deleted.test.js — checks SOURCE-OF-TRUTH 4.5: the trash can asks
 * first, a deleted guide or book waits three days in Recently deleted, kept
 * whole, and can be put back; after three days it is deleted for good.
 *
 *   node test/recently-deleted.test.js
 *
 * No dependencies. The whole page is loaded against a stand-in store.
 */
const assert = require('assert');
const { makeStore, makePage, settle } = require('./whole-page');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const guide = (name, more) => Object.assign({ name, raw: 'what Descript heard for ' + name, corrected: 'The edited words of ' + name + '.', editedFromRaw: 'what Descript heard for ' + name, hasEditedFrom: true, summary: '', changeCount: 0,
  misheard: [], nonsensical: [], edits: [], unapplied: [], verses: [], method: 'edits', status: 'edited', error: '', editedAt: now, descriptId: '', descriptName: '', suggested: [], misquotes: [], approvedAt: 0, writtenId: '', writtenUsed: null }, more || {});
const blank = { name: '', raw: '', corrected: '', status: 'draft', editedFromRaw: '', hasEditedFrom: false };
const book = (title, order, more) => Object.assign({ bookTitle: title, wordsToSearchFor: '', order, nextId: 99, lastEditAt: now, createdAt: now, touchedAt: now, lastDoc: null, scriptCount: order.length, editedCount: order.length, finalCount: 0 }, more || {});
const SRT = '1\n00:00:00,000 --> 00:00:02,000\nthe edited words\n';
function seed(S, id, title, guides, more) {
  S.store.set('books/' + id, book(title, Object.keys(guides), more));
  Object.keys(guides).forEach((g) => S.store.set('books/' + id + '/scripts/' + g, guides[g]));
}
async function open(S, id) {
  const P = makePage(S);
  P.ev('initStore')(); await settle();
  if (id) { await P.ev('openBook')(id); await settle(); }
  return P;
}
const ids = (P) => P.ev('state').sections.map((s) => s.id);
const yes = async (P) => { P.ev('confirmState').onConfirm(); await settle(); };

test('the trash can asks "Are you sure you want to delete this?"; No changes nothing; Yes moves the guide to Recently deleted, whole', async () => {
  const S = makeStore();
  seed(S, 'b1', 'Galatians', { g1: guide('Galatians 1', { approvedAt: now }), g2: guide('Galatians 2') });
  S.store.set('books/b1/captions/g1', { srt: SRT });
  const P = await open(S, 'b1'), before = JSON.stringify(S.store.get('books/b1/scripts/g1'));
  P.ev('askRemoveSection')('g1'); await settle();
  const q = P.ev('confirmState');
  assert.strictEqual(q.title, 'Are you sure you want to delete this?');
  assert.ok(/“Galatians 1” will be taken out of this book for everyone on the team, with its approved Final Transcript and its caption files\. It stays in Recently deleted, at the bottom of this book, for 3 days, and can be put back until then\. After that it is gone for good\./.test(q.body), q.body);
  assert.ok(/>No, keep it<\/button>/.test(P.root.innerHTML) && />Yes, delete it<\/button>/.test(P.root.innerHTML));
  assert.deepStrictEqual(ids(P), ['g1', 'g2'], 'asking changes nothing');
  P.ev('closeConfirm')(); await settle();
  assert.ok(ids(P).length === 2 && JSON.stringify(S.store.get('books/b1/scripts/g1')) === before && S.ctl.deletes.length === 0, 'No: exactly as it was');
  P.ev('askRemoveSection')('g1'); await yes(P);
  assert.deepStrictEqual(ids(P), ['g2'], 'out of the book');
  const kept = S.store.get('books/b1/scripts/g1');
  assert.ok(kept && kept.removedAt > 0 && kept.removedFrom === 0, 'and still saved, marked with when it was deleted');
  assert.deepStrictEqual([kept.name, kept.corrected, kept.raw, kept.approvedAt > 0], ['Galatians 1', 'The edited words of Galatians 1.', 'what Descript heard for Galatians 1', true], 'transcripts and approval untouched');
  assert.deepStrictEqual(S.store.get('books/b1/captions/g1'), { srt: SRT }, 'captions untouched');
  assert.strictEqual(S.ctl.deletes.length, 0, 'nothing at all was deleted from storage');
  assert.deepStrictEqual(S.store.get('books/b1').order, ['g2']);
  const html = P.root.innerHTML;
  assert.ok(/Recently deleted <span class="gloss-count">1<\/span>/.test(html) && /data-action="restore-section" data-id="g1">Put back</.test(html) && /approved Final Transcript · with captions · deleted just now · 3 days left/.test(html));
  assert.ok(/was moved to Recently deleted, at the bottom of this book/.test(P.ev('flash')));
});

test('Put back returns a deleted guide to its place exactly as it was, for anyone who opens the book', async () => {
  const S = makeStore();
  seed(S, 'b1', 'Galatians', { g1: guide('Galatians 1'), g2: guide('Galatians 2', { approvedAt: now }), g3: guide('Galatians 3') });
  S.store.set('books/b1/captions/g2', { srt: SRT });
  const P = await open(S, 'b1'), before = S.store.get('books/b1/scripts/g2');
  P.ev('removeSection')('g2'); await settle();
  // A teammate opening the book now: the guide is not in it, is not in any export, and is under Recently deleted.
  const Q = await open(S, 'b1');
  assert.deepStrictEqual(ids(Q), ['g1', 'g3']);
  assert.deepStrictEqual(Q.ev('state').removed.map((s) => s.id), ['g2']);
  assert.strictEqual(Q.ev('finalSections')().length, 0, 'a deleted Final Transcript does not go into a Google Doc or a download');
  assert.strictEqual(Q.ev('captionsReadyCount')(), 0);
  // The teammate puts it back.
  Q.ev('restoreSection')('g2'); await settle();
  assert.deepStrictEqual(ids(Q), ['g1', 'g2', 'g3'], 'back in its place');
  const after = S.store.get('books/b1/scripts/g2');
  assert.deepStrictEqual(Object.assign({}, after, { removedAt: 0, removedFrom: 0 }), Object.assign({}, before, after, { name: before.name, raw: before.raw, corrected: before.corrected, approvedAt: before.approvedAt, removedAt: 0, removedFrom: 0 }));
  assert.deepStrictEqual([after.removedAt, after.name, after.corrected, after.approvedAt], [0, before.name, before.corrected, before.approvedAt]);
  assert.ok(Q.ev('isFinal')(Q.ev('state').sections[1]), 'still approved');
  assert.strictEqual(Q.ev('state').sections[1].captions, SRT, 'with its captions');
  assert.deepStrictEqual(S.store.get('books/b1').order, ['g1', 'g2', 'g3']);
  assert.ok(!/Recently deleted/.test(Q.root.innerHTML) && S.ctl.deletes.length === 0);
});

test('after three days a deleted guide is deleted for good, the next time someone opens the book; before that it is not touched', async () => {
  const S = makeStore();
  seed(S, 'b1', 'Galatians', {
    g1: guide('Galatians 1'),
    g2: guide('Galatians 2', { removedAt: now - 3 * DAY - 60000, removedFrom: 1 }),      // three days and a minute ago
    g3: guide('Galatians 3', { removedAt: now - 3 * DAY + 3600000, removedFrom: 2 }),    // an hour short of three days
    g4: guide('Galatians 4', { removedAt: now - 1 * DAY, removedFrom: 3 }),
  });
  S.store.get('books/b1').order = ['g1', 'g2', 'g3'];                                    // an older page left two of them in the order list
  ['g2', 'g3'].forEach((g) => S.store.set('books/b1/captions/' + g, { srt: SRT }));
  const P = await open(S, 'b1');
  assert.deepStrictEqual(ids(P), ['g1'], 'a deleted guide is never shown in the book, whatever the order list says');
  assert.deepStrictEqual(P.ev('state').removed.map((s) => s.id), ['g4', 'g3'], 'the two still inside three days, newest first');
  assert.deepStrictEqual(S.ctl.deletes.slice().sort(), ['books/b1/captions/g2', 'books/b1/scripts/g2'], 'only the one past three days is deleted, with its captions');
  assert.ok(S.store.has('books/b1/scripts/g3') && S.store.has('books/b1/captions/g3') && S.store.has('books/b1/scripts/g4'));
  const html = P.root.innerHTML;
  assert.ok(/Recently deleted <span class="gloss-count">2<\/span>/.test(html) && /less than an hour left/.test(html) && /2 days left/.test(html) && !/Galatians 2/.test(html));
  const left = P.ev('trashLeft');
  assert.deepStrictEqual([left(now, now), left(now - 2 * DAY - 1, now), left(now - 3 * DAY + 5 * 3600000, now), left(now - 3 * DAY + 60000, now)], ['3 days left', '1 day left', '5 hours left', 'less than an hour left']);
  assert.deepStrictEqual([P.ev('trashExpired')(0, now), P.ev('trashExpired')(now - 3 * DAY + 1, now), P.ev('trashExpired')(now - 3 * DAY, now)], [false, false, true]);
});

test('a card that holds nothing is removed at once; a guide being edited cannot be deleted; a guide past three days cannot be put back', async () => {
  const S = makeStore();
  seed(S, 'b1', 'Galatians', { g1: guide('', blank), g2: guide('Galatians 2'), g3: guide('Only a name', Object.assign({}, blank, { name: 'Only a name' })) });
  const P = await open(S, 'b1');
  P.ev('askRemoveSection')('g1'); await settle();
  assert.ok(P.ev('confirmState') === null && !S.store.has('books/b1/scripts/g1') && !/Recently deleted/.test(P.root.innerHTML), 'nothing to keep');
  P.ev('askRemoveSection')('g3'); assert.ok(/with everything on its card\./.test(P.ev('confirmState').body), 'a name alone is something'); P.ev('closeConfirm')();
  P.ev('state').sections[0].status = 'editing';
  P.ev('askRemoveSection')('g2'); await settle();
  assert.ok(P.ev('confirmState') === null && /is being edited/.test(P.ev('flash')) && ids(P).includes('g2'));
  P.ev('removeSection')('g2'); await settle();
  assert.ok(ids(P).includes('g2'), 'not even when asked directly');
  P.ev('state').sections[0].status = 'edited';
  P.ev('removeSection')('g2'); await settle();
  P.ev('state').removed[0].removedAt = now - 4 * DAY;
  P.ev('restoreSection')('g2'); await settle();
  assert.ok(!ids(P).includes('g2') && /can no longer be put back/.test(P.ev('flash')));
});

test('clearing a book sends every guide to Recently deleted, each kept whole and able to be put back', async () => {
  const S = makeStore();
  seed(S, 'b1', 'Galatians', { g1: guide('Galatians 1', { approvedAt: now }), g2: guide('', blank), g3: guide('Galatians 3') });
  const P = await open(S, 'b1');
  P.ev('askClearAll')(); await settle();
  const q = P.ev('confirmState');
  assert.ok(/Are you sure you want to delete all 2 guides\?/.test(q.title) && /Recently deleted, at the bottom of this book, for 3 days/.test(q.body) && q.confirmLabel === 'Yes, delete all 2' && q.cancelLabel === 'No, keep them');
  await yes(P);
  assert.strictEqual(P.ev('state').sections.length, 1, 'one empty card to start again');
  assert.deepStrictEqual(P.ev('state').removed.map((s) => s.id), ['g1', 'g3']);
  assert.ok(S.store.get('books/b1/scripts/g1').removedAt > 0 && S.store.get('books/b1/scripts/g3').removedAt > 0 && S.store.get('books/b1/scripts/g1').approvedAt > 0);
  assert.deepStrictEqual(S.ctl.deletes.filter((p) => /scripts/.test(p)), ['books/b1/scripts/g2'], 'only the empty card was dropped');
  P.ev('restoreSection')('g3'); await settle(); P.ev('restoreSection')('g1'); await settle();
  assert.deepStrictEqual(ids(P), ['g1', 'g3'], 'both back, in order, and the empty starter card made way');
  assert.ok(P.ev('isFinal')(P.ev('state').sections[0]));
});

test('a deleted book waits three days under Recently deleted on the front page, with every guide in it, and can be put back', async () => {
  const S = makeStore();
  seed(S, 'b1', 'Galatians', { g1: guide('Galatians 1'), g2: guide('Galatians 2') });
  seed(S, 'b2', 'Mark', { m1: guide('Mark 1') });
  S.store.set('books/b1/captions/g1', { srt: SRT });
  const P = await open(S, null), keys = () => Array.from(S.store.keys()).sort(), before = keys();
  P.ev('askDeleteBook')('b1'); await settle();
  const q = P.ev('confirmState');
  assert.ok(q.title === 'Are you sure you want to delete this?' && /“Galatians” will be taken off the list/.test(q.body) && /for 3 days/.test(q.body) && q.confirmLabel === 'Yes, delete it' && q.cancelLabel === 'No, keep it');
  await yes(P);
  assert.deepStrictEqual(keys(), before, 'not one document was deleted');
  assert.ok(S.store.get('books/b1').deletedAt > 0 && S.store.get('books/b1').bookTitle === 'Galatians' && S.store.get('books/b1').order.length === 2, 'the book is only marked');
  assert.deepStrictEqual(P.ev('library').map((b) => b.id), ['b2']);
  const html = P.root.innerHTML;
  assert.ok(/Recently deleted <span class="gloss-count">1<\/span>/.test(html) && /data-action="restore-book" data-id="b1">Put back</.test(html) && /2 guides · deleted just now · 3 days left/.test(html));
  // It cannot be opened while it is deleted.
  await P.ev('openBook')('b1'); await settle();
  assert.ok(P.ev('view') === 'library' && /That book was deleted/.test(P.ev('flash')));
  await P.ev('restoreBook')('b1'); await settle();
  assert.strictEqual(S.store.get('books/b1').deletedAt, 0);
  assert.deepStrictEqual(P.ev('library').map((b) => b.id).sort(), ['b1', 'b2']);
  await P.ev('openBook')('b1'); await settle();
  assert.deepStrictEqual(ids(P), ['g1', 'g2'], 'and it opens as it was');
});

test('after three days a deleted book is deleted for good, with everything under it; one inside three days is not touched', async () => {
  const S = makeStore();
  seed(S, 'old', 'Jude', { j1: guide('Jude 1') }, { deletedAt: now - 3 * DAY - 60000 });
  seed(S, 'new', 'Titus', { t1: guide('Titus 1') }, { deletedAt: now - 2 * DAY });
  seed(S, 'live', 'Mark', { m1: guide('Mark 1') });
  S.store.set('books/old/captions/j1', { srt: SRT });
  S.store.set('written/w1', { title: 'Jude 1', chars: 1, at: now, source: 'paste', sketch: [], terms: [] }); S.store.set('writtenText/w1', { text: 'x' });
  const P = await open(S, null);
  assert.deepStrictEqual(Array.from(S.store.keys()).filter((k) => k.indexOf('books/old') === 0), [], 'the book, its guide and its captions are gone');
  assert.ok(S.store.has('books/new') && S.store.has('books/new/scripts/t1') && S.store.has('books/live/scripts/m1'));
  assert.ok(S.store.has('written/w1') && S.store.has('writtenText/w1'), 'written scripts are never part of this');
  assert.deepStrictEqual([P.ev('library').map((b) => b.id), P.ev('removedBooks').map((b) => b.id)], [['live'], ['new']]);
  assert.ok(/Titus/.test(P.root.innerHTML) && /1 day left/.test(P.root.innerHTML) && !/Jude/.test(P.root.innerHTML));
});

test('SECURITY: names in Recently deleted are shown as text; a time that is not a number deletes nothing', async () => {
  const bad = '<img src=x onerror=alert(1)>', S = makeStore();
  seed(S, 'b1', bad, { g1: guide(bad, { removedAt: now - 1000, removedFrom: 0 }), g2: guide('Galatians 2', { removedAt: 'yesterday' }), g3: guide('Galatians 3', { removedAt: -5 }), g4: guide('Galatians 4') });
  seed(S, 'b2', bad, { x1: guide('x') }, { deletedAt: now - 1000 });
  seed(S, 'b3', 'Mark', { m1: guide('Mark 1') }, { deletedAt: 'never' });
  const P = await open(S, null);
  assert.ok(!/<img\b/i.test(P.root.innerHTML) && /&lt;img src=x/.test(P.root.innerHTML));
  assert.deepStrictEqual(P.ev('library').map((b) => b.id).sort(), ['b1', 'b3'], 'a book whose mark is not a time is simply a book');
  await P.ev('openBook')('b1'); await settle();
  assert.ok(!/<img\b/i.test(P.root.innerHTML));
  assert.deepStrictEqual(ids(P).sort(), ['g2', 'g3', 'g4'], 'guides whose mark is not a time are simply guides');
  assert.strictEqual(S.ctl.deletes.length, 0);
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('  ok  ' + name); }
    catch (err) { failed += 1; console.log('FAIL  ' + name + '\n      ' + String(err && err.stack || err).split('\n').slice(0, 7).join('\n      ')); }
  }
  console.log('\n' + (tests.length - failed) + ' checks passed' + (failed ? ', ' + failed + ' FAILED' : ''));
  process.exit(failed ? 1 : 0);
})();
