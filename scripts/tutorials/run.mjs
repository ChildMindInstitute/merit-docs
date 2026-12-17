// npm run tutorials [id ...]
//
// Builds each tutorial in the real MERIT builder, in a headless browser, the way a reader would: every step in
// scripts/tutorials/<id>.mjs is clicked and typed through the UI, then screenshotted. The task is exported through the
// builder's own Export button, and the file is checked in the JS player from the same merit-js checkout. Only a
// tutorial that passes every check is written, to public/tutorials/<id>/ and src/data/tutorials/<id>.json.
//
// Environment:
//   MERIT_JS  a merit-js checkout whose apps/builder/dist was built with BASE=/merit-js
//   CHROME    a Chromium executable for playwright-core
import { createServer } from 'node:http';
import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = 4803;
const BASE = '/merit-js/';
const ALL = ['flanker', 'stroop', 'gonogo', 'simplert', 'posner'];

function need(name, what) {
  const v = process.env[name];
  if (!v) {
    console.error(`npm run tutorials: ${name} is not set. It must be ${what}.`);
    process.exit(2);
  }
  return v;
}
const MERIT_JS = resolve(need('MERIT_JS', 'the path to a merit-js checkout whose apps/builder/dist was built with BASE=/merit-js'));
const CHROME = need('CHROME', 'the path to a Chromium executable');
const DIST = join(MERIT_JS, 'apps/builder/dist');
if (!existsSync(join(DIST, 'index.html'))) fail(`${DIST}/index.html is missing; build the builder with BASE=/merit-js first`);
const DIST_REAL = realpathSync(DIST);
if (!existsSync(CHROME)) fail(`CHROME=${CHROME} does not exist`);

function fail(msg) {
  console.error(`npm run tutorials: ${msg}`);
  process.exit(1);
}

// ---- the builder, served the way GitHub Pages serves it --------------------------------------------------------------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.otf': 'font/otf', '.png': 'image/png', '.json': 'application/json' };

/** Files under /merit-js/ from dist; any other path gets dist/404.html with status 404, which boots the SPA there. */
function serve() {
  const server = createServer((req, res) => {
    let u = null;
    try {
      u = decodeURIComponent((req.url ?? '/').split('?')[0]);
    } catch {
      // A malformed escape names no file.
    }
    let f = u?.startsWith(BASE) ? join(DIST, u.slice(BASE.length)) : null;
    if (f && u.endsWith('/')) f = join(f, 'index.html');
    // Inside dist itself, not a sibling that shares its prefix (dist-x), and not through a link out of it (codex tu-r1 P1).
    if (f && existsSync(f) && statSync(f).isFile() && realpathSync(f).startsWith(DIST_REAL + sep)) {
      res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
      return createReadStream(f).pipe(res);
    }
    res.writeHead(404, { 'content-type': 'text/html' });
    createReadStream(join(DIST, '404.html')).pipe(res);
  });
  return new Promise((ok, no) => server.once('error', no).listen(PORT, '127.0.0.1', () => ok(server)));
}

// ---- the JS player, from MERIT_JS, through that checkout's own vite ----------------------------------------------------

async function loadPlayer() {
  const vite = join(MERIT_JS, 'node_modules/vite/dist/node/index.js');
  if (!existsSync(vite)) fail(`${vite} is missing; run npm ci in ${MERIT_JS}`);
  const { runnerImport } = await import(pathToFileURL(vite).href);
  const root = join(MERIT_JS, 'packages/merit-player');
  const { module } = await runnerImport(join(root, 'src/index.ts'), { root, configFile: false, logLevel: 'error' });
  if (typeof module.loadConfigText !== 'function' || typeof module.buildTask !== 'function') fail('the player from MERIT_JS has no loadConfigText/buildTask');
  return module;
}

/**
 * Every check the export must pass before anything is written: it loads with no issue of any severity, it builds
 * with none, and each block plays the trial count the tutorial expects. Returns what was found, or throws.
 */
function checkInPlayer(P, text, tutorial) {
  const problems = [];
  const L = P.loadConfigText(text);
  if (!L.ok) problems.push('loadConfigText: ok is false');
  if (L.records.length !== 1) problems.push(`loadConfigText: ${L.records.length} records, expected 1`);
  const loadIssues = [...(L.rawTextIssues ?? []), ...L.records.flatMap((r) => r.issues)];
  for (const i of loadIssues) problems.push(`load issue: ${JSON.stringify(i)}`);
  const counts = {};
  let buildIssues = [];
  if (L.records[0]) {
    // Every written order is built, not just the first, so no order a session could get is left unchecked.
    let orders = 1;
    for (let o = 0; o < orders; o++) {
      const B = P.buildTask(L.records[0], { pick: (n) => { orders = Math.max(orders, n); return Math.min(o, n - 1); } });
      buildIssues = buildIssues.concat(B.issues);
      for (const b of B.blocks.filter((b) => b.kind === 'trials')) (counts[b.name] ??= new Set()).add(b.trials.length);
    }
  }
  for (const i of buildIssues) problems.push(`buildTask issue: ${JSON.stringify(i)}`);
  const trials = Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, [...v]]));
  for (const [name, want] of Object.entries(tutorial.trials)) {
    const got = trials[name];
    if (!got || got.length !== 1 || got[0] !== want) problems.push(`block "${name}": ${got ? got.join('/') : 'missing'} trials, expected ${want}`);
  }
  for (const name of Object.keys(trials)) if (!(name in tutorial.trials)) problems.push(`block "${name}" is in the file but the tutorial expects no such block`);
  // Plays: the tutorial's own runs through the task, each answering in a set way, and the blocks each must visit.
  const played = [];
  if (L.records[0]) for (const run of tutorial.plays ?? []) {
    const r = playThrough(P, L.records[0], run.answer);
    const visits = Object.fromEntries(Object.keys(run.visits).map((k) => [k, r.path.filter((x) => x === k).length]));
    if (r.error) problems.push(`play "${run.name}": the player stopped: ${r.error}`);
    else if (!r.done) problems.push(`play "${run.name}": did not reach the end`);
    for (const [k, n] of Object.entries(run.visits)) if (visits[k] !== n) problems.push(`play "${run.name}": "${k}" played ${visits[k]} times, expected ${n}`);
    // A play may also check what the results file records, row by row (Go/No-Go is scored from the CSV, not the block).
    if (run.check && r.done) for (const p of run.check(r.results)) problems.push(`play "${run.name}": ${p}`);
    played.push(`${run.name}: ${JSON.stringify(visits)}`);
  }
  // A tutorial may also check the exported file itself, for what no play can tell apart (Simple RT's exact pass mark).
  if (tutorial.checkFile) for (const p of tutorial.checkFile(text)) problems.push(`file: ${p}`);
  if (problems.length) throw new Error(`the JS player refused ${tutorial.file}:\n  ${problems.join('\n  ')}`);
  return { trials, loadIssues: loadIssues.length, buildIssues: buildIssues.length, played };
}

/**
 * Plays the task on a fake 60 Hz clock. Every message is tapped after 1 s; every response stimulus (critical or compound)
 * is answered after 0.4 s with answer(n, expectedKey, shown), n counting answers from 0 and shown naming the resource on
 * each object the trial has actually shown so far, by its template field (Posner's cue is shown.m_maskVar). An answer of
 * null presses nothing: the stimulus runs to its hide. Returns the blocks visited, in order, and the results the player recorded.
 */
function playThrough(P, record, answer) {
  const task = P.buildTask(record, { pick: () => 0 });
  const clock = { t: 0, now() { return this.t; } };
  const run = new P.TaskRun(task, { clock });
  run.start();
  let n = 0;
  // A stimulus already answered with null, by the show it was answered in: it is asked once per show, not every frame.
  const withheld = new Map();
  for (let i = 0; i < 5_000_000 && !run.done && !run.error; i++) {
    clock.t += 1 / 60;
    run.tick();
    const objs = run.current?.objs ?? [];
    const message = objs.find((o) => o.b.kind === 'instructions' && o.visible);
    if (message && clock.t - message.requestTime >= 1) run.press(task.buttons[0].m_sResponseKey, clock.t);
    const s = objs.find((o) => (o.b.kind === 'criticalStim' || o.b.kind === 'compound') && o.visible && !o.responseSet);
    if (s && clock.t - s.requestTime >= 0.4 && withheld.get(s) !== s.requestTime) {
      // Only objects actually shown, keyed by field (as merit-js 42837d9): a cue the player never drew must not reach the
      // answer, and two objects of one kind must not overwrite each other.
      const key = answer(n++, s.expectedKey, Object.fromEntries(objs.filter((o) => o.shown).map((o) => [o.b.field, o.b.resourceName])));
      if (key === null) withheld.set(s, s.requestTime);
      else run.press(key, clock.t);
    }
  }
  return { path: run.path, done: run.done, error: run.error, results: run.results };
}

// ---- driving the builder -------------------------------------------------------------------------------------------

/** The verbs the tutorial steps use. Each one is something a reader does with a mouse and keyboard. */
function helpers(page, stage, layout) {
  const h = {
    page,
    goto: async (path = '') => { await page.goto(`http://127.0.0.1:${PORT}${BASE}${path}`); await page.waitForLoadState('networkidle'); },
    button: (name) => page.getByRole('button', { name, exact: true }),
    click: async (name) => { await h.button(name).click(); },
    /** Selects what a labelled field holds and types the value over it, key by key. */
    type: async (label, value, scope = page) => {
      const f = scope.getByLabel(label, { exact: true });
      await f.click();
      await f.press('ControlOrMeta+a');
      await f.pressSequentially(String(value));
    },
    /** Opens a labelled MUI select and picks the option by its text. */
    choose: async (label, option, scope = page) => {
      // A MUI select's name is its label followed by the value shown.
      await scope.getByRole('combobox', { name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`) }).click();
      await page.getByRole('option', { name: option, exact: true }).click();
      await page.getByRole('listbox').waitFor({ state: 'detached' });
      await page.locator('.MuiPopover-root').waitFor({ state: 'detached' });
    },
    check: async (name, scope = page) => { await scope.getByRole('checkbox', { name, exact: true }).check(); },
    /**
     * Drags with the mouse, in small moves, from one element's centre (or a point) to another's. The canvas starts a
     * node drag only once the pointer has moved, and measures from there; so the first 4 px down are taken before the
     * drag proper and carried to the end, which lands the node exactly where it was aimed.
     */
    drag: async (from, to) => {
      const at = async (x) => (typeof x.boundingBox === 'function' ? centre(await x.boundingBox()) : x);
      const a = await at(from);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(a.x, a.y + 4);
      const b = await at(to);
      await page.mouse.move(b.x, b.y + 4, { steps: 12 });
      await page.mouse.up();
    },
    settle: async () => { await page.waitForTimeout(250); },
    /** Saves the export the builder hands the browser; set by the Export step. */
    exported: null,
    exportFile: async () => {
      await normalise(page, layout);
      // The task as the builder holds it when it exports: the builder's template for this tutorial (merit-js PR B).
      await writeFile(join(stage, 'task.json'), (await page.evaluate(() => localStorage.getItem('merit-builder/task'))) + '\n');
      const [download] = await Promise.all([page.waitForEvent('download'), h.click('Export')]);
      const path = join(stage, download.suggestedFilename());
      await download.saveAs(path);
      h.exported = { name: download.suggestedFilename(), path };
    },
  };
  return h;
}
/**
 * Makes the export and the saved task byte-stable. Runs of the same steps differed in exactly these places; each is
 * rewritten in the saved task, and the builder reloads it before Export.
 */
async function normalise(page, layout) {
  const unplaced = await page.evaluate(([KEY, layout]) => {
    const t = JSON.parse(localStorage.getItem(KEY));
    // m_sButtonID: Add Input gives each input a random id (crypto.randomUUID); the file writes it as the button's id.
    t.inputs.forEach((input, i) => { input.id = `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`; });
    // m_listTrialIndexList: Add Block gives each block a random seed (Math.random), which shuffles its written trial orders.
    t.blocks.forEach((b, i) => { if (b.block) b.block.seed = 1000 + i; });
    // Positions: a dragged node lands where it was aimed or up to 1.5 px off, and which one varies between runs on one
    // build (measured: two landing states, merit-docs #10). The file writes positions in grid units, so every node is
    // set exactly to the place its step aims it at (the tutorial's layout). A node the layout does not place is named.
    const unplaced = [];
    for (const b of t.blocks) {
      const at = layout[b.name];
      if (at) b.position = { x: at[0], y: at[1] };
      else unplaced.push(b.name);
    }
    // The saved task (flanker.task.json, the builder's template) as well as the file: every other id is random too, so
    // each is renumbered by first appearance, apart from the inputs' above (upper, alisse-internal 176616).
    // Only a string that is a whole UUID, as a value or a key, in the order JSON writes them; a UUID-shaped run inside
    // other text is left alone (codex tu-r1 P1).
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const seen = new Map();
    const id = (s) => (!UUID.test(s) || s.startsWith('00000000-0000-4000-8000-') ? s : seen.get(s) ?? seen.set(s, `00000000-0000-4000-9000-${String(seen.size + 1).padStart(12, '0')}`).get(s));
    const walk = (v) =>
      typeof v === 'string' ? id(v)
        : Array.isArray(v) ? v.map(walk)
          : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [id(k), walk(x)]))
            : v;
    localStorage.setItem(KEY, JSON.stringify(walk(t)));
    return unplaced;
  }, ['merit-builder/task', layout ?? {}]);
  if (unplaced.length) throw new Error(`the tutorial's layout does not place ${unplaced.join(', ')}`);
  await page.reload();
  await page.waitForLoadState('networkidle');
  // The builder must have opened the rewritten save, not set it aside as damaged and started a new task.
  if (await page.getByText('could not be opened').count()) throw new Error('the builder refused the normalised save');
}
const centre = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

// ---- one tutorial --------------------------------------------------------------------------------------------------

async function runTutorial(browser, P, sha, t) {
  const stage = await mkdtemp(join(tmpdir(), `merit-tutorial-${t.id}-`));
  let kept = true;
  try {
    // Fresh context: empty storage, so the builder starts from a new task.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', acceptDownloads: true, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const h = helpers(page, stage, t.layout);
    await h.goto('');
    const steps = [];
    for (const [i, s] of t.steps.entries()) {
      const n = String(i + 1).padStart(2, '0');
      process.stdout.write(`  ${n} ${s.title}\n`);
      try {
        await s.do(h);
        await h.settle();
        // A browser error stops the step it happened in, with that step's screenshot and task (codex tu-r2 P2).
        if (errors.length) throw new Error(`the builder threw: ${errors.join('; ')}`);
      } catch (e) {
        await page.screenshot({ path: join(stage, `FAILED-${n}.png`) }).catch(() => {});
        await writeFile(join(stage, `FAILED-${n}.json`), (await page.evaluate(() => localStorage.getItem('merit-builder/task')).catch(() => null)) ?? 'null');
        throw new Error(`step ${n} "${s.title}" failed: ${e.message.split('\n')[0]} (screenshot ${join(stage, `FAILED-${n}.png`)})`);
      }
      const image = `${n}-${s.shot}.png`;
      await page.screenshot({ path: join(stage, image) });
      steps.push({ title: s.title, text: s.text, image: `tutorials/${t.id}/${image}` });
    }
    if (errors.length) throw new Error(`the builder threw: ${errors.join('; ')}`);
    await context.close();
    if (!h.exported) throw new Error('no step exported the task');
    if (h.exported.name !== t.file) throw new Error(`the builder exported ${h.exported.name}, the tutorial says ${t.file}`);

    const text = await readFile(h.exported.path, 'utf8');
    const verdict = checkInPlayer(P, text, t);
    const sha256 = createHash('sha256').update(text).digest('hex');

    const data = { id: t.id, summary: t.summary, design: t.design, file: t.file, fileSha256: sha256, meritJsSha: sha, steps };
    // Every check passed: only now do the outputs replace what was published.
    const pub = join(ROOT, 'public/tutorials', t.id);
    await rm(pub, { recursive: true, force: true });
    await mkdir(pub, { recursive: true });
    for (const f of await readdir(stage)) if (f === t.file || /^\d\d-.*\.png$/.test(f)) await cp(join(stage, f), join(pub, f));
    await cp(join(stage, 'task.json'), join(pub, `${t.id}.task.json`));
    await mkdir(join(ROOT, 'src/data/tutorials'), { recursive: true });
    await writeFile(join(ROOT, 'src/data/tutorials', `${t.id}.json`), JSON.stringify(data, null, '\t') + '\n');
    kept = !!process.env.KEEP_STAGE;
    return { sha256, ...verdict };
  } finally {
    // A failed run keeps its staging dir, which holds the screenshots and the export to look at.
    if (!kept) await rm(stage, { recursive: true, force: true });
    else console.log(`  staged in ${stage}`);
  }
}

// ---- main ----------------------------------------------------------------------------------------------------------

const wanted = process.argv.slice(2);
for (const w of wanted) if (!ALL.includes(w)) fail(`no tutorial "${w}"; there are: ${ALL.join(', ')}`);
const ids = wanted.length ? wanted : ALL;

const sha = execFileSync('git', ['-C', MERIT_JS, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const P = await loadPlayer();
const server = await serve();
const browser = await chromium.launch({ executablePath: CHROME });
let failed = 0;
try {
  for (const id of ids) {
    const t = await import(pathToFileURL(join(HERE, `${id}.mjs`)).href);
    console.log(`${id}: building in the builder at merit-js ${sha.slice(0, 7)}`);
    try {
      const r = await runTutorial(browser, P, sha, t);
      console.log(`${id}: OK. ${t.file} sha256 ${r.sha256}`);
      console.log(`${id}: the JS player loaded it with ${r.loadIssues} issues, built it with ${r.buildIssues}; trials per block ${JSON.stringify(r.trials)}`);
      for (const p of r.played) console.log(`${id}: played ${p}`);
    } catch (e) {
      failed++;
      console.error(`${id}: FAILED, nothing written. ${e.message}`);
    }
  }
} finally {
  await browser.close();
  await new Promise((ok) => server.close(ok));
}
if (failed) process.exit(1);
