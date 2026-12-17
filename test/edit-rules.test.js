#!/usr/bin/env node
/*
 * edit-rules.test.js — checks the rules the page enforces on the edit pass
 * (SOURCE-OF-TRUTH 4.1, 4.2, 4.4 and 6): the wording guard, references in
 * digits, notes for the teacher, hand corrections, how a quoted verse is laid
 * out, and when a transcript counts as Final.
 *
 *   node test/edit-rules.test.js
 *
 * No dependencies and no call to Claude: where a test needs the edit pass's
 * answer, it supplies one. The page's modules are written for the browser
 * (build.js pastes them into one shared scope), so this loads their text the
 * same way and adds the two things they expect from the page around them.
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const load = (file) => fs.readFileSync(path.join(__dirname, '..', 'src', 'app', file), 'utf8');
const source = ['02-helpers.js', '03-text.js', '09-prompts.js', '10-edit-pipeline.js', '13-captions.js', '16-references.js', '18-glossary.js'].map(load).join('\n');
const P = new Function(`
  var state = { bookTitle: 'John', wordsToSearchFor: 'Elihu, Zophar', sections: [] }, bookId = 'b1', root = null;
  ${source}
  return { state, parseAnswer, answerReach, editSummary, editFailSentence, numberFromWords, fixReferences, fixNames, fixCapitals, mechanics, soundsAlike, wordingProblem, guardEdits, runEditOnSection, buildEditsPrompt, promptHeader, handEditRows, safeLink,
           layoutBlocks, blocksToPlain, blocksToHtml, normalizeVerseQuotes, isFinal, isStale };
`)();

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const script = (raw) => ({ id: 's1', name: 'John – Chapter 19', raw, corrected: '', edits: [], status: 'draft' });
// A stand-in for the edit pass, answering as told. An answer given as an object is sent as JSON, the shape the editor
// used before rows: the page still reads that (parseAnswer), and these older checks keep proving it.
const reply = (answer) => Promise.resolve({ text: typeof answer === 'string' ? answer : JSON.stringify(answer), truncated: false, modelTierApplied: 'quick' });
const editor = (answer) => () => reply(answer);

/* ---- 4.1 and 4.2: the wording guard ---- */

test('what may sound the same, and what may not', () => {
  [['Eli who', 'Elihu'], ['so far', 'Zophar'], ['the land of us', 'the land of Uz'], ['the sabians', 'the Sabeans'], ['bill dad', 'Bildad'], ['a liphaz', 'Eliphaz'], ['levy athan', 'Leviathan'], ['there', 'their'], ['sun', 'Son'], ['profit', 'prophet'], ["you're", 'your']]
    .forEach(([heard, meant]) => assert.ok(P.soundsAlike(heard, meant), heard + ' / ' + meant + ' should count as a mishearing'));
  [['wine vinegar', 'sour wine'], ['Moses', 'Jesus'], ['love', 'charity'], ['happy', 'blessed'], ['servant', 'slave'], ['wine', ''], ['', 'wine'],
   // found in review: little words, and words that differ only by a vowel, are different words
   ['we', 'you'], ['I', 'you'], ['who', 'you'], ['why', 'how'], ['a', 'I'], ['Son', 'sin'], ['good', 'God'], ['man', 'men'], ['lives', 'loves'], ['is', 'his'], ['word', 'ward']]
    .forEach(([said, other]) => assert.ok(!P.soundsAlike(said, other), said + ' / ' + other + ' must not count as a mishearing'));
});

test('a name listed under Words to Search For is matched more loosely — and only that name', () => {
  assert.ok(!P.soundsAlike('never can nezzar', 'Nebuchadnezzar'), 'unlisted, this is too far apart to apply');
  assert.ok(P.soundsAlike('never can nezzar', 'Nebuchadnezzar', ['nebuchadnezzar']));
  assert.ok(!P.soundsAlike('wine vinegar', 'sour wine', ['nebuchadnezzar']), 'listing one name loosens nothing else');
  assert.ok(!P.soundsAlike('the people', 'Nebuchadnezzar', ['nebuchadnezzar']), 'a listed name still has to resemble what was heard');
  P.state.wordsToSearchFor = 'Elihu, Nebuchadnezzar';
  assert.strictEqual(P.guardEdits([{ find: 'never can nezzar', replace: 'Nebuchadnezzar', kind: 'misheard' }], '').ok.length, 1);
  P.state.wordsToSearchFor = 'Elihu, Zophar';
  assert.strictEqual(P.guardEdits([{ find: 'never can nezzar', replace: 'Nebuchadnezzar', kind: 'misheard' }], '').held.length, 1);
});

test('the "wine vinegar" case: a verse fix that swaps in another translation\'s words is held back', () => {
  const short = { find: 'wine vinegar', replace: 'sour wine', kind: 'verse-fix', note: 'matches the verse' };
  assert.ok(P.wordingProblem(short));
  // …and it cannot hide inside a longer edit that also fixes punctuation.
  const long = { find: 'A jar of wine vinegar was there so they soaked a sponge', replace: 'A jar of sour wine was there, so they soaked a sponge', kind: 'verse-fix', note: '' };
  assert.ok(P.wordingProblem(long));
  const { ok, held } = P.guardEdits([short, long]);
  assert.strictEqual(ok.length, 0);
  assert.strictEqual(held.length, 2);
  assert.ok(/matches the verse/.test(held[0].note), 'the editor\'s own reason is kept beside ours');
});

test('punctuation, capitals, hyphens and spacing are always allowed', () => {
  [['Welcome back my friends', 'Welcome back, my friends.'], ['so called answer', 'so-called answer'], ['or was it a big bang.', 'Or was it a Big Bang?'],
   ['he said dont', 'he said, "Don\'t"'], ['and so we go and so we wait', 'And so we go — and so we wait'], ['can not', 'cannot']]
    .forEach(([find, replace]) => assert.strictEqual(P.wordingProblem({ find, replace }), '', find + ' → ' + replace));
});

test('any other change to the words is held back, whatever the editor called it', () => {
  [['gonna go', 'going to go'], ['He was very very tired', 'He was very tired'], ['we see that', 'we can see that'], ['the church', 'the Church of God'], ['kids', 'children']]
    .forEach(([find, replace]) => assert.ok(P.wordingProblem({ find, replace }), find + ' → ' + replace + ' changes the wording'));
  assert.ok(/adds words/.test(P.wordingProblem({ find: 'we see that', replace: 'we can see that' })));
  assert.ok(/removes words/.test(P.wordingProblem({ find: 'He was very very tired', replace: 'He was very tired' })));
  // found in review: labelled a mishearing or not, these change what was said
  [['we', 'you'], ['the Son of God', 'the sin of God'], ['a good man', 'a God man'], ['that is right', 'that his right']]
    .forEach(([find, replace]) => assert.ok(P.wordingProblem({ find, replace, kind: 'misheard' }), find + ' → ' + replace));
});

test('a section label in capitals may be removed; spoken words in capitals may not', () => {
  const text = 'Welcome back.\n\nBEARINGS\n\nSo here we are. NO SOAPBOX. Then, 1964.\n\nNO SOAPBOX.\n\nJob 2:4';
  assert.strictEqual(P.wordingProblem({ find: 'BEARINGS', replace: '' }, text), '');
  assert.ok(P.wordingProblem({ find: 'Bearings', replace: '' }, text));
  assert.ok(P.wordingProblem({ find: 'and that is the point', replace: '' }, text));
  // found in review: capitals alone do not make a label
  assert.ok(P.wordingProblem({ find: 'NO SOAPBOX.', replace: '' }, text), 'a sentence spoken in capitals is speech, even alone on a line');
  assert.ok(P.wordingProblem({ find: '2:4', replace: '' }, text), 'a reference is not a label');
  assert.ok(P.wordingProblem({ find: 'BEARINGS', replace: '' }, 'Take your BEARINGS from this.'), 'a capital word inside a sentence is not a label');
});

test('a sound-alike swap the editor did not label is still shown as a misheard word', () => {
  const e = { find: 'over their', replace: 'over there' };
  assert.strictEqual(P.wordingProblem(e), '');
  assert.strictEqual(e.kind, 'misheard');
  assert.ok(e.note);
});

test('a reference may change notation, never words', () => {
  [['Isaiah thirty-five verse one', 'Isaiah 35 verse 1'], ['chapter twelve', 'chapter 12'], ['verses two through four', 'verses 2 through 4'], ['Psalm one hundred nineteen', 'Psalm 119']]
    .forEach(([find, replace]) => assert.strictEqual(P.wordingProblem({ find, replace }), '', find + ' → ' + replace));
  assert.ok(P.wordingProblem({ find: 'Isaiah 35 verse one', replace: 'Isaiah 35:1' }), 'dropping the spoken word "verse" changes what was said');
  assert.ok(P.wordingProblem({ find: 'verse one', replace: 'verse 2' }), 'a different number is a different word');
});

/* ---- 6: references in digits ---- */

test('number words are read exactly, and only when they are one number', () => {
  const cases = { one: 1, nineteen: 19, twenty: 20, 'thirty-five': 35, 'thirty five': 35, 'one hundred': 100, 'one hundred nineteen': 119, 'one hundred and fifty': 150, 'nine hundred ninety-nine': 999 };
  Object.keys(cases).forEach((w) => assert.strictEqual(P.numberFromWords(w), cases[w], w));
  ['thirty-five one', 'one nineteen', 'hundred', 'one hundred and', 'and', 'twenty twenty'].forEach((w) => assert.strictEqual(P.numberFromWords(w), null, w));
});

test('a number spelled out beside a reference colon becomes digits — Jared\'s "Isaiah thirty-five:1"', () => {
  const rows = [];
  assert.strictEqual(P.fixReferences('Turn to Isaiah thirty-five:1 and read.', rows), 'Turn to Isaiah 35:1 and read.');
  assert.deepStrictEqual(rows.map((r) => [r.find, r.replace, r.kind]), [['thirty-five', '35', 'reference']]);
  assert.strictEqual(P.fixReferences('Psalm one hundred nineteen:105', []), 'Psalm 119:105');
  assert.strictEqual(P.fixReferences('John 3:sixteen', []), 'John 3:16');
  assert.strictEqual(P.fixReferences('John three:sixteen', []), 'John 3:16');
});

test('number words that are not beside a reference colon are left to judgment, not guessed at', () => {
  ['Peter three times denied him.', 'In this verse one thing stands out.', 'his job one day', 'Isaiah thirty-five one', 'There were twelve disciples.', 'someone said it',
   'Look at verse 3: one thing stands out. John 3:16: two ideas.', 'I will say this one: 3 things matter.']   // found in review: a colon followed by a space starts a sentence
   
    .forEach((text) => assert.strictEqual(P.fixReferences(text, []), text, text));
});

/* ---- the whole edit, with a supplied answer ---- */

test('an edit pass that tries to change the speaker\'s words: the rest is applied, that part is not', async () => {
  const s = script('Welcome back my friends\n\nverse twenty-nine a jar of wine vinegar was there so Eli who answered');
  await P.runEditOnSection(s, editor({
    edits: [
      { find: 'Welcome back my friends', replace: 'Welcome back, my friends.' },
      { find: 'wine vinegar', replace: 'sour wine', kind: 'verse-fix', note: 'ESV wording' },
      { find: 'Eli who', replace: 'Elihu', kind: 'misheard', note: 'listed name' }
    ],
    verses: [], joins: [], nonsensical: [],
    misquotes: [{ said: 'money is the root of all evil', verse: 'For the love of money is a root of all kinds of evil', reference: '1 Timothy 6:10' }, { said: '' }, null],
    summary: 'Fixed punctuation.'
  }));
  assert.strictEqual(s.status, 'edited');
  assert.ok(/wine vinegar/.test(s.corrected) && !/sour wine/.test(s.corrected), 'the speaker still says "wine vinegar"');
  assert.ok(/Welcome back, my friends\./.test(s.corrected) && /Elihu answered/.test(s.corrected), 'the legitimate fixes went in');
  assert.deepStrictEqual(s.suggested.map((e) => [e.find, e.replace]), [['wine vinegar', 'sour wine']]);
  assert.ok(/would have altered the speaker’s words/.test(s.summary));
  assert.deepStrictEqual(s.misquotes, [{ said: 'money is the root of all evil', verse: 'For the love of money is a root of all kinds of evil', reference: '1 Timothy 6:10' }]);
  assert.ok(!s.edits.some((e) => e.replace === 'sour wine'), 'a held change is not listed among the changes made');
});

const WITH_SCRIPT_MAX = 7182;   // 6,204 before 1.12.0, the 664 characters the number rules added, and the 314 the rule for pronouns for God added in 1.16.0
test('the instructions tell the editor the same rules the page enforces', () => {
  const prompt = P.buildEditsPrompt(script('x'), 'x');
  assert.ok(/must SOUND like what was transcribed/.test(prompt));
  assert.ok(/NIV, sometimes the ESV: never change a quotation to match a verse/.test(prompt));
  assert.ok(/report it in a Q row/.test(prompt) && /\nQ \| said \| verse \| reference — a quotation that matches neither the NIV nor the ESV/.test(prompt));
  assert.ok(/Bible references in digits/.test(prompt) && /keep the words "chapter" and "verse"/.test(prompt));
  // SOURCE-OF-TRUTH 6: bare pairs, numbered books, what the page does itself, what stays a word, and the row for a verse read in part.
  assert.ok(/"two three" before a verse of chapter 2: "2:3"\), whatever the written script has/.test(prompt));
  assert.ok(/"1st John" alone or before "chapter"; "1 John 2:3" with the chapter straight after\. Never "First John"/.test(prompt));
  assert.ok(/The page writes plain numbers in digits itself/.test(prompt) && /"one" alone, ordinals \("first"\) and numbers inside a quoted verse stay words/.test(prompt));
  assert.ok(prompt.indexOf('\nP | reference | first words | last words | canonical | doubt — the same, for a quotation that stops before its verse ends') !== -1);
  assert.ok(!/Other numbers stay as spoken/.test(prompt), 'the old rule is gone');
  // 4.6, section 5: the answer is asked for as rows, in the order of the transcript, ending with END — never as JSON, and with no summary.
  assert.ok(/as ROWS, not a rewrite: one row per line, every kind together in transcript order, top to bottom/.test(prompt));
  ['E | find | replace', 'M | find | replace | note', 'F | find | replace | note', 'V | reference | first words | last words | canonical | doubt', 'J | last words | first words', 'Q | said | verse | reference', 'N | sentence | issue']
    .forEach((row) => assert.ok(prompt.indexOf('\n' + row + ' — ') !== -1, 'the instructions describe the row ' + row));
  assert.ok(/\nEND — always the last line, by itself/.test(prompt));
  assert.ok(/copied CHARACTER FOR CHARACTER from the transcript below/.test(prompt) && /never crossing a blank line/.test(prompt) && /without the opening quotation mark/.test(prompt));
  assert.ok(!/"edits"|"verses"|summary|Return ONLY this JSON/.test(prompt), 'nothing asks for JSON, field names or a summary any more');
  const overhead = prompt.length - 'x'.length;
  // 1.12.0 added the rules for numbers, numbered books and a verse read in part (SOURCE-OF-TRUTH 6): 6,122 characters, up from 5,458.
  // 1.16.0 added the rule for pronouns for God (SOURCE-OF-TRUTH 6): one line of 281 characters, and no row of its own.
  assert.ok(overhead <= 6403, 'the fixed instructions grew to ' + overhead + ' characters — every one is paid for on every script (4.6). They were 6,403 here after the rule for pronouns for God was added, and must not pass that');
  // Rule 5 is sent only with a written script, and now names the row's last field instead of a JSON one.
  const withScript = P.buildEditsPrompt(script('x'), 'x', 'What the teacher wrote.');
  assert.ok(/End the row of an edit it supports with one more field: script\./.test(withScript) && !/"source"/.test(withScript));
  assert.ok(withScript.length - 'x'.length - 'What the teacher wrote.'.length <= WITH_SCRIPT_MAX, 'with a written script the fixed instructions were ' + WITH_SCRIPT_MAX + ' characters here after the rule for pronouns for God was added, and must not pass that');
  // A call that carries on from an unfinished answer says so, and sends only what it is given.
  const later = P.buildEditsPrompt(script('x'), 'the rest', '', null, true);
  assert.ok(/This is the LATER PART of a longer transcript; the part before it is already done\. The rules are unchanged\.\nTRANSCRIPT:\n"""\nthe rest\n"""$/.test(later));
  assert.ok(!/LATER PART/.test(prompt));
});

test('only an ordinary https link is ever shown as a link', () => {
  assert.strictEqual(P.safeLink('https://docs.google.com/document/d/abc/edit?usp=drivesdk'), 'https://docs.google.com/document/d/abc/edit?usp=drivesdk');
  ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'http://example.com', ' https://ok.example/x" onclick="y', '', null, 'docs.google.com/x']
    .forEach((bad) => assert.strictEqual(P.safeLink(bad), '', String(bad)));
});

/* ---- 4.4: hand corrections are listed ---- */

test('a hand correction is listed as before/after rows, with a word of context', () => {
  const before = 'Welcome back, my friends. So Elihu answered and said, in the land of us there was a man.';
  const after = 'Welcome back, my friends. So Elihu answered and said: in the land of Uz there was a good man.';
  assert.deepStrictEqual(P.handEditRows(before, after).map((r) => [r.find, r.replace, r.kind]), [
    ['and said,', 'and said:', 'hand'], ['of us', 'of Uz', 'hand'], ['a', 'a good', 'hand']
  ]);
  assert.deepStrictEqual(P.handEditRows('one two three', 'one three').map((r) => [r.find, r.replace]), [['one two', 'one']]);
  assert.deepStrictEqual(P.handEditRows('Same words.', 'Same words.'), []);
  assert.deepStrictEqual(P.handEditRows('One para.\n\nTwo para.', 'One para. Two para.').map((r) => r.find), ['paragraph breaks or spacing']);
});

/* ---- 6: how a quoted verse is laid out ---- */

const plain = (corrected, verses) => P.blocksToPlain(P.layoutBlocks({ corrected, verses }));

test('found in review: the closing marks after a verse stay with the verse — no floating \'" on the next paragraph', () => {
  // The case from the Luke 7 guide: speech inside the verse closes, then the verse closes.
  const text = 'In verse 13, "When the Lord saw her, his heart went out to her and he said, \'Don\'t cry.\' Then he went up and touched the bier they were carrying him on, and the bearers stood still. He said, \'Young man, I say to you, get up.\'" The dead man sat up and began to talk, and Jesus gave him back to his mother. The response of the people is stirring.';
  const verses = [{ reference: 'verse 13', startsWith: 'When the Lord saw her,', endsWith: 'I say to you, get up.', canonical: 'Luke 7:13-14', confidence: 'high' }];
  const blocks = P.layoutBlocks({ corrected: text, verses });
  assert.deepStrictEqual(blocks.map((b) => b.type), ['p', 'verse', 'p']);
  assert.strictEqual(blocks[1].text, '"When the Lord saw her, his heart went out to her and he said, \'Don\'t cry.\' Then he went up and touched the bier they were carrying him on, and the bearers stood still. He said, \'Young man, I say to you, get up.\'"');
  assert.strictEqual(blocks[2].text, 'The dead man sat up and began to talk, and Jesus gave him back to his mother. The response of the people is stirring.');
  assert.ok(!/^['"”’]/.test(blocks[2].text), 'the next paragraph must not open with a left-over mark');
});

test('found in review: every variation of a stray mark after a verse is tidied the same way', () => {
  const verse = [{ startsWith: 'For God so loved', endsWith: 'have eternal life', canonical: 'John 3:16', confidence: 'high' }];
  const want = 'He said this.\n\n"For God so loved the world that whoever believes shall have eternal life." (John 3:16)\n\nThat is the heart of it.';
  [ '"For God so loved the world that whoever believes shall have eternal life." That is the heart of it.',
    '"For God so loved the world that whoever believes shall have eternal life."" That is the heart of it.',          // doubled
    '"For God so loved the world that whoever believes shall have eternal life." " That is the heart of it.',         // one left a space away
    '"For God so loved the world that whoever believes shall have eternal life". That is the heart of it.',           // the full stop left outside
    '"For God so loved the world that whoever believes shall have eternal life.". That is the heart of it.',          // a full stop on both sides
    '“For God so loved the world that whoever believes shall have eternal life.” That is the heart of it.',           // curly
    '" For God so loved the world that whoever believes shall have eternal life. " That is the heart of it.',         // marks a space away on both sides
    '"For God so loved the world that whoever believes shall have eternal life.\'" That is the heart of it.'          // a single mark with nothing open: a stray
  ].forEach((tail) => assert.strictEqual(plain('He said this. ' + tail, verse), want, tail));
  // A mark that opens the next quotation belongs to that quotation, and stays.
  assert.strictEqual(plain('"For God so loved the world that whoever believes shall have eternal life." "Amen," they said.', verse),
    '"For God so loved the world that whoever believes shall have eternal life." (John 3:16)\n\n"Amen," they said.');
  // A reference already written after the verse is not printed twice, and its full stop does not start the next paragraph.
  // The verse itself had no full stop, and is not given one (4.2).
  assert.strictEqual(plain('"For God so loved the world that whoever believes shall have eternal life" (John 3:16). That is the heart of it.', verse),
    '"For God so loved the world that whoever believes shall have eternal life" (John 3:16)\n\nThat is the heart of it.');
});

test('a verse keeps the marks that are its own: a question, speech that opens it, an apostrophe', () => {
  assert.strictEqual(P.normalizeVerseQuotes('"How will this be," Mary asked, "since I am a virgin?"'), '"\'How will this be,\' Mary asked, \'since I am a virgin?\'"');
  assert.strictEqual(P.normalizeVerseQuotes('Jesus said, \'Feed my sheep.\''), '"Jesus said, \'Feed my sheep.\'"');
  assert.strictEqual(P.normalizeVerseQuotes('It is the Lord\'s doing, and it is marvelous'), '"It is the Lord\'s doing, and it is marvelous"');
  assert.strictEqual(P.normalizeVerseQuotes('Why do you look for the living among the dead?!'), '"Why do you look for the living among the dead?!"');
});

test('found in review: two verses that open with the same words are both set in bold', () => {
  const s = { corrected: 'First. "Jesus answered and said to him, I am the way." Then later. "Jesus answered and said to him, feed my sheep." End.', verses: [
    { startsWith: 'Jesus answered and said to', endsWith: 'I am the way.', canonical: 'John 14:6', confidence: 'high' },
    { startsWith: 'Jesus answered and said to', endsWith: 'feed my sheep.', canonical: 'John 21:17', confidence: 'high' }] };
  const blocks = P.layoutBlocks(s);
  assert.deepStrictEqual(blocks.filter((b) => b.type === 'verse').map((b) => b.ref), ['John 14:6', 'John 21:17']);
  assert.deepStrictEqual(blocks.filter((b) => b.type === 'verse').map((b) => b.index), [0, 1]);
});

/* ---- 6: verses read back to back share one reference ---- */

// A made-up reading: each sentence in quotation marks is one "verse". `between` is what the teacher says between them.
const READ = ['Then the miller rose early.', 'And his son went with him.', 'So they came to the mill.'];
const reading = (refs, between, more) => ({
  corrected: 'He reads on. ' + refs.map((r, i) => '"' + READ[i] + '"').join(between == null ? ' ' : between) + ' Then he stops.',
  verses: refs.map((canonical, i) => Object.assign({ startsWith: READ[i].split(' ').slice(0, 3).join(' '), endsWith: READ[i].split(' ').slice(-2).join(' '), canonical, confidence: 'high' }, (more || {})[i]))
});
const shown = (s) => P.layoutBlocks(s).filter((b) => b.type === 'verse').map((b) => b.ref);

test('6: two verses read back to back get one reference, after the second — and each keeps its own paragraph', () => {
  const s = reading(['John 13:21', 'John 13:22']);
  const blocks = P.layoutBlocks(s);
  assert.deepStrictEqual(blocks.map((b) => b.type), ['p', 'verse', 'verse', 'p'], 'two verse paragraphs, as before');
  assert.deepStrictEqual(blocks.map((b) => b.text), ['He reads on.', '"Then the miller rose early."', '"And his son went with him."', 'Then he stops.'], 'not a word or a mark of the text is different');
  assert.deepStrictEqual(shown(s), ['', 'John 13:21-22']);
  assert.strictEqual(P.blocksToPlain(blocks), 'He reads on.\n\n"Then the miller rose early."\n\n"And his son went with him." (John 13:21-22)\n\nThen he stops.');
  const html = P.blocksToHtml(blocks, false), doc = P.blocksToHtml(blocks, true);
  assert.ok(/<strong>"Then the miller rose early\."<\/strong>/.test(html.replace(/&quot;/g, '"')) && /went with him\." \(John 13:21-22\)<\/strong>/.test(html.replace(/&quot;/g, '"')), html);
  assert.strictEqual((doc.match(/<blockquote>/g) || []).length, 2, 'two block quotes in the Google Doc too');
  assert.ok(!/\(John 13:21\)|\(John 13:22\)/.test(html + doc), 'no reference after every verse');
  // Only what is shown changes: each quotation still holds its own reference, for the list where it is checked and changed.
  assert.deepStrictEqual(s.verses.map((v) => v.canonical), ['John 13:21', 'John 13:22']);
});

test('6: a longer reading is one reference from the first verse to the last', () => {
  assert.deepStrictEqual(shown(reading(['John 13:21', 'John 13:22', 'John 13:23'])), ['', '', 'John 13:21-23']);
  assert.deepStrictEqual(shown(reading(['John 13:21-22', 'John 13:23'])), ['', 'John 13:21-23'], 'a quotation that already covers two verses, then the next one');
  assert.deepStrictEqual(shown(reading(['Jude 5', 'Jude 6'])), ['', 'Jude 5-6'], 'a book of one chapter');
  assert.deepStrictEqual(shown(reading(['Psalm 23:1', 'Psalm 23:2'])), ['', 'Psalm 23:1-2']);
});

test('6: where the reading is not one straight run, each verse keeps its own reference, exactly as before', () => {
  assert.deepStrictEqual(shown(reading(['John 13:21', 'John 13:22'], ' And then he adds this. ')), ['John 13:21', 'John 13:22'], 'the teacher speaks between them');
  assert.deepStrictEqual(shown(reading(['John 13:21', 'John 13:23'])), ['John 13:21', 'John 13:23'], 'a verse is skipped');
  assert.deepStrictEqual(shown(reading(['John 13:22', 'John 13:21'])), ['John 13:22', 'John 13:21'], 'out of order');
  assert.deepStrictEqual(shown(reading(['John 13:21', 'John 13:21'])), ['John 13:21', 'John 13:21'], 'the same verse read twice');
  assert.deepStrictEqual(shown(reading(['John 13:38', 'John 14:1'])), ['John 13:38', 'John 14:1'], 'into the next chapter');
  assert.deepStrictEqual(shown(reading(['John 13:21', 'Luke 13:22'])), ['John 13:21', 'Luke 13:22'], 'another book');
  assert.deepStrictEqual(shown(reading(['John 13:21', 'John 13:22'], null, { 1: { confidence: 'low' } })), ['John 13:21', 'John 13:?'], 'a reference the tool is not sure of');
  assert.deepStrictEqual(shown(reading(['John 13:21', ''])), ['John 13:21', ''], 'a reference the tool could not work out');
  assert.deepStrictEqual(shown(reading(['John 30:1', 'John 30:2'])), ['John 30:1', 'John 30:2'], 'a reference the page\'s checks flag: John has no chapter 30');
  assert.deepStrictEqual(shown(reading(['John 13:21', 'John 13:22'], null, { 1: { reference: 'John 13:25' } })), ['John 13:21', 'John 13:22'], 'a reference that is not what was said aloud');
  assert.deepStrictEqual(shown(reading(['John 13:21', 'John 13:22'], null, { 0: { reference: 'verse 21' }, 1: { reference: 'verse 22' } })), ['', 'John 13:21-22'], 'and what was said aloud agreeing changes nothing');
  assert.deepStrictEqual(shown(reading(['John 13', 'John 14'])), ['John 13', 'John 14'], 'whole chapters');
  assert.deepStrictEqual(shown(reading(['John 13:21'])), ['John 13:21'], 'one verse on its own');
});

test('6: a run stops where it stops — the verses after the teacher speaks start a new one', () => {
  const s = { corrected: 'He reads. "Then the miller rose early." "And his son went with him." And he says a word. "So they came to the mill." "And the grain was ground." Then he stops.',
    verses: [['Then the miller', 'rose early.', 'John 13:21'], ['And his son', 'with him.', 'John 13:22'], ['So they came', 'the mill.', 'John 13:23'], ['And the grain', 'was ground.', 'John 13:24']]
      .map(([startsWith, endsWith, canonical]) => ({ startsWith, endsWith, canonical, confidence: 'high' })) };
  assert.deepStrictEqual(shown(s), ['', 'John 13:21-22', '', 'John 13:23-24']);
});

/* ---- found in review of 1.2.1 ---- */

test('found in review: numbers cannot be regrouped — "3:16" is not "31:6"', () => {
  [['John 3:16', 'John 31:6'], ['Isaiah 35 1', 'Isaiah 3:51'], ['verses 1, 2', 'verses 12'], ['verse 3-4', 'verse 34'], ['about 3.5 miles', 'about 35 miles']]
    .forEach(([find, replace]) => assert.ok(P.wordingProblem({ find, replace }), find + ' → ' + replace + ' changes what was said'));
  [['Isaiah 35 1', 'Isaiah 35:1'], ['1,000 people', '1000 people'], ['chapter twenty four', 'chapter 24'], ['Luke twenty four, one', 'Luke 24:1'], ['verses 2 - 4', 'verses 2–4']]
    .forEach(([find, replace]) => assert.strictEqual(P.wordingProblem({ find, replace }), '', find + ' → ' + replace + ' only changes how it is written'));
});

test('found in review: "th" is its own sound — then / ten and wrath / rat are different words', () => {
  [['then', 'ten'], ['three', 'tree'], ['wrath', 'rat'], ['with', 'wit'], ['thank', 'tank'], ['both', 'bot'], ['tenth', 'tent'], ['thin', 'tin']]
    .forEach(([said, other]) => assert.ok(!P.soundsAlike(said, other), said + ' / ' + other + ' must not count as a mishearing'));
  // …while a long name Descript spelled without its h is still a mishearing of that name.
  [['Timoty', 'Timothy'], ['Betlehem', 'Bethlehem'], ['Mathew', 'Matthew'], ['Natanael', 'Nathanael']]
    .forEach(([heard, meant]) => assert.ok(P.soundsAlike(heard, meant), heard + ' / ' + meant + ' should count as a mishearing'));
  assert.ok(P.soundsAlike('Ester', 'Esther', ['esther']), 'a short name passes once it is listed under Words to Search For');
});

test('found in review: a word in another alphabet cannot be quietly deleted', () => {
  assert.ok(/removes words/.test(P.wordingProblem({ find: 'the λόγος was', replace: 'the was' })));
  assert.ok(P.wordingProblem({ find: 'שלום friends', replace: 'friends' }));
  assert.strictEqual(P.wordingProblem({ find: 'the λόγος was', replace: 'The λόγος was,' }), '');
});

test('found in review: words already in capitals are left alone, and a decimal keeps its space', () => {
  const rows = [];
  assert.strictEqual(P.fixNames('and the LORD said to JESUS, GOD is good', rows), 'and the LORD said to JESUS, GOD is good');
  assert.strictEqual(P.fixNames('and the lord said to jesus, god is good', []), 'and the Lord said to Jesus, God is good');
  assert.strictEqual(P.fixNames('and i, for one, think i am', []), 'and I, for one, think I am');
  assert.strictEqual(P.mechanics('about .5 percent , more or less', []), 'about .5 percent, more or less');
});

test('found in review: a break closed up mid-thought leaves no capital stranded in the middle of the sentence', async () => {
  const s = script('and the women took the spices\n\nwent to the tomb early.\n\nthen they left');
  let sent = '';
  await P.runEditOnSection(s, (prompt) => { sent = /TRANSCRIPT:\n"""\n([\s\S]*)\n"""/.exec(prompt)[1];
    return reply({ edits: [], verses: [], joins: [{ endsWith: 'took the spices', startsWith: 'went to the tomb' }], misquotes: [], nonsensical: [], summary: '' }); });
  assert.strictEqual(sent, 'And the women took the spices\n\nwent to the tomb early.\n\nThen they left', 'a paragraph after one with no full stop is not capitalised before the edit pass');
  assert.strictEqual(s.corrected, 'And the women took the spices went to the tomb early.\n\nThen they left.');
  // The editor may capitalise that word itself while also closing the break. The capital is taken back.
  const u = script('and the women took the spices\n\nwent to the tomb early.');
  await P.runEditOnSection(u, editor({ edits: [{ find: 'went to the tomb', replace: 'Went to the tomb' }], verses: [], joins: [{ endsWith: 'took the spices', startsWith: 'Went to the tomb' }], misquotes: [], nonsensical: [], summary: '' }));
  assert.strictEqual(u.corrected, 'And the women took the spices went to the tomb early.');
  // A name keeps its capital across a closed break: it was a capital when it was sent.
  const n = script('and so they spoke to\n\nJesus about it.');
  await P.runEditOnSection(n, editor({ edits: [], verses: [], joins: [{ endsWith: 'they spoke to', startsWith: 'Jesus about it' }], misquotes: [], nonsensical: [], summary: '' }));
  assert.strictEqual(n.corrected, 'And so they spoke to Jesus about it.');
  // With no join, the same paragraph does get its capital and the one before it its full stop.
  const t = script('and the women took the spices\n\nwent to the tomb early.');
  await P.runEditOnSection(t, editor({ edits: [], verses: [], joins: [], misquotes: [], nonsensical: [], summary: '' }));
  assert.strictEqual(t.corrected, 'And the women took the spices.\n\nWent to the tomb early.');
});

test('found in review: a transcript changed while the edit pass runs is marked as changed since', async () => {
  const s = script('welcome back my friends');
  await P.runEditOnSection(s, () => { s.raw = 'welcome back my dear friends'; return reply({ edits: [], verses: [], joins: [], misquotes: [], nonsensical: [], summary: '' }); });
  assert.strictEqual(s.editedFromRaw, 'welcome back my friends');
  assert.ok(P.isStale(s), 'the Edited Transcript was made from the older text');
});

/* ---- The stages: an Edited Transcript becomes Final only by a person's approval ---- */

test('a new edit pass takes a Final Transcript back to Edited, and a changed 1st Draft is not Final', async () => {
  const s = script('welcome back my friends');
  await P.runEditOnSection(s, editor({ edits: [], verses: [], joins: [], misquotes: [], nonsensical: [], summary: '' }));
  assert.ok(!P.isFinal(s), 'the edit pass alone never makes a Final Transcript');
  s.approvedAt = 1700000000000;
  assert.ok(P.isFinal(s));
  s.raw = 'welcome back my dear friends';
  assert.ok(!P.isFinal(s), 'what was approved is no longer what Descript has');
  await P.runEditOnSection(s, editor({ edits: [], verses: [], joins: [], misquotes: [], nonsensical: [], summary: '' }));
  assert.strictEqual(s.approvedAt, 0);
  assert.ok(!P.isFinal(s));
});

/* ---- Section 5 and 4.13: the answer is read as rows, and for everything in it that is whole ---- */

const ROWS = [
  'E | Welcome back my friends | Welcome back, my friends.',
  'M | Eli who | Elihu | listed name',
  'F | the land of us | the land of Uz | place name',
  'V | Verse one | In the land of Uz | blameless and upright | Job 1:1',
  'V |  | The Lord gave and | name of the Lord be praised | Job 1:21 | could be verse 20',
  'J | so he went home | and sat down',
  'Q | money is the root of all evil | For the love of money is a root of all kinds of evil | 1 Timothy 6:10',
  'N | And so the the. | a word seems to be missing',
  'END'
].join('\n');

test('rows: each kind of row becomes what the rest of the pass has always worked from', () => {
  const a = P.parseAnswer(ROWS);
  assert.strictEqual(a.complete, true);
  assert.strictEqual(a.format, 'rows');
  assert.deepStrictEqual(a.unreadable, []);
  assert.deepStrictEqual(a.edits, [
    { find: 'Welcome back my friends', replace: 'Welcome back, my friends.' },
    { find: 'Eli who', replace: 'Elihu', kind: 'misheard', note: 'listed name' },
    { find: 'the land of us', replace: 'the land of Uz', kind: 'verse-fix', note: 'place name' }
  ]);
  assert.deepStrictEqual(a.verses, [
    { reference: 'Verse one', startsWith: 'In the land of Uz', endsWith: 'blameless and upright', canonical: 'Job 1:1', confidence: 'high', note: '' },
    { reference: '', startsWith: 'The Lord gave and', endsWith: 'name of the Lord be praised', canonical: 'Job 1:21', confidence: 'low', note: 'could be verse 20' }
  ], 'a last field on a verse row is a doubt, and its being there is what marks the reference as unsure (4.3)');
  assert.deepStrictEqual(a.joins, [{ endsWith: 'so he went home', startsWith: 'and sat down' }]);
  assert.deepStrictEqual(a.misquotes, [{ said: 'money is the root of all evil', verse: 'For the love of money is a root of all kinds of evil', reference: '1 Timothy 6:10' }]);
  assert.deepStrictEqual(a.nonsensical, [{ original: 'And so the the.', issue: 'a word seems to be missing' }]);
  assert.deepStrictEqual(a.rows.map((r) => r.k), ['E', 'M', 'F', 'V', 'V', 'J', 'Q', 'N'], 'and the order the rows came in is kept');
});

test('rows: a last field of "script" says the written script supported the edit', () => {
  const a = P.parseAnswer('E | Is that so. | Is that so? | script\nM | bill dad | Bildad | a name | script\nM | so far | Zophar | script\nEND');
  assert.deepStrictEqual(a.edits, [
    { find: 'Is that so.', replace: 'Is that so?', source: 'script' },
    { find: 'bill dad', replace: 'Bildad', kind: 'misheard', note: 'a name', source: 'script' },
    { find: 'so far', replace: 'Zophar', kind: 'misheard', source: 'script' }
  ]);
});

test('rows: blank lines, a code fence, bullets, numbers, stray spaces, Windows line ends and a table layout are all read', () => {
  const messy = '```text\r\n\r\n- E | one two | one, two\r\n2. M |  Eli who|Elihu |  a name \r\n   * J | went home | and sat\r\n| N | And so the the. | a word missing |\r\n|---|---|---|\r\nE | BEARINGS |\r\n**END**\r\n```\r\nThat is everything.';
  const a = P.parseAnswer(messy);
  assert.strictEqual(a.complete, true);
  assert.deepStrictEqual(a.unreadable, [], 'what follows END is not part of the answer');
  assert.deepStrictEqual(a.edits, [{ find: 'one two', replace: 'one, two' }, { find: 'Eli who', replace: 'Elihu', kind: 'misheard', note: 'a name' }, { find: 'BEARINGS', replace: '' }]);
  assert.deepStrictEqual(a.joins, [{ endsWith: 'went home', startsWith: 'and sat' }]);
  assert.deepStrictEqual(a.nonsensical, [{ original: 'And so the the.', issue: 'a word missing' }]);
});

test('rows: quotation marks and apostrophes need no escaping — the reason JSON was dropped', () => {
  const a = P.parseAnswer('E | he said don\'t go | he said, "Don\'t go."\nE | "why," she asked. | "Why?" she asked.\nEND');
  assert.deepStrictEqual(a.edits, [{ find: 'he said don\'t go', replace: 'he said, "Don\'t go."' }, { find: '"why," she asked.', replace: '"Why?" she asked.' }]);
});

test('4.13: a row the page cannot read costs that row — it is counted, kept to show, and never applied', () => {
  const a = P.parseAnswer([
    'Here are the rows:',                       // a sentence before the rows
    'E | one two | one, two',
    'E | only the find',                        // too few fields
    'X | what | is this',                       // not a kind of row
    'E |  | nothing to look for',               // an empty find
    'V | Verse 2 | only the first words',       // too few fields for a verse
    'J | before the break',
    'E | a | b | c | d | e',                    // too many
    'M | Eli who | Elihu | a name',
    'END'
  ].join('\n'));
  assert.strictEqual(a.complete, true);
  assert.deepStrictEqual(a.edits.map((e) => e.find), ['one two', 'Eli who']);
  assert.strictEqual(a.unreadable.length, 7);
  assert.deepStrictEqual(a.unreadableAt, [0, 1, 1, 1, 1, 1, 1], 'and where in the answer each one fell is known');
  assert.ok(a.unreadable.indexOf('E | only the find') !== -1);
  const long = P.parseAnswer('E | ' + 'x'.repeat(900) + '\nEND');
  assert.ok(long.unreadable[0].length <= 200, 'what is kept to show is kept short');
});

test('4.13: only END says the answer reached the end, and a last line that stops mid-row is never used', () => {
  const cut = P.parseAnswer('E | one two | one, two\nM | Eli who | Elihu | a name\nE | the dog and | the dog, a');
  assert.strictEqual(cut.complete, false);
  assert.deepStrictEqual(cut.edits.map((e) => e.find), ['one two', 'Eli who'], 'half a row can look like a whole one, so it is dropped');
  assert.deepStrictEqual(cut.unreadable, [], 'and it is not counted as damaged: it simply had not finished');
  const whole = P.parseAnswer('E | one two | one, two\nM | Eli who | Elihu | a name\n');
  assert.strictEqual(whole.complete, false, 'no END, so not finished');
  assert.strictEqual(whole.edits.length, 2, 'but a last line that did end is a whole row');
  ['END', 'end', 'END.', '**END**', '| END |', '  END  '].forEach((mark) => assert.strictEqual(P.parseAnswer('E | a b | a, b\n' + mark).complete, true, mark));
  assert.strictEqual(P.parseAnswer('E | the end | The End').complete, false, 'a row that happens to say "end" is not the mark');
  assert.strictEqual(P.parseAnswer('END').complete, true, 'nothing to change is a finished answer too');
  assert.deepStrictEqual(P.parseAnswer('').rows, []);
  assert.strictEqual(P.parseAnswer(null).complete, false);
});

const JSON_ANSWER = {
  edits: [{ find: 'Welcome back my friends', replace: 'Welcome back, my friends.' }, { find: 'Eli who', replace: 'Elihu', kind: 'misheard', note: 'listed name' },
          { find: 'the land of us', replace: 'the land of Uz', kind: 'verse-fix', note: 'place name' }],
  verses: [{ reference: 'Verse one', startsWith: 'In the land of Uz', endsWith: 'blameless and upright', canonical: 'Job 1:1', confidence: 'high', note: '' },
           { reference: '', startsWith: 'The Lord gave and', endsWith: 'name of the Lord be praised', canonical: 'Job 1:21', confidence: 'low', note: 'could be verse 20' }],
  joins: [{ endsWith: 'so he went home', startsWith: 'and sat down' }],
  misquotes: [{ said: 'money is the root of all evil', verse: 'For the love of money is a root of all kinds of evil', reference: '1 Timothy 6:10' }],
  nonsensical: [{ original: 'And so the the.', issue: 'a word seems to be missing' }],
  summary: 'Fixed punctuation.'
};

test('fallback: an answer sent as JSON, the old shape, is read to the same lists as the rows', () => {
  const rows = P.parseAnswer(ROWS);
  ['the JSON alone', 'in a code fence', 'with a sentence in front'].forEach((how, n) => {
    const text = n === 0 ? JSON.stringify(JSON_ANSWER) : n === 1 ? '```json\n' + JSON.stringify(JSON_ANSWER, null, 2) + '\n```' : 'Here is the JSON you asked for:\n' + JSON.stringify(JSON_ANSWER);
    const a = P.parseAnswer(text);
    assert.strictEqual(a.format, 'json', how);
    assert.strictEqual(a.complete, true, how);
    ['edits', 'verses', 'joins', 'misquotes', 'nonsensical'].forEach((list) => assert.deepStrictEqual(a[list], rows[list], how + ': ' + list));
  });
  const odd = P.parseAnswer(JSON.stringify({ edits: [{ replace: 'no find' }, null, { find: 'a b', replace: 'a, b' }], verses: 'not a list', misquotes: [{ said: '' }] }));
  assert.deepStrictEqual(odd.edits, [{ find: 'a b', replace: 'a, b' }]);
  assert.strictEqual(odd.unreadable.length, 3, 'an entry with nothing to look for is counted, not silently dropped');
});

test('fallback: JSON that does not parse is gone through object by object — and is never taken for a finished answer', () => {
  // One quotation mark left unescaped: the slip that used to throw a whole answer away.
  const good = JSON.stringify(JSON_ANSWER);
  const slip = good.replace('"replace":"Elihu"', '"replace":"Elihu "the Buzite""');
  assert.throws(() => JSON.parse(slip));
  const a = P.parseAnswer(slip);
  assert.strictEqual(a.format, 'json-salvaged');
  assert.strictEqual(a.complete, false);
  assert.deepStrictEqual(a.edits.map((e) => e.find), ['Welcome back my friends', 'the land of us'], 'every edit but the damaged one');
  assert.strictEqual(a.verses.length, 2);
  assert.strictEqual(a.joins.length, 1);
  assert.strictEqual(a.misquotes.length, 1);
  assert.strictEqual(a.nonsensical.length, 1);
  assert.strictEqual(a.unreadable.length, 1);
  assert.ok(/Eli who/.test(a.unreadable[0]), 'the damaged one is kept to show');
  // Cut short in the middle of the second verse.
  const short = good.slice(0, good.indexOf('The Lord gave and') + 8);
  const b = P.parseAnswer(short);
  assert.strictEqual(b.complete, false);
  assert.strictEqual(b.edits.length, 3);
  assert.strictEqual(b.verses.length, 1, 'the verse that had not finished is not used');
  assert.deepStrictEqual(b.unreadable, []);
  // Braces and brackets inside a string do not confuse it.
  const tricky = '{"edits":[{"find":"he said {so} [twice]","replace":"he said, {so} [twice]"},{"find":"a \\"b\\" c","replace":"a, \\"b\\" c"}],"verses":[{"reference":"","startsWith":"x y';
  assert.deepStrictEqual(P.parseAnswer(tricky).edits, [{ find: 'he said {so} [twice]', replace: 'he said, {so} [twice]' }, { find: 'a "b" c', replace: 'a, "b" c' }]);
});

test('4.13: how far an unfinished answer got is judged cautiously — the earlier of its last two placed rows', () => {
  const text = 'One two three four.\n\nFive six seven eight.\n\nNine ten eleven twelve.\n\nThirteen fourteen fifteen.';
  const row = (find) => ({ k: 'E', a: find, b: find + ',' });
  const p2 = text.indexOf('Five'), p3 = text.indexOf('Nine');
  // The last two rows sit in the second and third paragraphs: the second is asked for again, and only the first is kept.
  assert.deepStrictEqual(P.answerReach([row('One two'), row('Five six'), row('Nine ten')], text), { stop: p2, keep: 1, loose: 1, late: [] });
  // Both in the third: the third is asked for again.
  assert.deepStrictEqual(P.answerReach([row('One two'), row('Five six'), row('Nine ten'), row('eleven twelve')], text), { stop: p3, keep: 2, loose: 2, late: [] });
  // Nothing can be kept when the answer never left the first paragraph, or when fewer than two rows could be placed.
  assert.strictEqual(P.answerReach([row('One two'), row('three four')], text).stop, 0);
  assert.strictEqual(P.answerReach([row('Nine ten')], text).stop, 0);
  assert.strictEqual(P.answerReach([row('not in the text'), row('nor this')], text).stop, 0);
  // A row that cannot be placed never moves the mark forward.
  const r = P.answerReach([row('One two'), row('Five six'), row('seven eight'), { k: 'V', a: '', b: 'no such words', c: 'at all', d: 'Job 1:1' }], text);
  assert.deepStrictEqual(r, { stop: p2, keep: 1, loose: 1, late: [] });
  // A verse row is found by its first words, from the start of the paragraph the edits have reached.
  const v = P.answerReach([row('One two'), row('six seven'), { k: 'V', a: '', b: 'five six seven', c: 'eight', d: 'Job 1:1' }, row('Nine ten'), row('eleven twelve')], text);
  assert.deepStrictEqual(v, { stop: p3, keep: 3, loose: 3, late: [] });
  // The editor sometimes goes back for a fix it had passed. Such a row comes after the stop in the answer but belongs
  // before it in the transcript, and the call that carries on will never see that part: the row is kept.
  const back = P.answerReach([row('One two'), row('Five six'), row('Nine ten'), row('eleven twelve'), row('three four')], text);
  assert.deepStrictEqual(back, { stop: p3, keep: 2, loose: 2, late: [4] });
  // But not a row whose words are also in the part still to be asked for: that one will come again.
  const twice = 'One two three.\n\nFive six seven.\n\nNine ten. One two again.\n\nThe end of it.';
  assert.deepStrictEqual(P.answerReach([row('Five six'), row('Nine ten'), row('The end'), row('One two')], twice).late, []);
});

test('the one-line summary is counted by the page, and every way a call can fail has its own plain sentence', () => {
  assert.strictEqual(P.editSummary({ grammar: 12, misheard: 2, verseFixes: 0, joins: 1, verses: 9, misquotes: 0, nonsense: 1 }),
    '12 punctuation and grammar fixes, 2 misheard words or names, 1 paragraph break closed, 9 verses found, 1 sentence to double-check.');
  assert.strictEqual(P.editSummary({ grammar: 1, misheard: 1, verseFixes: 1, joins: 0, verses: 1, misquotes: 1, nonsense: 0 }),
    '1 punctuation or grammar fix, 1 misheard word or name, 1 mishearing fixed inside a verse, 1 verse found, 1 quotation for the teacher.');
  assert.strictEqual(P.editSummary({}), 'The edit pass found nothing to change.');
  const codes = ['invalid_request', 'prompt_too_large', 'not_granted', 'session_expired', 'sampling_disabled', 'not_declared', 'rate_limited', 'refused', 'empty_completion',
                 'invalid_json', 'upstream_error', 'capability_disabled', 'capability_removed', 'transform_error', 'queue_overflow', 'truncated', 'no_end', 'unreadable', 'damaged', 'too_long', 'page_problem'];
  const seen = {};
  codes.forEach((code) => {
    const sentence = P.editFailSentence(code);
    assert.ok(sentence && sentence.length > 20 && !/undefined/.test(sentence), code);
    assert.ok(!/_|\bcode\b|JSON|upstream|token|exception/i.test(sentence), code + ' is said in plain words: ' + sentence);
    seen[sentence] = (seen[sentence] || []).concat([code]);
  });
  assert.ok(Object.keys(seen).length >= 16, 'the sentences tell the causes apart');
  assert.strictEqual(P.editFailSentence('a_code_from_the_future'), P.editFailSentence('upstream_error'), 'a code the page has never heard of is treated as a dropped connection');
});

(async () => {
  let passed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); passed += 1; console.log('  ok  ' + name); }
    catch (err) { console.error('FAIL  ' + name + '\n      ' + (err && err.message)); process.exitCode = 1; }
  }
  console.log('\n' + passed + ' checks passed' + (process.exitCode ? ', some FAILED' : ''));
})();
