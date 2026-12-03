/* 08-actions.js — Adding, removing, collapsing, copying, correcting by hand and signing off guides. */
  /* ==================================================================
     Actions
     ================================================================== */

  function showFlash(message) { flash = message; paint(); }

  function addSection() {
    syncFieldsFromDom();
    var added = newSection();
    state.sections.push(added);
    touchBook();
    paint();
    saveSection(added.id); saveMeta();
    var nameEl = root.querySelector('[data-field="name"][data-id="' + added.id + '"]');
    if (nameEl) { try { nameEl.focus(); nameEl.scrollIntoView({ block: 'center' }); } catch (e) {} }
  }

  /* ---- Deleting a guide (SOURCE-OF-TRUTH 4.5) ----
     The trash can on a card never acts on one click: it asks, naming the guide and what it holds. On Yes the
     guide leaves the book and goes to that book's Recently deleted, with its transcripts, captions and approval
     exactly as they were. For three days Put back returns it to its place. After that it is deleted for good,
     the next time someone opens the book. A card that holds nothing is removed at once. A guide whose edit is
     still running is not deleted at all: the answer on its way would have nowhere to land. ---- */

  var TRASH_DAYS = 3, TRASH_MS = TRASH_DAYS * 24 * 60 * 60 * 1000;
  var trashOpen = false;             // whether a book's Recently deleted list is unfolded
  function trashExpired(at, now) { at = Number(at) || 0; return at > 0 && (now || Date.now()) - at >= TRASH_MS; }
  // How long a deleted thing has left, in words.
  function trashLeft(at, now) {
    var ms = (Number(at) || 0) + TRASH_MS - (now || Date.now()), hours = Math.ceil(ms / 3600000);
    if (hours <= 1) return 'less than an hour left';
    if (hours < 24) return hours + ' hours left';
    var days = Math.ceil(hours / 24);
    return days + ' day' + plural(days) + ' left';
  }
  function guideHolds(s) { return !!(s && (String(s.name || '').trim() || String(s.raw || '').trim() || s.corrected || String(s.captions || '').trim())); }
  function guideStage(s) { return isFinal(s) ? 'approved Final Transcript' : s.status === 'edited' && s.corrected ? 'Edited Transcript' : String(s.raw || '').trim() ? '1st Draft Transcript' : ''; }
  function askRemoveSection(id) {
    syncFieldsFromDom();
    var s = findSection(id);
    if (!s) return;
    if (s.status === 'editing') { showFlash('“' + (s.name || 'This guide') + '” is being edited. Let it finish, or stop the edit, before deleting it.'); return; }
    if (!guideHolds(s)) { removeSection(id); return; }
    var stage = guideStage(s), has = (stage ? 'its ' + stage : 'everything on its card') + (String(s.captions || '').trim() ? ' and its caption files' : '');
    openConfirm({
      title: 'Are you sure you want to delete this?',
      body: '“' + (s.name || 'Untitled guide') + '” will be taken out of this book for everyone on the team, with ' + has + '. It stays in Recently deleted, at the bottom of this book, for ' + TRASH_DAYS + ' days, and can be put back until then. After that it is gone for good.',
      warn: '',
      cancelLabel: 'No, keep it',
      confirmLabel: 'Yes, delete it',
      onConfirm: function () { closeConfirm(); removeSection(id); }
    });
  }
  function removeSection(id) {
    syncFieldsFromDom();
    var victim = findSection(id);
    if (!victim || victim.status === 'editing') return;
    var at = state.sections.indexOf(victim), kept = guideHolds(victim);
    state.sections = state.sections.filter(function (s) { return s.id !== id; });
    var replacement = null;
    if (!state.sections.length) { replacement = newSection(); state.sections.push(replacement); }
    touchBook();
    delete collapsed[id]; persistCollapsed(); delete writtenPick[id];
    delete captionOpen[id]; delete captionMemo[id];
    if (kept) {
      // Kept whole. Only the time it was deleted, and where it sat, are added. Its captions are not touched.
      victim.removedAt = Date.now(); victim.removedFrom = at;
      state.removed = [victim].concat(state.removed || []);
      trashOpen = true;
      flash = '“' + (victim.name || 'The guide') + '” was moved to Recently deleted, at the bottom of this book. Put back returns it, for the next ' + TRASH_DAYS + ' days.';
    }
    paint();
    if (kept) saveSection(id);
    else if (dbApi) {
      // A card that held nothing: there is nothing to keep.
      scriptRef(bookId, id).delete().catch(function () {});
      captionRef(bookId, id).delete().catch(function () {});
    }
    if (replacement) saveSection(replacement.id);
    saveMeta();
  }
  // Returns a deleted guide to the place it was taken from, as it was.
  function restoreSection(id) {
    syncFieldsFromDom();
    var s = findRemoved(id);
    if (!s) return;
    if (trashExpired(s.removedAt)) { showFlash('“' + (s.name || 'That guide') + '” was deleted more than ' + TRASH_DAYS + ' days ago and can no longer be put back.'); return; }
    state.removed = (state.removed || []).filter(function (x) { return x.id !== id; });
    // A book left with one empty card after its last guide was deleted: that card makes way.
    var lone = state.sections.length === 1 && !guideHolds(state.sections[0]) && state.sections[0].status !== 'editing' ? state.sections[0] : null;
    if (lone) { state.sections = []; if (dbApi) { scriptRef(bookId, lone.id).delete().catch(function () {}); captionRef(bookId, lone.id).delete().catch(function () {}); } }
    var at = Math.max(0, Math.min(Number(s.removedFrom) || 0, state.sections.length));
    s.removedAt = 0; s.removedFrom = 0;
    state.sections.splice(at, 0, s);
    touchBook();
    flash = '“' + (s.name || 'The guide') + '” is back in the book, as it was.';
    paint();
    saveSection(id).then(saveMeta);
  }
  // Deleted guides whose three days are up are deleted for good. Called once a book has been opened.
  function purgeGuides(book, ids) {
    if (!dbApi || !ids || !ids.length) return Promise.resolve();
    return ids.reduce(function (chain, id) {
      return chain.then(function () { return scriptRef(book, id).delete().catch(function () {}); }).then(function () { return captionRef(book, id).delete().catch(function () {}); });
    }, Promise.resolve());
  }
  function renderRemovedGuides() {
    var list = (state.removed || []).filter(function (s) { return !trashExpired(s.removedAt); });
    if (!list.length) return '';
    return '<details class="trash-box" data-fold="trash-guides"' + (trashOpen ? ' open' : '') + '><summary>' + TRASH_ICON + ' Recently deleted <span class="gloss-count">' + list.length + '</span></summary>' +
      '<p class="hint">Guides deleted from this book in the last ' + TRASH_DAYS + ' days, kept exactly as they were: transcripts, captions and approval. Put back returns a guide to its place. After ' + TRASH_DAYS + ' days a guide here is deleted for good. Nothing here goes into a Google Doc or a download.</p>' +
      '<div class="gloss-list">' + list.map(function (s) {
        var bits = [guideStage(s) || 'no transcript'];
        if (String(s.captions || '').trim()) bits.push('with captions');
        bits.push('deleted ' + relTime(s.removedAt), trashLeft(s.removedAt));
        return '<div class="gloss-row"><span class="gloss-main"><span class="gloss-term">' + esc(s.name || 'Untitled guide') + '</span><span class="gloss-meta">' + esc(bits.join(' · ')) + '</span></span>' +
          '<button type="button" class="btn btn-sm" data-action="restore-section" data-id="' + escAttr(s.id) + '">Put back</button></div>';
      }).join('') + '</div></details>';
  }

  function toggleCollapse(id) { if (collapsed[id]) delete collapsed[id]; else collapsed[id] = true; persistCollapsed(); paint(); }
  function collapseEdited() { state.sections.forEach(function (s) { if (s.status === 'edited') collapsed[s.id] = true; }); persistCollapsed(); paint(); }
  function expandAll() { collapsed = {}; persistCollapsed(); paint(); }

  function copyCorrected(id, btn) {
    var s = findSection(id);
    if (!s || !s.corrected) return;
    var blocks = layoutBlocks(s);
    var html = '<div>' + blocksToHtml(blocks, true) + '</div>', plain = blocksToPlain(blocks);
    var done = function () { if (btn) { btn.textContent = 'Copied'; btn.classList.add('is-done'); setTimeout(function () { btn.textContent = 'Copy for YouVersion'; btn.classList.remove('is-done'); }, 1800); } };
    var fail = function () { showFlash('Couldn’t copy automatically in this view — select the transcript and copy it by hand.'); };
    function plainOnly() {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(plain).then(done, fail); else fail();
    }
    if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem) {
      try {
        var item = new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) });
        navigator.clipboard.write([item]).then(done, plainOnly);
      } catch (e) { plainOnly(); }
    } else plainOnly();
  }

  /* ---- Correcting an Edited Transcript by hand ---- */

  function hasHandWork(s) { return s.handDraft != null || (s.edits || []).some(function (e) { return e.kind === 'hand'; }); }

  function startHandEdit(id) {
    syncFieldsFromDom();
    var s = findSection(id);
    if (!s || !s.corrected || s.status === 'editing' || editWaiting(id)) return;      // about to be edited again: a correction made now would be lost
    s.handDraft = s.corrected;
    paintSection(id);
    var box = root.querySelector('[data-field="handDraft"][data-id="' + id + '"]');
    if (box) { try { box.focus(); } catch (e) {} }
  }
  function cancelHandEdit(id) { var s = findSection(id); if (s) { delete s.handDraft; paintSection(id); } }

  // Keep the change, and list it: every run of words that differs becomes a row under "Changed by hand".
  function saveHandEdit(id) {
    syncFieldsFromDom();
    var s = findSection(id);
    if (!s || s.handDraft == null) return;
    var text = trimLineEnds(tameSpaces(s.handDraft).replace(/\r\n?/g, '\n')).replace(/\n{3,}/g, '\n\n').trim();
    if (!text) { showFlash('The transcript can’t be left empty. Cancel to keep it as it was.'); return; }
    if (text !== s.corrected) {
      s.edits = (s.edits || []).concat(handEditRows(s.corrected, text));
      s.changeCount = s.edits.length;
      s.corrected = text;
      clearApproval(s); touchBook();            // the approval was of the text as it stood
    }
    delete s.handDraft;
    paint();
    saveSection(id).then(saveMeta);
  }

  // Redoing the edit pass replaces the Edited Transcript, hand corrections included — so ask first (4.5).
  function askRedo(id) {
    var s = findSection(id);
    if (!s) return;
    if (!hasHandWork(s)) { redoSection(id); return; }
    openConfirm({
      title: 'Redo “' + (s.name || 'this guide') + '”?',
      body: 'This guide has corrections made by hand. Redoing the edit pass replaces the Edited Transcript with a fresh result, and those corrections are lost.',
      warn: '',
      confirmLabel: 'Redo and replace',
      onConfirm: function () { delete s.handDraft; closeConfirm(); redoSection(id); }      // the question is taken down at once, whatever the redo then does
    });
  }

  /* ---- Signing off: an Edited Transcript a person has reviewed becomes the Final Transcript ---- */

  // Asks first when something on the card is still open, so a sign-off is never given past a warning unseen.
  function approveSection(id, sure) {
    syncFieldsFromDom();
    var s = findSection(id);
    if (!s || s.status !== 'edited' || !s.corrected) return;
    if (s.handDraft != null) { showFlash('Save or cancel the corrections you are making by hand first.'); return; }
    if (isStale(s)) { showFlash('The 1st Draft Transcript has changed since this was edited. Run the edit pass again before approving it.'); return; }
    var refs = flaggedRefs(s);
    if (sure !== true && refs) {
      openConfirm({
        title: 'Approve “' + (s.name || 'this guide') + '” as the Final Transcript?',
        body: refs + ' scripture reference' + plural(refs) + ' on this guide ' + (refs === 1 ? 'is' : 'are') + ' still marked to check. A Final Transcript goes into the Google Doc as it stands, references included.',
        warn: '', confirmLabel: 'Approve anyway',
        onConfirm: function () { confirmState = null; approveSection(id, true); }
      });
      return;
    }
    s.approvedAt = Date.now(); touchBook();
    paint();
    saveSection(id).then(saveMeta);
    learnFromGuide(s);                          // 4.12: what this guide showed is written down, for a person to approve later
  }
  function unapproveSection(id) {
    var s = findSection(id);
    if (!s || !s.approvedAt) return;
    clearApproval(s); touchBook();
    paint();
    saveSection(id).then(saveMeta);
  }
