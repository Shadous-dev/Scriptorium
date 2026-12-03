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

  // Deleting a guide deletes its transcripts and caption files for the whole team, and it cannot be undone
  // (4.5). So the trash can on a card never acts on one click: it asks, naming the guide and what will be
  // lost, and deletes only on Yes. A card that holds nothing is removed without asking. A guide whose edit is
  // still running is not deleted at all: the answer on its way would have nowhere to land.
  function guideHolds(s) { return !!(s && (String(s.name || '').trim() || String(s.raw || '').trim() || s.corrected || String(s.captions || '').trim())); }
  function askRemoveSection(id) {
    syncFieldsFromDom();
    var s = findSection(id);
    if (!s) return;
    if (s.status === 'editing') { showFlash('“' + (s.name || 'This guide') + '” is being edited. Let it finish, or stop the edit, before deleting it.'); return; }
    if (!guideHolds(s)) { removeSection(id); return; }
    var has = isFinal(s) ? 'its approved Final Transcript' : s.status === 'edited' && s.corrected ? 'its Edited Transcript' : String(s.raw || '').trim() ? 'its 1st Draft Transcript' : 'everything on its card';
    openConfirm({
      title: 'Are you sure you want to delete this?',
      body: '“' + (s.name || 'Untitled guide') + '” will be deleted from this book for everyone on the team, with ' + has + (String(s.captions || '').trim() ? ' and its caption files' : '') + '. This cannot be undone.',
      warn: '',
      cancelLabel: 'No, keep it',
      confirmLabel: 'Yes, delete it',
      onConfirm: function () { closeConfirm(); removeSection(id); }
    });
  }
  function removeSection(id) {
    syncFieldsFromDom();
    var victim = findSection(id);
    state.sections = state.sections.filter(function (s) { return s.id !== id; });
    var replacement = null;
    if (!state.sections.length) { replacement = newSection(); state.sections.push(replacement); }
    touchBook();
    delete collapsed[id]; persistCollapsed(); delete writtenPick[id];
    paint();
    if (dbApi) {
      scriptRef(bookId, id).delete().catch(function () {
        showFlash('“' + ((victim && victim.name) || 'That guide') + '” was removed from view but could not be deleted from storage — it may reappear when you reload. Try removing it again then.');
      });
    }
    if (dbApi) captionRef(bookId, id).delete().catch(function () {});
    delete captionOpen[id]; delete captionMemo[id];
    if (replacement) saveSection(replacement.id);
    saveMeta();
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
