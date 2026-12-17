/* 04-render.js — All HTML rendering, plus focus-preserving repaints. */
  /* ==================================================================
     Rendering
     ================================================================== */

  function statusLabel(s) {
    if (s.status === 'editing') return 'Editing…';
    if (editWaiting(s.id)) return 'Waiting its turn';
    if (s.status === 'edited') {
      if (isStale(s)) return (s.approvedAt ? 'Approved earlier' : 'Edited') + ' — 1st Draft changed since';
      return isFinal(s) ? 'Final · approved ' + relTime(s.approvedAt) : 'Edited ' + relTime(s.editedAt);
    }
    if (s.status === 'error') return 'Needs attention';
    return s.raw.trim() ? '1st Draft — not yet edited' : 'No transcript yet';
  }
  // The class is chosen from a fixed list, never built from the stored word: what is saved for a guide's status
  // comes from the shared store, and anything from there is text to show, not markup to trust.
  var CHIP_CLASSES = { draft: 'chip-draft', editing: 'chip-editing', edited: 'chip-edited', error: 'chip-error' };
  function chipClass(s) { return editWaiting(s.id) ? 'chip-editing' : (s.status === 'edited' && isStale(s)) ? 'chip-stale' : isFinal(s) ? 'chip-final' : (CHIP_CLASSES.hasOwnProperty(s.status) ? CHIP_CLASSES[s.status] : 'chip-draft'); }
  // A chip that tells the time ("Edited 3 minutes ago") says which moment it counts from, so it can be kept truthful without a repaint.
  function chipClock(s) {
    if (s.status !== 'edited' || isStale(s) || editWaiting(s.id)) return null;
    return isFinal(s) ? { ts: s.approvedAt, prefix: 'Final · approved ' } : s.editedAt ? { ts: s.editedAt, prefix: 'Edited ' } : null;
  }

  function changeTable(rows, h1, h2, kept) {
    var why = rows.some(function (m) { return m.note; });
    return '<table class="misheard-table' + (kept ? ' is-kept' : '') + '"><thead><tr><th>' + h1 + '</th><th>' + h2 + '</th>' + (why ? '<th>Why</th>' : '') + '</tr></thead><tbody>' +
      rows.map(function (m) { return '<tr><td class="mono was">' + esc(m.find != null ? m.find : m.heard) + '</td><td class="mono now">' + esc(m.replace != null ? m.replace : m.likely) + '</td>' + (why ? '<td>' + esc(m.note || '') + '</td>' : '') + '</tr>'; }).join('') +
      '</tbody></table>';
  }

  function renderSectionDetails(s, blocks) {
    var edits = s.edits || [];
    var misheardRows = edits.length ? edits.filter(function (e) { return e.kind === 'misheard'; }) : (s.misheard || []);
    var verseFixRows = edits.filter(function (e) { return e.kind === 'verse-fix'; });
    var handRows = edits.filter(function (e) { return e.kind === 'hand'; });
    var pronounRows = edits.filter(function (e) { return e.kind === PRONOUN_KIND; });
    var grammarRows = edits.filter(function (e) { return e.kind !== 'misheard' && e.kind !== 'verse-fix' && e.kind !== 'hand' && e.kind !== PRONOUN_KIND; });
    var misheardHtml = misheardRows.length ? '<div class="detail-block"><h4>Words that may have been misheard</h4>' + changeTable(misheardRows, 'Heard as', 'Likely meant') + '</div>' : '';
    var verseFixHtml = verseFixRows.length ? '<div class="detail-block"><h4>Mishearings fixed inside a verse</h4>' + changeTable(verseFixRows, 'Transcript had', 'Corrected to') + '</div>' : '';
    var joinCount = grammarRows.filter(function (e) { return e.kind === 'paragraph'; }).length;
    var cueCount = grammarRows.filter(function (e) { return e.kind === 'cue'; }).length;
    var capCount = grammarRows.filter(function (e) { return e.kind === 'capitalization'; }).length;
    var grammarHtml = grammarRows.length ? '<details class="detail-block detail-fold"><summary>' + grammarRows.length + ' grammar, punctuation &amp; paragraph change' + plural(grammarRows.length) + (joinCount ? ' (' + joinCount + ' paragraph' + plural(joinCount) + ' joined)' : '') + (cueCount ? ' (stage cues removed)' : '') + (capCount ? ' (' + capCount + ' capitalization fix' + (capCount === 1 ? '' : 'es') + ')' : '') + '</summary>' + changeTable(grammarRows, 'Before', 'After') + '</details>' : '';
    // SOURCE-OF-TRUTH 6, 4.4: each capital on a pronoun for God is shown by itself, so one on the wrong "he" can be seen.
    var pronounHtml = pronounRows.length ? '<details class="detail-block detail-fold"><summary>' + pronounRows.length + ' place' + plural(pronounRows.length) + ' where a pronoun for God was capitalized</summary>' +
      '<p class="hint">Only in the speaker’s own words, never inside a quotation. If one of these is not God, Jesus or the Holy Spirit, change it back with Edit by hand.</p>' +
      changeTable(pronounRows, 'Before', 'After') + '</details>' : '';
    var unappliedHtml = (s.unapplied && s.unapplied.length) ? '<div class="detail-block"><h4>Suggested but couldn’t be placed — check by hand</h4>' + changeTable(s.unapplied, 'Looked for', 'Wanted to make it') + '</div>' : '';
    var placed = blocks.filter(function (b) { return b.type === 'verse'; }).length;
    var checks = refChecks(s), toCheck = flaggedRefs(s), sid = escAttr(s.id);
    var places = versePlaces(blocks), nearly = Object.keys(places).filter(function (k) { return places[k] === 'loose'; }).length;
    var versesHtml = (s.verses && s.verses.length) ?
      '<div class="detail-block"><h4>Scripture used — ' + placed + ' of ' + s.verses.length + ' set in bold' + (placed < s.verses.length ? ' · ' + (s.verses.length - placed) + ' not placed, marked below' : '') +
      (nearly ? ' · ' + nearly + ' placed by the closest match' : '') +
      (toCheck ? ' · ' + toCheck + ' reference' + plural(toCheck) + ' to check' : '') + '</h4>' +
      '<p class="detail-note">Each reference is checked against the chapter this guide is on, what was said aloud, and the written script when there is one. Nothing is changed unless you choose it.</p>' +
      '<ul class="verse-list">' +
      s.verses.map(function (v, i) {
        var q = v.startsWith ? v.startsWith + ' … ' + v.endsWith : String(v.quote || '');
        var short = q.length > 90 ? q.slice(0, 88).replace(/\s+\S*$/, '') + '…' : q;
        var check = checks[i], unsure = isUncertain(v), flagged = unsure || check.issues.length > 0;
        var at = ' data-id="' + sid + '" data-i="' + i + '"';
        var label;
        if (refEdit && refEdit.id === s.id && refEdit.i === i) {
          label = '<input class="ref-input" data-ref-input type="text" value="' + escAttr(v.canonical || '') + '" placeholder="Luke 24:1" aria-label="Reference for this quotation">' +
            '<span class="ref-actions"><button type="button" class="link-btn" data-action="ref-save">Save</button><button type="button" class="link-btn" data-action="ref-cancel">Cancel</button></span>';
        } else {
          label = (v.canonical ? esc(refLabel(v)) : '<em>reference unknown — check</em>') +
            '<button type="button" class="link-btn ref-change" data-action="ref-edit"' + at + '>Change</button>';
        }
        if (v.reference) label += '<span class="verse-spoken">spoken: ' + esc(v.reference) + '</span>';
        if (v.written) label += '<span class="verse-spoken">written script: ' + esc(v.written) + '</span>';
        var notes = (unsure ? [v.note || (v.canonical ? 'Not sure of this reference.' : 'Could not work out the reference.')] : []).concat(check.issues);
        var warn = notes.length ? '<span class="verse-warn">' + esc(notes.join(' ')) + '</span>' : '';
        var picks = check.suggestions.length ? '<span class="verse-picks">' + check.suggestions.map(function (g) {
          return '<button type="button" class="copy-btn" data-action="use-ref"' + at + ' data-ref="' + escAttr(g.ref) + '">Use ' + esc(g.ref) + '</button><span class="verse-why">from ' + esc(g.why) + '</span>';
        }).join('') + '</span>' : '';
        // SOURCE-OF-TRUTH 6: whether the verse is set off is said by itself, apart from anything about its reference.
        var place = places[i], placing = '';
        if (spanEdit && spanEdit.id === s.id && spanEdit.i === i) {
          placing = '<span class="verse-place"><label class="verse-place-label">First words of the verse, as they stand in the transcript<input class="ref-input" data-span-first type="text" value="' + escAttr(v.startsWith || '') + '"></label>' +
            '<label class="verse-place-label">Its last words<input class="ref-input" data-span-last type="text" value="' + escAttr(v.endsWith || '') + '"></label>' +
            '<span class="ref-actions"><button type="button" class="link-btn" data-action="span-save">Set in bold</button><button type="button" class="link-btn" data-action="span-cancel">Cancel</button></span></span>';
        } else if (!place) {
          placing = '<span class="verse-warn verse-unplaced">Not set in bold: the page could not find these words in the transcript. This is separate from the reference.' +
            ' <button type="button" class="link-btn" data-action="span-edit"' + at + '>Place it by hand</button></span>';
        } else if (place === 'loose') {
          placing = '<span class="verse-near">Set in bold by its closest match, because the words above are not in the transcript exactly. Check where it starts and ends.' +
            ' <button type="button" class="link-btn" data-action="span-edit"' + at + '>Change its words</button></span>';
        }
        var settled = flagged ? '' : v.byHand ? '<span class="verse-ok">set by hand</span>' : check.confirmed === 'written' ? '<span class="verse-ok">agrees with the written script</span>' : '';
        return '<li' + (flagged ? ' class="is-uncertain"' : '') + '><span class="verse-ref">' + label + '</span><span class="verse-quote">“' + esc(short) + '”' + warn + picks + settled + placing + '</span></li>';
      }).join('') + '</ul></div>' : '';
    var nonsenseHtml = (s.nonsensical && s.nonsensical.length) ?
      '<div class="detail-block"><h4>Doesn’t quite make sense</h4><ul class="flag-list">' +
      s.nonsensical.map(function (n) { return '<li><span class="mono flag-quote">“' + esc(n.original) + '”</span><span class="flag-issue">' + esc(n.issue) + '</span></li>'; }).join('') +
      '</ul></div>' : '';
    var misquotes = s.misquotes || [], suggested = s.suggested || [];
    var misquotesHtml = misquotes.length ?
      '<div class="detail-block"><h4>For the teacher — a quotation that may not match the verse</h4>' +
      '<p class="detail-note">Left exactly as spoken. Checked against the NIV and ESV from memory, not looked up — confirm before raising it.</p><ul class="flag-list">' +
      misquotes.map(function (q) { return '<li><span class="mono flag-quote">“' + esc(q.said) + '”</span><span class="flag-issue">' + (q.reference ? esc(q.reference) + ' reads: ' : 'The verse reads: ') + esc(q.verse || 'not given') + '</span></li>'; }).join('') +
      '</ul></div>' : '';
    // 4.9: a mark the written script already agrees with is left alone, and that is a different reason from changing the speaker's words.
    var scriptKept = suggested.filter(function (e) { return e && e.kind === SCRIPT_KEPT; });
    suggested = suggested.filter(function (e) { return !e || e.kind !== SCRIPT_KEPT; });
    var suggestedHtml = (suggested.length ?
      '<div class="detail-block"><h4>Suggested but not applied — it would change the speaker’s words</h4>' +
      '<p class="detail-note">The transcript still reads as spoken. If one of these is right, make it with Edit by hand.</p>' +
      changeTable(suggested, 'Transcript says', 'Suggested', true) + '</div>' : '') +
      (scriptKept.length ?
      '<div class="detail-block"><h4>Punctuation left as it was — the written script has it the same way</h4>' +
      '<p class="detail-note">Here the transcript follows the written script word for word and is punctuated as the teacher wrote it, so the suggested change was not made. If one of these is right after all, make it with Edit by hand.</p>' +
      changeTable(scriptKept.map(function (e) { return { find: e.find, replace: e.replace }; }), 'Transcript says', 'Suggested', true) + '</div>' : '');
    var handHtml = handRows.length ? '<div class="detail-block"><h4>Changed by hand</h4>' + changeTable(handRows.map(function (r) { return { find: r.find, replace: r.replace, note: /^reference/.test(r.note || '') ? r.note : '' }; }), 'Before', 'After') + '</div>' : '';
    // 4.13: a line of the answer that came back damaged costs that line, and the card says so.
    var unread = s.unread || [];
    var unreadHtml = unread.length ?
      '<div class="detail-block"><h4>Lines of the answer the page could not read — not applied</h4>' +
      '<p class="detail-note">Each line of the edit pass’s answer is one change. These came back damaged, so nothing was done with them. If one looks like a fix that matters, make it with Edit by hand, or use Redo this one.</p><ul class="flag-list">' +
      unread.map(function (u) { return '<li><span class="mono flag-quote">' + esc(u.text) + '</span></li>'; }).join('') + '</ul></div>' : '';
    var timing = attemptsLine(s);
    return '<div class="section-details"><p class="section-summary">' + esc(s.summary || '') + '</p>' + (timing ? '<p class="attempt-line">' + esc(timing) + '</p>' : '') +
      versesHtml + misquotesHtml + misheardHtml + verseFixHtml + suggestedHtml + nonsenseHtml + unappliedHtml + unreadHtml + handHtml + pronounHtml + grammarHtml + '</div>';
  }

  /* ---- What the edit calls for a guide did — SOURCE-OF-TRUTH 4.13 ---- */

  function secs(ms) { return Math.max(1, Math.round((Number(ms) || 0) / 1000)).toLocaleString('en-US') + ' s'; }
  function minutes(ms) {
    var s = Math.round((Number(ms) || 0) / 1000), m = Math.floor(s / 60);
    return m ? m + ' min' + (s % 60 ? ' ' + (s % 60) + ' s' : '') : Math.max(1, s) + ' s';
  }
  // The quiet line under a card's summary: how long the edit took, and whether tries before it did not finish.
  function attemptsLine(s) {
    var list = s.attempts || [], i = list.length - 1, earlier = [];
    while (i >= 0 && list[i].outcome !== 'ok') i -= 1;
    if (i < 0) return '';
    for (var j = i - 1; j >= 0 && list[j].outcome !== 'ok'; j--) if (list[j].outcome !== 'cancelled') earlier.push(list[j]);
    var line = 'Edited in ' + secs(list[i].ms) + (list[i].part > 1 ? ', carrying on from where an earlier try stopped' : '') + '.';
    if (!earlier.length) return line;
    var why = editFailSentence(earlier[0].why || earlier[0].outcome) + '.';
    if (earlier.length === 1) return line + ' 1 earlier try ' + (earlier[0].outcome === 'partial' ? 'stopped part-way: ' : 'failed: ') + why;
    return line + ' ' + earlier.length + ' earlier tries did not finish. The last of them: ' + why;
  }
  // Every call on record for this guide, newest first, folded away. The numbers are what make a slow or failing
  // pass explainable afterwards. The platform's own message is not shown here: it is in the saved record.
  function attemptsFold(s) {
    var list = s.attempts || [];
    if (!list.length) return '';
    return '<details class="detail-block detail-fold"><summary>' + list.length + ' edit call' + plural(list.length) + ' on record for this guide</summary><ul class="attempt-list">' +
      list.slice().reverse().map(function (a) {
        var ended = a.outcome === 'ok' ? 'finished' :
          a.outcome === 'partial' ? 'stopped part-way (about ' + a.reach + '% done): ' + editFailSentence(a.why) :
          a.outcome === 'cancelled' ? 'stopped by a person' : 'failed: ' + editFailSentence(a.outcome);
        var bits = ['took ' + secs(a.ms)];
        if (a.got) bits.push('first words after ' + secs(a.waitMs));
        bits.push(a.sent.toLocaleString('en-US') + ' characters sent, ' + a.got.toLocaleString('en-US') + ' back');
        bits.push(a.rows + ' row' + plural(a.rows) + ' read' + (a.outcome === 'ok' ? ' (' + a.applied + ' applied, ' + a.held + ' held back, ' + a.unplaced + ' not placed)' : a.outcome === 'partial' ? ' (' + a.kept + ' kept)' : '') + (a.unreadable ? ', ' + a.unreadable + ' not readable' : ''));
        if (a.part > 1) bits.push('part ' + a.part + ' of the transcript');
        if (a.lite) bits.push('sent without the written script');       // a try recorded by 1.8.1 or 1.8.2, which left it out after an empty answer
        if (a.tier && a.tier !== EDIT_TIER) bits.push('answered by the “' + a.tier + '” model tier');
        var code = a.outcome === 'ok' || a.outcome === 'cancelled' ? '' : (a.why || a.outcome);
        return '<li><span data-ts="' + Number(a.at) + '">' + esc(relTime(a.at)) + '</span> — ' + esc(ended) + ' · ' + esc(bits.join(' · ')) + (code ? ' <span class="attempt-code">' + esc(code) + '</span>' : '') + '</li>';
      }).join('') + '</ul></details>';
  }
  // Whether what an unfinished answer left can still be carried on: only if the transcript it was written against,
  // and the written script it was checked against, are the same now.
  function partialHolds(s) {
    if (!s.partial) return false;
    try {
      var m = matchWritten(s), sink = [];
      return s.partial.key === partialKey(fixCapitals(fixNames(fixReferences(mechanics(s.raw, sink), sink), sink), sink, true), m ? { id: m.entry.id } : null);
    } catch (err) { return false; }
  }
  // A guide the edit pass could not finish, and has never finished: what happened, and the way on.
  function editErrorHtml(s, id, waiting) {
    var again = waiting ? 'It is waiting its turn to be tried again.' : '<button type="button" class="link-btn" data-action="redo-section" data-id="' + id + '">Try again</button>';
    if (s.error === '__stopped__') return '<p class="section-error">Stopped before this one finished. ' + again + '</p>';       // saved that way by an earlier version
    if (!s.partial) return '<p class="section-error">Couldn’t edit this one: ' + esc(s.error || 'unknown error') + '. ' + again + '</p>';
    return '<p class="section-error">Stopped part-way (about ' + percentDone(s.partial) + '% done): ' + esc(s.error || 'the answer did not finish') + '. ' + again +
      (waiting ? '' : partialHolds(s) ? ' picks up from where it stopped.' : ' starts again from the top, because the transcript or its written script has changed since.') + '</p>';
  }
  // 4.5: a redo that did not finish leaves an Edited or Final Transcript as it was, and the card says so.
  function redoNoteHtml(s, id, waiting) {
    if (!s.partial && !s.redoNote) return '';
    var last = (s.attempts || [])[(s.attempts || []).length - 1] || {};
    var code = s.redoNote || last.why || last.outcome || '';
    var kept = ' The ' + stageName(s) + ' here is the earlier one, kept as it was.';
    if (!s.partial) return '<p class="redo-note">' + esc((code === 'cancelled' ? 'The last redo was stopped before it finished.' : 'The last redo did not finish: ' + editFailSentence(code) + '.') + kept) + '</p>';
    return '<p class="redo-note">' + esc('The last redo stopped part-way (about ' + percentDone(s.partial) + '% done)' + (code && code !== 'ok' && code !== 'cancelled' ? ': ' + editFailSentence(code) : '') + '.' + kept) +
      (waiting ? '' : ' Redo this one ' + (partialHolds(s) ? 'picks up from where it stopped' : 'starts again from the top, because the transcript or its written script has changed since') +
        ', or <button type="button" class="link-btn" data-action="drop-partial" data-id="' + id + '">keep this one as it is</button>.') + '</p>';
  }

  function sectionMeta(s) {
    if (s.status !== 'edited') return '';
    var bits = [];
    if (s.verses && s.verses.length) {
      var unsure = flaggedRefs(s);
      bits.push(s.verses.length + ' verse' + plural(s.verses.length) + (unsure ? ' (' + unsure + ' to check)' : ''));
    }
    if (s.misheard && s.misheard.length) bits.push(s.misheard.length + ' misheard');
    if (s.nonsensical && s.nonsensical.length) bits.push(s.nonsensical.length + ' to check');
    if (s.suggested && s.suggested.length) bits.push(s.suggested.length + ' not applied');
    if (s.misquotes && s.misquotes.length) bits.push(s.misquotes.length + ' for the teacher');
    return bits.join(' · ');
  }

  // One guide whose saved data cannot be drawn must not take the whole book off the screen with it.
  function renderSectionSafe(s) {
    try { return renderSection(s); }
    catch (err) {
      console.warn('Scriptorium: a guide could not be shown', err);
      return '<article class="section-card" data-section="' + escAttr(s && s.id) + '"><p class="section-error">“' + esc((s && s.name) || 'This guide') +
        '” holds something the page can’t show. Its saved data may have been changed from outside the Scriptorium. Nothing has been deleted; tell whoever looks after the Scriptorium.</p></article>';
    }
  }
  function renderSection(s) {
    var isCollapsed = !!collapsed[s.id], clock = chipClock(s), id = escAttr(s.id);
    var head =
      '<div class="section-head">' +
      '<button type="button" class="collapse-btn" data-action="toggle-collapse" data-id="' + id + '" aria-label="' + (isCollapsed ? 'Expand' : 'Collapse') + '" title="' + (isCollapsed ? 'Expand' : 'Collapse') + '">' + (isCollapsed ? '▸' : '▾') + '</button>' +
      '<input class="section-name" data-field="name" data-id="' + id + '" type="text" placeholder="e.g. Job – Chapter 2" value="' + escAttr(s.name) + '" aria-label="Audio guide name">' +
      (isCollapsed && sectionMeta(s) ? '<span class="section-meta">' + esc(sectionMeta(s)) + '</span>' : '') +
      scriptBadge(s) +
      '<span class="chip ' + chipClass(s) + '"' + (clock ? ' data-ts="' + Number(clock.ts) + '" data-prefix="' + escAttr(clock.prefix) + '"' : '') + '>' + esc(statusLabel(s)) + '</span>' +
            '<button type="button" class="icon-btn icon-trash" data-action="remove-section" data-id="' + id + '" aria-label="Delete this guide" title="Delete this guide. It asks first, and a deleted guide can be put back for three days.">' + TRASH_ICON + '</button>' +
      '</div>';
    if (isCollapsed) return '<article class="section-card is-collapsed" data-section="' + id + '">' + head + '</article>';

    var blocks = s.corrected ? layoutBlocks(s) : [];
    if (s.corrected && s.verses && s.verses.length) {
      var checks = refChecks(s);                       // a reference the checks disagree with is marked on the page, like one the edit pass was unsure of
      blocks.forEach(function (b) { if (b.type === 'verse' && checks[b.index] && checks[b.index].issues.length) b.uncertain = true; });
    }
    var corrected = s.corrected ? blocksToHtml(blocks, false) : 'Not edited yet — click “Edit All Guides” above.';
    var staleText = 'The 1st Draft Transcript has changed since this was edited — run Edit again to refresh it.';
    var extra = '', waiting = editWaiting(s.id);
    if (s.status === 'edited') {
      extra = (isStale(s) ? '<p class="stale-note">' + staleText + '</p>' : '') +
        redoNoteHtml(s, id, waiting) +
        renderSectionDetails(s, blocks) + attemptsFold(s) +
        '<p class="redo-line">' + (waiting ? 'Waiting its turn to be edited again.' : '<button type="button" class="link-btn" data-action="redo-section" data-id="' + id + '">Redo this one</button>') + '</p>';
    }
    // While the call is out, one line says how it is going. It is kept up to date by changing its text alone (paintEditProgress).
    if (s.status === 'editing') extra = '<p class="edit-progress" data-edit-progress="' + id + '">' + esc(editProgressText(editCall(s.id))) + '</p>';
    else if (s.status === 'error') extra = editErrorHtml(s, id, waiting) + attemptsFold(s);

    // The right-hand pane names the stage the guide has reached, and carries the one step that moves it on.
    var final = isFinal(s), actions = '';
    if (s.handDraft != null) {
      actions = '<span class="pane-actions"><button type="button" class="copy-btn" data-action="hand-cancel" data-id="' + id + '">Cancel</button><button type="button" class="copy-btn is-primary" data-action="hand-save" data-id="' + id + '">Save changes</button></span>';
    } else if (s.corrected) {
      actions = '<span class="pane-actions">' +
        '<button type="button" class="copy-btn" data-action="hand-edit" data-id="' + id + '" title="Make a small correction yourself. Each change is listed below."' + (s.status === 'editing' || waiting ? ' disabled' : '') + '>Edit by hand</button>' +
        '<button type="button" class="copy-btn" data-action="copy-corrected" data-id="' + id + '" title="Copies the transcript with bold verses and block quotes, ready to paste">Copy for YouVersion</button>' +
        (s.status !== 'edited' ? '' : final
          ? '<button type="button" class="copy-btn" data-action="unapprove" data-id="' + id + '" title="Take this back to an Edited Transcript">Undo approval</button>'
          : '<button type="button" class="copy-btn is-approve" data-action="approve" data-id="' + id + '" title="You have reviewed the changes below. Only a Final Transcript goes into the Google Doc.">Approve as Final</button>') +
        '</span>';
    }
    var stage = !s.corrected ? 'Edited Transcript' : stageName(s);
    return (
      '<article class="section-card' + (final ? ' is-final' : '') + '" data-section="' + id + '">' + head +
      renderWrittenLine(s) +
      '<div class="section-body">' +
      '<div class="pane"><div class="pane-head"><label>1st Draft Transcript <span class="pane-sub">what Descript heard</span></label></div>' +
      '<textarea data-field="raw" data-id="' + id + '" rows="8" placeholder="Paste the Descript transcript here — e.g. &quot;So Eli who answered and said, so far said unto Job…&quot;">' + esc(s.raw) + '</textarea></div>' +
      '<div class="pane pane-corrected"><div class="pane-head"><label>' + stage + (final ? ' <span class="pane-sub">approved — goes into the Google Doc</span>' : s.corrected ? ' <span class="pane-sub">not yet approved</span>' : '') + '</label>' + actions + '</div>' +
      (s.handDraft != null ?
        '<textarea data-field="handDraft" data-id="' + id + '" rows="8" aria-label="Edited Transcript, editable">' + esc(s.handDraft) + '</textarea>' +
        '<p class="hand-hint">For small corrections the edit pass missed. Keep the speaker’s words as spoken. Every change you save is listed under “Changed by hand”, and carries into the Google Doc and the caption files.' + (final ? ' Saving a change takes this back to an Edited Transcript until it is approved again.' : '') + '</p>' :
        '<div class="corrected-output' + (s.corrected ? ' is-blocks' : ' is-empty') + '">' + corrected + '</div>') + '</div>' +
      '</div>' + renderCaptionFold(s) + extra +
      '</article>'
    );
  }

  function renderOverview() {
    if (!state.lastEditAt) return '';
    var rows = state.sections.map(function (s) {
      var detail;
      if (s.status === 'edited') {
        var unsureRefs = flaggedRefs(s);
        detail = (isFinal(s) ? 'Final · ' : 'Edited · ') + (s.verses || []).length + ' verse' + plural((s.verses || []).length) + (unsureRefs ? ' (' + unsureRefs + ' reference' + plural(unsureRefs) + ' to check)' : '') + ', ' + s.misheard.length + ' misheard word' + plural(s.misheard.length) + ', ' + s.nonsensical.length + ' sentence' + plural(s.nonsensical.length) + ' to double-check' + (isStale(s) ? ' — 1st Draft changed since' : '');
      }
      else if (s.status === 'error' && s.error === '__stopped__') detail = 'stopped before finishing';
      else if (s.status === 'error' && s.partial) detail = 'stopped part-way, about ' + percentDone(s.partial) + '% done (' + esc(s.error || 'the answer did not finish') + ')';
      else if (s.status === 'error') detail = 'couldn’t be edited (' + esc(s.error || 'error') + ')';
      else if (!s.raw.trim()) detail = 'no transcript yet';
      else detail = 'not yet edited';
      if (s.status === 'edited' && s.partial) detail += ' — a redo of it stopped part-way';
      return '<li><strong>' + esc(s.name || 'Untitled guide') + '</strong> — ' + detail + '</li>';
    }).join('');
    return '<section class="overview"><h3>Overview — last edit pass <span data-ts="' + state.lastEditAt + '">' + esc(relTime(state.lastEditAt)) + '</span></h3>' + passLineHtml() + '<ul class="overview-list">' + rows + '</ul></section>';
  }
  // How the last pass went as a whole (4.13): how many guides, how long, and how many did not finish.
  function passLineHtml() {
    var p = state.lastPass;
    if (!p || !p.guides) return '';
    var bits = [p.guides + ' guide' + plural(p.guides) + ' in ' + minutes(p.ms), p.ok + ' edited'];
    if (p.median) bits.push('a typical guide took ' + secs(p.median) + ' (the median)');
    if (p.partial) bits.push(p.partial + ' stopped part-way');
    if (p.failed) bits.push(p.failed + ' failed');
    if (p.stopped) bits.push(p.stopped + ' stopped by a person');
    if (p.halted) bits.push('the pass ended early: ' + editFailSentence(p.halted));
    return '<p class="overview-pass">' + esc('That pass: ' + bits.join(' · ') + '.') + '</p>';
  }

  function statusSummary() {
    var total = state.sections.length;
    var edited = state.sections.filter(function (s) { return s.status === 'edited'; }).length;
    var errored = state.sections.filter(function (s) { return s.status === 'error'; }).length;
    var finals = state.sections.filter(isFinal).length;
    if (dbStatus === 'loading') return 'Loading your saved guides…';
    if (editState) {
      var activeNow = state.sections.filter(function (s) { return s.status === 'editing'; }).length, waitingNow = (editState.queue || []).length;
      if (editState.stopped) return editState.done + ' of ' + editState.total + ' done in this pass — stopping…';
      return editState.done + ' of ' + editState.total + ' done in this pass — editing ' + activeNow + ' now' + (waitingNow ? ', ' + waitingNow + ' waiting ' + (waitingNow === 1 ? 'its' : 'their') + ' turn' : '') + '…';
    }
    var line = total + ' guide' + plural(total) + ' · ' + edited + ' edited · ' + finals + ' final';
    if (errored) line += ' · ' + errored + ' needs attention';
    return line;
  }

  // Where the book's caption files stand, in one sentence, so the export button never surprises.
  function captionsLine() {
    var all = state.sections.length, n = captionsReadyCount();
    if (!n) return 'No guide has caption files ready yet. A guide needs its timed captions from Descript and the edit pass run.';
    return n + ' of ' + all + ' guide' + plural(all) + ' ' + (n === 1 ? 'has' : 'have') + ' caption files ready.';
  }

  function renderDocResult() {
    if (state.docResult) {
      if (state.docResult.method === 'pending') return '<p class="doc-result" id="doc-progress">' + esc(state.docResult.progress || 'Building your Google Doc…') + '</p>';
      if (state.docResult.method === 'drive') {
        var docNote = state.docResult.note ? ' ' + esc(state.docResult.note) : '';
        if (state.docResult.tabs != null) {
          var tabsFailed = state.docResult.failed ? ' ' + state.docResult.failed + ' could not be written (' + esc((state.docResult.failedNames || []).join(', ')) + '). Their tabs are there but empty: create the Doc again to get them all.' : '';
          return '<p class="doc-result">Created one Doc in your Google Drive with ' + state.docResult.tabs + ' tab' + plural(state.docResult.tabs) + ', one for each guide' +
            (state.docResult.url ? ' — <a href="' + escAttr(state.docResult.url) + '" target="_blank" rel="noopener">open the doc</a>' : '') + '.' + tabsFailed + '</p>';
        }
        if (state.docResult.count != null) {
          var failedNote = state.docResult.failed ? ' ' + state.docResult.failed + ' could not be created — try again for those.' : '';
          return '<p class="doc-result">Created ' + state.docResult.count + ' Doc' + plural(state.docResult.count) + (state.docResult.chosen ? ' in the folder you chose' : ' in a new folder in your Google Drive') +
            (state.docResult.url ? ' — <a href="' + escAttr(state.docResult.url) + '" target="_blank" rel="noopener">open the folder</a>' : '') + '.' + esc(failedNote) + '</p>';
        }
        return '<p class="doc-result">Created in your Google Drive' + (state.docResult.url ? ' — <a href="' + escAttr(state.docResult.url) + '" target="_blank" rel="noopener">open the doc</a>' : '') + '.' + docNote + '</p>';
      }
      if (state.docResult.method === 'download') return '<p class="doc-result">Saved the Final Transcripts as a file — open it with Google Docs (File › Open, or drag it into Drive) to keep editing there.</p>';
      return '<p class="doc-result is-error">' + esc(state.docResult.message || 'Something went wrong.') + '</p>';
    }
    if (state.lastDoc && state.lastDoc.url) {
      return '<p class="doc-link-line">Last created <span data-ts="' + state.lastDoc.at + '">' + esc(relTime(state.lastDoc.at)) + '</span> — <a href="' + escAttr(state.lastDoc.url) + '" target="_blank" rel="noopener">' + (state.lastDoc.kind === 'folder' ? 'open the folder of Docs' : 'open the Google Doc') + '</a>.</p>';
    }
    return '';
  }

  // The trash can on each card. Drawn, not typed, so it looks the same on every device.
  var TRASH_ICON = '<svg class="trash-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false"><path d="M2.5 4.5h11M6.5 4.5V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1.5M4 4.5l.6 8.1a1.5 1.5 0 0 0 1.5 1.4h3.8a1.5 1.5 0 0 0 1.5-1.4l.6-8.1M6.7 7v4.5M9.3 7v4.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function renderModal() {
    if (!confirmState) return '';
    return (
      '<div class="modal-backdrop" data-action="confirm-cancel" role="dialog" aria-modal="true" aria-label="' + escAttr(confirmState.title) + '">' +
      '<div class="modal-card" data-stop-click>' +
      '<h2 class="modal-title">' + esc(confirmState.title) + '</h2>' +
      '<p class="modal-body">' + esc(confirmState.body) + '</p>' +
      (confirmState.warn ? '<p class="modal-warn">' + esc(confirmState.warn) + '</p>' : '') +
      '<div class="modal-actions">' +
      '<button type="button" class="btn btn-ghost" data-action="confirm-cancel">' + esc(confirmState.cancelLabel || 'Cancel') + '</button>' +
      '<button type="button" class="btn ' + (confirmState.confirmClass || 'btn-danger') + '" data-action="confirm-ok">' + esc(confirmState.confirmLabel) + '</button>' +
      '</div></div></div>'
    );
  }

  function renderSkeleton() {
    var card = '<div class="skeleton-card" aria-hidden="true"><div class="skeleton-line w40"></div><div class="skeleton-line tall"></div></div>';
    return '<div class="sections">' + card + card + card + '</div>';
  }

  function saveStateLabel() {
    if (dbStatus !== 'ready') return '';
    if (savesInFlight > 0 || Object.keys(pendingSaves).length || Object.keys(pendingCaptionSaves).length || metaTimer) return 'Saving…';
    return everSaved ? 'All changes saved' : '';
  }

  function versionLine() { return '<p class="version-line">The Scriptorium ' + esc(VERSION) + '</p>'; }

  function noticeHtml() {
    var notice = '';
    if (dbStatus === 'unavailable') notice = '<p class="notice notice-warn">Saved work can’t be reached in this view, so anything you change here won’t be kept. Reload the page, or open the artifact from your Claude gallery.</p>';
    else if (saveError) notice = '<p class="notice notice-warn">' + esc(saveError) + '</p>';
    if (flash) notice += '<div class="notice notice-info"><span>' + esc(flash) + '</span><button type="button" class="notice-dismiss" data-action="dismiss-flash" aria-label="Dismiss">×</button></div>';
    return notice;
  }

  /* ---- The front page's folders: Old Testament, New Testament, and everything else ----
     A book is put in its folder by its title, with nothing for anyone to set: "1-Corinthians", "titus" and
     "Song of Solomon" are each recognised as the book of the Bible they name. A title that is not a book of
     the Bible ("Advent w/ Luke", an untitled book) goes under Other. Inside the two Testaments the books are in
     the Bible's own order. Which folders are open is remembered for each reader, in their own browser. ---- */

  var SHELVES = [{ key: 'ot', name: 'Old Testament' }, { key: 'nt', name: 'New Testament' }, { key: 'other', name: 'Other books and plans' }];
  var shelfOpen = prefGet('shelves', null);      // { ot, nt, other } once the reader has opened or closed one
  // Where a book belongs: { shelf, at } with `at` its place in the Bible's order.
  function bookShelf(title) {
    var text = String(title || '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(), name = bookName(text);
    if (!name) { var found = findBook(text); if (found && found.start === 0) name = found.book; }
    var at = name ? Object.keys(CHAPTERS).indexOf(name) : -1;
    return at < 0 ? { shelf: 'other', at: 999 } : { shelf: at < 39 ? 'ot' : 'nt', at: at };
  }
  function shelvedBooks() {
    var out = { ot: [], nt: [], other: [] };
    library.forEach(function (b) { var where = bookShelf(b.title); out[where.shelf].push({ book: b, at: where.at }); });
    ['ot', 'nt'].forEach(function (k) { out[k].sort(function (x, y) { return (x.at - y.at) || (y.book.at - x.book.at); }); });
    return out;
  }
  // Until the reader has chosen, the folder holding the book worked on most recently is the open one.
  function shelfIsOpen(key, shelves) {
    if (shelfOpen && typeof shelfOpen === 'object' && typeof shelfOpen[key] === 'boolean') return shelfOpen[key];
    var newest = library[0], home = newest ? bookShelf(newest.title).shelf : '';
    return key === home || SHELVES.filter(function (s) { return shelves[s.key].length; }).length === 1 && shelves[key].length > 0;
  }
  function setShelfOpen(key, open) {
    var shelves = shelvedBooks(), next = {};
    SHELVES.forEach(function (s) { next[s.key] = s.key === key ? !!open : shelfIsOpen(s.key, shelves); });
    shelfOpen = next; prefSet('shelves', next);
  }
  function renderShelves() {
    var shelves = shelvedBooks();
    return '<div class="shelves">' + SHELVES.map(function (s) {
      var rows = shelves[s.key];
      if (s.key === 'other' && !rows.length) return '';
      var guides = rows.reduce(function (n, r) { return n + r.book.scripts; }, 0), finals = rows.reduce(function (n, r) { return n + r.book.finals; }, 0);
      var bits = [rows.length + ' book' + plural(rows.length)];
      if (rows.length) bits.push(guides + ' guide' + plural(guides), finals + ' final');
      return '<details class="shelf" data-fold="shelf-' + s.key + '"' + (shelfIsOpen(s.key, shelves) ? ' open' : '') + '>' +
        '<summary><span class="shelf-name">' + esc(s.name) + '</span><span class="shelf-meta">' + esc(bits.join(' · ')) + '</span></summary>' +
        (rows.length ? '<div class="book-list">' + rows.map(function (r) { return renderBookRow(r.book); }).join('') + '</div>'
          : '<p class="library-empty">No ' + esc(s.name) + ' books yet. A book lands here by itself when its title is a book of the ' + esc(s.name) + '.</p>') +
        '</details>';
    }).join('') + '</div>';
  }

  function renderBookRow(b) {
    var busy = deletingBook === b.id;
    var bits = [b.scripts + ' guide' + plural(b.scripts)];
    if (b.scripts) bits.push(b.edited + ' edited', b.finals + ' final');
    if (b.at) bits.push('last worked on ' + relTime(b.at));
    return '<article class="book-row' + (busy ? ' is-busy' : '') + '">' +
      '<button type="button" class="book-open" data-action="open-book" data-id="' + escAttr(b.id) + '"' + (busy ? ' disabled' : '') + '>' +
      '<span class="book-name' + (b.title ? '' : ' is-untitled') + '">' + esc(b.title || 'Untitled book') + '</span>' +
      '<span class="book-meta">' + esc(busy ? 'Moving…' : bits.join(' · ')) + '</span></button>' +
      '<button type="button" class="link-btn book-delete" data-action="delete-book" data-id="' + escAttr(b.id) + '"' + (busy ? ' disabled' : '') + '>Delete</button>' +
      '</article>';
  }

  // The front page: every book the team has, each one its own workbench.
  function renderLibrary() {
    var loading = dbStatus === 'loading';
    return (
      '<div class="wrap">' +
      '<header class="hero">' +
      '<p class="eyebrow">Through the Word · Transcript Workbench</p>' +
      '<h1 class="library-title">The Scriptorium</h1>' +
      '<p class="dek">Turn Descript’s 1st Draft Transcript of each audio guide into a clean, accurate Final Transcript and searchable caption files, checked against what the teacher wrote. Every book below is shared with the whole team: open one to pick up where anyone left off.</p>' +
      '</header>' +
      noticeHtml() +
      '<div class="action-bar">' +
      '<div class="bar-group"><button type="button" class="btn btn-add" data-action="new-book"' + (loading ? ' disabled' : '') + '>+ New Book</button>' +
      '<button type="button" class="btn" data-action="go-written"' + (loading ? ' disabled' : '') + ' title="What each teacher wrote before recording, kept as a reference">Written Scripts' + (writtenIndex.length ? ' (' + writtenIndex.length + ')' : '') + '</button>' +
      '<button type="button" class="btn" data-action="go-glossary"' + (loading ? ' disabled' : '') + ' title="Bible names and terms, and the ways Descript has misheard them">Glossary' + (approvedTerms().length ? ' (' + approvedTerms().length + ')' : '') + '</button></div>' +
      '<p class="status-line">' + (loading ? 'Loading the team’s books…' : library.length + ' book' + plural(library.length)) + '</p>' +
      '</div>' +
      (loading ? renderSkeleton() :
        library.length ? renderShelves() :
        '<p class="library-empty">No books yet. Start one with <strong>+ New Book</strong> — everyone on the team will see it here.</p>') +
      (loading ? '' : renderRemovedBooks()) +
      versionLine() +
      '</div>' + renderModal()
    );
  }

  function renderApp() { return view === 'library' ? renderLibrary() : view === 'written' ? renderWritten() : view === 'glossary' ? renderGlossary() : renderBook(); }

  function renderBook() {
    var loading = dbStatus === 'loading';
    var anyEdited = state.sections.some(function (s) { return s.status === 'edited'; });
    var editRunning = !!editState || state.sections.some(function (s) { return s.status === 'editing'; });
    var pending = !!(state.docResult && state.docResult.method === 'pending');
    var hasAnything = state.sections.some(function (s) { return s.raw.trim() || s.name.trim(); });
    var toEdit = state.sections.filter(needsEdit).length;
    var anyCollapsible = state.sections.some(function (s) { return s.status === 'edited' && !collapsed[s.id]; });
    var anyCollapsed = state.sections.some(function (s) { return collapsed[s.id]; });
    var editedCount = state.sections.filter(function (s) { return s.status === 'edited'; }).length, finalCount = state.sections.filter(isFinal).length;
    var concludeDisabled = (!finalCount || editRunning || pending || loading) ? ' disabled' : '';
    var dis = loading ? ' disabled' : '';
    var pulling = !!(pull && pull.step === 'pulling');
    var anyCaptions = state.sections.some(function (s) { return s.status === 'edited' && (s.captions || '').trim(); });
    var renames = loading ? 0 : descriptRenames().length;      // pulled guides whose name is not their Descript project's name

    var notice = noticeHtml();

    var editLabel = editRunning ? 'Editing…' : (toEdit && toEdit < state.sections.length ? 'Edit ' + toEdit + ' Guide' + plural(toEdit) : 'Edit All Guides');
    var saveLabel = saveStateLabel();

    return (
      '<div class="wrap">' +
      (dbRoot ? '<p class="back-line"><button type="button" class="link-btn" data-action="go-library">← All books</button></p>' : '') +
      '<header class="hero">' +
      '<p class="eyebrow">Through the Word · Transcript Workbench</p>' +
      '<input class="title-field" data-field="bookTitle" type="text" placeholder="Untitled book or plan" value="' + escAttr(state.bookTitle) + '" aria-label="Book or plan title"' + dis + '>' +
      '<p class="dek">Turn Descript’s 1st Draft Transcript of each audio guide into a clean, accurate Final Transcript — grammar fixed, misheard names caught, nothing about how it sounds changed.</p>' +
      '</header>' +
      '<details class="tip"><summary>How this works</summary><ol>' +
      '<li>Click <strong>Pull from Descript</strong> and pick the audio guides to bring in. Each gets a card below, named exactly as its Descript project is, with its <strong>1st Draft Transcript</strong> (what Descript heard) and its timed captions. Or paste a transcript into a card by hand — use <strong>+ Add Guide</strong> for as many as the plan needs.</li>' +
      '<li>List any names or terms Descript’s AI likely misheard under <strong>Words to Search For</strong>. Terms the team has approved in the <strong>Glossary</strong> (on the front page) are passed along by themselves.</li>' +
      '<li>If the teacher’s <strong>written script</strong> has been added (front page › Written Scripts), each card says which one it is matched to. It is a reference only: evidence for a misheard word, a question mark, or where a sentence ends. The transcript is never changed to match it. A guide with no written script is still edited in full: <strong>Edit All Guides</strong> names the guides that have none and asks before it starts.</li>' +
      '<li>Click <strong>Edit All Guides</strong> to fix grammar, catch misheard words, and flag anything that still doesn’t make sense. The result is the <strong>Edited Transcript</strong>. Bible verses and their references come back in <strong>bold</strong> — their wording is left alone apart from misheard words, which are listed separately. Each finished guide is saved on its own, so you can stop and resume anytime.</li>' +
      '<li>The edit pass may only fix punctuation, capitals and words Descript misheard. Anything that would change the speaker’s words is listed as a suggestion and <strong>not applied</strong>, and a quotation that may not match the verse is listed <strong>for the teacher</strong>. For a small fix of your own, use <strong>Edit by hand</strong>.</li>' +
      '<li>Check the scripture. Every reference is checked against the chapter the guide is on, what was said aloud, and the written script. Where one looks wrong, the likelier references are listed — click one to use it, or <strong>Change</strong> to type your own.</li>' +
      '<li>When you have reviewed a guide, click <strong>Approve as Final</strong>. That makes it the <strong>Final Transcript</strong>. Changing it afterwards takes it back to Edited until it is approved again.</li>' +
      '<li>Click <strong>Create Google Doc</strong> — one Doc with a tab for each guide, one Doc with a page for each guide, or one Doc per guide in a folder. Only Final Transcripts go in. <strong>Copy for YouVersion</strong> works on any Edited or Final Transcript, with the verses already formatted. <strong>Download</strong>, under it, saves the Final Transcripts as a PDF or a web page, as one file or one for each guide.</li>' +
      '<li>For searchable captions, use <strong>Download .srt + .vtt</strong> under <strong>Timed captions for search</strong> on a guide once it is edited, or <strong>Download all caption files</strong> at the bottom for the whole book, as .srt, .vtt or both. Every file carries the corrected words on Descript’s timings.</li>' +
      '</ol></details>' +
      '<section class="search-panel"><label for="wordsToSearchFor">Words to Search For</label>' +
      '<p class="hint">Names or terms Descript’s AI probably didn’t recognize — e.g. Elihu, Eliphaz, Zophar, Bildad, Leviathan. List them and the edit pass will watch for homophones of each.</p>' +
      '<textarea id="wordsToSearchFor" data-field="wordsToSearchFor" rows="2" placeholder="Elihu, Eliphaz, Zophar, Bildad, Behemoth, Leviathan…"' + dis + '>' + esc(state.wordsToSearchFor) + '</textarea>' + glossaryLine() + '</section>' +
      notice +
      '<div class="action-bar">' +
      '<div class="bar-group">' +
      '<button type="button" class="btn btn-add" data-action="add-section"' + dis + '>+ Add Guide</button>' +
      '<button type="button" class="btn" data-action="pull-descript"' + (loading || editRunning || pulling || dbStatus === 'unavailable' ? ' disabled' : '') + '>Pull from Descript</button>' +
      '<button type="button" class="btn btn-quiet-danger" data-action="clear-all"' + (loading || editRunning || pulling || clearing || !hasAnything ? ' disabled' : '') + '>' + (clearing ? 'Clearing…' : 'Clear All') + '</button>' +
      (anyCollapsible ? '<button type="button" class="btn btn-ghost btn-sm" data-action="collapse-edited"' + dis + '>Collapse edited</button>' : '') +
      (anyCollapsed ? '<button type="button" class="btn btn-ghost btn-sm" data-action="expand-all"' + dis + '>Expand all</button>' : '') +
      (renames || renaming ? '<button type="button" class="btn btn-ghost btn-sm" data-action="descript-names" title="Give each guide pulled from Descript its project’s exact name, to match the CMS. You are asked first."' + (editRunning || pulling || clearing || renaming ? ' disabled' : '') + '>' + (renaming ? 'Saving names…' : 'Use Descript names (' + renames + ')') + '</button>' : '') +
      '</div>' +
      '<p class="status-line">' + esc(statusSummary()) + '</p>' +
      '<p class="save-state' + (saveLabel === 'Saving…' ? ' is-saving' : '') + '" id="save-state">' + esc(saveLabel) + '</p>' +
      '<div class="action-bar-end">' +
      '<label class="speed-pick" title="Close paragraph breaks that fall mid-thought (Descript breaks on pauses)"><input type="checkbox" data-action="set-repair"' + (repairParagraphs ? ' checked' : '') + (editRunning ? ' disabled' : '') + '> Fix mid-thought breaks</label>' +
      '<label class="speed-pick" title="How many guides to edit at the same time">Speed <select data-action="set-concurrency"' + (editRunning ? ' disabled' : '') + '><option value="1"' + (concurrency === 1 ? ' selected' : '') + '>1 at a time</option><option value="2"' + (concurrency === 2 ? ' selected' : '') + '>2 at a time</option></select></label>' +
      '<button type="button" class="btn btn-edit" data-action="edit-all"' + (editRunning || loading || pulling ? ' disabled' : '') + '>' + editLabel + '</button>' +
      (editRunning ? '<button type="button" class="btn btn-ghost" data-action="stop-edit"' + (editState && editState.stopped ? ' title="Still waiting for a call to stop. Click again to let go of it."' : '') + '>' + (editState && editState.stopped ? 'Stopping…' : 'Stop') + '</button>' : '') + '</div>' +
      '</div>' +
      (loading ? renderSkeleton() :
        renderPull() +
        renderScriptSummary() +
        renderOverview() +
        '<div class="sections">' + state.sections.map(renderSectionSafe).join('') + '</div>' +
        renderRemovedGuides() +
        '<footer class="conclude-bar">' +
        '<p class="approve-prompt">Turn the Final Transcripts into a Google Doc</p>' +
        '<p class="hint conclude-note">' + (finalCount
          ? finalCount + ' of ' + state.sections.length + ' guide' + plural(state.sections.length) + ' ' + (finalCount === 1 ? 'is' : 'are') + ' approved as a Final Transcript' + (editedCount > finalCount ? ', and ' + (editedCount - finalCount) + ' edited guide' + plural(editedCount - finalCount) + ' still wait' + (editedCount - finalCount === 1 ? 's' : '') + ' for approval' : '') + '.'
          : 'No guide is approved yet. Review an Edited Transcript, then click Approve as Final on its card.') +
        ' Only Final Transcripts go into the Google Doc.</p>' +
        '<div class="conclude-row">' +
        '<button type="button" class="btn btn-conclude" data-action="conclude"' + concludeDisabled + '>' + (docMode === 'perScript' ? 'Create Google Docs' : 'Create Google Doc') + '</button>' +
        '<label class="speed-pick"><select data-action="set-docmode"' + (pending ? ' disabled' : '') + '><option value="tabs"' + (docMode === 'tabs' ? ' selected' : '') + '>One Doc, a tab for each guide</option><option value="one"' + (docMode === 'one' ? ' selected' : '') + '>One Doc, a page for each guide</option><option value="perScript"' + (docMode === 'perScript' ? ' selected' : '') + '>One Doc per guide, in a folder</option></select></label>' +
        '</div>' + renderDocResult() +
        renderExport(finalCount) +
        '<div class="caption-export">' +
        '<p class="approve-prompt">Export every guide’s caption files</p>' +
        '<p class="hint conclude-note">' + captionsLine() + ' Each file carries the corrected transcript on Descript’s own timings. These do not wait for approval.</p>' +
        '<div class="conclude-row">' +
        '<button type="button" class="btn btn-conclude" data-action="download-all-captions"' + (anyCaptions ? '' : ' disabled') + '>Download all caption files</button>' +
        '<label class="speed-pick"><select data-action="set-captionformat" aria-label="Which caption files"><option value="both"' + (captionFormat === 'both' ? ' selected' : '') + '>Both .srt and .vtt</option><option value="srt"' + (captionFormat === 'srt' ? ' selected' : '') + '>.srt only</option><option value="vtt"' + (captionFormat === 'vtt' ? ' selected' : '') + '>.vtt only</option></select></label>' +
        '</div>' +
        '</div>' +
        renderDriveSend(finalCount) +
        '</footer>') +
      versionLine() +
      '</div>' + renderModal()
    );
  }

  /* ---- Repainting: keep the caret where it was; repaint one card when that is all that changed ---- */

  function captureFocus() {
    var el = document.activeElement;
    if (!el || !el.dataset) return null;
    var pos = { start: el.selectionStart, end: el.selectionEnd, scrollTop: el.scrollTop };
    if (el.dataset.field) { pos.selector = '[data-field="' + el.dataset.field + '"]' + (el.dataset.id ? '[data-id="' + el.dataset.id + '"]' : ':not([data-id])'); return pos; }
    if (el.dataset.wfield) { pos.selector = '[data-wfield="' + el.dataset.wfield + '"]'; return pos; }
    if (el.hasAttribute('data-ref-input')) { pos.selector = '[data-ref-input]'; return pos; }
    return null;
  }
  function restoreFocus(f) {
    if (!f) return;
    var el = root.querySelector(f.selector);
    if (!el) return;
    try { el.focus({ preventScroll: true }); if (f.start != null && el.setSelectionRange) el.setSelectionRange(f.start, f.end); el.scrollTop = f.scrollTop; } catch (e) {}
  }
  function paint() { var f = captureFocus(); root.innerHTML = renderApp(); restoreFocus(f); }
  function paintSection(id) {
    var s = findSection(id), el = root.querySelector('[data-section="' + id + '"]');
    if (!s || !el) { paint(); return; }
    var f = captureFocus(); el.outerHTML = renderSectionSafe(s); restoreFocus(f);
    paintScriptSummary();                              // one card changing can change the book's count of written scripts
  }
  function paintStatus() {
    var el = root.querySelector('.status-line'); if (el) el.textContent = statusSummary();
    paintScriptSummary();
    var sv = document.getElementById('save-state');
    if (sv) { var label = saveStateLabel(); sv.textContent = label; sv.classList.toggle('is-saving', label === 'Saving…'); }
  }
  function paintChipOnly(s) {
    paintScriptBadge(s);
    var card = root.querySelector('[data-section="' + s.id + '"]');
    var chip = card && card.querySelector('.chip');
    if (chip) {
      var clock = chipClock(s);
      chip.className = 'chip ' + chipClass(s); chip.textContent = statusLabel(s);
      if (clock) { chip.setAttribute('data-ts', clock.ts); chip.setAttribute('data-prefix', clock.prefix); } else { chip.removeAttribute('data-ts'); chip.removeAttribute('data-prefix'); }
    }
    if (card) {
      var note = card.querySelector('.stale-note');
      if (isStale(s) && !note) {
        var details = card.querySelector('.section-details');
        var p = document.createElement('p'); p.className = 'stale-note';
        p.textContent = 'The 1st Draft Transcript has changed since this was edited — run Edit again to refresh it.';
        if (details) card.insertBefore(p, details); else card.appendChild(p);
      } else if (!isStale(s) && note) note.remove();
    }
    var btn = root.querySelector('[data-action="edit-all"]');
    if (btn && !editState) {
      var toEdit = state.sections.filter(needsEdit).length;
      btn.textContent = (toEdit && toEdit < state.sections.length) ? 'Edit ' + toEdit + ' Guide' + plural(toEdit) : 'Edit All Guides';
    }
  }
  // "Edited 3 minutes ago" stays truthful without a repaint.
  setInterval(function () {
    root.querySelectorAll('[data-ts]').forEach(function (el) {
      var ts = Number(el.getAttribute('data-ts')); if (!ts) return;
      el.textContent = (el.getAttribute('data-prefix') || '') + relTime(ts);
    });
  }, 60000);

