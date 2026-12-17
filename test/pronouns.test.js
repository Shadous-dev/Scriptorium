#!/usr/bin/env node
/*
 * pronouns.test.js — checks SOURCE-OF-TRUTH 6 and 4.2: in the speaker's own
 * words a pronoun that stands for God, Jesus or the Holy Spirit is written
 * with a capital, and a quotation is left exactly as it is written.
 *
 * Who "he" is depends on meaning, so the edit pass says where: its edit rows
 * carry the capital. The page takes the capital out of the edit and makes it
 * itself, last, and these are the page's own guarantees: nothing changes
 * inside a quoted verse or any other double quotation marks, making the
 * capital changes the first letter of a pronoun and nothing else, and the
 * page never takes a capital off or adds one nobody asked for.
 *
 *   node test/pronouns.test.js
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
const pronounsIn = P.ev('pronounsIn'), withoutPronounCapitals = P.ev('withoutPronounCapitals'), capitalizePronouns = P.ev('capitalizePronouns');
const parseAnswer = P.ev('parseAnswer'), answerReach = P.ev('answerReach'), editSummary = P.ev('editSummary');

// The edit row that asks for a capital: the words as they stand, then the same words with the capital on.
const PRONOUN_RE = /(?<![A-Za-z])(himself|him|his|he|yourself|yours|your|you)(?![A-Za-z])/gi;
const G = (want) => 'E | ' + want.replace(PRONOUN_RE, (w) => w.toLowerCase()) + ' | ' + want;

// One guide through the edit pass, with the answer the editor would give.
async function edit(raw, rows, written) {
  const Q = makePage(makeStore());
  const s = Object.assign(Q.ev('newSection')(), { name: 'Matthew – Chapter 15', raw });
  let prompt = '';
  const sample = (text) => { prompt = text; return Promise.resolve({ text: rows.concat('END').join('\n'), truncated: false, modelTierApplied: 'default' }); };
  const result = await Q.ev('runEditOnSection')(s, sample, null, null, written || null);
  return { s, Q, prompt, result, rows: (s.edits || []).filter((e) => e.kind === 'pronoun') };
}

// Built from a real guide (Matthew 15, Jones): the teacher's own words around a verse of the NIV.
const TEACHING = 'Jesus wants to help her, but it\'s not his mission. He\'s not come to save the Gentiles, at least not yet. Peter was there too, and he did not understand him.';
const VERSE = 'Verse 25: "The woman came and knelt before him. He replied, \'It is not right to take the children\'s bread and toss it to the dogs.\'"';
const AFTER = 'It\'s important to note that Jesus appreciates the pushback he gets here. He challenges her, almost like he wants to be challenged back. Lord, thank you for your word.';
const GUIDE = [TEACHING, VERSE, AFTER].join('\n\n');
const V_ROW = 'V | Verse 25 | The woman came and knelt | and toss it to the dogs.\' | Matthew 15:25-26';

test('in the speaker\'s own words a pronoun for God gets its capital, and nobody else\'s does', async () => {
  const { s, rows } = await edit(GUIDE, [
    G('but it\'s not His mission'),
    G('and he did not understand Him'),
    V_ROW,
    G('appreciates the pushback He gets here'),
    G('almost like He wants to be challenged'),
    G('Lord, thank You for Your word')]);
  assert.strictEqual(s.status, 'edited');
  const [teaching, verse, after] = s.corrected.split('\n\n');
  assert.strictEqual(teaching, 'Jesus wants to help her, but it\'s not His mission. He\'s not come to save the Gentiles, at least not yet. Peter was there too, and he did not understand Him.');
  assert.strictEqual(verse, VERSE, 'the verse is as the NIV prints it');
  assert.strictEqual(after, 'It\'s important to note that Jesus appreciates the pushback He gets here. He challenges her, almost like He wants to be challenged back. Lord, thank You for Your word.');
  assert.strictEqual(s.corrected.toLowerCase(), GUIDE.toLowerCase(), 'nothing but capitals changed');
  assert.strictEqual(rows.length, 5, 'each place is a row of its own');
  assert.deepStrictEqual(rows[1], { find: 'and he did not understand him', replace: 'and he did not understand Him', kind: 'pronoun', note: 'pronoun for God' });
  assert.ok(/6 pronouns for God capitalized/.test(s.summary), s.summary);
  assert.ok(!/inside a quotation/.test(s.summary) && !(s.unapplied || []).length);
});

test('nothing inside a quoted verse changes, whichever kind of row asks for it', async () => {
  const { s, rows } = await edit(GUIDE, [
    V_ROW,
    G('The woman came and knelt before Him'),
    'F | knelt before him. | knelt before Him.',
    'E | He replied, \'It is not right | He replied: \'It is not right',
    G('the pushback He gets here')]);
  const [, verse, after] = s.corrected.split('\n\n');
  assert.ok(/knelt before him\. He replied: 'It is not right/.test(verse), 'the NIV\'s small letter stays: ' + verse);
  assert.ok(/the pushback He gets here/.test(after), 'and the capital outside the verse is still made');
  assert.strictEqual(rows.length, 1);
  assert.ok(/2 pronouns inside a quotation were left as written there/.test(s.summary), s.summary);
});

test('a capital Descript wrote inside a verse is not taken off either: the page never lowers one', async () => {
  const raw = 'In verse 3, we\'re told, "Then He told them many things in parables." A parable is a word picture, and he uses them often.';
  const { s } = await edit(raw, ['V | verse 3 | Then He told them many | many things in parables | Matthew 13:3', G('and He uses them often')]);
  assert.strictEqual(s.corrected, 'In verse 3, we\'re told, "Then He told them many things in parables." A parable is a word picture, and He uses them often.');
});

test('other quotation marks are left too: it may be Scripture the page has not placed', async () => {
  const raw = 'He later told them, "You will do greater things than even he has done," and they took his message out.\n\n' +
    'And then he says this, "I am with you always, and he who believes will see it. That is how he ends.\n\n' +
    'So we trust him.';
  const { s, rows } = await edit(raw, [
    G('greater things than even He has done'),
    G('and they took His message out'),
    G('And then He says this'),
    G('That is how He ends'),
    G('So we trust Him')]);
  const [one, two, three] = s.corrected.split('\n\n');
  assert.strictEqual(one, 'He later told them, "You will do greater things than even he has done," and they took His message out.');
  assert.strictEqual(two, 'And then He says this, "I am with you always, and he who believes will see it. That is how he ends.', 'a quotation mark with no partner covers the rest of its paragraph');
  assert.strictEqual(three, 'So we trust Him.', 'and no further');
  assert.strictEqual(rows.length, 3);
  assert.ok(/2 pronouns inside a quotation were left/.test(s.summary), s.summary);
});

test('a capital the edit pass puts inside an ordinary edit is made by the page, under the same rules', async () => {
  const raw = 'So when he saw the crowd he had compassion on them. And his disciples came to him, they did not understand. ' + VERSE.replace('Verse 25: ', 'It says, ');
  const { s, rows } = await edit(raw, [
    'E | So when he saw the crowd he had compassion | So, when He saw the crowd, He had compassion',
    'E | came to him, they did not understand. | came to Him. They did not understand.',
    V_ROW.replace('Verse 25', ''),
    'E | knelt before him. He replied, | knelt before Him; He replied,']);
  assert.ok(/^So, when He saw the crowd, He had compassion on them\. And his disciples came to Him\. They did not understand\./.test(s.corrected), s.corrected);
  assert.ok(/knelt before him; He replied,/.test(s.corrected), 'in the verse the capital is not made: ' + s.corrected);
  assert.strictEqual(rows.length, 2);
  assert.deepStrictEqual(rows.map((r) => r.replace), ['So, when He saw the crowd, He had compassion', 'came to Him. They did not understand.']);
  const grammar = s.edits.filter((e) => e.kind === 'grammar');
  assert.ok(grammar.some((e) => e.replace === 'So, when he saw the crowd, he had compassion'), 'the edit itself is listed for what it changed, the commas');
  assert.ok(!s.edits.some((e) => e.note === 'sentence start' && /They did/.test(e.replace)), 'a sentence the edit pass started keeps its capital, with no second row for it');
  assert.ok(/3 pronouns for God capitalized/.test(s.summary) && /1 pronoun inside a quotation was left/.test(s.summary), s.summary);
});

test('an edit the page holds back for changing the wording still gives its capital, and only that', async () => {
  const raw = 'Jesus wants to help her, but it is not his mission at this time.';
  const { s, rows } = await edit(raw, ['E | but it is not his mission at this time. | but that was not His mission yet.']);
  assert.strictEqual(s.corrected, 'Jesus wants to help her, but it is not His mission at this time.');
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(s.suggested.length, 1, 'the change of wording is a suggestion, as before');
  assert.strictEqual(s.suggested[0].replace, 'but that was not his mission yet.');
});

test('making the capital changes the first letter of a pronoun and nothing else; the rest of an edit is an edit like any other', async () => {
  const raw = 'Jesus loves the church, and he gave himself up for her. Then the kingdom is his, and he reigns.';
  const { s, rows } = await edit(raw, [
    G('and He gave Himself up for the Church'),                                  // not the transcript\'s words: placed nowhere
    'E | Then the kingdom is his, and he reigns. | Then the Kingdom is His and He rules.',   // a word changed: held by 4.1, the capitals still made
    G('<b>He</b> __proto__ constructor')]);
  assert.strictEqual(s.corrected, 'Jesus loves the church, and he gave himself up for her. Then the kingdom is His, and He reigns.');
  assert.strictEqual(rows.length, 1);
  assert.deepStrictEqual(rows[0], { find: 'Then the kingdom is his, and he reigns.', replace: 'Then the kingdom is His, and He reigns.', kind: 'pronoun', note: 'pronoun for God' });
  assert.strictEqual(s.suggested.length, 1, 'the change of wording is a suggestion');
  assert.deepStrictEqual(s.unapplied.map((u) => u.replace), ['and He gave Himself up for the Church', '<b>He</b> __proto__ constructor'], 'what could not be found is listed once, as the edit pass wrote it');
  // Straight to the step itself: other capitals, other words, and other marks in what it is handed change nothing.
  const into = [];
  const done = capitalizePronouns(raw, [{ want: 'AND HE GAVE HIMSELF UP — for HER!', alt: '' }, { want: 'the Kingdom is His', alt: '' }], [], into);
  assert.strictEqual(done.text, 'Jesus loves the church, and He gave Himself up for her. Then the kingdom is His, and he reigns.');
  assert.strictEqual(done.made, 3);
});

test('the page adds no capital by itself, and the same place asked for twice is one capital and one row', async () => {
  const none = await edit(GUIDE, [V_ROW]);
  assert.strictEqual(none.s.corrected, GUIDE, 'with no edit asking, every pronoun is as it was');
  assert.ok(!/pronoun/.test(none.s.summary));
  const twice = await edit('And so he healed them all, because he loved them.', [
    G('And so He healed them all'),
    'E | And so he healed them all, because he loved them. | And so He healed them all, because He loved them.']);
  assert.strictEqual(twice.s.corrected, 'And so He healed them all, because He loved them.');
  assert.strictEqual(twice.rows.length, 1, JSON.stringify(twice.rows));
  assert.ok(/2 pronouns for God capitalized/.test(twice.s.summary), twice.s.summary);
});

test('which words count: he, him, his, himself, you, your, yours, yourself, and never part of another word', () => {
  const words = (t) => pronounsIn(t).map((p) => p.word);
  assert.deepStrictEqual(words('The shepherd knows this: he\'s here, and history is his. She saw him; they met Himself.'), ['he', 'his', 'him', 'Himself']);
  assert.deepStrictEqual(words('Thank you for your word, it is yours. Do it yourself, young man. You\'re kind.'), ['you', 'your', 'yours', 'yourself', 'You']);
  assert.deepStrictEqual(words('“he said—his own words (him)”'), ['he', 'his', 'him']);
  assert.deepStrictEqual(pronounsIn('to him').map((p) => p.at), [3]);
  // An edit: the same pronouns in the same order, a small letter made a capital. Anything else is not this rule's business.
  assert.strictEqual(withoutPronounCapitals('came to him and', 'came to Him, and'), 'came to him, and');
  assert.strictEqual(withoutPronounCapitals('came to Him and', 'came to Him, and'), null, 'already a capital');
  assert.strictEqual(withoutPronounCapitals('why he speak to them', 'why I speak to them'), null, 'a different word is a wording question (4.1)');
  assert.strictEqual(withoutPronounCapitals('wrong, he is the one', 'wrong. He is the one'), null, 'the capital that starts a sentence is a sentence\'s');
  assert.strictEqual(withoutPronounCapitals('WHO IS HE to say', 'Who is HE to say'), null);
  assert.strictEqual(withoutPronounCapitals('he told him', 'He told him'), 'he told him');
});

test('an answer that stopped part way keeps the capitals it got to, and the summary counts them', async () => {
  // 4.13: rows say how far an unfinished answer got. An edit that only adds a capital is a row like any other.
  const text = 'First paragraph, and he said it plainly to them all.\n\nSecond paragraph, where the people came to him and asked.\n\nThird paragraph, where he answered them and then went away.';
  const rows = parseAnswer([G('and He said it plainly'), G('came to Him and asked'), G('where He answered them'), 'E | and then went'].join('\n')).rows;
  assert.strictEqual(rows.length, 3, 'the row cut off in the middle is not a row');
  const reach = answerReach(rows, text);
  assert.strictEqual(text.slice(reach.stop, reach.stop + 16), 'Second paragraph', 'the answer is taken to have stopped in the earlier of its last two paragraphs');
  assert.strictEqual(reach.keep, 1);
  // A row of the kind first tried for this ("G | words") is not a row the page knows: it changes nothing and is listed.
  const old = await edit('So he said to them, come and see.', ['E | come and see. | come, and see.', 'G | So He said to them']);
  assert.strictEqual(old.s.corrected, 'So he said to them, come, and see.');
  assert.strictEqual(old.s.unread.length, 1);
  assert.strictEqual(editSummary({ pronouns: 1 }), '1 pronoun for God capitalized.');
  assert.strictEqual(editSummary({ grammar: 2, pronouns: 14 }), '2 punctuation and grammar fixes, 14 pronouns for God capitalized.');
});

test('the edit pass is told the rule, and told once more only what a written script adds (4.6)', async () => {
  const plain = (await edit(GUIDE, [V_ROW])).prompt;
  assert.ok(/PRONOUNS for God, Jesus or the Holy Spirit take a capital in the speaker’s own words \(He, Him, His, Himself; You, Your when speaking to God\): give an E row for every one written small\. Never for anyone else, when unsure who is meant, or inside a quoted verse or other quotation\./.test(plain));
  assert.ok(!/God\), whatever the written script has/.test(plain));
  assert.ok(!/\nG \|/.test(plain), 'no row of its own: every character of the instructions is paid for on every guide');
  // A written script with small letters does not keep the capital out, and is not itself changed.
  const written = { id: 'w1', title: 'Matthew 15 - Jones', text: GUIDE };
  const withScript = await edit(GUIDE, [V_ROW, G('but it\'s not His mission'), G('the pushback He gets here')], written);
  assert.ok(/when speaking to God\), whatever the written script has: give an E row/.test(withScript.prompt));
  assert.ok(/it's not His mission/.test(withScript.s.corrected) && /the pushback He gets here/.test(withScript.s.corrected));
  assert.strictEqual(written.text, GUIDE);
  assert.strictEqual(withScript.s.suggested.length, 0, 'the written script\'s punctuation rule (4.9) has nothing to say about a capital');
});

test('numbers, verses and captions are as they were: the capital is made before numbers are written, and a verse is still found', async () => {
  const raw = 'Jesus fed four thousand people, and then he sent them away. Verse 39 says, "After Jesus had sent the crowd away, he got into the boat." So he keeps moving.';
  const { s, Q } = await edit(raw, [
    G('and then He sent them away'),
    'V | Verse 39 | After Jesus had sent the | he got into the boat | Matthew 15:39',
    G('So He keeps moving')]);
  assert.strictEqual(s.corrected, 'Jesus fed 4,000 people, and then He sent them away. Verse 39 says, "After Jesus had sent the crowd away, he got into the boat." So He keeps moving.');
  const verse = Q.ev('layoutBlocks')(s).filter((b) => b.type === 'verse');
  assert.strictEqual(verse.length, 1);
  assert.strictEqual(verse[0].text, '"After Jesus had sent the crowd away, he got into the boat."');
});

test('the card lists each capital by itself, so one on the wrong "he" can be seen', async () => {
  const { s, Q } = await edit(GUIDE, [V_ROW, G('but it\'s not His mission'), G('the pushback He gets here')]);
  const html = Q.ev('renderSection')(s, 0);
  assert.ok(/<summary>2 places where a pronoun for God was capitalized<\/summary>/.test(html), 'its own list, not folded in with the grammar');
  assert.ok(/but it&#39;s not his mission<\/td><td class="mono now">but it&#39;s not His mission/.test(html) || /but it's not his mission<\/td><td class="mono now">but it's not His mission/.test(html), html.slice(html.indexOf('pronoun for God') - 400, html.indexOf('pronoun for God') + 400));
  assert.ok(/If one of these is not God, Jesus or the Holy Spirit, change it back with Edit by hand\./.test(html));
  const fold = html.slice(html.indexOf('where a pronoun for God was capitalized'));
  assert.strictEqual((fold.slice(0, fold.indexOf('</details>')).match(/<tr><td/g) || []).length, 2, 'two rows in that list');
});

test('SECURITY: a row is shown as text, cannot reach outside the transcript, and many rows on a long guide are quick', async () => {
  const hostile = await edit('So he said to them, come and see.', [G('<img src=x onerror=alert(1)> He said'), G('So He said to them')]);
  const html = hostile.Q.ev('renderSection')(hostile.s, 0);
  assert.ok(!/<img\b/i.test(html) && /&lt;img src=x/.test(html), 'markup in a row is text on the card');
  assert.strictEqual(hostile.s.corrected, 'So He said to them, come and see.');
  // 55,000 characters is the longest transcript the page sends. Every sentence names a pronoun; every one is asked for.
  let big = '', places = [];
  for (let i = 0; i < 700; i++) { big += 'And in place ' + i + ' the teacher said that he came to them and that they followed him gladly. '; places.push({ want: 'place ' + i + ' the teacher said that He came', alt: '' }); }
  const t0 = Date.now(), into = [];
  const done = capitalizePronouns(big.trim(), places, [], into);
  const ms = Date.now() - t0;
  assert.strictEqual(done.made, 700);
  assert.strictEqual(into.length, 61, 'the table shows the first 60 and says how many more');
  assert.strictEqual(into[60].find, '(640 more)');
  assert.ok(ms < 5000, 'took ' + ms + ' ms');
  assert.strictEqual(done.text.toLowerCase(), big.trim().toLowerCase());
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
