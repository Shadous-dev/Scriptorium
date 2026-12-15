/* 03-text.js — Locating and applying edits; verse quoting and block layout. */
  /* ==================================================================
     Text matching — applying the editor's changes, and finding verses
     ================================================================== */

  // A normalised copy of `text` (straight quotes, single spaces) plus a map from each
  // normalised index back to the original, so a loose match can still be applied exactly.
  function normIndex(text) {
    var norm = '', map = [], lastSpace = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i], c = ch.charCodeAt(0);
      if (c === 0x2018 || c === 0x2019 || c === 0x02BC) ch = "'";
      else if (c === 0x201C || c === 0x201D) ch = '"';
      else if (c === 0x00A0 || c === 0x200A || c === 0x2009 || /\s/.test(ch)) ch = ' ';
      if (ch === ' ') { if (lastSpace) continue; lastSpace = true; } else lastSpace = false;
      norm += ch; map.push(i);
    }
    return { norm: norm, map: map };
  }
  function normString(str) { return normIndex(String(str || '')).norm.trim(); }
  // The copy for the text last searched is kept, with its lower-case form once that is asked for: a guide's verses
  // are each looked for in the same text, and working the copy out again for every one is most of the cost.
  var normMemo = { text: null, index: null };
  function normIndexOfText(text) {
    if (normMemo.text !== text) { normMemo.text = text; normMemo.index = normIndex(text); }
    return normMemo.index;
  }

  // Find `needle` in `text` starting near `from`; exact first, then normalised. Returns {start,end} or null.
  function locate(text, needle, from, caseInsensitive) {
    needle = String(needle || ''); if (!needle) return null;
    var idx = text.indexOf(needle, from || 0);
    if (idx === -1 && from) idx = text.indexOf(needle);
    if (idx !== -1) return { start: idx, end: idx + needle.length };
    var n = normString(needle);
    if (!n) return null;
    var ni = normIndexOfText(text), hay = ni.norm, nd = n;
    if (caseInsensitive) { hay = ni.lower || (ni.lower = hay.toLowerCase()); nd = nd.toLowerCase(); }
    var nFrom = 0;
    if (from) { var lo = 0, hi = ni.map.length; while (lo < hi) { var mid = (lo + hi) >> 1; if (ni.map[mid] < from) lo = mid + 1; else hi = mid; } nFrom = lo; }
    var j = hay.indexOf(nd, nFrom);
    if (j === -1 && nFrom) j = hay.indexOf(nd);
    if (j === -1) return null;
    return { start: ni.map[j], end: ni.map[j + nd.length - 1] + 1 };
  }

  // Apply the editor's find/replace list in order. Edits that cannot be placed are returned separately.
  // `review`, when given, looks at each edit where it lands before it is made (scriptPunctuation in 10-edit-pipeline.js, 4.9).
  // It may hand back a replacement that leaves some of the transcript's punctuation as it was, with a row for each mark
  // it kept: those come back in `held`. A fault in it costs nothing: the edit is then made as it was given.
  function applyEdits(raw, edits, review) {
    var text = raw, cursor = 0, applied = [], unapplied = [], held = [];
    (edits || []).forEach(function (e) {
      var find = String((e && e.find) || ''), repl = String((e && e.replace) || '');
      if (!find || find === repl) return;
      var hit = locate(text, find, cursor, false);
      if (!hit) { unapplied.push({ find: find, replace: repl, kind: String((e && e.kind) || 'grammar'), note: String((e && e.note) || '') }); return; }
      var source = e && e.source === 'script' ? 'script' : '';
      if (review) {
        var verdict = null;
        try { verdict = review(text, hit, repl); } catch (err) { console.warn('Scriptorium: the written script could not be checked against this edit', err); }
        if (verdict && verdict.supported) source = 'script';
        if (verdict && verdict.held && verdict.held.length && typeof verdict.replace === 'string') {
          held = held.concat(verdict.held); repl = verdict.replace;
          if (repl === text.slice(hit.start, hit.end)) { cursor = hit.end; return; }     // nothing of the edit is left to make
        }
      }
      text = text.slice(0, hit.start) + repl + text.slice(hit.end);
      cursor = hit.start + repl.length;
      applied.push({ find: find, replace: repl, kind: String((e && e.kind) || 'grammar'), note: String((e && e.note) || '') });
      if (source === 'script') applied[applied.length - 1].source = 'script';            // 4.9: a change the written script supported says so
    });
    return { text: text, applied: applied, unapplied: unapplied, held: held };
  }

  /* ------------------------------------------------------------------
     Layout — the corrected prose plus the verses the editor found, laid
     out the way the finished scripts are published: every quoted verse in
     its own paragraph, in quotation marks, bold, set off as a block quote,
     with its reference after it. Derived from the saved text each time,
     so it is never baked into the script itself.
     ------------------------------------------------------------------ */

  function refLabel(v) {
    var c = String((v && v.canonical) || '').trim();
    if (!c) return '';
    if (v.confidence === 'low') { var m = c.match(/^(.*?\d+):/); return m ? m[1] + ':?' : c + '?'; }
    return c;
  }

  // One clean pair of double quotes around the verse; speech inside it in single quotes. The
  // transcript's own marks are often doubled, curly, or missing a partner, so the inner speech
  // quotes are re-balanced from their positions rather than trusted.
  //
  // The end of a verse is where the marks pile up: the speech inside it closes, the verse closes, and a
  // full stop or a second mark is often left outside (get up.'"  get up".  get up." "). So the end is
  // rebuilt rather than trusted: the verse's own closing punctuation, once; then one closing mark for the
  // speech inside it, if that speech is open.
  function normalizeVerseQuotes(inner) {
    inner = String(inner).trim().replace(/^(?:["“”]\s*)+/, '');
    var tail = inner.match(/[\s"“”'’.,!?…]*$/)[0], core = inner.slice(0, inner.length - tail.length);
    var own = tail.match(/^[.,!?…]+/), later = tail.match(/[.,!?…]/);
    var hadSingle = /['’]/.test(tail);
    inner = core + (own ? own[0] : later ? later[0] : '');
    var open = false, needLead = false, re = /["“”]/g, m;
    while ((m = re.exec(inner))) {
      var ch = m[0], prev = m.index ? inner[m.index - 1] : '';
      var isOpener = ch === '“' || (ch === '"' && (!prev || /[\s(:—–\-\[]/.test(prev)));
      if (isOpener) open = true; else { if (!open) needLead = true; open = false; }
    }
    inner = inner.replace(/[“”"]/g, "'");
    if (needLead) inner = "'" + inner;
    // A single mark found at the end closes speech that opened earlier in the verse. With nothing open it was a stray, and is dropped.
    if (open || (hadSingle && /(?:^|[\s(:—–\-\[])['‘](?=\S)/.test(inner))) inner = inner + "'";
    return '"' + inner + '"';
  }

  // SOURCE-OF-TRUTH 6: a verse read in part, where the teacher stopped in the middle of a sentence, closes with three
  // periods in place of the comma it stopped on: "We know that we have come to know him if..." A quotation that ends
  // on a full stop, a question mark or an exclamation mark is left as it is. Part of the layout only: the saved
  // transcript does not carry the periods.
  function trailOff(quoted) {
    var m = String(quoted).match(/^([\s\S]*?)([\s.,;:!?…—–-]*)((?:['’]?")?)$/);
    if (!m || !m[1] || /[.!?]/.test(m[2])) return quoted;
    return m[1] + '...' + m[3];
  }

  function isUncertain(v) { return v.confidence === 'low' || !v.canonical; }

  /* ---- Finding a run of words that is nearly there — SOURCE-OF-TRUTH 6 ----
     Words are compared, not characters: punctuation and capitals are set aside, and a number counts the same
     as a word or as a digit ("two" and "2"). Nothing here changes the text. It only says where a run of words is. */

  var WORD_NUMBERS = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
    eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19',
    twenty: '20', thirty: '30', forty: '40', fifty: '50', sixty: '60', seventy: '70', eighty: '80', ninety: '90' };
  function matchKey(word) {
    var key = String(word).toLowerCase().replace(/[^a-z0-9]/g, '');
    return Object.prototype.hasOwnProperty.call(WORD_NUMBERS, key) ? WORD_NUMBERS[key] : key;
  }
  // Every word of `text` with where it is: [{ key, start, end }]. A hyphen or a dash parts two words.
  function wordsOf(text) {
    var out = [], re = /[^\s—–-]+/g, m;
    while ((m = re.exec(text))) {
      var key = matchKey(m[0]);
      if (!key) continue;                                               // nothing but punctuation
      var lead = m[0].match(/^[^A-Za-z0-9]*/)[0].length, trail = m[0].match(/[^A-Za-z0-9]*$/)[0].length;
      out.push({ key: key, start: m.index + lead, end: m.index + m[0].length - trail });
    }
    return out;
  }
  var wordsMemo = { text: null, words: null };                          // a card asks about one text many times over
  function wordsOfText(text) {
    if (wordsMemo.text !== text) wordsMemo = { text: text, words: wordsOf(text) };
    return wordsMemo.words;
  }
  // How many words of a run may be wrong: none of a short run, one of four to seven, two of eight or more.
  function wordsAllowed(n) { return n < 4 ? 0 : n < 8 ? 1 : 2; }

  // The run of words between characters `from` and `to` of `text` that is closest to `needle`: the same words in
  // the same order, with at most wordsAllowed of them different, missing, added, or swapped with the next one.
  // Returns { start, end, missed } in characters — `missed` is how many words were off — or null. The closest
  // run wins; of two equally close, the earlier.
  function nearWords(text, needle, from, to) {
    var need = wordsOf(String(needle || '')).map(function (w) { return w.key; }), n = need.length;
    if (!n) return null;
    var allowed = wordsAllowed(n), words = wordsOfText(text), best = null;
    // dist[i]: the fewest words off between the first i words of the needle and some run of the text ending at
    // the word just read; begin[i]: the word that run starts on. One column for each word of the text.
    // Three columns are kept and used in turn, so a long text costs no more memory than a short one.
    var dist = new Array(n + 1), begin = new Array(n + 1), dist2 = null, begin2 = null, prevKey = null, i;
    var spareD = new Array(n + 1), spareB = new Array(n + 1);
    var lo = 0, hi = words.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (words[mid].start < from) lo = mid + 1; else hi = mid; }
    var j = lo;
    for (i = 0; i <= n; i++) { dist[i] = i; begin[i] = j; }
    for (; j < words.length && words[j].end <= to; j++) {
      var key = words[j].key, d = spareD, b = spareB;
      d[0] = 0; b[0] = j + 1;
      for (i = 1; i <= n; i++) {
        var best1 = dist[i - 1] + (need[i - 1] === key ? 0 : 1), from1 = begin[i - 1];          // this word for that one
        if (d[i - 1] + 1 < best1) { best1 = d[i - 1] + 1; from1 = b[i - 1]; }                     // a word of the needle is not in the text
        if (dist[i] + 1 < best1) { best1 = dist[i] + 1; from1 = begin[i]; }                       // the text has a word the needle has not
        if (i > 1 && dist2 && need[i - 1] === prevKey && need[i - 2] === key && need[i - 1] !== key && dist2[i - 2] + 1 < best1) { best1 = dist2[i - 2] + 1; from1 = begin2[i - 2]; }   // two words changed places
        d[i] = best1; b[i] = from1;
      }
      // The same run can be read two ways when its last word is off: as a word short, or with the next word standing in
      // for it. A misheard last word is the commoner cause, so the reading as long as the needle is kept.
      var longer = best && d[n] === best.missed && b[n] === best.first && Math.abs(j - b[n] + 1 - n) < Math.abs(best.last - best.first + 1 - n);
      if (d[n] <= allowed && b[n] <= j && (!best || d[n] < best.missed || longer)) best = { first: b[n], last: j, missed: d[n] };
      spareD = dist2 || new Array(n + 1); spareB = begin2 || new Array(n + 1);
      dist2 = dist; begin2 = begin; dist = d; begin = b; prevKey = key;
      if (best && !best.missed) break;
    }
    if (!best) return null;
    return { start: words[best.first].start, end: words[best.last].end, missed: best.missed };
  }

  // Where a verse sits in the corrected text. New results carry two short anchors (the first
  // and last few words); older saved results carry the whole quote. Either way the text itself
  // is the source — the span is found here, not re-typed by the editor.
  //
  // SOURCE-OF-TRUTH 6: the anchors are the verse as it would read after the editor's own changes. Where the page
  // held one of those back, or the speaker read the verse a little differently, they are not in the text exactly,
  // and the verse is then placed by the closest match (nearWords). `loose` on the result says so.
  var VERSE_REACH = 2500;              // characters: a verse's last words are looked for no further than this from its first
  function verseSpan(text, v, from) {
    if (v.startsWith) {
      var loose = false;
      var head = locate(text, v.startsWith, from || 0, true);
      if (!head) {
        head = nearWords(text, v.startsWith, from || 0, text.length) || (from ? nearWords(text, v.startsWith, 0, text.length) : null);
        if (!head) return null;
        if (head.missed) loose = true;
      }
      if (!v.endsWith) return null;
      var tail = locate(text, v.endsWith, head.start, true);
      if (!tail || tail.start < head.start || tail.end - head.start > VERSE_REACH) {
        tail = nearWords(text, v.endsWith, head.start, head.start + VERSE_REACH);
        if (!tail) return null;
        if (tail.missed) loose = true;
      }
      return loose ? { start: head.start, end: tail.end, loose: true } : { start: head.start, end: tail.end };
    }
    var quote = String(v.quote || ''); if (!quote) return null;
    var q = locate(text, quote, from || 0, true);
    if (!q && quote.length > 60) {
      var h = locate(text, quote.slice(0, 50), from || 0, true);
      if (h) q = { start: h.start, end: Math.min(text.length, h.start + quote.length) };
    }
    return q;
  }

  function layoutBlocks(s) {
    var text = tameSpaces(s.corrected || '');
    var hits = [], cursor = 0;
    (s.verses || []).forEach(function (v, vi) {
      // Verses are listed in order, so each is looked for after the one before it: two that open with the
      // same words ("Jesus answered and said") are then two places in the text, not the first one twice.
      var q = v && verseSpan(text, v, cursor); if (!q) return;
      var st = q.start, en = q.end;
      // Opening marks that belong to the verse: the quote marks right before it, and one left a space away.
      while (st > 0 && (/["“]/.test(text[st - 1]) || (/['‘]/.test(text[st - 1]) && (st === 1 || /[\s"“(—]/.test(text[st - 2]))))) st--;
      var lead = text.slice(0, st).match(/(?:^|[\s(])(["“'‘]+[ \t]+)$/);
      if (lead) st -= lead[1].length;
      // Closing marks that belong to the verse: the run of marks right after it — the ' and the " in
      // «get up.'" The dead man sat up» — and a stray one left a space away. A mark that opens the next
      // quotation is followed by a letter, and is left where it is.
      // Punctuation hard against the last word is that word's, even when the anchor stopped short of it.
      var stop = text.slice(en).match(/^[.,;:!?…]+/);
      if (stop) en += stop[0].length;
      var close = text.slice(en).match(/^(?:[ \t]*["”'’])+(?=[\s.,;:!?)]|$)/);
      if (close) en += close[0].length; else { while (en < text.length && /["”]/.test(text[en])) en++; }
      // Absorb a reference the speaker or an earlier pass already put after the quote.
      var tail = text.slice(en).match(/^\s*\(([1-3]?\s?[A-Za-z]+\.?\s+\d+(?::\d+(?:[-–]\d+)?)?)\)/);
      if (tail) en += tail[0].length;
      // A full stop or comma left outside the closing mark goes with the verse, not at the head of the next paragraph.
      if ((close || tail) && /^[.,](?=\s|$)/.test(text.slice(en))) en += 1;
      hits.push({ start: st, end: en, verse: v, index: vi, loose: !!q.loose });
      cursor = Math.max(cursor, en);
    });
    hits.sort(function (a, b) { return a.start - b.start; });
    var kept = []; hits.forEach(function (h) { var last = kept[kept.length - 1]; if (!last || h.start >= last.end) kept.push(h); });

    var blocks = [], pos = 0;
    function prose(chunk) {
      chunk.split(/\n\s*\n/).forEach(function (p) {
        p = p.replace(/\s*\n\s*/g, ' ').replace(/[ \t]+/g, ' ').trim();
        // A quote mark with a space after it opens nothing, and one with a space before it closes nothing: both are
        // left-overs from around a verse. They are dropped here, and so is a paragraph that is nothing but marks.
        p = p.replace(/^(?:["“”'‘’]+\s+)+/, '').replace(/(?:\s+["“”'‘’]+)+$/, '');
        if (p && !/^["“”'‘’.,\s]*$/.test(p)) blocks.push({ type: 'p', text: p });
      });
    }
    kept.forEach(function (h) {
      prose(text.slice(pos, h.start));
      var inner = text.slice(h.start, h.end).replace(/\s*\(([1-3]?\s?[A-Za-z]+\.?\s+\d+(?::\d+(?:[-–]\d+)?)?)\)[.,]?\s*$/, '').replace(/\s*\n+\s*/g, ' ').replace(/[ \t]+/g, ' ').trim();
      // Strip whatever quote marks the transcript had around the verse (doubled, curly, mismatched),
      // turn any double quotes still inside it into single quotes for the speech within the verse,
      // then wrap the whole verse in one clean pair of double quotes.
      inner = normalizeVerseQuotes(inner);
      if (h.verse.partial === true) inner = trailOff(inner);
      blocks.push({ type: 'verse', text: inner, ref: refLabel(h.verse), uncertain: isUncertain(h.verse), note: String(h.verse.note || ''), index: h.index });
      if (h.loose) blocks[blocks.length - 1].loose = true;                // placed by the closest match: the card says so (6)
      pos = h.end;
    });
    prose(text.slice(pos));
    return shareReferences(blocks, s.verses && s.verses.length ? refChecks(s) : []);
  }

  // SOURCE-OF-TRUTH 6: verses read one straight after another share one reference. Each keeps its own paragraph;
  // the reference follows the last of them and covers them all — (John 13:21-22), not one after every verse.
  // A run is verses in order in one chapter, with none skipped and nothing of the teacher's between them, each with
  // a reference the tool is sure of — not one the edit pass doubted, nor one the page's own checks (refChecks)
  // disagree with. Anything else is left exactly as it was. Only what is shown changes: every
  // verse in s.verses keeps its own reference, which is what the card's list of quotations shows and changes.
  function shareReferences(blocks, checks) {
    var run = [];
    function close() {
      if (run.length > 1) {
        var first = run[0].ref, last = run[run.length - 1].ref;
        var whole = formatRef({ book: first.book, chapter: first.chapter, verse: first.verse, endChapter: 0, endVerse: last.endVerse || last.verse });
        if (whole) run.forEach(function (r, i) { r.block.ref = i === run.length - 1 ? whole : ''; });
      }
      run = [];
    }
    blocks.forEach(function (b) {
      var flagged = b.type === 'verse' && checks && checks[b.index] && checks[b.index].issues.length;
      var ref = b.type === 'verse' && !b.uncertain && !flagged && b.ref ? parseRef(b.ref) : null;
      if (ref && (!ref.verse || ref.endChapter)) ref = null;           // a whole chapter, or a passage that runs into the next one
      var prev = run.length ? run[run.length - 1].ref : null;
      if (ref && prev && ref.book === prev.book && ref.chapter === prev.chapter && ref.verse === (prev.endVerse || prev.verse) + 1) { run.push({ block: b, ref: ref }); return; }
      close();
      if (ref) run.push({ block: b, ref: ref });
    });
    close();
    return blocks;
  }

  var DOC_GAP = '<p>&nbsp;</p>'; // an empty paragraph: the one thing Google keeps as a visible blank line
  function blocksToHtml(blocks, forDoc) {
    return blocks.map(function (b) {
      if (b.type === 'verse') {
        var line = esc(b.text) + (b.ref ? ' (' + esc(b.ref) + ')' : '');
        return forDoc ? '<blockquote><p><b>' + line + '</b></p></blockquote>' : '<blockquote class="verse-block' + (b.uncertain ? ' is-uncertain' : '') + '"><strong>' + line + '</strong></blockquote>';
      }
      return '<p>' + esc(b.text) + '</p>';
    }).join(forDoc ? DOC_GAP : '');
  }
  function blocksToPlain(blocks) {
    return blocks.map(function (b) { return b.type === 'verse' ? b.text + (b.ref ? ' (' + b.ref + ')' : '') : b.text; }).join('\n\n');
  }

  /* ------------------------------------------------------------------
     Hand edits — SOURCE-OF-TRUTH 4.4. A person may correct the finished
     script by hand, and every such change is listed like any other.
     ------------------------------------------------------------------ */

  // The before/after rows for a hand edit: one row per run of words that changed, each with a word of context in front.
  function handEditRows(before, after) {
    var a = String(before).match(/\S+/g) || [], b = String(after).match(/\S+/g) || [];
    function clip(text) { text = String(text).replace(/\s+/g, ' ').trim(); return text.length > 80 ? text.slice(0, 78) + '…' : text; }
    var pairs = matchWords(a, b, 2000), rows = [], pa = -1, pb = -1;
    if (!pairs) return [{ find: clip(before), replace: clip(after), kind: 'hand', note: 'rewritten by hand' }];
    function gap(toA, toB) {
      if (toA - pa <= 1 && toB - pb <= 1) return;
      var lead = pa >= 0 ? a[pa] + ' ' : '';
      rows.push({ find: clip(lead + a.slice(pa + 1, toA).join(' ')), replace: clip(lead + b.slice(pb + 1, toB).join(' ')), kind: 'hand', note: 'changed by hand' });
    }
    pairs.forEach(function (p) { gap(p[0], p[1]); pa = p[0]; pb = p[1]; });
    gap(a.length, b.length);
    if (!rows.length && String(before) !== String(after)) rows.push({ find: 'paragraph breaks or spacing', replace: '', kind: 'hand', note: 'changed by hand' });
    if (rows.length > 40) rows = rows.slice(0, 40).concat([{ find: '(' + (rows.length - 40) + ' more)', replace: '', kind: 'hand', note: 'further changes by hand' }]);
    return rows;
  }
