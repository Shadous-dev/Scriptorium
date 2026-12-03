#!/usr/bin/env node
/*
 * library-shelves.test.js — checks the front page's folders: a book goes
 * under Old Testament, New Testament or Other by its title alone, and inside
 * a Testament the books are in the Bible's own order.
 *
 *   node test/library-shelves.test.js
 *
 * No dependencies. The whole page is loaded against a stand-in store.
 */
const assert = require('assert');
const { makeStore, makePage, settle } = require('./whole-page');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const now = 1796300000000;
const book = (title, at, more) => Object.assign({ bookTitle: title, wordsToSearchFor: '', order: [], nextId: 2, lastEditAt: 0, createdAt: at, touchedAt: at, lastDoc: null, scriptCount: 3, editedCount: 2, finalCount: 1 }, more || {});
async function libraryOf(titles) {
  const S = makeStore();
  titles.forEach((t, n) => S.store.set('books/b' + n, book(t, now + n)));
  const P = makePage(S);
  P.ev('initStore')(); await settle();
  return P;
}
// The titles as the team has typed them.
const TITLES = ['Job', 'Advent w/ Luke', 'Matthew', 'Mark', 'John', 'Acts', 'Romans', '1-Corinthians', '2-Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians', '1-thessalonians', '2-thessalonians',
  '1-timothy', '2-timothy', 'titus', 'Philemon', 'Hebrews', 'James', '1-peter', '2-peter', '1-john', '2-john', '3-john', 'jude', 'revelation', ''];

test('a book is put in its folder by its title, however it was typed', () => {
  const P = makePage(), shelf = (t) => P.ev('bookShelf')(t).shelf;
  assert.deepStrictEqual(['Job', 'Genesis', 'psalms', 'Song of Solomon', '1 Samuel', '2_kings', 'MALACHI'].map(shelf), ['ot', 'ot', 'ot', 'ot', 'ot', 'ot', 'ot']);
  assert.deepStrictEqual(['Matthew', '1-Corinthians', '2-thessalonians', 'titus', 'jude', 'revelation', '3-john', 'John', 'Luke (second pass)'].map(shelf), ['nt', 'nt', 'nt', 'nt', 'nt', 'nt', 'nt', 'nt', 'nt']);
  assert.deepStrictEqual(['Advent w/ Luke', '', 'Untitled', 'Christmas plan', 'Acts of Kindness', null].map(shelf), ['other', 'other', 'other', 'other', 'other', 'other'], 'a plan that only mentions a book is not that book');
  assert.ok(P.ev('bookShelf')('Malachi').at === 38 && P.ev('bookShelf')('Matthew').at === 39, 'the line between the Testaments is where the Bible has it');
});

test('the front page shows the folders, each with its books in the Bible\'s order and a count of what it holds', async () => {
  const P = await libraryOf(TITLES), html = P.root.innerHTML;
  const shelves = P.ev('shelvedBooks')();
  assert.deepStrictEqual(shelves.ot.map((r) => r.book.title), ['Job']);
  assert.deepStrictEqual(shelves.nt.map((r) => r.book.title), ['Matthew', 'Mark', 'John', 'Acts', 'Romans', '1-Corinthians', '2-Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians', '1-thessalonians', '2-thessalonians',
    '1-timothy', '2-timothy', 'titus', 'Philemon', 'Hebrews', 'James', '1-peter', '2-peter', '1-john', '2-john', '3-john', 'jude', 'revelation'], 'not the order they were made in');
  assert.deepStrictEqual(shelves.other.map((r) => r.book.title).sort(), ['', 'Advent w/ Luke']);
  assert.ok(/<span class="shelf-name">Old Testament<\/span><span class="shelf-meta">1 book · 3 guides · 1 final<\/span>/.test(html));
  assert.ok(/<span class="shelf-name">New Testament<\/span><span class="shelf-meta">26 books · 78 guides · 26 final<\/span>/.test(html));
  assert.ok(/<span class="shelf-name">Other books and plans<\/span><span class="shelf-meta">2 books/.test(html));
  assert.strictEqual((html.match(/data-action="open-book"/g) || []).length, 29, 'every book is still there to open');
  assert.ok(html.indexOf('Old Testament') < html.indexOf('New Testament') && html.indexOf('New Testament') < html.indexOf('Other books and plans'));
});

test('a Testament with no books says so; Other is shown only when it holds something', async () => {
  const P = await libraryOf(['Mark', 'titus']), html = P.root.innerHTML;
  assert.ok(/No Old Testament books yet\./.test(html) && /<span class="shelf-meta">0 books<\/span>/.test(html));
  assert.ok(!/Other books and plans/.test(html));
  const none = await libraryOf([]);
  assert.ok(/No books yet\. Start one with/.test(none.root.innerHTML) && !/class="shelf"/.test(none.root.innerHTML));
});

test('the folder holding the book worked on last starts open; after that the reader\'s own choice is kept', async () => {
  const P = await libraryOf(['Job', 'Mark', 'Advent w/ Luke']);                    // the plan was worked on last
  const open = (key) => new RegExp('data-fold="shelf-' + key + '" open>').test(P.root.innerHTML);
  assert.deepStrictEqual([open('ot'), open('nt'), open('other')], [false, false, true]);
  P.ev('setShelfOpen')('nt', true); P.ev('paint')();
  assert.deepStrictEqual([open('ot'), open('nt'), open('other')], [false, true, true], 'opening one does not close another');
  P.ev('setShelfOpen')('other', false); P.ev('paint')();
  assert.deepStrictEqual([open('ot'), open('nt'), open('other')], [false, true, false]);
  // One folder with anything in it is simply open.
  const Q = await libraryOf(['Mark']);
  assert.ok(/data-fold="shelf-nt" open>/.test(Q.root.innerHTML));
});

test('SECURITY: a book\'s title is shown as text in its folder, and a stored choice of folders that is not one is ignored', async () => {
  const P = await libraryOf(['<img src=x onerror=alert(1)>', 'Mark']);
  assert.ok(!/<img\b/i.test(P.root.innerHTML) && /&lt;img src=x/.test(P.root.innerHTML));
  P.ev('shelfOpen = "open everything<script>"'); P.ev('paint')();
  assert.ok(!/<script\b/i.test(P.root.innerHTML) && /class="shelf"/.test(P.root.innerHTML));
  P.ev('shelfOpen = { nt: "yes", ot: 1 }'); P.ev('paint')();
  assert.ok(/class="shelf"/.test(P.root.innerHTML));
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
