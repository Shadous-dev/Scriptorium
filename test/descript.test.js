#!/usr/bin/env node
/*
 * descript.test.js — checks the Descript pull against a stand-in connector.
 *
 *   node test/descript.test.js
 *
 * No dependencies and no network: the stand-in answers in the shapes the real
 * Descript connector was seen to use (a JSON object for listings, plain text
 * for an exported transcript), with made-up projects. src/app/14-descript.js
 * is written for the browser page, so this loads its text and hands it small
 * stand-ins for the parts of the page it leans on. The pause between exports
 * is shortened so the test does not take minutes.
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const GAP = 40;
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', '14-descript.js'), 'utf8')
  .replace('var DESCRIPT_GAP_MS = 6500;', 'var DESCRIPT_GAP_MS = ' + GAP + ';');
assert.ok(src.includes('DESCRIPT_GAP_MS = ' + GAP), 'the pause between exports could not be shortened for the test');

// A stand-in page: just enough of the Scriptorium for the pull to run against.
function makePage(mcp) {
  const page = { saved: [], paints: 0, calls: [] };
  const helpers = `
    var state = { sections: [], approved: true, bookTitle: '' }, bookId = 'b1', nextScript = 1;
    var root = { querySelector: function () { return null; }, querySelectorAll: function () { return []; } };
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function escAttr(s) { return esc(s).replace(/"/g, '&quot;'); }
    function plural(n) { return n === 1 ? '' : 's'; }
    function paint() { page.paints += 1; }
    function syncFieldsFromDom() {}
    function newSection() { return { id: 's' + (nextScript++), name: '', raw: '', captions: '', descriptId: '' }; }
    function saveSection(id) { page.saved.push('script:' + id); return Promise.resolve(); }
    function saveCaptions(id) { page.saved.push('captions:' + id); return Promise.resolve(); }
    function saveMeta() { page.saved.push('meta'); return Promise.resolve(); }
    function useCap(name) { return Promise.resolve(name === 'mcp' ? mcp : null); }
    function touchBook() { state.touchedAt = 1; }
  `;
  const api = new Function('page', 'mcp', helpers + src + `
    return { naturalCompare, toolText, toolData, descriptProblem, isAccessProblem, openPull, pullOpenFolder, pullPick, pullPickAll, pullStart, pullStop, renderPull, placeFromDescript, bookTitleFromFolder,
             get pull() { return pull; }, get state() { return state; }, setBook: function (b) { bookId = b; } };`)(page, mcp);
  // Copy the live getters themselves (Object.assign would copy their values once, and `pull` changes).
  return Object.defineProperties(page, Object.getOwnPropertyDescriptors(api));
}

// A stand-in Descript: two folders, three audio guides in one of them, one with no transcript. A second folder
// holds another version of one chapter, and two more projects named as an earlier one is: once exactly, once
// in other capitals.
function makeDescript(opts) {
  opts = opts || {};
  const calls = [];
  const projects = [
    { id: 'p10', name: 'ED_Ruth_10_Sample_v1_DS', updated_at: '2026-01-03T00:00:00.000Z', folder_path: 'Teacher/ruth-project' },
    { id: 'p2', name: 'ED_Ruth_2_Sample_v1_DS', updated_at: '2026-01-02T00:00:00.000Z', folder_path: 'Teacher/ruth-project' },
    { id: 'p1', name: 'ED_Ruth_1_Sample_v1_DS', updated_at: '2026-01-01T00:00:00.000Z', folder_path: 'Teacher/ruth-project' },
    { id: 'p1b', name: 'ED_Ruth_1_Sample_v2_DS (TEACHER UPDATE)', updated_at: '2026-01-04T00:00:00.000Z', folder_path: 'Teacher/versions' },
    { id: 'p1c', name: 'ED_Ruth_1_Sample_v1_DS', updated_at: '2026-01-06T00:00:00.000Z', folder_path: 'Teacher/versions' },
    { id: 'p1d', name: 'ed_ruth_1_sample_V1_ds', updated_at: '2026-01-07T00:00:00.000Z', folder_path: 'Teacher/versions' },
    { id: 'loose', name: 'Recording Session', updated_at: '2026-01-05T00:00:00.000Z' }
  ];
  const text = { p1: 'welcome back my friends\n\nruth chapter one\n', p1b: 'welcome back again\n', p1c: 'welcome back once more\n', p1d: 'and welcome back\n', loose: 'testing one two\n', p2: 'in the days when the judges ruled\n', p10: '' };
  const json = (obj) => ({ content: [{ type: 'text', text: JSON.stringify(obj) }], payload: obj });
  const plain = (str) => ({ content: [{ type: 'text', text: str }], payload: str });
  return {
    calls,
    listTools: () => Promise.resolve({ servers: opts.noDescript ? [{ server: 'Google Drive', authStatus: 'connected', tools: [] }] : [{ server: 'Descript', authStatus: opts.authStatus || 'connected', tools: [] }] }),
    callTool: (server, tool, input) => {
      calls.push({ server, tool, input, at: Date.now() });
      if (opts.failExport && tool === 'export_transcript') return Promise.reject(opts.failExport);
      if (tool === 'list_folders') return Promise.resolve(json({ data: input.parent_path ? [{ path: input.parent_path + '/ruth-project' }] : [{ path: 'Teacher' }, { path: 'Assets ' }] }));
      if (tool === 'list_projects') {
        const inFolder = input.folder_path ? projects.filter((p) => p.folder_path === input.folder_path) : projects;      // no folder asked for: the whole Drive
        if (opts.endless) return Promise.resolve(json({ data: inFolder.slice(0, 1), pagination: { next_cursor: 'again' } }));
        if (!input.cursor) return Promise.resolve(json({ data: inFolder.slice(0, 2), pagination: { next_cursor: 'page-2' } }));
        return Promise.resolve(json({ data: inFolder.slice(2), pagination: {} }));
      }
      if (tool === 'export_transcript') {
        const body = text[input.project_id];
        return Promise.resolve(plain(input.format === 'srt' ? (body ? '1\n00:00:00,000 --> 00:00:02,000\n' + body.trim().split('\n')[0] + '\n' : '') : body));
      }
      return Promise.reject({ code: 'bad_request', message: 'unknown tool ' + tool });
    }
  };
}

const settle = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, ms) { const end = Date.now() + ms; while (!check()) { if (Date.now() > end) throw new Error('timed out waiting'); await settle(10); } }

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('audio guides sort by number, not by letter', async () => {
  const page = makePage(makeDescript());
  assert.deepStrictEqual(['Isaiah_10', 'Isaiah_2', 'Isaiah_1'].sort(page.naturalCompare), ['Isaiah_1', 'Isaiah_2', 'Isaiah_10']);
});

test('a transcript is read as text, never as JSON — even one that looks like JSON', async () => {
  const page = makePage(makeDescript());
  assert.strictEqual(page.toolText({ content: [{ type: 'text', text: '42' }], payload: 42 }), '42');
  assert.strictEqual(page.toolText({ content: [{ type: 'text', text: 'hello ' }, { type: 'text', text: 'there' }] }), 'hello there');
  assert.strictEqual(page.toolText({ content: [], payload: 'only a payload' }), 'only a payload');
  assert.deepStrictEqual(page.toolData({ content: [{ type: 'text', text: '{"data":[1]}' }] }), { data: [1] });
  assert.deepStrictEqual(page.toolData({ content: [{ type: 'text', text: 'not json' }], payload: 'not json' }), {});
});

test('each kind of failure gets its own sentence, with the thing that fixes it', async () => {
  const page = makePage(makeDescript());
  const said = ['needs_reauth', 'server_not_connected', 'not_in_manifest', 'blocked_by_policy', 'server_unavailable', 'capability_disabled', 'tool_error', 'something_new'].map((code) => page.descriptProblem({ code, message: 'm' }));
  assert.strictEqual(new Set(said).size, said.length, 'two different failures share one message');
  assert.ok(/reconnect Descript/.test(said[0]) && /add Descript/.test(said[1]) && /choose Allow/.test(said[2]));
  assert.ok(page.isAccessProblem({ code: 'needs_reauth' }) && !page.isAccessProblem({ code: 'server_unavailable' }) && !page.isAccessProblem({ code: 'tool_error' }));
});

test('browsing: folders at the top, then a folder\'s audio guides across pages, in number order', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull();
  await until(() => page.pull && !page.pull.loading, 1000);
  assert.deepStrictEqual(page.pull.folders, ['Assets ', 'Teacher'], 'a folder name keeps its trailing space — Descript needs it back exactly');
  assert.strictEqual(page.pull.projects.length, 0);
  page.pullOpenFolder('Teacher/ruth-project');
  await until(() => !page.pull.loading, 1000);
  assert.deepStrictEqual(page.pull.projects.map((p) => p.id), ['p1', 'p2', 'p10']);
  assert.strictEqual(descript.calls.filter((c) => c.tool === 'list_projects').length, 2, 'both pages were read');
  assert.ok(descript.calls.every((c) => c.server === 'Descript'));
  const html = page.renderPull();
  assert.ok(html.includes('ED_Ruth_10_Sample_v1_DS') && html.includes('Select all 3') && html.includes('Nothing in Descript is changed'));
});

test('pulling: each audio guide becomes a script with its transcript and captions, saved as it arrives', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 1000);
  page.pullPickAll(true);
  page.pullStart();
  assert.strictEqual(page.pull.step, 'pulling');
  await until(() => page.pull.step === 'done', 5000);
  const scripts = page.state.sections;
  assert.deepStrictEqual(scripts.map((s) => [s.name, s.descriptId]), [['ED_Ruth_1_Sample_v1_DS', 'p1'], ['ED_Ruth_2_Sample_v1_DS', 'p2']], 'each guide has its Descript project\'s name, exactly');
  assert.deepStrictEqual(scripts.map((s) => s.descriptName), ['ED_Ruth_1_Sample_v1_DS', 'ED_Ruth_2_Sample_v1_DS'], 'the Descript project each script came from is kept');
  assert.strictEqual(page.state.bookTitle, 'Ruth', 'an untitled book takes the folder\'s name');
  assert.strictEqual(scripts[0].raw, 'welcome back my friends\n\nruth chapter one');
  assert.ok(/00:00:00,000 --> 00:00:02,000\nwelcome back my friends$/.test(scripts[0].captions));
  assert.deepStrictEqual([page.pull.added, page.pull.updated, page.pull.failed.length], [2, 0, 1]);
  assert.ok(/no transcript/.test(page.pull.failed[0].why) && page.pull.failed[0].name === 'ED_Ruth_10_Sample_v1_DS');
  assert.strictEqual(page.state.approved, true, 'the old whole-book tick is carried, never set: each guide has its own sign-off now');
  assert.deepStrictEqual(page.saved.slice(0, 3), ['script:s1', 'captions:s1', 'meta']);
  assert.ok(/Pulled 2 audio guides/.test(page.renderPull()));
});

test('pulling only reads: the only tools called are the three listed, and exports ask for no speaker labels', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 1000);
  page.pullPick('p1', true); page.pullStart(); await until(() => page.pull.step === 'done', 5000);
  assert.deepStrictEqual([...new Set(descript.calls.map((c) => c.tool))].sort(), ['export_transcript', 'list_folders', 'list_projects']);
  const exports = descript.calls.filter((c) => c.tool === 'export_transcript');
  assert.deepStrictEqual(exports.map((c) => c.input), [
    { project_id: 'p1', format: 'txt', include_speaker_labels: 'off' },
    { project_id: 'p1', format: 'srt', include_speaker_labels: 'off' }
  ]);
});

test('pulling is paced: exports are never closer together than the pause Descript requires', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 1000);
  page.pullPick('p1', true); page.pullPick('p2', true); page.pullStart(); await until(() => page.pull.step === 'done', 5000);
  const at = descript.calls.filter((c) => c.tool === 'export_transcript').map((c) => c.at);
  assert.strictEqual(at.length, 4);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= GAP - 8, 'exports ' + i + ' and ' + (i + 1) + ' were only ' + (at[i] - at[i - 1]) + ' ms apart');
});

test('pulling the same audio guide again updates its script instead of adding a second', async () => {
  const descript = makeDescript(), page = makePage(descript);
  for (let round = 0; round < 2; round++) {
    if (round === 0) { page.openPull(); await until(() => page.pull && !page.pull.loading, 1000); }
    page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 1000);
    page.pullPick('p1', true); page.pullStart(); await until(() => page.pull.step === 'done', 5000);
  }
  assert.strictEqual(page.state.sections.length, 1);
  assert.deepStrictEqual([page.pull.added, page.pull.updated], [0, 1]);
  assert.ok(/already in this book/.test((page.pullOpenFolder('Teacher/ruth-project'), await until(() => !page.pull.loading, 1000), page.renderPull())));
});

test('SOURCE-OF-TRUTH 6: a guide pulled from Descript keeps its project\'s name exactly, whatever the name is', async () => {
  const page = makePage(makeDescript());
  // Names that start with a Bible book, which earlier versions rewrote ("Isaiah – Chapter 24"), and names that do not.
  const names = ['ED_Isaiah_24_Jones_v1_DS', 'ED_Job_8_Jones_v1_DS', 'romans_16_langham', 'ED_Isaiah_35_Jones_v2_DS (FINAL)', 'ED_Psalms_23_Sample_v1_DS', 'ED_1Samuel_3_Sample_v1_DS',
    'ED_Micah_Intro_Sample_v1_DS', 'matthew_0_sample_intro_v1', 'ED_Song_of_Songs_3_Sample_v1_DS', 'ED_Science&theBible_5_Langham_v1_DS (FINAL)', 'TTW KIDS CHAPTER 1', 'Recording Session Nov 27, 12:00 AM'];
  for (let i = 0; i < names.length; i++) assert.strictEqual(await page.placeFromDescript({ id: 'n' + i, name: names[i] }, 'welcome back', ''), true, 'a new card');
  assert.deepStrictEqual(page.state.sections.map((s) => s.name), names, 'not one character is changed');
  assert.deepStrictEqual(page.state.sections.map((s) => s.descriptName), names, 'and the project each came from is still kept beside it');
  // Only the spaces around a name go: a name that ends in a space is the same name to the CMS.
  await page.placeFromDescript({ id: 'spaced', name: '  ED_Ruth_3_Sample_v1_DS ' }, 'welcome back', '');
  assert.strictEqual(page.state.sections[names.length].name, 'ED_Ruth_3_Sample_v1_DS');
  assert.strictEqual(page.bookTitleFromFolder('3.0) Sample Teacher/isaiah-project'), 'Isaiah');
  assert.strictEqual(page.bookTitleFromFolder('2.0) Sample Teacher/science-and-the-bible-project'), 'Science and the Bible');
  assert.strictEqual(page.bookTitleFromFolder('6.0) Sample /TTW Kids'), 'TTW Kids');
});

test('a book that already has a title keeps it', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.state.bookTitle = 'My own title';
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 1000);
  page.pullPick('p1', true); page.pullStart(); await until(() => page.pull.step === 'done', 5000);
  assert.strictEqual(page.state.bookTitle, 'My own title');
});

test('found in review: a project that is in no folder can be reached and pulled', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  assert.ok(/Not in a folder/.test(page.renderPull()), 'the top of the Drive offers the unfiled projects');
  page.pullOpenFolder('', true); await until(() => !page.pull.loading, 1000);
  assert.deepStrictEqual(page.pull.projects.map((p) => p.id), ['loose'], 'only projects with no folder are listed');
  assert.ok(!descript.calls.filter((c) => c.tool === 'list_projects').some((c) => 'folder_path' in c.input), 'asked for the whole Drive');
  page.pullPick('loose', true); page.pullStart(); await until(() => page.pull.step === 'done', 5000);
  assert.deepStrictEqual(page.state.sections.map((s) => s.name), ['Recording Session']);
  assert.strictEqual(page.state.bookTitle, '', 'there is no folder to name the book after');
});

test('found in review: a folder too long to list in full says so', async () => {
  const descript = makeDescript({ endless: true }), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 3000);
  assert.strictEqual(page.pull.more, true);
  assert.strictEqual(descript.calls.filter((c) => c.tool === 'list_projects').length, 10, 'it stops asking after ten pages');
  assert.ok(/Only the first \d+ are listed/.test(page.renderPull()));
});

// Pull one project out of a folder, the way a reader would: open the folder, tick it, pull.
async function pullOne(page, folder, id) {
  page.pullOpenFolder(folder); await until(() => !page.pull.loading, 1000);
  page.pullPick(id, true); page.pullStart(); await until(() => page.pull.step === 'done', 5000);
}

test('two versions of one chapter each keep their own Descript name, so neither needs a number', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  await pullOne(page, 'Teacher/ruth-project', 'p1');
  await pullOne(page, 'Teacher/versions', 'p1b');
  assert.deepStrictEqual(page.state.sections.map((s) => s.name), ['ED_Ruth_1_Sample_v1_DS', 'ED_Ruth_1_Sample_v2_DS (TEACHER UPDATE)']);
});

test('two different projects with the same name: the later arrival is numbered, and names that differ only in capitals count as the same', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  await pullOne(page, 'Teacher/ruth-project', 'p1');
  await pullOne(page, 'Teacher/versions', 'p1c');                 // another project, named exactly as the first is
  assert.deepStrictEqual(page.state.sections.map((s) => [s.name, s.descriptId]), [['ED_Ruth_1_Sample_v1_DS', 'p1'], ['ED_Ruth_1_Sample_v1_DS (2)', 'p1c']]);
  await pullOne(page, 'Teacher/versions', 'p1d');                 // and a third, the same name in other capitals
  assert.strictEqual(page.state.sections[2].name, 'ed_ruth_1_sample_V1_ds (3)', 'its own capitals are kept; the number is the next one free');
  assert.deepStrictEqual(page.state.sections.map((s) => s.descriptName), ['ED_Ruth_1_Sample_v1_DS', 'ED_Ruth_1_Sample_v1_DS', 'ed_ruth_1_sample_V1_ds'], 'the Descript name itself is kept without the number');
  assert.strictEqual(new Set(page.state.sections.map((s) => s.name.toLowerCase())).size, 3, 'so no two files made from them can collide');
  // A name somebody typed on another guide counts too, with spaces around it or not.
  page.state.sections.push({ id: 'typed', name: ' ed_ruth_2_sample_v1_ds ', raw: 'typed in by hand', captions: '', descriptId: '' });
  await pullOne(page, 'Teacher/ruth-project', 'p2');
  assert.strictEqual(page.state.sections[4].name, 'ED_Ruth_2_Sample_v1_DS (2)');
});

test('pulling a guide again never renames it: not a numbered one, and not one a person renamed', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  await pullOne(page, 'Teacher/ruth-project', 'p1');
  await pullOne(page, 'Teacher/versions', 'p1c');
  page.state.sections[0].name = 'Ruth, week one';                 // typed over by hand
  await pullOne(page, 'Teacher/ruth-project', 'p1');
  await pullOne(page, 'Teacher/versions', 'p1c');
  assert.deepStrictEqual(page.state.sections.map((s) => s.name), ['Ruth, week one', 'ED_Ruth_1_Sample_v1_DS (2)'], 'each card is found by its Descript id and keeps the name it has');
  assert.deepStrictEqual([page.pull.added, page.pull.updated], [0, 1]);
  assert.deepStrictEqual(page.state.sections.map((s) => s.descriptName), ['ED_Ruth_1_Sample_v1_DS', 'ED_Ruth_1_Sample_v1_DS']);
  // Renamed in Descript since: the card still keeps its name, and the new project name is kept beside it.
  assert.strictEqual(await page.placeFromDescript({ id: 'p1c', name: 'ED_Ruth_1_Sample_v3_DS' }, 'welcome back once more', ''), false);
  assert.deepStrictEqual([page.state.sections[1].name, page.state.sections[1].descriptName], ['ED_Ruth_1_Sample_v1_DS (2)', 'ED_Ruth_1_Sample_v3_DS']);
});

test('an empty first script is filled rather than left behind', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.state.sections.push({ id: 'blank', name: '', raw: '', captions: '', descriptId: '' });
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 1000);
  page.pullPick('p2', true); page.pullStart(); await until(() => page.pull.step === 'done', 5000);
  assert.deepStrictEqual(page.state.sections.map((s) => s.id), ['blank']);
  assert.strictEqual(page.state.sections[0].descriptId, 'p2');
});

test('an access problem stops the run instead of failing every remaining audio guide', async () => {
  const descript = makeDescript({ failExport: { code: 'needs_reauth', message: 'expired' } }), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 1000);
  page.pullPickAll(true); page.pullStart(); await until(() => page.pull.step === 'done', 5000);
  assert.strictEqual(descript.calls.filter((c) => c.tool === 'export_transcript').length, 1, 'it kept calling after being told access was gone');
  assert.strictEqual(page.pull.failed.length, 1);
  assert.strictEqual(page.state.sections.length, 0);
  assert.ok(/Stopped with 2 still to go/.test(page.renderPull()));
});

test('Stop ends the run after the audio guide in flight', async () => {
  const descript = makeDescript(), page = makePage(descript);
  page.openPull(); await until(() => page.pull && !page.pull.loading, 1000);
  page.pullOpenFolder('Teacher/ruth-project'); await until(() => !page.pull.loading, 1000);
  page.pullPick('p1', true); page.pullPick('p2', true); page.pullStart();
  page.pullStop();
  await until(() => page.pull.step === 'done', 5000);
  assert.strictEqual(page.state.sections.length, 1, 'the one in flight is finished and kept');
  assert.strictEqual(page.pull.done, 1);
});

test('no Descript connector, or one that needs reconnecting, is said plainly and nothing is listed', async () => {
  const missing = makePage(makeDescript({ noDescript: true }));
  missing.openPull(); await until(() => missing.pull && !missing.pull.loading, 1000);
  assert.ok(/add Descript/.test(missing.pull.error));
  const lapsed = makePage(makeDescript({ authStatus: 'needs_reauth' }));
  lapsed.openPull(); await until(() => lapsed.pull && !lapsed.pull.loading, 1000);
  assert.ok(/reconnect Descript/.test(lapsed.pull.error));
  assert.ok(/Try again/.test(lapsed.renderPull()));
});

(async () => {
  let passed = 0;
  const warn = console.warn; console.warn = () => {};           // the page logs each failure it reports; keep the test output clean
  for (const [name, fn] of tests) {
    try { await fn(); passed += 1; console.log('  ok  ' + name); }
    catch (err) { console.error('FAIL  ' + name + '\n      ' + (err && err.message)); process.exitCode = 1; }
  }
  console.warn = warn;
  console.log('\n' + passed + ' checks passed' + (process.exitCode ? ', some FAILED' : ''));
})();
