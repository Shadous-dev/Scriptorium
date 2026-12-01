#!/usr/bin/env node
/*
 * descript-names.test.js — checks the last bullet of SOURCE-OF-TRUTH section 6:
 * guides pulled under the earlier rule keep the names they have until a person
 * asks for their Descript names back. Asking is one button per book. It writes
 * each guide's name and nothing else, in order with every other write to that
 * guide, and says plainly when some could not be saved.
 *
 *   node test/descript-names.test.js
 *
 * No dependencies. The whole page is loaded against a stand-in store, with
 * made-up guides. A gate in front of the store lets a test hold writes in the
 * air and land them when it chooses.
 */
const assert = require('assert');
const { makeStore, makePage, settle } = require('./whole-page');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const now = 1795700000000;
const guide = (name, descriptName, more) => Object.assign({ name, raw: 'what Descript heard for ' + name, corrected: 'The edited words for ' + name + '.', editedFromRaw: 'what Descript heard for ' + name, hasEditedFrom: true,
  summary: '', changeCount: 0, misheard: [], nonsensical: [], edits: [], unapplied: [], verses: [], method: 'edits', status: 'edited', error: '', editedAt: now, descriptId: descriptName ? 'd-' + name : '', descriptName: descriptName || '',
  suggested: [], misquotes: [], approvedAt: now, writtenId: '', writtenUsed: null }, more || {});

// A book as an earlier version left it: three guides with made-up names (two of them from projects that share
// a name), one that already has its Descript name, and one that was typed in and never pulled.
const OLD_BOOK = () => ({
  g1: guide('Ruth – Chapter 1', 'ED_Ruth_1_Sample_v1_DS'),
  g2: guide('Ruth – Chapter 2', 'ruth_2_sample_v1'),
  g3: guide('Ruth – Chapter 2 (v1)', 'ruth_2_sample_v1'),
  g4: guide('ED_Ruth_4_Sample_v1_DS', 'ED_Ruth_4_Sample_v1_DS'),
  g5: guide('Typed in by hand', ''),
});

// Stands in front of the store's documents: every set and update is noted as it is asked for, and can be held.
function gate(S) {
  const g = { hold: false, inflight: [], asked: [] };
  const doc = S.db.doc;
  S.db.doc = (p) => {
    const d = doc(p);
    const through = (verb) => (data) => {
      const copy = JSON.parse(JSON.stringify(data));
      g.asked.push({ verb, path: p, data: copy });
      if (!g.hold) return d[verb](copy);
      return new Promise((resolve, reject) => g.inflight.push({ verb, path: p, data: copy, land: () => d[verb](copy).then(resolve, reject) }));
    };
    return Object.assign({}, d, { set: through('set'), update: through('update') });
  };
  g.landAll = async () => { while (g.inflight.length) { g.inflight.shift().land(); await settle(); } };
  g.to = (id) => g.asked.filter((w) => w.path === 'books/b1/scripts/' + id);
  return g;
}
async function bookWith(docs, title) {
  const S = makeStore(), G = gate(S);
  S.store.set('books/b1', { bookTitle: title || 'Ruth', wordsToSearchFor: '', order: Object.keys(docs), nextId: 99, lastEditAt: now, createdAt: now, touchedAt: 5, lastDoc: null });
  Object.keys(docs).forEach((id) => S.store.set('books/b1/scripts/' + id, docs[id]));
  const P = makePage(S);
  P.ev('initStore')(); await settle(); await P.ev('openBook')('b1'); await settle();
  G.asked.length = 0;
  P.G = G;
  return P;
}
const names = (P) => P.ev('state').sections.map((s) => s.name);
const stored = (P, id) => P.S.store.get('books/b1/scripts/' + id);
const button = (P) => (/<button[^>]*data-action="descript-names"[^>]*>([^<]*)<\/button>/.exec(P.root.innerHTML) || [])[0] || '';
// Click the button, then the dialog's own button. Resolves when every name has been dealt with.
const useNames = (P) => { P.ev('askDescriptNames')(); return P.ev('confirmState').onConfirm(); };

test('the offer is one button on the book, shown only while some guide\'s name is not its Descript name', async () => {
  const P = await bookWith(OLD_BOOK());
  assert.deepStrictEqual(P.ev('descriptRenames')().map((r) => [r.id, r.from, r.to]), [
    ['g1', 'Ruth – Chapter 1', 'ED_Ruth_1_Sample_v1_DS'], ['g2', 'Ruth – Chapter 2', 'ruth_2_sample_v1'], ['g3', 'Ruth – Chapter 2 (v1)', 'ruth_2_sample_v1 (2)']]);
  assert.ok(/>Use Descript names \(3\)</.test(button(P)), button(P));
  assert.ok(!/ disabled/.test(button(P)));
  // A book where every pulled guide has its Descript name — one of them numbered — is offered nothing.
  const Q = await bookWith({ a: guide('ruth_2_sample_v1', 'ruth_2_sample_v1'), b: guide('ruth_2_sample_v1 (2)', 'ruth_2_sample_v1'), c: guide('Typed in by hand', '') });
  assert.deepStrictEqual(Q.ev('descriptRenames')(), []);
  assert.strictEqual(button(Q), '');
  // A numbered name is not renumbered when the guide before it has gone: "(3)" is still that project's name.
  Q.ev('state').sections[1].name = 'ruth_2_sample_v1 (3)';
  assert.deepStrictEqual(Q.ev('descriptRenames')(), []);
  // A name somebody typed on a guide that was never pulled is that guide's own, in whatever capitals: the pulled
  // guide whose Descript name it is takes a number.
  const R = await bookWith({ a: guide('Ruth – Chapter 1', 'ED_Ruth_1_Sample_v1_DS'), b: guide(' ed_ruth_1_sample_v1_ds', '') });
  assert.deepStrictEqual(R.ev('descriptRenames')().map((r) => [r.id, r.to]), [['a', 'ED_Ruth_1_Sample_v1_DS (2)']]);
});

test('the line under the captions names the Descript project only when the guide is called something else', async () => {
  const P = await bookWith(OLD_BOOK());
  const fold = (n) => P.ev('renderCaptionFold')(P.ev('state').sections[n]);
  assert.ok(/Pulled from the Descript project <span class="caption-source">ED_Ruth_1_Sample_v1_DS<\/span>/.test(fold(0)), 'a made-up name: the real one is shown');
  assert.ok(/Pulled from the Descript project <span class="caption-source">ruth_2_sample_v1<\/span>/.test(fold(2)));
  assert.ok(!/Pulled from the Descript project/.test(fold(3)), 'the name is the project\'s name: saying it twice adds nothing');
  assert.ok(!/Pulled from the Descript project/.test(fold(4)), 'never pulled');
});

test('nothing is renamed without asking: the dialog says how many, what happens to a name typed by hand, and gives an example', async () => {
  const P = await bookWith(OLD_BOOK());
  P.ev('askDescriptNames')();
  const c = P.ev('confirmState');
  assert.ok(c && /3 guides/.test(c.title) && /3 guides in this book/.test(c.body), c && c.title);
  assert.ok(/Any name typed by hand on those guides is replaced/.test(c.body));
  assert.ok(/“Ruth – Chapter 1” becomes “ED_Ruth_1_Sample_v1_DS”/.test(c.body));
  assert.ok(/heading and the file name/.test(c.body) && /approvals are not touched/.test(c.body));
  assert.ok(/the same name/.test(c.warn) && /“ruth_2_sample_v1 \(2\)”/.test(c.warn), c.warn);
  assert.deepStrictEqual(names(P).slice(0, 3), ['Ruth – Chapter 1', 'Ruth – Chapter 2', 'Ruth – Chapter 2 (v1)'], 'asking changes nothing');
  assert.strictEqual(P.G.asked.length, 0);
  P.ev('closeConfirm')();                                          // Cancel
  assert.strictEqual(P.G.asked.length, 0);
  assert.strictEqual(stored(P, 'g1').name, 'Ruth – Chapter 1');
});

test('confirmed: each guide takes its Descript name, and only the name is written', async () => {
  const P = await bookWith(OLD_BOOK());
  // Since this reader opened the book, a teammate has corrected one guide and withdrawn its approval.
  P.S.store.set('books/b1/scripts/g1', Object.assign({}, stored(P, 'g1'), { corrected: 'What a teammate saved since.', approvedAt: 0 }));
  const before = { g2: JSON.stringify(Object.assign({}, stored(P, 'g2'), { name: 0 })), g4: JSON.stringify(stored(P, 'g4')), g5: JSON.stringify(stored(P, 'g5')), touched: P.S.store.get('books/b1').touchedAt };
  await useNames(P); await settle();
  assert.deepStrictEqual(names(P), ['ED_Ruth_1_Sample_v1_DS', 'ruth_2_sample_v1', 'ruth_2_sample_v1 (2)', 'ED_Ruth_4_Sample_v1_DS', 'Typed in by hand']);
  assert.deepStrictEqual(P.G.asked.filter((w) => /\/scripts\//.test(w.path)), [
    { verb: 'update', path: 'books/b1/scripts/g1', data: { name: 'ED_Ruth_1_Sample_v1_DS' } },
    { verb: 'update', path: 'books/b1/scripts/g2', data: { name: 'ruth_2_sample_v1' } },
    { verb: 'update', path: 'books/b1/scripts/g3', data: { name: 'ruth_2_sample_v1 (2)' } },
  ], 'one field each, in the book\'s order, and no whole guide is written');
  assert.deepStrictEqual([stored(P, 'g1').name, stored(P, 'g1').corrected, stored(P, 'g1').approvedAt], ['ED_Ruth_1_Sample_v1_DS', 'What a teammate saved since.', 0], 'what a teammate saved is not put back to this reader\'s older copy');
  assert.strictEqual(JSON.stringify(Object.assign({}, stored(P, 'g2'), { name: 0 })), before.g2, 'nothing but the name changed');
  assert.strictEqual(stored(P, 'g2').approvedAt, now, 'a Final Transcript is still Final');
  assert.strictEqual(P.ev('state').sections[1].approvedAt, now);
  assert.strictEqual(JSON.stringify(stored(P, 'g4')), before.g4, 'a guide that had its Descript name was not written at all');
  assert.strictEqual(JSON.stringify(stored(P, 'g5')), before.g5, 'nor one that was never pulled');
  // The book was worked on, and the page shows what happened.
  assert.ok(P.S.store.get('books/b1').touchedAt > before.touched, 'the book is marked as worked on');
  assert.strictEqual(P.ev('flash'), '3 guides now have their Descript names.');
  assert.ok(/value="ruth_2_sample_v1 \(2\)"/.test(P.root.innerHTML) && !/value="Ruth – Chapter/.test(P.root.innerHTML), 'the cards were drawn again');
  assert.strictEqual(button(P), '', 'and the offer is gone, though one guide\'s name carries a number');
  assert.strictEqual(P.ev('confirmState'), null);
});

test('a name typed by hand since is replaced too, and a guide somebody renamed afterwards is offered its name back', async () => {
  const P = await bookWith({ g1: guide('My own title', 'ED_Ruth_1_Sample_v1_DS'), g2: guide('ed_ruth_1_sample_v1_ds', 'ED_Ruth_1_Sample_v1_DS') });
  assert.deepStrictEqual(P.ev('descriptRenames')().map((r) => r.to), ['ED_Ruth_1_Sample_v1_DS', 'ED_Ruth_1_Sample_v1_DS (2)'], 'the same name in other capitals is not the Descript name, and two the same are numbered');
  await useNames(P); await settle();
  assert.deepStrictEqual(names(P), ['ED_Ruth_1_Sample_v1_DS', 'ED_Ruth_1_Sample_v1_DS (2)']);
  P.ev('state').sections[0].name = 'A CMS title';
  P.ev('paint')();
  assert.ok(/>Use Descript names \(1\)</.test(button(P)));
  assert.deepStrictEqual(P.ev('descriptRenames')().map((r) => r.to), ['ED_Ruth_1_Sample_v1_DS'], 'its own name is still free for it');
});

test('ORDER: a name being saved is not overtaken — a whole-guide save asked for meanwhile waits behind it', async () => {
  const P = await bookWith(OLD_BOOK()), G = P.G;
  G.hold = true;
  const run = useNames(P); await settle();
  assert.deepStrictEqual(G.inflight.map((w) => [w.verb, w.path]), [['update', 'books/b1/scripts/g1']], 'one write at a time: the second name is not sent while the first is in the air');
  assert.ok(/>Saving names…</.test(button(P)) && / disabled/.test(button(P)), 'the button says so and cannot be clicked twice');
  // The reader types into that guide while its name is on its way.
  P.ev('state').sections[0].raw = 'typed while the name was being saved';
  P.ev('saveSection')('g1'); await settle();
  assert.strictEqual(G.to('g1').length, 1, 'the whole-guide save waits its turn');
  G.inflight.shift().land(); await settle();
  assert.deepStrictEqual(G.to('g1').map((w) => w.verb), ['update', 'set'], 'and goes after it');
  assert.deepStrictEqual([G.to('g1')[1].data.name, G.to('g1')[1].data.raw], ['ED_Ruth_1_Sample_v1_DS', 'typed while the name was being saved'], 'carrying the new name, so it cannot put the old one back');
  await G.landAll(); await run; await settle();
  assert.deepStrictEqual([stored(P, 'g1').name, stored(P, 'g1').raw], ['ED_Ruth_1_Sample_v1_DS', 'typed while the name was being saved']);
  assert.strictEqual(P.ev('flash'), '3 guides now have their Descript names.');
});

test('ORDER: the name never takes the place of a save that is waiting — what the reader typed is still saved, and so is the name', async () => {
  const P = await bookWith(OLD_BOOK()), G = P.G, s1 = P.ev('state').sections[0], s2 = P.ev('state').sections[1];
  G.hold = true;
  s2.raw = 'typed first'; P.ev('saveSection')('g2');                  // in the air
  s2.raw = 'typed second'; P.ev('saveSection')('g2');                 // waiting behind it
  await settle();
  assert.deepStrictEqual(G.asked.map((w) => [w.verb, w.data.raw]), [['set', 'typed first']]);
  s1.raw = 'typed a moment ago'; P.ev('saveSectionSoon')('g1');       // typed, and not yet due
  const run = useNames(P); await settle();
  assert.deepStrictEqual(G.to('g1').map((w) => [w.verb, w.data.name, w.data.raw]), [['set', 'ED_Ruth_1_Sample_v1_DS', 'typed a moment ago']],
    'a whole-guide save was due anyway, so it went at once with the name in it — the words typed are not left behind');
  G.inflight.splice(G.inflight.findIndex((w) => /g1$/.test(w.path)), 1)[0].land(); await settle();      // it lands, and the second guide's turn comes
  assert.strictEqual(G.to('g2').length, 1, 'nothing more is sent to a guide that has a save in the air');
  await G.landAll(); await run; await settle();
  assert.deepStrictEqual(G.to('g2').map((w) => [w.verb, w.data.name, w.data.raw]), [['set', 'Ruth – Chapter 2', 'typed first'], ['set', 'ruth_2_sample_v1', 'typed second']],
    'a whole-guide save was already waiting, so the name went out with the newest one instead of pushing it aside');
  assert.strictEqual(G.to('g1').length, 1, 'and the save that was due is not sent a second time');
  assert.deepStrictEqual(G.to('g3').map((w) => [w.verb, w.data]), [['update', { name: 'ruth_2_sample_v1 (2)' }]], 'a guide with nothing in the air still has only its name written');
  assert.deepStrictEqual([stored(P, 'g1').name, stored(P, 'g1').raw, stored(P, 'g2').name, stored(P, 'g2').raw], ['ED_Ruth_1_Sample_v1_DS', 'typed a moment ago', 'ruth_2_sample_v1', 'typed second']);
  assert.strictEqual(P.ev('flash'), '3 guides now have their Descript names.');
});

test('ORDER: a whole-guide save already in the air is not raced — the name follows it', async () => {
  const P = await bookWith(OLD_BOOK()), G = P.G;
  G.hold = true;
  P.ev('state').sections[0].raw = 'typed just before'; P.ev('saveSection')('g1'); await settle();
  const run = useNames(P); await settle();
  assert.deepStrictEqual(G.to('g1').map((w) => [w.verb, w.data.name]), [['set', 'Ruth – Chapter 1']], 'the name waits for the save ahead of it');
  await G.landAll(); await run; await settle();
  assert.deepStrictEqual(G.to('g1').map((w) => [w.verb, w.data.name, w.data.raw]), [['set', 'Ruth – Chapter 1', 'typed just before'], ['set', 'ED_Ruth_1_Sample_v1_DS', 'typed just before']]);
  assert.deepStrictEqual([stored(P, 'g1').name, stored(P, 'g1').raw, stored(P, 'g1').approvedAt], ['ED_Ruth_1_Sample_v1_DS', 'typed just before', now]);
});

test('some names cannot be saved: the page says how many, those guides keep the names they had, and the rest stand', async () => {
  const P = await bookWith(OLD_BOOK());
  P.S.ctl.failSet = (p, data) => (/\/scripts\/g2$/.test(p) && Object.keys(data).join() === 'name' ? { code: 'unavailable' } : null);
  await useNames(P); await settle();
  assert.deepStrictEqual(names(P).slice(0, 3), ['ED_Ruth_1_Sample_v1_DS', 'Ruth – Chapter 2', 'ruth_2_sample_v1 (2)'], 'what is on screen is what is stored');
  assert.deepStrictEqual(['g1', 'g2', 'g3'].map((id) => stored(P, id).name), ['ED_Ruth_1_Sample_v1_DS', 'Ruth – Chapter 2', 'ruth_2_sample_v1 (2)']);
  assert.strictEqual(P.ev('flash'), '2 guides now have their Descript names. 1 couldn’t be saved and keeps the name it had. Click Use Descript names again to try that one.');
  assert.strictEqual(P.G.to('g2').length, 1, 'it was tried once, not hammered');
  assert.strictEqual(stored(P, 'g2').approvedAt, now);
  assert.ok(/>Use Descript names \(1\)</.test(button(P)), 'the one left is still offered');
  // Asked again once the store answers: the last one takes the name that is still free for it.
  P.S.ctl.failSet = null;
  await useNames(P); await settle();
  assert.deepStrictEqual(names(P).slice(0, 3), ['ED_Ruth_1_Sample_v1_DS', 'ruth_2_sample_v1', 'ruth_2_sample_v1 (2)']);
  assert.strictEqual(P.ev('flash'), '1 guide now has its Descript name.');
  assert.strictEqual(button(P), '');
});

test('a guide a teammate removed is not brought back as a name and nothing else; and when no name can be saved, every guide keeps its own', async () => {
  const P = await bookWith(OLD_BOOK());
  P.S.store.delete('books/b1/scripts/g1');                           // removed by a teammate since this reader opened the book
  await useNames(P); await settle();
  assert.strictEqual(P.S.store.has('books/b1/scripts/g1'), false, 'update does not create what is not there');
  assert.strictEqual(names(P)[0], 'Ruth – Chapter 1');
  assert.ok(/^2 guides now have their Descript names\. 1 couldn’t be saved/.test(P.ev('flash')), P.ev('flash'));
  const Q = await bookWith(OLD_BOOK());
  Q.S.ctl.failSet = (p) => (/\/scripts\//.test(p) ? { code: 'unavailable' } : null);
  await useNames(Q); await settle();
  assert.deepStrictEqual(names(Q).slice(0, 3), ['Ruth – Chapter 1', 'Ruth – Chapter 2', 'Ruth – Chapter 2 (v1)']);
  assert.strictEqual(Q.ev('flash'), 'The Descript names couldn’t be saved, so all 3 guides keep the names they had. Try again in a moment.');
  // Access withdrawn: the rest would fail the same way, so they are not sent.
  const R = await bookWith(OLD_BOOK());
  R.S.ctl.failSet = (p) => (/\/scripts\//.test(p) ? { code: 'revoked' } : null);
  await useNames(R); await settle();
  assert.strictEqual(R.G.asked.filter((w) => /\/scripts\//.test(w.path)).length, 1);
  assert.deepStrictEqual(names(R).slice(0, 3), ['Ruth – Chapter 1', 'Ruth – Chapter 2', 'Ruth – Chapter 2 (v1)']);
});

test('it does not run while an edit pass or a Descript pull is running, and the book cannot be left while names are being saved', async () => {
  const P = await bookWith(OLD_BOOK());
  P.ev('editState = { total: 2, done: 0 }'); P.ev('paint')();
  assert.ok(/ disabled/.test(button(P)), 'the button is greyed out during an edit pass');
  P.ev('askDescriptNames')();
  assert.strictEqual(P.ev('confirmState'), null);
  assert.ok(/edit pass is still running/.test(P.ev('flash')));
  P.ev('editState = null'); P.ev('state').sections[4].status = 'editing';       // one guide being redone
  P.ev('askDescriptNames')();
  assert.strictEqual(P.ev('confirmState'), null);
  P.ev('state').sections[4].status = 'edited';
  P.ev('pull = { step: "pulling", total: 1, done: 0, stop: false, current: "" }'); P.ev('paint')();
  assert.ok(/ disabled/.test(button(P)), 'and during a pull');
  P.ev('askDescriptNames')();
  assert.strictEqual(P.ev('confirmState'), null);
  assert.ok(/Still pulling from Descript/.test(P.ev('flash')));
  // Asked for while idle, but an edit pass began before the reader confirmed: still nothing.
  P.ev('pull = null'); P.ev('askDescriptNames')();
  const confirm = P.ev('confirmState').onConfirm;
  P.ev('editState = { total: 2, done: 0 }');
  await confirm(); await settle();
  assert.strictEqual(P.G.asked.length, 0);
  assert.deepStrictEqual(names(P).slice(0, 3), ['Ruth – Chapter 1', 'Ruth – Chapter 2', 'Ruth – Chapter 2 (v1)']);
  // While the names are on their way the book stays open.
  P.ev('editState = null'); P.G.hold = true;
  const run = useNames(P); await settle();
  P.ev('leaveBook')(); await settle();
  assert.strictEqual(P.ev('view'), 'book');
  assert.ok(/names are still being saved/.test(P.ev('flash')));
  await P.G.landAll(); await run; await settle();
  assert.strictEqual(P.ev('flash'), '3 guides now have their Descript names.');
});

(async () => {
  let failed = 0;
  const warn = console.warn; console.warn = () => {};           // the page logs each failure it reports; keep the test output clean
  for (const [name, fn] of tests) {
    try { await fn(); console.log('  ok  ' + name); }
    catch (err) { failed += 1; console.log('FAIL  ' + name + '\n      ' + String(err && err.stack || err).split('\n').slice(0, 7).join('\n      ')); }
  }
  console.warn = warn;
  console.log('\n' + (tests.length - failed) + ' checks passed' + (failed ? ', ' + failed + ' FAILED' : ''));
  process.exit(failed ? 1 : 0);
})();
