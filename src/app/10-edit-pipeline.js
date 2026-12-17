/* 10-edit-pipeline.js — One guide's edit: local fixes, the wording guard, reading the answer, and the one call. The queue is in 21-edit-run.js. */
  /* ------------------------------------------------------------------
     What went wrong, in plain words — SOURCE-OF-TRUTH 4.13.

     Every way an edit call can end without a finished answer has its own
     sentence here, written for the reader of the page. Each one completes
     "Couldn’t edit this one: …". The platform's own message is for whoever
     looks after the page: it goes to the console and into the guide's
     attempt record, and is never shown on a card.
     ------------------------------------------------------------------ */

  var NO_VIEW = 'editing is not available in this view of the page';
  var PAGE_FAULT = '. That is a fault in the Scriptorium, not in your transcript';
  var EDIT_FAIL = {
    // The answer itself
    truncated: 'the answer was cut short before it reached the end of the transcript',
    no_end: 'the answer stopped before it reached the end of the transcript',
    unreadable: 'the answer came back in a form the page could not read',
    damaged: 'the answer came back damaged, and too little of it could be relied on',
    invalid_json: 'the answer came back in a form the page could not read',
    // The call
    upstream_error: 'the connection to Claude dropped, or Claude had a problem, before the answer was finished',
    rate_limited: 'Claude is not taking more requests from you right now — too many at once, or a usage limit was reached',
    session_expired: 'you have been signed out of Claude',
    not_granted: 'permission to use Claude was not given for this visit',
    sampling_disabled: 'Claude is not available for this account or organization',
    not_declared: NO_VIEW, capability_disabled: NO_VIEW, capability_removed: NO_VIEW,
    refused: 'Claude declined to work on this transcript as it stands, and asking again unchanged will get the same answer',
    empty_completion: 'Claude returned nothing for this guide: it ran out of time while still thinking, before it wrote a word',
    prompt_too_large: 'this transcript and its written script are too long to send together — try splitting the guide in two',
    too_long: 'this transcript is too long for one pass — try splitting it into two guides',
    // The page
    invalid_request: 'the page sent Claude a request it would not accept' + PAGE_FAULT,
    transform_error: 'the page could not prepare its request to Claude' + PAGE_FAULT,
    queue_overflow: 'the page asked Claude for too much at once' + PAGE_FAULT,
    page_problem: 'the page hit a problem of its own while working on this guide. Claude did not fail, and nothing in the guide was changed. Tell whoever looks after the Scriptorium',
    cancelled: 'it was stopped before it finished'
  };
  // A code the page has never heard of is treated as a dropped connection, as the platform asks.
  function editFailSentence(code) { return EDIT_FAIL.hasOwnProperty(code) ? EDIT_FAIL[code] : EDIT_FAIL.upstream_error; }

  // The codes that would fail every guide still waiting. One of these ends the pass: no more guides are taken,
  // the ones not yet started stay as they were, and one message says why and what to do (4.13).
  var NO_VIEW_ADVICE = 'Editing is not available in this view of the page. Open the Scriptorium from your Claude gallery, in an up-to-date Claude app, and try again.';
  var EDIT_HALTS = {
    not_granted: 'Editing needs your permission to use Claude, and it was not given. Reload the page and choose to allow it when you are asked.',
    sampling_disabled: 'Claude is not available for this account or organization, so nothing can be edited from here. Whoever manages your Claude account can say why.',
    not_declared: NO_VIEW_ADVICE, capability_disabled: NO_VIEW_ADVICE, capability_removed: NO_VIEW_ADVICE,
    session_expired: 'You have been signed out of Claude. Sign in again, reload this page, then click Edit to carry on.',
    rate_limited: 'Claude is not taking more requests from you right now: too many at once, or a usage limit was reached. Close any other open copy of the Scriptorium, wait a while, then click Edit to carry on.',
    queue_overflow: 'The page asked Claude for too much at once. Reload the page and try again. If it happens again, tell whoever looks after the Scriptorium.'
  };

  /* ------------------------------------------------------------------
     Local mechanics — everything with a deterministic answer is done here,
     free, BEFORE the text is sent, so Claude is never paid to find it or to
     return it. Judgment calls (run-ons, comma splices, misheard words,
     scripture) stay with the editor. Each pass records what it did so the
     change table stays complete (SSOT 4.4).
     ------------------------------------------------------------------ */

  var CUE_RE = /[ \t]*\[[^\]\n]{1,120}\][ \t]*/g, PAUSE_RE = /(^|\s)_+(?=\s|$)/g;
  var MECH = [                                   // [pattern, replacement] — spacing, marks, sentence ends
    [/[“”]/g, '"'], [/\.\s?\.\s?\.|\u2026+/g, '…'], [/--/g, '—'],
    [/[ \t]+([,;:!?…]|\.(?!\d))/g, '$1'],       // no space before punctuation — but "about .5" keeps its space
    [/([,;!?])(?=[A-Za-z])/g, '$1 '],            // a space after it
    [/(\w{2,})\.(?=[A-Z][a-z])/g, '$1. ']        // "word.Next" — but not "a.m."
  ];
  // A paragraph that just stops gets its period — AFTER joins, so a mid-thought break is closed up, not ended.
  var END_RE = /([A-Za-z0-9])("?)(?=[ \t]*(?:\n[ \t]*\n|$))/g;
  function endSentences(text, intoEdits) {
    var hits = text.match(END_RE);
    if (hits) { text = text.replace(END_RE, '$1.$2'); tally(intoEdits, 'spacing', hits.length, 'period added where a paragraph just stopped'); }
    return text;
  }
  var ABBREV = /(?:\b(?:mr|mrs|ms|dr|st|vs|etc|jr|sr|no|cf|approx|dept|inc|co|ch|vv?)|\be\.g|\bi\.e|\ba\.k\.a|\b[A-Za-z])\.$/i;
  var BOOKS = 'genesis|exodus|leviticus|numbers|deuteronomy|joshua|judges|ruth|samuel|kings|chronicles|ezra|nehemiah|esther|job|psalms?|proverbs|ecclesiastes|song of songs|song of solomon|isaiah|jeremiah|lamentations|ezekiel|daniel|hosea|joel|amos|obadiah|jonah|micah|nahum|habakkuk|zephaniah|haggai|zechariah|malachi|matthew|mark|luke|john|acts|romans|corinthians|galatians|ephesians|philippians|colossians|thessalonians|timothy|titus|philemon|hebrews|james|peter|jude|revelation';
  var BOOK_RE = new RegExp('\\b([123] )?(' + BOOKS + ')(?= \\d)', 'gi');   // a book name followed by a chapter
  var SURE = 'jesus christ bible israel jerusalem satan moses abraham isaac jacob joseph david solomon elijah elisha isaiah jeremiah ezekiel daniel paul peter pharisees egypt babylon bethlehem nazareth galilee'.split(' ');
  var SURE_RE = new RegExp('\\b(' + SURE.join('|') + ')\\b', 'gi');
  var GOD_RE = /\b(?<!\b(?:a|an|false|other|their|your|no|any|strange|pagan|greek|roman)\s)god\b(?!s)/gi;
  var LORD_RE = /\blord\b(?!s)/gi, SPIRIT_RE = /\bholy spirit\b/gi, I_RE = /\bi(?=['’\s,;:!?]|$)/g;

  function cap(w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }
  function tally(intoEdits, kind, count, label) {
    if (count) intoEdits.push({ find: label, replace: '', kind: kind, note: count + ' place' + plural(count) });
  }

  // Cues and pause marks out; spacing, quote marks, ellipses and sentence ends made regular.
  function mechanics(text, intoEdits) {
    var cues = [];
    text = tameSpaces(text || '').replace(CUE_RE, function (m) { cues.push(m.trim()); return ' '; }).replace(PAUSE_RE, function (m, lead) { cues.push('_'); return lead; });
    if (cues.length) intoEdits.push({ find: cues.slice(0, 12).join(' ') + (cues.length > 12 ? ' …' : ''), replace: '', kind: 'cue', note: 'removed ' + cues.length + ' stage cue' + plural(cues.length) + ' / pause mark' + plural(cues.length) });
    text = text.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    var n = 0;
    MECH.forEach(function (r) { var hits = text.match(r[0]); if (hits) { n += hits.length; text = text.replace(r[0], r[1]); } });
    tally(intoEdits, 'spacing', n, 'spacing, quote marks, ellipses, sentence ends');
    return text;
  }

  // Names that are never ordinary words, God and the Lord, "I", Bible books before a chapter
  // number, and the names the user listed. Each distinct fix is one visible row.
  function fixNames(text, intoEdits) {
    var seen = {};
    function note(from, to) { if (from !== to && !seen[from + '>' + to]) { seen[from + '>' + to] = 1; intoEdits.push({ find: from, replace: to, kind: 'capitalization', note: 'name or title' }); } }
    // A word already in capitals was written that way on purpose — emphasis, or LORD in a pasted verse — and is left alone.
    function sub(re, fn) {
      text = text.replace(re, function (m) {
        if (m.length > 1 && m === m.toUpperCase() && m !== m.toLowerCase()) return m;
        var out = fn.apply(null, arguments); note(m, out); return out;
      });
    }
    sub(SURE_RE, function (m) { return cap(m); });
    sub(BOOK_RE, function (m, num, book) { return (num || '') + book.split(' ').map(cap).join(' '); });
    sub(GOD_RE, function () { return 'God'; }); sub(LORD_RE, function () { return 'Lord'; }); sub(SPIRIT_RE, function () { return 'Holy Spirit'; }); sub(I_RE, function () { return 'I'; });
    String(state.wordsToSearchFor || '').split(/[,\n;]+/).forEach(function (w) {
      w = w.trim(); if (w.length < 2) return;
      sub(new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi'), function () { return w; });
    });
    return text;
  }

  // No sentence or paragraph may start lowercase. Abbreviations, initials, decimals and trailing-off dots are left alone.
  // Before the edit pass (`beforeEdit`) a paragraph that follows one with no closing punctuation is left as it is:
  // Descript breaks on pauses, so that break may fall mid-thought, and a capital put there would be stranded in the
  // middle of a sentence once the break is closed up. After the joins every paragraph start is done.
  function fixCapitals(text, intoEdits, beforeEdit) {
    var count = 0;
    function note(before, after) { count += 1; if (count <= 20) intoEdits.push({ find: before, replace: after, kind: 'capitalization', note: 'sentence start' }); }
    text = text.replace(/(^|\n[ \t]*\n[ \t]*)(["“'(]*)([a-z])(\S{0,24})/g, function (m, lead, open, ch, rest, offset, whole) {
      if (beforeEdit && lead && !/[.!?…]["”'’)\]]*[ \t]*$/.test(whole.slice(Math.max(0, offset - 12), offset))) return m;
      note(open + ch + rest, open + ch.toUpperCase() + rest);
      return lead + open + ch.toUpperCase() + rest;
    });
    text = text.replace(/([.!?])(["”')\]]*)([ \t]+)(["“'(]*)([a-z])(\S{0,24})/g, function (m, p, close, sp, open, ch, rest, offset, whole) {
      var before = whole.slice(Math.max(0, offset - 14), offset + 1);
      if (p === '.' && (ABBREV.test(before) || /\.\.$/.test(before))) return m;
      note(p + close + ' ' + open + ch + rest, p + close + ' ' + open + ch.toUpperCase() + rest);
      return p + close + sp + open + ch.toUpperCase() + rest;
    });
    if (count > 20) intoEdits.push({ find: '(' + (count - 20) + ' more)', replace: '', kind: 'capitalization', note: 'further sentence starts capitalized' });
    return text;
  }

  /* ------------------------------------------------------------------
     Numbers in Bible references — SOURCE-OF-TRUTH 6. A reference is
     written in digits, never number words or a mix ("Isaiah thirty-five:1").

     Code fixes only the case with one right answer: a number spelled out
     on either side of a reference colon. Whether "verse one" or "Peter
     three" is a reference at all depends on meaning ("Peter three times
     denied him"), so that judgment is the editor's — and the guard below
     checks that all it changed was how the number is written.
     ------------------------------------------------------------------ */

  var NUM_UNITS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
                    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  var NUM_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  var NUM_ONES = 'one|two|three|four|five|six|seven|eight|nine';
  var NUM_ANY = 'thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|ten|eleven|twelve|' + NUM_ONES + '|' + Object.keys(NUM_TENS).join('|');
  var NUM_SMALL = '(?:(?:' + Object.keys(NUM_TENS).join('|') + ')(?:[ -](?:' + NUM_ONES + '))?|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|ten|eleven|twelve|' + NUM_ONES + ')';
  // One whole number in words, up to 999 — and not the first half of two numbers said back to back ("thirty-five one").
  var NUM_PHRASE = '(?:(?:' + NUM_ONES + ') hundred(?:(?: and)? ' + NUM_SMALL + ')?|' + NUM_SMALL + ')(?![ -](?:' + NUM_ANY + '|hundred)\\b)';
  var NUM_RE = new RegExp('(?<![A-Za-z-])' + NUM_PHRASE + '\\b', 'gi');
  var REF_LEFT_RE = new RegExp('(?<![A-Za-z-])' + NUM_PHRASE + '(?=:(?:\\d|(?:' + NUM_ANY + ')\\b))', 'gi');   // "thirty-five:1"
  var REF_RIGHT_RE = new RegExp('(?<=\\d:)' + NUM_PHRASE + '\\b', 'gi');                                        // "35:one"

  function numberFromWords(phrase) {
    var t = String(phrase).toLowerCase().split(/[ -]+/), i = 0, total = 0;
    if (NUM_UNITS[t[0]] < 10 && t[1] === 'hundred') {
      total = NUM_UNITS[t[0]] * 100; i = 2;
      if (i === t.length) return total;
      if (t[i] === 'and') i += 1;
    }
    if (NUM_TENS[t[i]]) { total += NUM_TENS[t[i]]; i += 1; if (NUM_UNITS[t[i]] < 10) { total += NUM_UNITS[t[i]]; i += 1; } }
    else if (NUM_UNITS[t[i]]) { total += NUM_UNITS[t[i]]; i += 1; }
    else return null;
    return i === t.length ? total : null;
  }

  /* ------------------------------------------------------------------
     Numbers as they are said — SOURCE-OF-TRUTH 6. Every number that is
     said is written in digits, apart from the word "one" by itself,
     ordinals, names, and anything inside a quotation.

     A number with one right answer is written by the page (writeNumbers,
     after the answer, when the page knows where the quotations are). One
     that depends on meaning — two numbers said back to back, which may be
     a chapter and verse, a year or a time — is the edit pass's, and the
     wording guard below lets the change through.
     ------------------------------------------------------------------ */

  var NUM_TEENS = 'thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|ten|eleven|twelve';
  // 1 to 99; then with hundreds ("three hundred and five", "twelve hundred", "a hundred"); then with thousands
  // ("forty-five thousand", "two thousand five hundred", "two thousand and five", "a thousand"). "two thousand five"
  // is left as two numbers: it is as likely a year as a count.
  var SAID_SMALL = '(?:(?:' + Object.keys(NUM_TENS).join('|') + ')(?:[ -](?:' + NUM_ONES + '))?|' + NUM_TEENS + '|' + NUM_ONES + ')';
  var SAID_HUND = '(?:(?:' + SAID_SMALL + '|a) hundred(?:(?: and)? ' + SAID_SMALL + ')?)';
  var SAID_UPTO = '(?:' + SAID_HUND + '|' + SAID_SMALL + ')';
  var SAID_NUMBER = '(?:(?:' + SAID_UPTO + '|a) thousand(?: and ' + SAID_UPTO + '| ' + SAID_HUND + ')?|' + SAID_UPTO + ')';
  var SAID_RE = new RegExp('(?<![A-Za-z0-9\'’-])' + SAID_NUMBER + '(?![A-Za-z0-9])', 'gi');

  function numberValue(phrase) {
    var words = String(phrase).toLowerCase().split(/[\s-]+/), total = 0, cur = 0;
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (w === 'and') continue;
      if (w === 'a') cur = 1;
      else if (NUM_UNITS[w]) cur += NUM_UNITS[w];
      else if (NUM_TENS[w]) cur += NUM_TENS[w];
      else if (w === 'hundred') cur = (cur || 1) * 100;
      else if (w === 'thousand') { total += (cur || 1) * 1000; cur = 0; }
      else return null;
    }
    return total + cur;
  }
  function numberDigits(n) { return n < 1000 ? String(n) : String(n).replace(/\B(?=(?:\d{3})+$)/g, ','); }
  // Every number said in a text, in order: where it is, the words, and what it comes to.
  function saidNumbers(text) {
    var out = [], m;
    SAID_RE.lastIndex = 0;
    while ((m = SAID_RE.exec(text))) {
      var value = numberValue(m[0]);
      if (value != null) out.push({ start: m.index, end: m.index + m[0].length, text: m[0], value: value });
    }
    return out;
  }
  // For the wording guard: the same text with each number said written in digits, so "forty-five thousand" and
  // "45,000" are the same wording, and "two three" and "2:3" are.
  function digitsForWords(text) { return String(text).replace(SAID_RE, function (m) { var n = numberValue(m); return n == null ? m : String(n); }); }

  // The books that come in a first and a second (and John in a third). "First John" is written 1st John; with its
  // chapter straight after it, 1 John 2:3.
  var NUMBERED_BOOK_NAMES = 'samuel|kings|chronicles|corinthians|thessalonians|timothy|peter|john';
  var BOOK_ORDINAL = { first: 1, second: 2, third: 3, '1st': 1, '2nd': 2, '3rd': 3, '1': 1, '2': 2, '3': 3 };
  var ORDINAL_END = ['', 'st', 'nd', 'rd'];
  var BOOK_NUM_RE = new RegExp('(?<![A-Za-z0-9\'’-])(first|second|third|1st|2nd|3rd|[123])[ \\t]+(' + NUMBERED_BOOK_NAMES + ')(?![A-Za-z0-9\'’-])', 'gi');
  var BOOK_KEY_RE = new RegExp('(?<![a-z0-9])(?:(first|1st)|(second|2nd)|(third|3rd))(?=\\s+(?:' + NUMBERED_BOOK_NAMES + ')(?![a-z]))', 'g');
  var BOOK_BEFORE_RE = new RegExp('(?:^|[^A-Za-z])(?:' + BOOKS + ')\\.?[ \\t]+$', 'i');
  var REF_LIST_BEFORE_RE = /(?:^|[^A-Za-z])(?:chapters?|verses?|vv?\.|ch\.)[ \t]+(?:\d+[ \t]*(?:,|and|through|to|or|[-–])[ \t]*)*$/i;
  var REF_SURE_NEXT_RE = /^,?[ \t]+(?:chapters?|verses?|\d+:\d)/i;
  var REF_NEXT_RE = new RegExp('^,?[ \\t]+(?:chapters?|verses?|\\d|(?:' + NUM_ANY + ')(?![A-Za-z]))', 'i');

  function sentenceStartsAt(text, at) {
    var lead = text.slice(0, at).match(/["“'‘(\[]*$/)[0], p = at - lead.length;
    return p === 0 || text.charAt(p - 1) === '\n' || /[.!?…]["”'’)\]]*[ \t]+$/.test(text.slice(Math.max(0, p - 8), p));
  }

  // Code writes a numbered book only where it is sure it is one: "First John" in capitals inside a sentence, a book
  // followed by its chapter, "1 John". "At first John refused" and "First Peter denied him" depend on meaning, and
  // "in Acts 2 Peter stands up" has a chapter number, not a book's: those are left, and the edit pass has the rule.
  function fixBookNumbers(text, intoEdits) {
    var seen = {};
    return text.replace(BOOK_NUM_RE, function (m, ord, book, offset, whole) {
      var n = BOOK_ORDINAL[ord.toLowerCase()], rest = whole.slice(offset + m.length), pre = whole.slice(Math.max(0, offset - 48), offset);
      if (n === 3 && book.toLowerCase() !== 'john') return m;
      var cited = /^ \d/.test(rest) && !/^ \d+(?:st|nd|rd|th)(?![A-Za-z])/i.test(rest);   // its chapter follows straight on
      var refNext = REF_NEXT_RE.test(rest);
      var bookCap = book.charAt(0) !== book.charAt(0).toLowerCase(), ordCap = ord.charAt(0) !== ord.charAt(0).toLowerCase();
      if (/^[123]$/.test(ord)) {
        if (/[:\d]$/.test(pre) || REF_LIST_BEFORE_RE.test(pre) || BOOK_BEFORE_RE.test(pre)) return m;   // a chapter or verse number, then a name
        if (!bookCap && !refNext) return m;                                                              // "those 2 kings"
      } else if (/^[a-z]+$/i.test(ord)) {
        // "at first Peter three times denied him": a small "first" is the book only with the word "chapter" or a 2:3 after it.
        if (!ordCap ? !REF_SURE_NEXT_RE.test(rest) : !(refNext || (bookCap && !sentenceStartsAt(whole, offset)))) return m;
      }
      var out = n + (cited ? '' : ORDINAL_END[n]) + ' ' + cap(book);
      if (out !== m && !seen[m + '>' + out]) { seen[m + '>' + out] = 1; intoEdits.push({ find: m, replace: out, kind: 'reference', note: 'numbered book' }); }
      return out;
    });
  }

  // Where nothing is rewritten: every quoted verse, and anything else in double quotation marks. A quotation
  // mark with no partner covers the rest of its paragraph — a number left as a word there is the smaller mistake.
  function quotedSpans(text, verses) {
    var out = [], cursor = 0;
    (verses || []).forEach(function (v) {
      var q = v && verseSpan(text, v, cursor);
      if (q) { out.push([q.start, q.end]); cursor = Math.max(cursor, q.end); }
    });
    var open = -1, re = /["“”]|\n[ \t]*\n/g, m;
    while ((m = re.exec(text))) {
      if (m[0].length > 1) { if (open !== -1) out.push([open, m.index]); open = -1; }
      else if (open === -1) open = m.index;
      else { out.push([open, m.index + 1]); open = -1; }
    }
    if (open !== -1) out.push([open, text.length]);
    return out;
  }

  var ORDINAL_AFTER_RE = /^(?: and)?[ -](?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|[a-z]+teenth|[a-z]+tieth|hundredth|thousandth|millionth)(?![a-z])/i;
  var FRACTION_AFTER_RE = /^[ -](?:halves|thirds|fourths|fifths|sixths|sevenths|eighths|ninths|tenths|quarters?|hundredths|thousandths)(?![a-z])/i;
  var COUNTED_BEFORE_RE = /(?:^|[^A-Za-z])(?:chapters?|verses?|number)[ \t]+$/i;        // "chapter one", "verse one", "number one"
  var NUMBERED_BEFORE_RE = new RegExp('(?:^|[^A-Za-z0-9])(?:First|Second|Third|1st|2nd|3rd|[123])[ \\t]+(?:' + NUMBERED_BOOK_NAMES.split('|').map(cap).join('|') + ')[ \\t]+$');   // "First Peter one"
  var YEAR_BEFORE_RE = /(?:^|[^A-Za-z])(?:year|AD|A\.D\.)[ \t]+$/, YEAR_AFTER_RE = /^[ \t]+(?:BC|AD|B\.C\.|A\.D\.)(?![A-Za-z])/;
  var ONE_BESIDE_RE = /^ (?:or|to|through) $/i;                                            // "one or two", "one to three"
  var PAIR_TOKEN = '\\d{1,3}|' + SAID_UPTO;
  var PAIR_BEFORE_RE = new RegExp('(?<![A-Za-z0-9:\'’-])(' + PAIR_TOKEN + ')(,? |[:.]| ?[-–] ?)(' + PAIR_TOKEN + ')(?=[,:;.]?[ \\t]*["“\'‘]*$)', 'i');
  var NUMBER_ROWS_MAX = 30;

  // After the answer: every number said outside a quotation is written in digits (SOURCE-OF-TRUTH 6). Each distinct
  // change is one visible row. `verses` are the quotations the edit pass found, used to know where they are — and, where
  // a chapter and verse were said as a bare pair right before the verse they name ("two three"), to write them 2:3.
  function writeNumbers(text, verses, intoEdits) {
    var safe = quotedSpans(text, verses), swaps = [], cursor = 0;
    function quoted(a, b) { return safe.some(function (q) { return a < q[1] && b > q[0]; }); }
    function taken(a, b) { return swaps.some(function (w) { return a < w.end && b > w.start; }); }
    function toNumber(t) { return /^\d+$/.test(t) ? Number(t) : numberValue(t); }

    (verses || []).forEach(function (v) {
      var q = v && verseSpan(text, v, cursor);
      if (!q) return;
      cursor = Math.max(cursor, q.end);
      var c = v.confidence === 'low' ? null : parseRef(v.canonical);
      if (!c || !c.chapter || !c.verse) return;
      var from = Math.max(0, q.start - 90), head = text.slice(from, q.start), m = PAIR_BEFORE_RE.exec(head);
      if (!m || toNumber(m[1]) !== c.chapter || toNumber(m[3]) !== c.verse) return;
      var before = head.slice(0, m.index);
      if (COUNTED_BEFORE_RE.test(before) || new RegExp('(?:' + NUM_ANY + '|hundred)[ -]$', 'i').test(before)) return;
      var find = m[1] + m[2] + m[3], put = c.chapter + ':' + c.verse, at = from + m.index;
      if (find !== put && !taken(at, at + find.length)) swaps.push({ start: at, end: at + find.length, find: find, replace: put, kind: 'reference', note: 'chapter and verse written as a reference' });
    });

    var nums = saidNumbers(text);
    nums.forEach(function (n) { n.left = quoted(n.start, n.end) || taken(n.start, n.end); });
    nums.forEach(function (n, i) {
      if (n.left) return;
      var prev = nums[i - 1], next = nums[i + 1];
      var gapPrev = prev ? text.slice(prev.end, n.start) : '', gapNext = next ? text.slice(n.end, next.start) : '';
      var before = text.slice(Math.max(0, n.start - 24), n.start), after = text.slice(n.end, n.end + 24);
      // Two numbers said back to back: a chapter and verse, a year, a time. Which, depends on meaning.
      if (/^[ -]$/.test(gapPrev) || /^[ -]$/.test(gapNext) || /\d[ -]$/.test(before) || /^[ -]\d/.test(after)) return;
      if (ORDINAL_AFTER_RE.test(after) || FRACTION_AFTER_RE.test(after)) return;
      // "five or six thousand": the first number is thousands too, and "5 or 6,000" would not say so.
      if (next && /^ (?:or|to) $/i.test(gapNext) && /hundred|thousand/i.test(next.text) && !/hundred|thousand/i.test(n.text)) { next.left = true; return; }
      if (!COUNTED_BEFORE_RE.test(before) && !NUMBERED_BEFORE_RE.test(text.slice(Math.max(0, n.start - 32), n.start))) {
        var first = n.text.charAt(0), letters = n.text.replace(/[^A-Za-z]/g, '');
        if (letters.length > 1 && letters === letters.toUpperCase()) return;                       // said in capitals, for emphasis
        if (first !== first.toLowerCase() && !sentenceStartsAt(text, n.start)) return;             // part of a name: "the Twelve"
        if (/^one$/i.test(n.text)) {
          var beside = (next && !next.left && !/^one$/i.test(next.text) && ONE_BESIDE_RE.test(gapNext)) || (prev && !prev.left && !/^one$/i.test(prev.text) && ONE_BESIDE_RE.test(gapPrev)) ||
                       (next && !next.left && !/^one$/i.test(next.text) && gapNext === ', ' && nums[i + 2] && /^, (?:and )?$/.test(text.slice(next.end, nums[i + 2].start))) ||   // counting: "one, two, three"
                       /\d (?:or|to|through) $/i.test(before) || /^ (?:or|to|through) \d/i.test(after) || /^ (?:million|billion|trillion)(?![a-z])/i.test(after);
          if (!beside) return;                                                                     // "no one", "one another", "one day"
        }
      }
      var year = n.value >= 1000 && n.value < 10000 && (YEAR_BEFORE_RE.test(before) || YEAR_AFTER_RE.test(after));                // "the year 2000", "1000 BC"
      swaps.push({ start: n.start, end: n.end, find: n.text, replace: year ? String(n.value) : numberDigits(n.value), kind: 'number', note: 'number written in digits' });
    });
    if (!swaps.length) return text;

    swaps.sort(function (a, b) { return a.start - b.start; });
    var out = '', pos = 0, seen = {}, rows = 0, more = 0;
    swaps.forEach(function (w) {
      out += text.slice(pos, w.start) + w.replace; pos = w.end;
      var key = w.find.toLowerCase() + '>' + w.replace;
      if (seen[key]) return;
      seen[key] = 1;
      if (rows < NUMBER_ROWS_MAX) { rows += 1; intoEdits.push({ find: w.find, replace: w.replace, kind: w.kind, note: w.note }); } else more += 1;
    });
    if (more) intoEdits.push({ find: '(' + more + ' more)', replace: '', kind: 'number', note: 'further numbers written in digits' });
    return out + text.slice(pos);
  }

  /* ------------------------------------------------------------------
     Pronouns for God — SOURCE-OF-TRUTH 6, 4.2, and section 5.

     In the speaker's own words a pronoun that stands for God, Jesus or
     the Holy Spirit has a capital. Whether "he" is Jesus or Peter depends
     on meaning, so the edit pass says where: its edit rows carry the
     capital. The capital itself is made here. It is taken out of the
     edit it came in (holdPronounCapitals) and made last, by itself
     (capitalizePronouns), once the page knows where the quotations are.

     Two things are the page's own, and do not rely on the edit pass:
       - nothing changes inside a quoted verse, or inside any other double
         quotation marks: Scripture stays as the translation prints it;
       - making the capital changes the first letter of one of the
         pronouns below, and nothing else.
     The page never takes a capital off, and never adds one by itself.

     A row of its own was tried for this first ("G | words with the
     capital on"). The edit pass chose the right places and then copied
     the words out with no capital, so nothing was made. It writes an
     edit, find and replace, reliably.
     ------------------------------------------------------------------ */
  var GOD_PRONOUNS = '(?<![A-Za-z])(himself|him|his|he|yourself|yours|your|you)(?![A-Za-z])';
  var PRONOUN_KIND = 'pronoun', PRONOUN_NOTE = 'pronoun for God';
  var PRONOUN_ROWS_MAX = 60;
  var SENTENCE_START_BEFORE_RE = /(?:[.!?…]["”'’)\]]*[ \t]+|\n[ \t]*)["“'‘(\[]*$/;
  // Every such pronoun in a run of text, in order: where it starts, and the word as written.
  function pronounsIn(text) {
    var out = [], re = new RegExp(GOD_PRONOUNS, 'gi'), m;
    text = String(text == null ? '' : text);
    while ((m = re.exec(text))) out.push({ at: m.index, word: m[0] });
    return out;
  }
  function startsSmall(word) { var c = word.charAt(0); return c !== c.toUpperCase(); }
  function samePronouns(a, b) {
    return a.length === b.length && a.every(function (p, i) { return p.word.toLowerCase() === b[i].word.toLowerCase(); });
  }
  // An edit that puts a capital on one of these pronouns: the edit without those capitals, or null when it has none.
  // The capital that starts a new sentence inside the edit is a sentence's, not a pronoun's, and stays.
  function withoutPronounCapitals(find, replace) {
    var a = pronounsIn(find), b = pronounsIn(replace), out = String(replace), any = false;
    if (!b.length || !samePronouns(a, b)) return null;
    b.forEach(function (p, i) {
      if (!startsSmall(a[i].word) || startsSmall(p.word)) return;
      if (p.at > 0 && SENTENCE_START_BEFORE_RE.test(out.slice(0, p.at))) return;
      out = out.slice(0, p.at) + p.word.charAt(0).toLowerCase() + out.slice(p.at + 1);
      any = true;
    });
    return any ? out : null;
  }
  // Takes the pronoun capitals out of a list of edits. Returns them as places for capitalizePronouns: the words as the
  // edit pass wants them (`want`), and the words the edit was written against (`alt`), for an edit that is not applied.
  function holdPronounCapitals(edits) {
    var places = [];
    (edits || []).forEach(function (e) {
      if (!e || typeof e !== 'object') return;
      var find = String(e.find || ''), replace = String(e.replace || ''), kept = withoutPronounCapitals(find, replace);
      if (kept == null) return;
      places.push({ want: replace, alt: find });
      e.replace = kept;
    });
    return places;
  }
  // The run of text a place names, or null. The words must be the transcript's own, in order: only capitals,
  // punctuation and how a number is written may differ. Nothing is placed by a near miss, because a capital on the
  // wrong "he" is worse than one left small.
  function pronounRun(text, run, cursor) {
    if (!String(run || '').trim()) return null;
    var hit = locate(text, run, cursor, true);
    if (!hit) {
      var near = nearWords(text, run, cursor, text.length) || (cursor ? nearWords(text, run, 0, text.length) : null);
      if (near && !near.missed) hit = near;
    }
    return hit;
  }
  // `places` are in the order of the transcript. Returns the text with the capitals made, how many were made, how
  // many fell inside a quotation and were left, and the places that could not be found.
  function capitalizePronouns(text, places, verses, intoEdits) {
    var quotes = quotedSpans(text, verses), mark = {}, runs = [], lost = [], made = 0, quoted = 0;
    function inQuote(at) { return quotes.some(function (q) { return at >= q[0] && at < q[1]; }); }
    var cursor = 0;
    (places || []).forEach(function (p) {
      var want = pronounsIn(p.want);
      if (!want.some(function (w) { return !startsSmall(w.word); })) return;              // no capital asked for
      var hit = pronounRun(text, p.want, cursor) || pronounRun(text, p.alt, cursor);
      var have = hit ? pronounsIn(text.slice(hit.start, hit.end)) : null;
      if (!have || !samePronouns(want, have)) { lost.push({ find: String(p.alt || p.want), replace: String(p.want), kind: PRONOUN_KIND, note: PRONOUN_NOTE }); return; }
      var any = false;
      want.forEach(function (w, i) {
        var at = hit.start + have[i].at;
        if (startsSmall(w.word) || !startsSmall(have[i].word) || mark[at]) return;
        if (inQuote(at)) { quoted += 1; return; }
        mark[at] = 1; made += 1; any = true;
      });
      if (any) runs.push(hit);
      cursor = Math.max(cursor, hit.start);
    });
    if (!made) return { text: text, made: 0, quoted: quoted, lost: lost };
    var out = '', pos = 0;
    Object.keys(mark).map(Number).sort(function (a, b) { return a - b; }).forEach(function (at) {
      out += text.slice(pos, at) + text.charAt(at).toUpperCase(); pos = at + 1;
    });
    out += text.slice(pos);
    runs.sort(function (a, b) { return a.start - b.start; });
    var rows = 0, more = 0, last = -1;
    runs.forEach(function (r) {
      if (r.start < last) return;                                                         // two places that name the same words
      last = r.end;
      if (rows < PRONOUN_ROWS_MAX) { rows += 1; intoEdits.push({ find: text.slice(r.start, r.end), replace: out.slice(r.start, r.end), kind: PRONOUN_KIND, note: PRONOUN_NOTE }); } else more += 1;
    });
    if (more) intoEdits.push({ find: '(' + more + ' more)', replace: '', kind: PRONOUN_KIND, note: 'further pronouns for God capitalized' });
    return { text: out, made: made, quoted: quoted, lost: lost };
  }

  // A number spelled out on either side of a reference colon becomes digits. Each distinct fix is one visible row.
  function fixReferences(text, intoEdits) {
    var seen = {};
    function swap(m) {
      var n = numberFromWords(m);
      if (n == null) return m;
      if (!seen[m.toLowerCase()]) { seen[m.toLowerCase()] = 1; intoEdits.push({ find: m, replace: String(n), kind: 'reference', note: 'reference number written in digits' }); }
      return String(n);
    }
    return text.replace(REF_LEFT_RE, swap).replace(REF_RIGHT_RE, swap);
  }

  /* ------------------------------------------------------------------
     The wording guard — SOURCE-OF-TRUTH 4.1 and 4.2, enforced here and
     not left to the edit pass.

     An edit the editor proposes is applied only if every word it touches
     either stays the same word (punctuation, capitals, spacing, hyphens
     and number notation may change), or is replaced by words that sound
     the same — which is what a mishearing is. A section label standing
     alone on a line may be removed. Anything else would change
     what the speaker said. It is held back and shown as a suggestion.
     ------------------------------------------------------------------ */

  // The words of a run with everything that is not wording removed: "So-called," and "so called" are the same wording.
  // Where one number stops and the next starts is part of what was said, so it is kept: "3:16" and "31:6" are
  // different, while "35 1" and "35:1" are the same, and so are "1,000" and "1000". Letters of every alphabet count.
  function wordingKey(text) {
    return digitsForWords(String(text).toLowerCase().replace(BOOK_KEY_RE, function (m, a, b) { return a ? '1' : b ? '2' : '3'; }))   // "first john", "1st john", "1 john"
      .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
      .replace(/(\d)[^\p{L}\p{N}]+(?=\d)/gu, '$1\u0001')
      .replace(/[^\p{L}\p{N}\u0001]+/gu, '');
  }

  // Two numbers said back to back may be one number: "nineteen eighty-four" is 1984, "one nineteen" is Psalm 119,
  // "two thousand five" is 2005. This is the text with each such pair written as the one number it may be.
  function joinSaid(text) {
    var nums = saidNumbers(text), out = '', pos = 0;
    for (var i = 0; i < nums.length; i++) {
      var n = nums[i], digits = String(n.value), end = n.end, value = n.value;
      while (i + 1 < nums.length && /^[ -]$/.test(text.slice(end, nums[i + 1].start))) {
        var next = nums[i + 1];
        if (value >= 1000 && value % 1000 === 0 && next.value < 1000) { value += next.value; digits = String(value); }
        else { digits += String(next.value); value = Number(digits); }
        end = next.end; i += 1;
      }
      out += text.slice(pos, n.start) + digits; pos = end;
    }
    return out + text.slice(pos);
  }
  // The same words, however the numbers in them are written. `was` is the transcript's side: only there may two
  // numbers said back to back be read as one.
  function sameWording(was, now) {
    var key = wordingKey(now);
    return wordingKey(was) === key || wordingKey(joinSaid(String(was).toLowerCase())) === key;
  }

  /* What counts as "sounds the same". Spelling is a poor guide to sound, so this is strict on
     purpose: when in doubt the answer is no, and the change is shown as a suggestion instead.

       1. the same words, or known homophones word for word        their / there, son / sun
       2. the same sound once spelling is folded                   Eli who / Elihu, so far / Zophar, us / Uz
       3. a long word whose consonants match and whose vowels
          differ only slightly                                     sabians / Sabeans, a liphaz / Eliphaz
       4. a name the reader listed under Words to Search For,
          roughly                                                  never can nezzar / Nebuchadnezzar

     Short everyday words that merely look or sound close — we / you, son / sin, good / God,
     is / his, lives / loves, then / ten, three / tree — are different words, and are not allowed.
     "th" is its own sound (θ below): it may stand in for "t" only inside a long word, as in
     Timoty / Timothy. */

  var HOMOPHONE_GROUP = {};
  ('their there theyre|to too two|your youre|whose whos|hear here|know no|knew new|right write rite|by buy bye|for four fore|one won|our hour|' +
   'see sea|son sun|be bee|eye i aye|oh owe|weak week|peace piece|wait weight|way weigh|whole hole|holy wholly|pray prey|soul sole|heal heel|' +
   'rain reign rein|alter altar|profit prophet|lead led|passed past|threw through|wear where ware|weather whether|which witch|would wood|' +
   'aloud allowed|break brake|die dye|fair fare|great grate|hi high|made maid|meat meet|not knot|or ore oar|plain plane|principal principle|' +
   'role roll|sail sale|scene seen|steal steel|tail tale|throne thrown|vain vein|waist waste|mourning morning|night knight|raise rays|' +
   'bare bear|born borne|sight site cite|some sum').split('|').forEach(function (group, i) {
    group.split(' ').forEach(function (w) { HOMOPHONE_GROUP[w] = i + 1; });
  });

  function lettersOf(text) { return String(text).toLowerCase().replace(/[^a-z]+/g, ''); }
  function letterWords(text) { return (String(text).match(/\S+/g) || []).map(lettersOf).filter(Boolean); }

  // Spelling folded toward sound: the letter groups that share a sound become one, and vowels are kept.
  function soundSpell(text) {
    return lettersOf(text)
      .replace(/who(?!l)/g, 'hu').replace(/ph/g, 'f').replace(/ch/g, 'k').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/q/g, 'k')
      .replace(/x/g, 'ks').replace(/z/g, 's').replace(/oo/g, 'u').replace(/ee/g, 'i').replace(/y/g, 'i')
      .replace(/t+h/g, 'θ').replace(/([gpwr])h/g, '$1').replace(/wr/g, 'r').replace(/(.)\1+/g, '$1');
  }
  // How far apart two folded spellings are. A vowel that differs counts half; a consonant counts whole.
  function soundDistance(a, b) {
    var vowel = /[aeiou]/, prev = [0], cur, i, j, da, db;
    for (j = 1; j <= b.length; j++) prev[j] = prev[j - 1] + (vowel.test(b[j - 1]) ? 0.5 : 1);
    for (i = 1; i <= a.length; i++) {
      da = vowel.test(a[i - 1]) ? 0.5 : 1;
      cur = [prev[0] + da];
      for (j = 1; j <= b.length; j++) {
        db = vowel.test(b[j - 1]) ? 0.5 : 1;
        var near = da + db === 1 || (a[i - 1] === 'θ' && b[j - 1] === 't') || (a[i - 1] === 't' && b[j - 1] === 'θ');
        cur[j] = Math.min(prev[j] + da, cur[j - 1] + db, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : (near ? 0.5 : 1)));
      }
      prev = cur;
    }
    return prev[b.length];
  }
  // The book's own Words to Search For, as letters only.
  function listedWords() { return String(state.wordsToSearchFor || '').split(/[,\n;]+/).map(lettersOf).filter(function (n) { return n.length >= 2; }); }
  // Every name the wording check counts as listed: the book's own, and the terms a person approved for the glossary (4.12).
  function listedNames() { return listedWords().concat(glossaryNames()); }

  // Could Descript have heard one as the other? `listed` is the reader's Words to Search For, as letters only.
  function soundsAlike(a, b, listed) {
    var wa = letterWords(a), wb = letterWords(b);
    if (!wa.length || !wb.length) return false;
    if (wa.length === wb.length && wa.every(function (w, i) { return w === wb[i] || (HOMOPHONE_GROUP[w] && HOMOPHONE_GROUP[w] === HOMOPHONE_GROUP[wb[i]]); })) return true;
    var x = soundSpell(a), y = soundSpell(b);
    if (!x || !y) return false;
    if (x === y) return true;
    var longest = Math.max(x.length, y.length), apart = soundDistance(x, y);
    if ((listed || []).some(function (name) { return wb.indexOf(name) !== -1 || (name.length >= 5 && wb.join('').indexOf(name) !== -1); })) return apart <= longest * 0.34;
    return longest >= 6 && x.replace(/[aeiou]/g, '').replace(/θ/g, 't') === y.replace(/[aeiou]/g, '').replace(/θ/g, 't') && apart <= 1;
  }

  // A section label: a short line in capitals standing alone in the transcript ("BEARINGS"). Words spoken
  // in capitals inside a sentence, numbers, and anything ending a sentence are not labels.
  function isLabelLine(find, text) {
    var label = String(find).trim();
    if (!/^[A-Z][A-Z &'’-]*:?$/.test(label) || label.split(/\s+/).length > 4) return false;
    return String(text || '').split('\n').some(function (line) { return line.trim() === label; });
  }

  // Why an edit may not be applied, or '' when it may. `text` is the transcript the edit was written against.
  // Sets e.kind to 'misheard' when it swaps sound-alike words unlabelled, so the swap is shown where a reader looks for it.
  // `own` is the book's Words to Search For without the glossary: a swap only the glossary allows is marked, so its row can say so (4.4).
  function wordingProblem(e, text, listed, own) {
    var find = String((e && e.find) || ''), repl = String((e && e.replace) || '');
    if (sameWording(find, repl)) return '';
    if (!repl.trim() && isLabelLine(find, text)) return '';
    var a = find.match(/\S+/g) || [], b = repl.match(/\S+/g) || [];
    var pairs = matchWords(a.map(wordingKey), b.map(wordingKey), 2000);
    if (!pairs) return 'changes the wording';
    var swapsSound = false, problem = '', pa = -1, pb = -1;
    function check(toA, toB) {
      if (problem || (toA - pa <= 1 && toB - pb <= 1)) return;
      var was = a.slice(pa + 1, toA).join(' '), now = b.slice(pb + 1, toB).join(' ');
      if (sameWording(was, now)) return;
      // How a number is written can hang on the word after it: "First" is "1st" before "John". That word is the same in both.
      if (toA < a.length && toB < b.length && sameWording(was + ' ' + a[toA], now + ' ' + b[toB])) return;
      var known = glossaryAllows(was, now);                            // 4.12: a pair a person approved counts as sounding the same
      if (known || soundsAlike(was, now, own || listed)) { swapsSound = true; if (known) e.gloss = true; return; }
      if (own && soundsAlike(was, now, listed)) { swapsSound = true; e.gloss = true; return; }
      problem = !wordingKey(was) ? 'adds words the speaker did not say' : !wordingKey(now) ? 'removes words the speaker said' : 'the new words do not sound like the old ones';
    }
    pairs.forEach(function (p) { check(p[0], p[1]); pa = p[0]; pb = p[1]; });
    check(a.length, b.length);
    if (!problem && swapsSound && e.kind !== 'misheard' && e.kind !== 'verse-fix') { e.kind = 'misheard'; e.note = e.note || 'sounds the same'; }
    return problem;
  }
  function guardEdits(edits, text) {
    var ok = [], held = [], own = listedWords(), listed = own.concat(glossaryNames());
    (edits || []).forEach(function (e) {
      if (!e || typeof e !== 'object') return;
      delete e.gloss;                                                  // only the page may say the glossary supported a change
      var why = wordingProblem(e, text, listed, own);
      // 4.9: where the written script and the transcript differ in wording, the transcript stays as spoken and the difference names its source.
      if (why) held.push({ find: String(e.find || ''), replace: String(e.replace || ''), kind: String(e.kind || 'grammar'),
                           note: (e.source === 'script' ? 'the written script reads this way; ' : '') + why + (e.note ? ' — ' + String(e.note) : '') });
      else {
        // 4.4, 4.12: a change the glossary supported says so in its row.
        if (e.gloss) e.note = (e.note ? String(e.note) + ' — ' : '') + 'known from the glossary';
        ok.push(e);
      }
      delete e.gloss;
    });
    return { ok: ok, held: held };
  }

  /* ------------------------------------------------------------------
     The written script settles punctuation — SOURCE-OF-TRUTH 4.9.

     Where the teacher said a passage as it was written, the written
     script shows how it is punctuated. So where the transcript has the
     script's words on both sides of a mark, and already has the mark the
     script has, a change the edit pass proposes to that mark is not made.
     It is listed as a suggestion instead.

     This only ever leaves the transcript's own punctuation in place. It
     never moves the transcript toward the script, and it never touches a
     word: whenever anything is in doubt it says nothing, and the edit is
     made as the edit pass gave it.
     ------------------------------------------------------------------ */

  var SCRIPT_KEPT = 'script-kept';     // the kind of a suggestion row that was not applied for this reason
  var SCRIPT_WORDS_EACH_SIDE = 3;      // how many words before a mark, and after it, must be the same in both texts
  var SCRIPT_KEPT_NOTE = 'the written script punctuates this the way the transcript already does';

  // The words of a text in order, each with where it starts and ends. An apostrophe inside a word is part of it, and so
  // is an accent typed as its own character: a mark is never put between a letter and its accent.
  function wordsWithPlaces(text) {
    var out = [], re = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu, m;
    while ((m = re.exec(text))) out.push({ key: m[0].toLowerCase().replace(/['’]/g, ''), text: m[0], start: m.index, end: m.index + m[0].length });
    return out;
  }
  // The marks between two words that shape the sentence. A hyphen counts as a dash when there is a space in the gap
  // ("a point - so", "a point- so"); with no space it joins a word ("so-called") and is not one. Apostrophes,
  // quotation marks, brackets and spacing are not among them: the written script is not asked about those.
  function marksIn(gap) { return /\s/.test(gap) ? /\.{3,}|-+|[.,;:?!…—–]/g : /\.{3,}|--+|[.,;:?!…—–]/g; }
  function sentenceMarks(gap) {
    gap = String(gap);
    return (gap.match(marksIn(gap)) || []).map(function (m) { return m[0] === '.' && m.length > 1 ? '…' : /^[-–—]/.test(m) ? '—' : m; }).join('');
  }
  function withoutMarks(gap) { return String(gap).replace(marksIn(gap), ''); }
  // What the written script has between two of its words: its marks, '' when the two words simply follow each other
  // with a space between, or null when the script says nothing either way. A line that ends with no mark (a heading,
  // a list item, a line broken for the eye), a tab or a table bar, a bracket or a quotation mark with no mark beside
  // it: none of those shows that the sentence runs straight on, so none of them settles anything.
  function scriptMarks(gap) {
    var brk = gap.search(/[\n\r\u000b\f\u2028\u2029]/), marks = sentenceMarks(brk === -1 ? gap : gap.slice(0, brk));
    if (marks) return marks;
    return /^[ \u00a0]+$/.test(gap) ? '' : null;
  }
  function startsCapital(word) { var c = word.charAt(0); return c !== c.toLowerCase(); }
  function wordsKey(words, at) {
    var keys = [];
    for (var i = at - SCRIPT_WORDS_EACH_SIDE; i < at + SCRIPT_WORDS_EACH_SIDE; i++) keys.push(words[i].key);
    return keys.join(' ');
  }
  // The check for one written script: handed to applyEdits, which calls it for each edit where it lands.
  // `text` is the transcript as it stands, `hit` the stretch the edit replaces, `repl` what it would put there.
  // Returns null when it has nothing to say; { supported: true } when every mark the edit changes becomes the mark
  // the written script has; or { replace, held } when some of the transcript's marks are to stay as they are.
  function scriptPunctuation(writtenText) {
    writtenText = String(writtenText || '');
    var N = SCRIPT_WORDS_EACH_SIDE, index = null;
    function build() {
      var words = wordsWithPlaces(writtenText);
      index = Object.create(null);
      for (var j = N; j + N <= words.length; j++) {
        var key = wordsKey(words, j);
        (index[key] = index[key] || []).push({ marks: scriptMarks(writtenText.slice(words[j - 1].end, words[j].start)), cap: startsCapital(words[j].text) });
      }
    }
    return function (text, hit, repl) {
      if (!index) build();
      // The stretch to look at: the edit, and a few whole words on either side of it.
      var REACH = 240, from = Math.max(0, hit.start - REACH), to = Math.min(text.length, hit.end + REACH);
      var lead = wordsWithPlaces(text.slice(from, hit.start)), tail = wordsWithPlaces(text.slice(hit.end, to));
      if (from > 0) lead.shift();                                        // the first may be half a word
      if (to < text.length) tail.pop();                                  // and so may the last
      lead = lead.slice(-(N + 1)); tail = tail.slice(0, N + 1);
      var ws = lead.length ? from + lead[0].start : hit.start, we = tail.length ? hit.end + tail[tail.length - 1].end : hit.end;
      var before = text.slice(ws, hit.start), after = text.slice(hit.end, we);
      var T = text.slice(ws, we), R = before + repl + after;
      var tw = wordsWithPlaces(T), rw = wordsWithPlaces(R), n = tw.length, i;
      // Word for word, the edit must leave as many words as it found: then each gap in the one text is the same gap in
      // the other. A word may be respelled (a mishearing put right, a number put in digits); a word added, dropped,
      // joined or split is not this check's business.
      if (!n || n !== rw.length) return null;

      var keep = {}, kept = 0, changed = 0, backed = 0;
      // A mark changed before the first word or after the last is never looked at, so nothing can be claimed for the edit.
      if (sentenceMarks(T.slice(0, tw[0].start)) !== sentenceMarks(R.slice(0, rw[0].start))) changed += 1;
      if (sentenceMarks(T.slice(tw[n - 1].end)) !== sentenceMarks(R.slice(rw[n - 1].end))) changed += 1;
      for (i = 1; i < n; i++) {
        var gapT = T.slice(tw[i - 1].end, tw[i].start), gapR = R.slice(rw[i - 1].end, rw[i].start);
        var markT = sentenceMarks(gapT), markR = sentenceMarks(gapR);
        if (markT === markR) continue;
        changed += 1;
        // Inside a number or a reference ("3:16", "1,000"): left to the reference rules.
        // The same where the edit is what wrote the digits: "two three" made "2:3" (SOURCE-OF-TRUTH 6). The written
        // script may spell a reference out in words; that never keeps the colon out of the transcript.
        var digitsT = /\d$/.test(tw[i - 1].key) && /^\d/.test(tw[i].key), digitsR = /\d$/.test(rw[i - 1].key) && /^\d/.test(rw[i].key);
        if ((digitsT && (!/\s/.test(gapT) || !/\s/.test(gapR))) || (digitsR && !/\s/.test(gapR))) continue;
        if (i < N || i + N > n) continue;                                // too close to the start or the end to be sure of the place
        // The words as the edit leaves them are looked for first: a mishearing put right is how the teacher wrote it.
        var seen = index[wordsKey(rw, i)] || index[wordsKey(tw, i)];
        if (!seen) continue;                                             // the script does not have these words: the teacher ad-libbed
        var capT = startsCapital(tw[i].text);
        // The same mark, and the next word starting the same way: a capital in the script where the transcript has a
        // small letter is a sentence starting there, whatever the marks say.
        if (seen.every(function (m) { return m.marks === markT && m.cap === capT; })) { keep[i] = true; kept += 1; }
        else if (seen.every(function (m) { return m.marks === markR; })) backed += 1;
      }
      var claim = changed && backed === changed ? { supported: true } : null;
      if (!kept) return claim;

      // Put the edit together again with the marks that stay. `gaps` and `words` are the pieces as they will stand.
      var gaps = [''], words = [rw[0].text], squash = function (s) { return s.replace(/\s+/g, ''); };
      for (i = 1; i < n; i++) {
        var gT = T.slice(tw[i - 1].end, tw[i].start), gR = R.slice(rw[i - 1].end, rw[i].start);
        if (keep[i]) {
          var restT = withoutMarks(gT), restR = withoutMarks(gR);
          if (squash(restT) === squash(restR)) {
            // The mark was all the edit changed here: the gap stays exactly as the transcript had it, and so does the
            // capital or small letter of the next word, which went with the mark.
            var was = tw[i].text.charAt(0), now = rw[i].text.charAt(0);
            gaps.push(gT); words.push(was.toLowerCase() === now.toLowerCase() ? was + rw[i].text.slice(1) : rw[i].text);
            continue;
          }
          // The edit also put something else here (a quotation mark, say). That is still put in, without the edit's mark.
          if (!sentenceMarks(gT)) { gaps.push(restR.replace(/ {2,}/g, ' ')); words.push(rw[i].text); continue; }
          if (!/\S/.test(restT)) { gaps.push(gT.replace(/\s+$/, '') + restR.replace(/ {2,}/g, ' ')); words.push(rw[i].text); continue; }
          keep[i] = false; kept -= 1;                                    // the two cannot be told apart safely: the edit is made as given here
        }
        gaps.push(gR); words.push(rw[i].text);
      }
      if (!kept) return null;
      var out = R.slice(0, rw[0].start);
      for (i = 0; i < n; i++) out += gaps[i] + words[i];
      out += R.slice(rw[n - 1].end);
      if (out.length < before.length + after.length || out.slice(0, before.length) !== before || out.slice(out.length - after.length) !== after) return null;
      var replace = out.slice(before.length, out.length - after.length);
      if (wordingKey(replace) !== wordingKey(repl)) return null;         // it may leave marks alone; it may never change a word
      // Nor may it leave a mark that neither the transcript nor the edit had.
      var ow = wordsWithPlaces(out);
      if (ow.length !== n) return null;
      for (i = 1; i < n; i++) {
        var mark = sentenceMarks(out.slice(ow[i - 1].end, ow[i].start));
        if (ow[i].text.slice(1) !== rw[i].text.slice(1)) return null;
        if (mark !== sentenceMarks(T.slice(tw[i - 1].end, tw[i].start)) && mark !== sentenceMarks(R.slice(rw[i - 1].end, rw[i].start))) return null;
      }
      // The row a reader sees for each mark that stayed: the passage as it now stands, a word further out on each side,
      // and beside it the same passage with the mark the edit pass suggested.
      function passage(a, b, at, gap, word) {
        var s = '';
        for (var k = a; k <= b; k++) s += (k > a ? (k === at ? gap : gaps[k]) : '') + (k === at ? word : words[k]);
        return s;
      }
      var held = [];
      for (i = 1; i < n; i++) {
        if (!keep[i]) continue;
        var a = Math.max(0, i - 2), b = Math.min(n - 1, i + 1);
        held.push({ find: passage(a, b, -1), replace: passage(a, b, i, R.slice(rw[i - 1].end, rw[i].start), rw[i].text), kind: SCRIPT_KEPT, note: SCRIPT_KEPT_NOTE });
      }
      return { replace: replace, held: held };
    };
  }

  function cleanMisquotes(list) {
    return Array.isArray(list) ? list.map(function (q) {
      q = q || {};
      return { said: str(q.said), verse: str(q.verse), reference: str(q.reference) };
    }).filter(function (q) { return q.said; }) : [];
  }

  function str(v) { return String(v == null ? '' : v).trim(); }
  function cleanVerses(list) {
    return Array.isArray(list) ? list.map(function (v) {
      v = v || {};
      var out = { reference: str(v.reference), startsWith: str(v.startsWith).replace(/^["“]+/, ''), endsWith: str(v.endsWith).replace(/["”]+$/, ''),
                  canonical: str(v.canonical), confidence: str(v.confidence).toLowerCase() === 'low' ? 'low' : 'high', note: str(v.note) };
      if (v.partial === true) out.partial = true;                       // read in part: the teacher stopped before the verse ended (SOURCE-OF-TRUTH 6)
      return out;
    }).filter(function (v) { return v.startsWith; }) : [];
  }
  function cleanNonsense(list) {
    return Array.isArray(list) ? list.map(function (n) { n = n || {}; return { original: str(n.original), issue: str(n.issue) }; }) : [];
  }

  // Close the paragraph breaks the editor says fall mid-thought. Each join becomes a visible "paragraph" edit.
  // `sent` is the text as it went to the editor. Where the editor both closed a break and capitalised the word after
  // it, the capital is taken back: that word is now in the middle of a sentence, and it was lowercase as spoken.
  function applyJoins(text, joins, intoEdits, sent) {
    if (!repairParagraphs || !Array.isArray(joins)) return text;
    joins.forEach(function (j) {
      var a = str(j && j.endsWith), b = str(j && j.startsWith);
      if (!a || !b) return;
      var ha = locate(text, a, 0, false); if (!ha) return;
      var gap = text.slice(ha.end).match(/^\s*\n\s*\n\s*/); if (!gap) return;
      var hb = locate(text, b, ha.end + gap[0].length, false);
      if (!hb || hb.start !== ha.end + gap[0].length) return;
      var head = text.slice(hb.start, hb.start + 16), lowered = head.charAt(0).toLowerCase() + head.slice(1);
      if (sent && head !== lowered && !/[.!?…]["”'’)\]]*$/.test(text.slice(0, ha.end)) && sent.indexOf('\n\n' + lowered) !== -1 && sent.indexOf('\n\n' + head) === -1) {
        text = text.slice(0, hb.start) + lowered.charAt(0) + text.slice(hb.start + 1);
        b = b.charAt(0).toLowerCase() + b.slice(1);
      }
      text = text.slice(0, ha.end) + ' ' + text.slice(hb.start);
      intoEdits.push({ find: a + ' ¶ ' + b, replace: a + ' ' + b, kind: 'paragraph', note: 'joined a mid-thought break' });
    });
    return text;
  }

  /* ------------------------------------------------------------------
     Reading the answer — SOURCE-OF-TRUTH 4.13 and section 5.

     The answer is plain rows, one to a line (09-prompts.js says which).
     It is read for everything in it that is whole. A row the page cannot
     read is set aside and counted, never applied and never guessed at.
     If the last line stops in the middle of a row, that line is not used.
     Only a line saying END means the answer reached the end of the
     transcript.

     One row, kept small and flat so it can be saved with a guide whose
     answer stopped part-way:

       E, M, F   a = find, b = replace, c = note, s = 1 when the written script supports it
       V         a = the reference as spoken, b = first words, c = last words, d = canonical,
                 e = the doubt, low = 1 when the reference is not sure
       J         a = the last words before the break, b = the first words after it
       Q         a = what the speaker said, b = how the verse reads, c = its reference
       N         a = the sentence, b = what seems wrong

     What comes out is the same lists the rest of the pass has always
     worked from, so every change still goes through guardEdits and
     applyEdits (4.1, 4.2).
     ------------------------------------------------------------------ */

  var UNREADABLE_MAX = 12, UNREADABLE_CHARS = 200;
  var JSON_LISTS = ['edits', 'verses', 'joins', 'misquotes', 'nonsensical'];
  var JSON_START_RE = /\{\s*"(?:edits|verses|joins|misquotes|nonsensical|summary)"\s*:/;
  var ROW_START_RE = /^[ \t]*(?:(?:[-*•–]+|\d+[.)])[ \t]+)?\|?[ \t]*[EMFVPJQNemfvpjqn][ \t]*\|/m;
  function clipRow(text) { text = String(text).replace(/\s+/g, ' ').trim(); return text.length > UNREADABLE_CHARS ? text.slice(0, UNREADABLE_CHARS - 1) + '…' : text; }

  // One line of the answer as a row, or null when it is not one the page can read.
  function readRow(line) {
    var f = line.split('|').map(function (x) { return x.trim(); });
    if (f[0] === '' && f.length > 2) f.shift();                         // written as a table row: "| E | find | replace |"
    var k = f[0].toUpperCase(), n = f.length - 1, row;
    if (k.length !== 1 || 'EMFVPJQN'.indexOf(k) === -1) return null;
    // A P row is a V row for a verse read in part. It is kept as a V row with a mark, so everything that reads rows knows it.
    var part = k === 'P';
    if (part) k = 'V';
    // A bar left at the end of the line adds an empty field. It is dropped — but never the fields a row must have,
    // so "E | BEARINGS |" still has its empty replacement.
    function atLeast(min) { while (n > min && f[n] === '') n -= 1; }
    if (k === 'E' || k === 'M' || k === 'F') {
      atLeast(2);
      var script = n > 2 && /^script$/i.test(f[n]);
      if (script) n -= 1;
      if (n < 2 || n > 3 || !f[1]) return null;
      row = { k: k, a: f[1], b: f[2], c: n === 3 ? f[3] : '' };
      if (script) row.s = 1;
      return row;
    }
    if (k === 'V') {
      atLeast(4);
      // With no spoken reference, the empty first field is sometimes left out altogether.
      if (n === 3 && /\d/.test(f[3]) && !/\d/.test(f[2])) { f.splice(1, 0, ''); n = 4; }
      if (n < 4 || n > 5 || !f[2] || !f[3]) return null;
      row = { k: 'V', a: f[1], b: f[2], c: f[3], d: f[4], e: n === 5 ? f[5] : '' };
      if (row.e) row.low = 1;
      if (part) row.p = 1;
      return row;
    }
    if (k === 'J') { atLeast(2); return (n === 2 && f[1] && f[2]) ? { k: 'J', a: f[1], b: f[2] } : null; }
    if (k === 'Q') { atLeast(2); return (n >= 2 && n <= 3 && f[1]) ? { k: 'Q', a: f[1], b: f[2], c: n === 3 ? f[3] : '' } : null; }
    atLeast(1);
    return (n >= 1 && n <= 2 && f[1]) ? { k: 'N', a: f[1], b: n === 2 ? f[2] : '' } : null;
  }

  function readRowAnswer(text, got) {
    var lines = text.split('\n'), last = '';
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      last = '';
      if (!line || /^(?:```|~~~)/.test(line) || /^[|:\- \t]+$/.test(line)) continue;       // a blank line, a code fence, a table rule
      line = line.replace(/^(?:[-*•–]+|\d+[.)])[ \t]+/, '');                               // a bullet or a number in front
      if (/^[^A-Za-z0-9]*END[^A-Za-z0-9]*$/i.test(line)) { got.complete = true; return; }
      var row = readRow(line);
      if (row) { got.rows.push(row); last = 'row'; }
      else { got.unreadable.push(clipRow(line)); got.unreadableAt.push(got.rows.length); last = 'not'; }
    }
    // END never came, and the text does not finish on a line break: its last line may have stopped in the middle of a
    // row. Half a row can look like a whole one ("E | the dog and | the dog, a"), so that line is never used.
    if (last === 'row') got.rows.pop();
    else if (last === 'not') { got.unreadable.pop(); got.unreadableAt.pop(); }
  }

  // The answer in the shape it had before rows, for when the editor ignores the format and sends JSON anyway.
  function rowFromJson(list, item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    function text(v) { return v == null ? '' : String(v); }
    var row;
    if (list === 'edits') {
      if (!text(item.find)) return null;
      row = { k: item.kind === 'misheard' ? 'M' : item.kind === 'verse-fix' ? 'F' : 'E', a: text(item.find), b: text(item.replace), c: text(item.note) };
      if (item.source === 'script') row.s = 1;
      return row;
    }
    if (list === 'verses') {
      if (!str(item.startsWith)) return null;
      row = { k: 'V', a: str(item.reference), b: str(item.startsWith), c: str(item.endsWith), d: str(item.canonical), e: str(item.note) };
      if (str(item.confidence).toLowerCase() === 'low') row.low = 1;
      return row;
    }
    if (list === 'joins') return (str(item.endsWith) && str(item.startsWith)) ? { k: 'J', a: str(item.endsWith), b: str(item.startsWith) } : null;
    if (list === 'misquotes') return str(item.said) ? { k: 'Q', a: str(item.said), b: str(item.verse), c: str(item.reference) } : null;
    return (str(item.original) || str(item.issue)) ? { k: 'N', a: str(item.original), b: str(item.issue) } : null;
  }
  function takeJsonItem(list, item, got, raw) {
    var row = rowFromJson(list, item);
    if (row) got.rows.push(row);
    else { got.unreadable.push(clipRow(raw != null ? raw : JSON.stringify(item))); got.unreadableAt.push(got.rows.length); }
  }
  // Where the object opening at `open` closes, counting braces and stepping over anything inside a string. -1 if it does not.
  function jsonObjectEnd(text, open, stop) {
    var depth = 0, inString = false;
    for (var i = open; i < stop; i++) {
      var ch = text.charAt(i);
      if (inString) { if (ch === '\\') i += 1; else if (ch === '"') inString = false; continue; }
      if (ch === '"') inString = true;
      else if (ch === '{') depth += 1;
      else if (ch === '}') { depth -= 1; if (!depth) return i; }
    }
    return -1;
  }
  function readJsonAnswer(text, got) {
    var data = null;
    got.format = 'json';
    try { data = JSON.parse(text.slice(0, text.lastIndexOf('}') + 1)); } catch (err) { data = null; }
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      JSON_LISTS.forEach(function (list) { (Array.isArray(data[list]) ? data[list] : []).forEach(function (item) { takeJsonItem(list, item, got); }); });
      got.complete = true;
      return;
    }
    // It does not parse as one piece: one quotation mark left unescaped, or the end missing. Each list is gone
    // through object by object, and every object that is whole is kept. What is read this way is never taken for
    // a finished answer: there is no telling what was in the part that could not be read.
    got.format = 'json-salvaged';
    var starts = [];
    JSON_LISTS.forEach(function (list) {
      var m = new RegExp('"' + list + '"\\s*:\\s*\\[').exec(text);
      if (m) starts.push({ list: list, at: m.index, from: m.index + m[0].length });
    });
    starts.sort(function (a, b) { return a.at - b.at; });
    starts.forEach(function (st, n) {
      var stop = n + 1 < starts.length ? starts[n + 1].at : text.length, pos = st.from;
      while (pos < stop) {
        var open = text.indexOf('{', pos);
        if (open === -1 || open >= stop) break;
        var close = jsonObjectEnd(text, open, stop), item = null;
        if (close !== -1) { try { item = JSON.parse(text.slice(open, close + 1)); } catch (err) { item = null; } }
        if (item && typeof item === 'object') { takeJsonItem(st.list, item, got); pos = close + 1; continue; }
        // A damaged object. The next one starts after its closing brace and a comma; with none, this was the last.
        var rest = text.slice(open + 1, stop), next = rest.search(/\}\s*,\s*\{/);
        if (next === -1) {
          if (rest.indexOf('}') !== -1) takeJsonItem(st.list, null, got, text.slice(open, open + 1 + rest.lastIndexOf('}') + 1));
          break;
        }
        takeJsonItem(st.list, null, got, text.slice(open, open + next + 2));
        pos = open + next + 2;
      }
    });
  }

  function answerFromRows(rows) {
    var out = { edits: [], verses: [], joins: [], misquotes: [], nonsensical: [] };
    function text(v) { return v == null ? '' : String(v); }
    (rows || []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      if (r.k === 'E' || r.k === 'M' || r.k === 'F') {
        var e = { find: text(r.a), replace: text(r.b) };
        if (r.k === 'M') e.kind = 'misheard'; else if (r.k === 'F') e.kind = 'verse-fix';
        if (r.c) e.note = text(r.c);
        if (r.s) e.source = 'script';
        out.edits.push(e);
      }
      else if (r.k === 'V') {
        var verse = { reference: text(r.a), startsWith: text(r.b), endsWith: text(r.c), canonical: text(r.d), confidence: r.low ? 'low' : 'high', note: text(r.e) };
        if (r.p) verse.partial = true;
        out.verses.push(verse);
      }
      else if (r.k === 'J') out.joins.push({ endsWith: text(r.a), startsWith: text(r.b) });
      else if (r.k === 'Q') out.misquotes.push({ said: text(r.a), verse: text(r.b), reference: text(r.c) });
      else if (r.k === 'N') out.nonsensical.push({ original: text(r.a), issue: text(r.b) });
    });
    return out;
  }

  // Reads an answer. Returns the lists the pass works from — edits, verses, joins, misquotes, nonsensical — and with them:
  //   rows          every row that could be read, in the order it came
  //   complete      true only when the answer said it had reached the end
  //   unreadable    the lines that could not be read, shortened, for the card to show
  //   unreadableAt  for each of those, how many rows had been read before it
  //   format        'rows', or 'json' / 'json-salvaged' when the editor sent the old shape
  function parseAnswer(text) {
    text = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    var got = { rows: [], unreadable: [], unreadableAt: [], complete: false, format: 'rows' };
    var json = text.search(JSON_START_RE);
    if (json !== -1 && !ROW_START_RE.test(text.slice(0, json))) readJsonAnswer(text.slice(json), got);
    else readRowAnswer(text, got);
    var lists = answerFromRows(got.rows);
    got.edits = lists.edits; got.verses = lists.verses; got.joins = lists.joins; got.misquotes = lists.misquotes; got.nonsensical = lists.nonsensical;
    return got;
  }

  /* ------------------------------------------------------------------
     An answer that stopped part-way — SOURCE-OF-TRUTH 4.5, 4.6, 4.13.

     What arrived is kept, and the next call a person asks for sends only
     the part of the transcript not yet covered. Rows come in the order of
     the transcript, so the last rows say how far the answer got.

     The page is careful here, because the danger is on one side only:
     claiming more was covered than was would leave a stretch of the
     transcript that nobody edited and nobody was told about. So the
     answer is taken to have stopped in the EARLIER of the paragraphs its
     last two placed rows sit in, that whole paragraph is asked for again,
     and only rows before it are kept. Asking for a paragraph twice costs a
     few seconds. Skipping one costs the reader's trust.
     ------------------------------------------------------------------ */

  var PARTIAL_MAX_CHARS = 60000;       // an unfinished answer larger than this is not kept: a guide's saved document has a size limit
  function paragraphStart(text, pos) {
    var at = pos < 2 ? -1 : text.lastIndexOf('\n\n', pos - 2);
    return at === -1 ? 0 : at + 2;
  }
  // A short mark of a text: enough to tell whether it is still the text an unfinished answer was written against.
  function textMark(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36) + '.' + text.length;
  }

  function isEditRow(r) { return r.k === 'E' || r.k === 'M' || r.k === 'F'; }
  // How far through `text` (the part of the prepared transcript that was sent) an answer's rows reach. Returns:
  //   stop    the start of the paragraph to ask for again — 0 when nothing can safely be kept
  //   keep    how many rows from the front are kept
  //   loose   from which of those on the page could not place a row
  //   late    rows after those that are kept all the same: edits that point back to text before `stop` and to
  //           nothing after it. The editor does now and then go back for a fix it passed, and the call that
  //           carries on is not shown that part of the transcript, so it could never send such a row again.
  function answerReach(rows, text) {
    var cursor = 0, found = [], none = { stop: 0, keep: 0, loose: 0, late: [] };
    rows.forEach(function (r, i) {
      var isEdit = isEditRow(r);
      // An edit is looked for after the edit before it. A verse, a join or a note reads as the text does after the
      // edits and may come just before or just after them, so it is looked for from the start of the same paragraph.
      var from = isEdit ? cursor : paragraphStart(text, cursor);
      var hit = locate(text.slice(from), r.k === 'V' ? r.b : r.a, 0, !isEdit);
      if (!hit) return;
      found.push({ i: i, pos: from + hit.start });
      cursor = isEdit ? from + hit.end : Math.max(cursor, from + hit.start);
    });
    if (found.length < 2) return none;
    var stop = paragraphStart(text, Math.min(found[found.length - 1].pos, found[found.length - 2].pos));
    if (!stop) return none;
    var keep = rows.length, loose = 0, late = [], before = text.slice(0, stop), after = text.slice(stop);
    found.some(function (f) { if (f.pos >= stop) { keep = f.i; return true; } loose = f.i + 1; return false; });
    rows.forEach(function (r, i) { if (i >= keep && isEditRow(r) && locate(before, r.a, 0, false) && !locate(after, r.a, 0, false)) late.push(i); });
    return { stop: stop, keep: keep, loose: loose, late: late };
  }

  // What marks an unfinished answer as still usable: the same prepared text, the same choice about paragraph
  // breaks, and the same written script. If any has changed, the next call starts from the top.
  function partialKey(prepared, written) { return textMark(prepared) + (repairParagraphs ? '.j.' : '.n.') + (written ? String(written.id || '') : ''); }
  // What the next call for a guide should send: from where in the prepared text, and which rows are already in hand.
  function editPlan(s, prepared, written) {
    var p = s.partial, key = partialKey(prepared, written);
    if (p && p.key === key && Array.isArray(p.rows) && p.at > 0 && p.at < prepared.length && prepared.slice(p.at - 2, p.at) === '\n\n') {
      return { key: key, at: p.at, rows: p.rows.slice(), unread: (p.unread || []).slice(), part: (Number(p.part) || 1) + 1 };
    }
    return { key: key, at: 0, rows: [], unread: [], part: 1 };
  }
  function percentDone(p) { return (p && p.of > 0) ? Math.max(1, Math.min(99, Math.round(100 * p.at / p.of))) : 0; }

  /* ------------------------------------------------------------------
     One guide, one call — SOURCE-OF-TRUTH 4.5, 4.6, 4.13.

     The page asks once and never again by itself. What it does next
     depends only on how the call ended:

       a finished answer     the guide becomes an Edited Transcript
       an unfinished one     what arrived is kept with the guide, which is
                             not marked Edited; the next call carries on
       stopped by the reader nothing new is kept; the guide is as it was
       nothing usable        the card says why, in plain words

     A guide that was already Edited or Final keeps that standing through
     anything short of a finished answer. Every attempt is written down
     with the guide, and stays there after a later success.
     ------------------------------------------------------------------ */

  var ATTEMPTS_MAX = 8;
  // The model tier every edit call asks for. 'default' is the balanced model. The quick one was measured on the live
  // page on 2026-12-02: it took 70 to 130 seconds before its first words whatever was sent, against a limit of about
  // 128 seconds, so half its calls came back empty.
  var EDIT_TIER = 'default';
  function newAttempt() {
    return { at: Date.now(), ms: 0, waitMs: 0, outcome: '', why: '', message: '', sent: 0, got: 0, rows: 0,
             applied: 0, held: 0, unplaced: 0, unreadable: 0, kept: 0, reach: 0, part: 1, tier: '' };
  }
  // Ends one attempt: writes it down with the guide and, when it did not finish, leaves the guide as 4.5 says.
  // `outcome` is 'ok', 'partial', 'cancelled', or the code of what failed; `why` is the code behind a 'partial'.
  // `waitMs` is the time until the first words arrived — the whole time, when none did.
  function closeAttempt(s, prior, att, outcome, why, err, firstText) {
    att.ms = Math.max(0, Date.now() - att.at);
    att.waitMs = firstText ? Math.max(0, firstText - att.at) : att.ms;
    att.outcome = outcome; att.why = why || '';
    att.message = (err && err.message != null) ? String(err.message).slice(0, 200) : '';
    s.attempts = (s.attempts || []).concat([att]).slice(-ATTEMPTS_MAX);
    // A redo that did not finish leaves a note on the card for this visit (4.5). The attempt itself is in the saved record.
    if (outcome === 'ok') delete s.redoNote; else if (prior.status === 'edited') s.redoNote = why || outcome;
    if (outcome === 'cancelled') { s.status = (!prior.status || prior.status === 'editing') ? 'draft' : prior.status; s.error = prior.error || null; }
    else if (outcome !== 'ok') {
      if (prior.status === 'edited') { s.status = 'edited'; s.error = null; }
      else { s.status = 'error'; s.error = editFailSentence(why || outcome); }
    }
    var code = why || outcome;
    return { outcome: outcome, code: code, halt: EDIT_HALTS.hasOwnProperty(code), ms: att.ms };
  }

  // The one-line summary on a card, counted from the result rather than written by the editor (section 5).
  function editSummary(c) {
    var bits = [];
    function add(n, one, many) { if (n) bits.push(n + ' ' + (n === 1 ? one : many)); }
    add(c.grammar, 'punctuation or grammar fix', 'punctuation and grammar fixes');
    add(c.misheard, 'misheard word or name', 'misheard words or names');
    add(c.verseFixes, 'mishearing fixed inside a verse', 'mishearings fixed inside a verse');
    add(c.joins, 'paragraph break closed', 'paragraph breaks closed');
    add(c.numbers, 'number written in digits', 'numbers written in digits');
    add(c.pronouns, 'pronoun for God capitalized', 'pronouns for God capitalized');
    add(c.verses, 'verse found', 'verses found');
    add(c.misquotes, 'quotation for the teacher', 'quotations for the teacher');
    add(c.nonsense, 'sentence to double-check', 'sentences to double-check');
    return bits.length ? bits.join(', ') + '.' : 'The edit pass found nothing to change.';
  }

  // Edits that cannot be placed are kept and shown for a hand check — never silently dropped, and never traded for a
  // full rewrite (which costs a whole script's worth of output and shows no edit table).
  // `written` is the guide's written script, when it has one: { id, title, text }. It travels in this same one call (4.6).
  // `hooks` may carry onText(chars), called as the answer arrives, and live(), which says whether the result is still wanted.
  // Resolves { outcome, code, halt, ms } and never rejects.
  function runEditOnSection(s, sample, signal, hooks, written) {
    hooks = (hooks && typeof hooks === 'object') ? hooks : {};
    var prior = s.before || { status: s.status, error: s.error || null };
    var att = newAttempt(), firstText = 0;
    function end(outcome, why, err) { return closeAttempt(s, prior, att, outcome, why, err, firstText); }
    if (s.raw.length > 55000) return Promise.resolve(end('too_long'));

    // The transcript as it stood when this pass began. Typing in it while the pass runs must leave the guide marked as changed since.
    var rawAtStart = s.raw, local = [], writtenNote = '', prepared, plan, prompt;
    try {
      if (written && written.error) { writtenNote = written.error; written = null; }
      if (written && !String(written.text || '').trim()) written = null;
      prepared = fixCapitals(fixBookNumbers(fixNames(fixReferences(mechanics(rawAtStart, local), local), local), local), local, true);
      // 4.12: the approved glossary terms that bear on this guide travel in the same one call (4.6).
      var gloss = { names: [], hints: [] };
      try { gloss = glossaryFor(s, prepared); } catch (err) { console.warn('Scriptorium: the glossary could not be used for this guide', err); }
      plan = editPlan(s, prepared, written);
      // An unfinished answer written against a transcript that has since changed is no use: this call starts from the top.
      if (!plan.at && s.partial) s.partial = null;
      prompt = buildEditsPrompt(s, prepared.slice(plan.at), written ? written.text : '', gloss, plan.at > 0);
    } catch (err) {
      console.error('Scriptorium: the page could not prepare a guide for the edit pass', err);
      return Promise.resolve(end('page_problem', '', err));
    }
    att.sent = prompt.length; att.part = plan.part;

    // The text form of the call, not the JSON one: the page gets the answer as it is written, whether it was cut
    // short, and whatever had arrived when a call failed. No time limit is set here; the platform has its own.
    // `effort: 'low'` asks for the least thinking: a call that is still thinking when the platform's time runs out
    // comes back with nothing (4.13). Where the platform does not take the option it is ignored.
    var options = { modelTier: EDIT_TIER, effort: 'low', cache: false, onText: function (update) {
      var text = (update && typeof update.text === 'string') ? update.text : '';
      if (!firstText && text) firstText = Date.now();
      if (hooks.onText) { try { hooks.onText(text.length); } catch (err) {} }
    } };
    if (signal) options.signal = signal;
    var call;
    try { call = Promise.resolve(sample(prompt, options)); } catch (err) { call = Promise.reject(err); }

    function settle(got) {
      var err = got.err, code = err ? ((typeof err.code === 'string' && err.code) ? err.code : 'page_problem') : '';
      att.got = got.text.length; att.tier = got.tier ? String(got.tier).slice(0, 20) : '';
      // The platform's message is for whoever looks after the page. The answer's text is never logged.
      if (code === 'cancelled') return end('cancelled');
      if (err) console.warn('Scriptorium: an edit call did not finish — ' + code + ': ' + String(err.message == null ? '' : err.message));
      if (code === 'page_problem') return end('page_problem', '', err);
      // Whatever arrived is read, whichever way the call ended — except a refusal, whose partial answer is withdrawn.
      var parsed = parseAnswer(code === 'refused' ? '' : got.text);
      att.rows = parsed.rows.length; att.unreadable = parsed.unreadable.length;

      // An answer that says it is finished but holds nothing the page could read has not edited anything: it is a
      // failure, and is shown as one, not passed off as a guide with nothing to change.
      if (err || got.truncated || !parsed.complete || (!parsed.rows.length && parsed.unreadable.length)) {
        var why = err ? code : got.truncated ? 'truncated' : parsed.format === 'json-salvaged' ? 'damaged' : parsed.rows.length ? 'no_end' : 'unreadable';
        if (!parsed.rows.length) return end(why, '', err);
        // Rows read out of JSON come list by list, not in the order of the transcript, so they cannot say how far
        // the answer got. Nothing from such an answer is kept.
        var sentText = prepared.slice(plan.at);
        var reach = parsed.format === 'rows' ? answerReach(parsed.rows, sentText) : { stop: 0, keep: 0, loose: 0, late: [] };
        var keptRows = parsed.rows.filter(function (r, i) { if (i >= reach.loose && i < reach.keep) r.u = 1; return i < reach.keep || reach.late.indexOf(i) !== -1; });
        var rows = plan.rows.concat(keptRows);
        if (!reach.stop || JSON.stringify(rows).length > PARTIAL_MAX_CHARS) return end(why, '', err);
        var unread = plan.unread.concat(parsed.unreadable.filter(function (t, i) { return parsed.unreadableAt[i] <= reach.keep; })).slice(0, UNREADABLE_MAX);
        s.partial = { key: plan.key, at: plan.at + reach.stop, of: prepared.length, part: plan.part, rows: rows, unread: unread };
        att.kept = keptRows.length; att.reach = percentDone(s.partial);
        return end('partial', why, err);
      }

      // A finished answer. The rows kept from an earlier, unfinished answer go on the part of the transcript they
      // were written for, and this answer's rows on the rest. The break between the two is the start of a paragraph,
      // and no edit crosses one. A kept row the page could not place may belong to the paragraph that was asked for
      // again: where this answer gives the same row, the kept one is dropped.
      var keptAll = plan.rows.filter(function (r) {
        return !r.u || !parsed.rows.some(function (f) { return f.k === r.k && f.a === r.a && f.b === r.b && (f.c || '') === (r.c || ''); });
      });
      var before = answerFromRows(keptAll), after = answerFromRows(parsed.rows);
      before.edits.concat(after.edits).forEach(function (e) { if (!written || e.source !== 'script') delete e.source; });
      // SOURCE-OF-TRUTH 6: a capital on a pronoun for God is made by the page, last, so none lands in a quotation (4.2).
      var fromEdits = holdPronounCapitals(before.edits).concat(holdPronounCapitals(after.edits));
      var g1 = guardEdits(before.edits, prepared), g2 = guardEdits(after.edits, prepared);                // 4.1: only what keeps the speaker's words
      var review = written ? scriptPunctuation(written.text) : null;                                      // 4.9: punctuation the written script already agrees with stays
      var r1 = applyEdits(prepared.slice(0, plan.at), g1.ok, review), r2 = applyEdits(prepared.slice(plan.at), g2.ok, review);
      var changed = r1.applied.concat(r2.applied), unplaced = r1.unapplied.concat(r2.unapplied), held = g1.held.concat(g2.held), kept = r1.held.concat(r2.held);
      changed.forEach(function (e) { if (e.source === 'script') e.note = (e.note ? e.note + ' — ' : '') + 'supported by the written script'; });
      var applied = local.concat(changed);
      var text = endSentences(fixCapitals(applyJoins(r1.text + r2.text, before.joins.concat(after.joins), applied, prepared), applied), applied);
      var verses = cleanVerses(before.verses.concat(after.verses));
      // Before the numbers, so the words the edit pass copied are still as it saw them. A fault here leaves the pronouns as they were.
      var pronouns = { made: 0, quoted: 0, lost: [] };
      try {
        var pronounRows = [];
        pronouns = capitalizePronouns(text, fromEdits, verses, pronounRows);
        text = pronouns.text; applied = applied.concat(pronounRows);
        // An edit that could not be placed is listed once, as the edit pass wrote it, not a second time for its capital.
        pronouns.lost.forEach(function (p) {
          var same = unplaced.filter(function (u) { return u.find === p.find; })[0];
          if (same) same.replace = p.replace; else unplaced.push(p);
        });
      } catch (err) { pronouns = { made: 0, quoted: 0, lost: [] }; console.warn('Scriptorium: the pronouns for God in this guide could not be capitalized', err); }
      // SOURCE-OF-TRUTH 6: numbers said outside a quotation are written in digits, and a numbered book in its form.
      // Last, because it needs to know where the quotations are. A fault here leaves the numbers as they were said.
      var numberRows = [];
      try { text = fixBookNumbers(writeNumbers(text, verses, numberRows), numberRows); applied = applied.concat(numberRows); }
      catch (err) { numberRows = []; console.warn('Scriptorium: the numbers in this guide could not be written in digits', err); }
      var nonsense = cleanNonsense(before.nonsensical.concat(after.nonsensical)), misquotes = cleanMisquotes(before.misquotes.concat(after.misquotes));
      var unreadable = plan.unread.concat(parsed.unreadable);
      var summary = editSummary({
        grammar: changed.filter(function (e) { return e.kind !== 'misheard' && e.kind !== 'verse-fix'; }).length,
        misheard: changed.filter(function (e) { return e.kind === 'misheard'; }).length,
        verseFixes: changed.filter(function (e) { return e.kind === 'verse-fix'; }).length,
        joins: applied.filter(function (e) { return e.kind === 'paragraph'; }).length,
        numbers: numberRows.length, pronouns: pronouns.made,
        verses: verses.length, misquotes: misquotes.length, nonsense: nonsense.length
      });
      if (unplaced.length > 2) summary += ' ' + unplaced.length + ' suggested changes could not be placed and are listed below for a hand check — Redo this one if that seems like too many.';
      if (held.length) summary += ' ' + held.length + ' suggested change' + plural(held.length) + ' would have altered the speaker’s words and ' + (held.length === 1 ? 'was' : 'were') + ' not applied — listed below.';
      if (kept.length) summary += ' ' + kept.length + ' suggested punctuation change' + plural(kept.length) + ' ' + (kept.length === 1 ? 'was' : 'were') + ' not applied, because the written script punctuates the passage the way the transcript already does — listed below.';
      if (pronouns.quoted) summary += ' ' + pronouns.quoted + ' pronoun' + plural(pronouns.quoted) + ' inside a quotation ' + (pronouns.quoted === 1 ? 'was' : 'were') + ' left as written there.';
      if (unreadable.length) summary += ' ' + unreadable.length + ' line' + plural(unreadable.length) + ' of the answer could not be read and ' + (unreadable.length === 1 ? 'was' : 'were') + ' not applied — listed below.';
      if (writtenNote) summary += ' ' + writtenNote;
      // 4.4: a guide put together from more than one answer says so. The editor sometimes goes back for a fix it had
      // passed; an answer that stopped may not have got to one, and the call that carried on never saw that part.
      if (plan.part > 1) summary += ' The answer came in ' + plan.part + ' parts, because an earlier call stopped part-way.';
      if (written) { var probe = Object.create(s); probe.verses = verses; noteWrittenRefs(probe, written.text); }   // 4.10: the reference the teacher wrote down
      att.applied = changed.length; att.held = held.length + kept.length; att.unplaced = unplaced.length; att.unreadable = unreadable.length;

      // Everything is worked out. Only now is the guide touched, so a fault anywhere above leaves it exactly as it was (4.5).
      clearApproval(s);                                                                    // new text is an Edited Transcript until a person approves it
      s.corrected = text; s.summary = summary; s.changeCount = applied.length;
      s.edits = applied; s.unapplied = unplaced;
      s.misheard = applied.filter(function (e) { return e.kind === 'misheard'; }).map(function (e) { return { heard: e.find, likely: e.replace, note: e.note }; });
      s.nonsensical = nonsense; s.verses = verses; s.method = 'edits';
      s.suggested = held.concat(kept); s.misquotes = misquotes; delete s.handDraft;
      s.unread = unreadable.slice(0, UNREADABLE_MAX).map(function (t) { return { text: t }; });
      s.writtenUsed = written ? { id: String(written.id || ''), title: String(written.title || '') } : null;
      s.partial = null;
      s.editedFromRaw = rawAtStart; s.status = 'edited'; s.editedAt = Date.now(); s.error = null; touchBook();
      return end('ok');
    }

    return call.then(function (res) {
      return { text: (res && typeof res.text === 'string') ? res.text : '', truncated: !!(res && res.truncated), tier: res && res.modelTierApplied };
    }, function (err) {
      return { err: err || {}, text: (err && typeof err.text === 'string') ? err.text : '' };
    }).then(function (got) {
      if (hooks.live && !hooks.live()) return { outcome: 'dropped', code: 'dropped', halt: false, ms: 0 };
      try { return settle(got); }
      catch (err) {
        // The answer arrived; the page failed to apply it. That is the page's fault, and the card says so.
        console.error('Scriptorium: the page could not apply an answer', err);
        return end('page_problem', '', err);
      }
    });
  }
