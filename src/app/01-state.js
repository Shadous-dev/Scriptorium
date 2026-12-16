/* 01-state.js — App root element and the in-memory state shape. */
  var root = document.getElementById('app-root');
  var VERSION = '1.14.0';       // shown at the foot of the page; matches the git tag it was published from

  /* ==================================================================
     State
     ================================================================== */

  function newSectionRaw(id) {
    return { id: id, name: '', raw: '', corrected: '', editedFromRaw: null, summary: '', changeCount: 0,
             misheard: [], nonsensical: [], edits: [], unapplied: [], verses: [], method: '',
             status: 'draft', error: null, editedAt: null, captions: '', descriptId: '', descriptName: '', suggested: [], misquotes: [],
             approvedAt: 0,                                   // when a person signed this off as the Final Transcript; 0 = not signed off
             attempts: [], partial: null, unread: [],         // 4.13: the last few edit calls and how each ended; what an unfinished answer left; lines of the last answer that could not be read
             writtenId: '', writtenUsed: null };              // the written script chosen by hand ('' = let the page match one, 'none' = use none); what the last edit pass used
  }
  function defaultState() {
    return { bookTitle: '', wordsToSearchFor: '', sections: [newSectionRaw('s1')], removed: [],       // removed: guides deleted in the last three days, kept whole (4.5)
             nextId: 2, lastEditAt: null, lastPass: null, approved: false, docResult: null, lastDoc: null, createdAt: 0, touchedAt: 0 };
  }
  function loadSeed() {
    try {
      var parsed = JSON.parse(document.getElementById('seed-state').textContent);
      if (parsed && Array.isArray(parsed.sections) && parsed.sections.length) { parsed.lastDoc = parsed.lastDoc || null; return parsed; }
    } catch (e) {}
    return defaultState();
  }

  var state = loadSeed();
  var editState = null;        // the edit run while one is going: its queue, the calls that are out, and its counts (21-edit-run.js)
  var flash = null;            // one-line in-page message (replaces browser alerts)
  var confirmState = null;     // { title, body, warn, confirmLabel, onConfirm }
  var clearing = false;

  // Not a counter: two people adding a guide to the same book at the same moment must not get the same id.
  function uid() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function newSection() { return newSectionRaw(uid()); }
  function findSection(id) { return state.sections.filter(function (x) { return x.id === id; })[0]; }
  function findRemoved(id) { return (state.removed || []).filter(function (x) { return x.id === id; })[0]; }

