/* 11-clear.js — Clearing the workbench for the next book. */
  /* ---- Clearing the workbench for the next book ---- */

  function openConfirm(opts) {
    confirmState = opts; paint();
    var cancel = root.querySelector('[data-action="confirm-cancel"].btn');
    if (cancel) { try { cancel.focus(); } catch (e) {} }
  }
  function closeConfirm() { confirmState = null; paint(); }

  function askClearAll() {
    syncFieldsFromDom();
    var count = state.sections.filter(guideHolds).length;
    if (state.sections.some(function (s) { return s.status === 'editing'; })) { showFlash('The edit pass is still running. Let it finish, or stop it, before clearing this book.'); return; }
    var unedited = state.sections.filter(function (s) { return s.raw.trim() && s.status !== 'edited'; }).length;
    openConfirm({
      title: 'Are you sure you want to delete all ' + count + ' guide' + plural(count) + '?',
      body: 'Every audio guide in this book will be taken out of it, for everyone on the team, with its transcripts and captions. They stay in Recently deleted, at the bottom of this book, for ' + TRASH_DAYS + ' days, and any of them can be put back until then. After that they are gone for good. This book’s title and Words to Search For list stay put, and so do the written scripts.',
      warn: unedited ? unedited + ' of them ' + (unedited === 1 ? 'has' : 'have') + ' not been edited yet.' : '',
      cancelLabel: 'No, keep them',
      confirmLabel: 'Yes, delete all ' + count,
      onConfirm: clearAllScripts
    });
  }

  // 4.5: clearing a book sends every guide in it to Recently deleted, each kept whole. Only cards that hold nothing are dropped at once.
  function clearAllScripts() {
    syncFieldsFromDom();
    var book = bookId, now = Date.now(), was = state.sections.slice();
    var keep = was.filter(guideHolds), empty = was.filter(function (s) { return !guideHolds(s); });
    keep.forEach(function (s) { s.removedAt = now; s.removedFrom = was.indexOf(s); });
    state.removed = keep.concat(state.removed || []);
    var fresh = newSection();
    state.sections = [fresh];
    state.lastEditAt = null; state.lastPass = null; state.approved = false; state.docResult = null; touchBook();
    collapsed = {}; persistCollapsed(); captionOpen = {}; captionMemo = {}; writtenPick = {}; refEdit = null; spanEdit = null;
    confirmState = null; clearing = true; trashOpen = true;
    paint();
    var failed = 0, chain = Promise.resolve();
    if (dbApi) {
      keep.forEach(function (s) { chain = chain.then(function () { return saveSection(s.id, book); }).catch(function () { failed += 1; }); });
      empty.forEach(function (s) { chain = chain.then(function () { return scriptRef(book, s.id).delete().catch(function () {}); }).then(function () { return captionRef(book, s.id).delete().catch(function () {}); }); });
      chain = chain.then(function () { return saveSection(fresh.id); }).then(function () { return saveMeta(); });
    }
    return chain.then(function () {
      clearing = false;
      flash = failed
        ? 'Cleared this book, but ' + failed + ' guide' + plural(failed) + ' could not be saved as deleted and may come back when you reload. Nothing was lost.'
        : 'Cleared this book. ' + keep.length + ' guide' + plural(keep.length) + ' moved to Recently deleted, at the bottom, for ' + TRASH_DAYS + ' days.';
      paint();
    });
  }
