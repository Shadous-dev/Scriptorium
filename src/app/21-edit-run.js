/* 21-edit-run.js — The edit run: one queue for every way of asking, Stop, and what a card shows while its call is out. */
  /* ------------------------------------------------------------------
     The edit run — one queue for every way of asking (4.5, 4.6, 4.13).

     "Edit N Guides", "Try again" and "Redo this one" all add guides to
     the same queue. At most `concurrency` calls are out at once (the
     reader's Speed setting, 1 or 2: the platform runs only a couple per
     person, and more would only wait there or be turned away). A guide
     waiting its turn has not been touched: its status is whatever it
     was, and Stop leaves it so.

     `editState` is the run while one is going:
       queue    ids waiting their turn        calls   id → the call out for that guide
       saving   finished guides being saved   total, done   for the status line
       stopped  the reader pressed Stop       halted  the code that ended the pass early

     Nothing here asks twice by itself, sets a time limit, or leaves a
     guide on "Editing…": every chain ends in a handler, and the run is
     over only when every call has come back.
     ------------------------------------------------------------------ */

  var editStarting = false;            // between a click on the main button and the answer about permission: a second click is the same request

  function editWaiting(id) { return !!editState && !!editState.queue && editState.queue.indexOf(id) !== -1; }
  function editCall(id) { return (editState && editState.calls && editState.calls[id]) || null; }
  function editCallCount(run) { return Object.keys(run.calls).length; }

  // What a card says while its call is out. Until the first words arrive the call may be waiting for permission,
  // for its turn on the platform, or for Claude to begin: the page cannot tell which, and does not pretend to.
  function editProgressText(call) {
    if (!call) return 'Starting…';
    var sofar = Math.max(0, Math.round((Date.now() - call.began) / 1000)) + ' s so far.';
    if (!call.heard) return 'Asked Claude. Waiting for the first words — ' + sofar;
    return 'Claude is writing: ' + call.chars.toLocaleString('en-US') + ' characters received, ' + sofar;
  }
  // Progress is shown by changing one line of text on the card. The card itself is not drawn again: that would
  // replace the transcript box under the reader's cursor several times a second.
  function paintEditProgress(id) {
    var el = root && root.querySelector('[data-edit-progress="' + id + '"]');
    if (el) el.textContent = editProgressText(editCall(id));
  }

  // Adds guides to the queue, starting a run if none is going. A guide already waiting or out is not added twice (4.6).
  function queueEdits(ids, sample) {
    var run = (editState && editState.queue) ? editState : null;
    if (run && (run.stopped || run.halted)) { showFlash('The edit pass is stopping. Try again in a moment.'); return 0; }
    var fresh = ids.filter(function (id, i) {
      var s = findSection(id);
      return !!s && !!s.raw.trim() && s.status !== 'editing' && ids.indexOf(id) === i && !(run && (run.queue.indexOf(id) !== -1 || run.calls[id]));
    });
    if (!fresh.length) return 0;
    if (!run) {
      run = editState = { total: 0, done: 0, queue: [], calls: {}, saving: 0, stopped: false, halted: '', left: 0, sample: sample,
                          began: Date.now(), started: 0, ok: 0, partial: 0, failed: 0, stoppedCount: 0, times: [], clock: null };
    }
    fresh.forEach(function (id) { run.queue.push(id); });
    run.total += fresh.length;
    // The whole page is drawn, not one card: the main button, Stop and the status line must be true as well.
    try { paint(); } catch (err) { console.warn('Scriptorium: the page could not be drawn as the edit run started', err); }
    pumpEdits(run);
    return fresh.length;
  }

  // Starts as many waiting guides as the Speed setting allows, and ends the run once nothing is out or waiting.
  function pumpEdits(run) {
    if (editState !== run) return;
    while (!run.stopped && !run.halted && run.queue.length && editCallCount(run) + run.saving < concurrency) startEdit(run, run.queue.shift());
    // After Stop the run does not wait on a save: Stop must always bring the page back.
    if (!editCallCount(run) && !run.queue.length && (run.stopped || !run.saving)) endEditRun(run);
  }

  function startEdit(run, id) {
    var s = findSection(id);
    // Removed or emptied while it waited: there is nothing to ask, and nothing was spent.
    if (!s || !s.raw.trim() || s.status === 'editing') { run.total -= 1; return; }
    var call = { ctl: new AbortController(), began: Date.now(), heard: 0, chars: 0 }, holding = false;
    run.calls[id] = call; run.started += 1;
    s.before = { status: s.status, error: s.error || null };          // what the guide goes back to if this does not finish (4.5)
    s.status = 'editing'; s.error = null;
    try { paintSection(id); paintStatus(); } catch (err) { console.warn('Scriptorium: a card could not be drawn', err); }
    if (!run.clock) run.clock = setInterval(function () {
      if (editState !== run) { clearInterval(run.clock); run.clock = null; return; }
      Object.keys(run.calls).forEach(paintEditProgress);
    }, 1000);
    var hooks = {
      onText: function (chars) { if (!call.heard) call.heard = Date.now(); call.chars = chars; paintEditProgress(id); },
      live: function () { return run.calls[id] === call; }
    };
    function fault(err) {
      // Nothing above is meant to fail. If something does, the fault is the page's own, and the guide says so.
      console.error('Scriptorium: the edit run hit a fault of its own', err);
      if (run.calls[id] !== call) return null;
      return closeAttempt(s, s.before || { status: 'draft', error: null }, newAttempt(), 'page_problem', '', err, 0);
    }
    Promise.resolve()
      .then(function () { return freshGlossary(); })
      // A glossary that cannot be re-read does not cost the guide its edit: it is edited with the glossary as it stands.
      .then(null, function (err) { console.warn('Scriptorium: the glossary could not be re-read before this guide', err); })
      .then(function () { return writtenFor(s); })
      .then(function (written) { return runEditOnSection(s, run.sample, call.ctl.signal, hooks, written); })
      .then(null, fault)
      .then(function (res) {
        if (run.calls[id] !== call) return;                           // let go of by a second Stop: whatever came back is not used
        delete run.calls[id]; delete s.before;
        res = res || { outcome: 'page_problem', code: 'page_problem', halt: false, ms: 0 };
        run.done += 1;
        if (res.outcome === 'ok') { run.ok += 1; run.times.push(res.ms); }
        else if (res.outcome === 'partial') run.partial += 1;
        else if (res.outcome === 'cancelled') run.stoppedCount += 1;
        else run.failed += 1;
        // A cause that would fail every guide still waiting ends the pass. Calls already out are left to finish:
        // they have been paid for, and may well succeed.
        var halting = res.halt && !run.halted && !run.stopped;
        if (halting) { run.halted = res.code; run.left = run.queue.length; run.total -= run.left; run.queue = []; }
        holding = true; run.saving += 1;
        try { if (halting) paint(); else { paintSection(id); paintStatus(); } } catch (err) { console.warn('Scriptorium: a card could not be drawn', err); }
        // Each finished guide is saved before its place is given to the next, so an interruption costs at most what was out.
        return saveSection(id);
      })
      // A save that fails is reported by the save itself. It must not stop the run.
      .then(null, function (err) { console.warn('Scriptorium: a finished guide could not be saved just now', err); })
      .then(function () {
        if (holding) { holding = false; run.saving -= 1; }
        pumpEdits(run);
      })
      .then(null, function (err) { console.error('Scriptorium: the edit run could not carry on', err); });
  }

  function median(list) {
    var a = list.slice().sort(function (x, y) { return x - y; });
    return !a.length ? 0 : a.length % 2 ? a[(a.length - 1) / 2] : Math.round((a[a.length / 2 - 1] + a[a.length / 2]) / 2);
  }
  function endEditRun(run) {
    if (editState !== run) return;
    editState = null;
    if (run.clock) { clearInterval(run.clock); run.clock = null; }
    try {
      if (run.started) {
        state.lastEditAt = Date.now();
        state.lastPass = { at: state.lastEditAt, guides: run.done, ok: run.ok, partial: run.partial, failed: run.failed, stopped: run.stoppedCount,
                           ms: state.lastEditAt - run.began, median: median(run.times), halted: run.halted || '' };
      }
      if (run.halted) {
        flash = 'The edit pass ended early. ' + (EDIT_HALTS[run.halted] || '') +
          (run.left ? ' ' + run.left + ' guide' + plural(run.left) + ' ' + (run.left === 1 ? 'was' : 'were') + ' not started and ' + (run.left === 1 ? 'is' : 'are') + ' as ' + (run.left === 1 ? 'it was' : 'they were') + '.' : '');
      }
    } catch (err) { console.error('Scriptorium: the edit run could not be summed up', err); }
    try { paint(); } catch (err) { console.error('Scriptorium: the page could not be drawn after the edit run', err); }
    try { Promise.resolve(run.started ? saveMeta() : null).then(null, function (err) { console.warn('Scriptorium: the book could not be saved after the edit run', err); }); }
    catch (err) { console.warn('Scriptorium: the book could not be saved after the edit run', err); }
  }

  /* The main button asks first when guides it is about to edit have no written script (4.9). They are still
     edited, in full: a missing written script is never a reason to leave a guide out of a run, and it is never
     passed over quietly either. Saying no starts nothing, so the written scripts can be added first. A guide a
     person set to "none" is not asked about: that was a choice. */
  var EDIT_ASK_NAMES = 12;              // guides named in the question; past that, the rest are counted
  function guidesToEdit() { return state.sections.filter(needsEdit).filter(function (s) { return s.status !== 'editing' && !editWaiting(s.id); }); }
  function withoutScript(list) {
    if (!writtenReady) return [];        // the library could not be read: nothing is claimed either way
    return list.filter(function (s) { return s.writtenId !== 'none' && !matchWritten(s); });
  }
  function noScriptQuestion(all, missing) {
    var n = missing.length, m = all.length;
    var names = missing.slice(0, EDIT_ASK_NAMES).map(function (s) { return s.name || 'Untitled guide'; }).join('; ') +
      (n > EDIT_ASK_NAMES ? '; and ' + (n - EDIT_ASK_NAMES) + ' more' : '');
    var lead = m === 1 ? 'The guide about to be edited has no written script: '
      : n === m ? (n === 2 ? 'Neither' : 'None') + ' of the ' + m + ' guides about to be edited has a written script: '
      : n + ' of the ' + m + ' guides about to be edited ' + (n === 1 ? 'has' : 'have') + ' no written script: ';
    return {
      title: n === 1 ? 'Edit 1 guide with no written script?' : 'Edit ' + n + ' guides with no written script?',
      body: lead + names + '. ' + (n === 1 ? 'It' : 'They') + ' will still be edited in full — grammar, punctuation, names, numbers and scripture. ' +
        'Only the comparison with what the teacher wrote is left out. To add ' + (n === 1 ? 'its written script' : 'their written scripts') + ' first, choose Not yet and open Written Scripts on the front page.',
      warn: '', cancelLabel: 'Not yet', confirmClass: 'btn-edit',
      confirmLabel: m === 1 ? 'Edit it anyway' : n === m ? 'Edit ' + (m === 2 ? 'both' : 'all ' + m) + ' anyway' : 'Edit all ' + m + ' guides',
      onConfirm: function () { closeConfirm(); editAll(); }
    };
  }
  function askEditAll() {
    syncFieldsFromDom();
    if (dbStatus === 'loading') { showFlash('Still loading your saved guides — give it a second and try again.'); return; }
    if (editStarting) return;
    var book = bookId;
    function go() {
      if (book !== bookId) return;                             // the reader has gone to another book since the click
      var all = guidesToEdit(), missing = withoutScript(all);
      if (missing.length) openConfirm(noScriptQuestion(all, missing)); else editAll();
    }
    if (writtenReady) { go(); return; }
    // Clicked before the written scripts were read: they are read first, so no guide is edited without one it has.
    editStarting = true;
    function ready() { editStarting = false; go(); }
    Promise.resolve().then(loadWrittenIndex).then(ready, ready);
  }

  // The run itself. Every guide that needs an edit — never edited, changed since, or left unfinished — joins the queue.
  function editAll(force) {
    syncFieldsFromDom();
    if (dbStatus === 'loading') { showFlash('Still loading your saved guides — give it a second and try again.'); return; }
    if (editStarting) return;
    editStarting = true;
    var book = bookId;
    useCap('sample').then(function (sample) {
      editStarting = false;
      if (book !== bookId) return;                             // the reader has gone to another book since the click
      if (!sample) { showFlash('This page needs permission to use Claude for editing. Open it in a Claude viewer that allows that, then try again.'); return; }
      // Guides already waiting or out are left where they are: one guide is one call (4.6).
      var toProcess = state.sections.filter(needsEdit).filter(function (s) { return s.status !== 'editing' && !editWaiting(s.id); });
      var byHand = toProcess.filter(hasHandWork).length;
      if (force !== true && byHand) {                          // 4.5: hand corrections are never silently replaced
        openConfirm({
          title: 'Edit ' + byHand + ' guide' + plural(byHand) + ' again?',
          body: byHand + ' of the guides about to be edited ' + (byHand === 1 ? 'has' : 'have') + ' corrections made by hand. Their transcript has changed, or an edit of them was left unfinished, so the edit pass will replace the Edited Transcript, and those corrections are lost.',
          warn: '', confirmLabel: 'Edit and replace',
          onConfirm: function () { closeConfirm(); editAll(true); }
        });
        return;
      }
      if (!toProcess.length) {
        if (editState) return;                                 // everything that needs an edit is already in the queue
        showFlash(state.sections.some(function (s) { return s.raw.trim(); }) ? 'Every guide with a transcript is already up to date.' : 'Add a transcript to at least one guide first.');
        return;
      }
      queueEdits(toProcess.map(function (s) { return s.id; }), sample);
    }).then(null, function (err) {
      editStarting = false;
      console.error('Scriptorium: the edit pass could not start', err);
      showFlash('The edit pass could not start. Reload the page and try again.');
    });
  }

  // Stop. The flag is set at once, so it holds even when no call is out at this instant; every call that is out is
  // told to stop; and the guides still waiting are let go, untouched. A second Stop lets go of a call that did not
  // stop when told, so the page can never be left waiting on one.
  function stopEdit() {
    var run = editState;
    if (!run || !run.queue) return;
    var again = run.stopped;
    run.stopped = true; run.total -= run.queue.length; run.queue = [];
    Object.keys(run.calls).forEach(function (id) {
      var call = run.calls[id], s = findSection(id);
      try { call.ctl.abort(); } catch (err) {}
      if (!again) return;
      delete run.calls[id];
      if (s && s.status === 'editing') { s.status = (s.before && s.before.status) || 'draft'; s.error = (s.before && s.before.error) || null; delete s.before; }
    });
    try { paint(); } catch (err) { console.warn('Scriptorium: the page could not be drawn after Stop', err); }
    pumpEdits(run);
  }

  // "Try again" and "Redo this one" on a card: the guide joins the same queue as everything else.
  function redoSection(id) {
    syncFieldsFromDom();
    var s = findSection(id), book = bookId;
    if (!s || !s.raw.trim() || s.status === 'editing' || editWaiting(id)) return;
    useCap('sample').then(function (sample) {
      if (book !== bookId) return;
      if (!sample) { showFlash('This page needs permission to use Claude for editing.'); return; }
      queueEdits([id], sample);
    }).then(null, function (err) {
      console.error('Scriptorium: a guide could not be queued for editing', err);
      showFlash('That guide could not be queued for editing. Reload the page and try again.');
    });
  }

  // Lets go of an unfinished redo on a guide that already has an Edited Transcript: the guide is kept as it is.
  function dropPartial(id) {
    var s = findSection(id);
    if (!s || !s.partial || s.status === 'editing' || editWaiting(id)) return;
    s.partial = null;
    paint();
    saveSection(id);
  }

