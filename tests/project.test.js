'use strict';

// Guards for the things that quietly break a static, offline-capable site:
//   - a file in the service worker's precache list that does not exist makes
//     the whole service worker fail to install;
//   - a mistyped element id or a tab that points at a missing panel only shows
//     up in a browser;
//   - numbers written in the docs drift away from the constants in calc.js.
// These tests read the project files as text, so they need no browser and no
// dependencies.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const calc = require('../calc.js');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const exists = (file) => fs.existsSync(path.join(root, file));

const html = read('index.html');

// A deliberately small HTML reader: every opening tag with its attributes, in
// document order. Good enough for this hand-written page (no ">" inside values).
function parseTags(source) {
  const tags = [];

  for (const match of source.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)) {
    const attrs = {};
    for (const attr of match[2].matchAll(/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*"([^"]*)")?/g)) {
      attrs[attr[1]] = attr[2] ?? '';
    }
    tags.push({ name: match[1].toLowerCase(), attrs, index: match.index });
  }

  return tags;
}

const tags = parseTags(html);
const byId = new Map(tags.filter((tag) => 'id' in tag.attrs).map((tag) => [tag.attrs.id, tag]));

function appShellPaths() {
  const block = read('sw.js').match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(block, 'could not find APP_SHELL in sw.js');
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

// ------------------------------------------------------------
// Service worker and offline
// ------------------------------------------------------------
test('every APP_SHELL entry exists on disk (a missing file would break service worker install)', () => {
  const entries = appShellPaths();
  assert.ok(entries.length > 0);

  for (const entry of entries) {
    if (entry === './') continue; // the site root is served by index.html
    assert.ok(exists(entry), `${entry} is listed in APP_SHELL but does not exist`);
  }
});

test('every local script, stylesheet and icon linked from index.html is precached', () => {
  const shell = new Set(appShellPaths());
  const linked = [...html.matchAll(/(?:src|href)="(\.\/[^"?]+)(?:\?[^"]*)?"/g)].map((match) => match[1]);

  // Install-time artwork is intentionally fetched by the browser, not precached.
  const notNeededOffline = new Set(['./icons/apple-touch-icon.png']);

  for (const file of linked) {
    if (notNeededOffline.has(file)) continue;
    assert.ok(shell.has(file), `${file} is used by index.html but missing from APP_SHELL in sw.js`);
  }
});

test('the service worker cleans up the old unversioned cache and its own older versions', () => {
  const swSource = read('sw.js');
  const prefix = swSource.match(/const CACHE_PREFIX = '([^']+)'/)[1];
  const name = swSource.match(/const CACHE_NAME = `\$\{CACHE_PREFIX\}-(v\d+)`/);
  assert.ok(name, 'CACHE_NAME should be CACHE_PREFIX plus a version such as -v3');

  // The activate handler must filter on the bare prefix. Filtering on
  // 'trail-pal-' (with the hyphen) would never match the old 'trail-pal' cache.
  assert.match(swSource, /name\.startsWith\(CACHE_PREFIX\)/);
  assert.ok('trail-pal'.startsWith(prefix));
  assert.ok('trail-pal-v1'.startsWith(prefix));
});

test('the manifest is valid JSON and every icon it lists exists', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
  assert.equal(manifest.orientation, undefined, 'the app must not lock screen orientation (SPEC.md section 5)');

  for (const icon of manifest.icons) {
    assert.ok(exists(icon.src), `${icon.src} is listed in the manifest but does not exist`);
  }
});

// ------------------------------------------------------------
// Page structure and wiring
// ------------------------------------------------------------
test('calc.js is loaded before app.js', () => {
  const calcAt = html.indexOf('./calc.js');
  const appAt = html.indexOf('./app.js');
  assert.ok(calcAt !== -1 && appAt !== -1);
  assert.ok(calcAt < appAt, 'app.js needs window.TrailPalCalc, so calc.js must come first');
});

test('every id in index.html is unique', () => {
  const ids = tags.filter((tag) => 'id' in tag.attrs).map((tag) => tag.attrs.id);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual(duplicates, []);
});

test('every id that app.js looks up exists in index.html', () => {
  const looked = [...read('app.js').matchAll(/getElementById\('([^']+)'\)/g)].map((match) => match[1]);
  assert.ok(looked.length > 0);

  for (const id of looked) {
    assert.ok(byId.has(id), `app.js uses getElementById('${id}') but index.html has no such id`);
  }
});

test('every <label for> points at a control that exists', () => {
  const labels = tags.filter((tag) => tag.name === 'label');
  assert.ok(labels.length > 0);

  for (const label of labels) {
    const target = byId.get(label.attrs.for);
    assert.ok(target, `<label for="${label.attrs.for}"> has no matching control`);
    assert.ok(['input', 'select', 'textarea'].includes(target.name), `#${label.attrs.for} is not a form control`);
  }
});

test('every control that shows a result or error exists for each calculator', () => {
  // Four calculators, each with an error message, a result and a note.
  for (const prefix of ['treadmill', 'treadmill-reverse', 'stairs', 'stairs-reverse']) {
    assert.equal(byId.get(`${prefix}-error`)?.attrs.role, 'alert', `${prefix}-error`);
    assert.equal(byId.get(`${prefix}-result`)?.name, 'output', `${prefix}-result`);
    assert.ok(byId.has(`${prefix}-note`), `${prefix}-note`);
  }
});

test('tabs: each tab controls a panel that points back at it', () => {
  const tabs = tags.filter((tag) => tag.attrs.role === 'tab');
  assert.ok(tabs.length >= 6, 'expected 2 tool tabs and 4 sub-tabs');

  for (const tab of tabs) {
    const panel = byId.get(tab.attrs['aria-controls']);
    assert.ok(panel, `#${tab.attrs.id} controls #${tab.attrs['aria-controls']}, which does not exist`);
    assert.equal(panel.attrs.role, 'tabpanel', `#${panel.attrs.id} should have role="tabpanel"`);
    assert.equal(panel.attrs['aria-labelledby'], tab.attrs.id, `#${panel.attrs.id} should be labelled by #${tab.attrs.id}`);
  }
});

test('tabs: every tab panel is controlled by exactly one tab', () => {
  const tabs = tags.filter((tag) => tag.attrs.role === 'tab');
  const panels = tags.filter((tag) => tag.attrs.role === 'tabpanel');

  for (const panel of panels) {
    const controllers = tabs.filter((tab) => tab.attrs['aria-controls'] === panel.attrs.id);
    assert.equal(controllers.length, 1, `#${panel.attrs.id} should be controlled by exactly one tab`);
  }
});

test('tabs: the initial state is consistent (selected tab, tab order and visible panel agree)', () => {
  for (const tab of tags.filter((tag) => tag.attrs.role === 'tab')) {
    const selected = tab.attrs['aria-selected'] === 'true';
    const panel = byId.get(tab.attrs['aria-controls']);

    assert.equal(tab.attrs.tabindex, selected ? '0' : '-1', `#${tab.attrs.id} tabindex`);
    assert.equal('hidden' in panel.attrs, !selected, `#${panel.attrs.id} hidden state`);
  }
});

test('tabs: each tablist has at least two tabs and exactly one selected', () => {
  // Tabs sit directly after their tablist in the document, so walk the page in order.
  const groups = [];

  for (const tag of tags) {
    if (tag.attrs.role === 'tablist') groups.push([]);
    if (tag.attrs.role === 'tab') groups.at(-1).push(tag);
  }

  assert.equal(groups.length, 3, 'expected the tool tablist and one sub-tablist per tool');

  for (const group of groups) {
    assert.ok(group.length >= 2);
    assert.equal(group.filter((tab) => tab.attrs['aria-selected'] === 'true').length, 1);
  }
});

test('every drop-down starts on a disabled, empty placeholder (so "nothing chosen" is not a value)', () => {
  const selects = tags.filter((tag) => tag.name === 'select');
  assert.equal(selects.length, 2, 'expected the two incline drop-downs');

  for (const select of selects) {
    const after = tags.filter((tag) => tag.name === 'option' && tag.index > select.index);
    const placeholder = after[0];
    assert.ok(placeholder, `#${select.attrs.id} needs a placeholder option`);
    assert.equal(placeholder.attrs.value, '');
    assert.ok('disabled' in placeholder.attrs && 'selected' in placeholder.attrs);
  }
});

test('the floor height written in the page matches the constant used for the calculation', () => {
  const fallbacks = [...html.matchAll(/<span data-floor-height>([^<]+)<\/span>/g)].map((match) => match[1]);

  assert.ok(fallbacks.length >= 1);
  for (const text of fallbacks) {
    assert.equal(Number(text), calc.METRES_PER_FLOOR);
  }
});

// ------------------------------------------------------------
// Specification and documentation
// ------------------------------------------------------------
test('SPEC.md limits table matches the constants in calc.js, in both directions', () => {
  const spec = read('SPEC.md');
  const documented = new Map();

  for (const row of spec.matchAll(/^\|\s*`([A-Z][A-Z0-9_]*)`\s*\|\s*([\d.,]+)\s*\|/gm)) {
    documented.set(row[1], Number(row[2].replaceAll(',', '')));
  }

  const constants = Object.entries(calc).filter(([name, value]) => /^[A-Z][A-Z0-9_]*$/.test(name) && typeof value === 'number');
  assert.ok(constants.length >= 7);

  for (const [name, value] of constants) {
    assert.ok(documented.has(name), `${name} is exported by calc.js but missing from the SPEC.md limits table`);
    assert.equal(documented.get(name), value, `SPEC.md says ${name} is ${documented.get(name)} but calc.js says ${value}`);
  }

  for (const name of documented.keys()) {
    assert.ok(name in calc, `SPEC.md documents ${name}, which calc.js does not export`);
  }
});

test('SPEC.md validation messages match the ones calc.js produces', () => {
  const spec = read('SPEC.md');
  const messages = [
    calc.parseDistanceKm('abc').message,
    calc.parseDistanceKm('0').message,
    calc.parseDistanceKm('1001').message,
    calc.parseInclinePercent('abc').message,
    calc.parseInclinePercent('21').message,
    calc.parseFloors('1.5').message,
    calc.parseFloors('10001').message,
    calc.parseTargetGainMetres('abc').message,
    calc.parseTargetGainMetres('0').message,
    calc.parseTargetGainMetres('10001').message,
  ];

  for (const message of messages) {
    assert.ok(spec.includes('`' + message + '`'), `SPEC.md does not list the message: ${message}`);
  }
});

test('the agent instructions exist, and CLAUDE.md imports them', () => {
  assert.ok(exists('AGENTS.md'));
  assert.ok(exists('SPEC.md'));
  assert.equal(read('CLAUDE.md').trim(), '@AGENTS.md');
  assert.match(read('AGENTS.md'), /SPEC\.md/);
});

test('README mentions every file and folder shipped in the project', () => {
  const readme = read('README.md');
  const folders = ['', 'icons', 'tests', '.github/workflows'];
  const ignored = new Set(['.git', 'node_modules', 'package-lock.json', '.DS_Store']);

  for (const folder of folders) {
    for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
      if (ignored.has(entry.name) || entry.isDirectory()) continue;
      assert.ok(readme.includes(entry.name), `README.md never mentions ${path.join(folder, entry.name)}`);
    }
  }
});

test('the deploy workflow keeps tests and agent docs out of the published site and gates deployment on the tests', () => {
  const workflow = read('.github/workflows/static.yml');

  for (const excluded of ['tests', 'package.json', 'README.md', 'AGENTS.md', 'CLAUDE.md', 'SPEC.md']) {
    assert.ok(workflow.includes(`--exclude='${excluded}'`), `${excluded} should be excluded from the deployed site`);
  }
  assert.match(workflow, /needs:\s*test/);
  assert.match(workflow, /run:\s*npm test/);
});
