/*
 * Builds the web-wide blocking data from public filter lists.
 *   node scripts/build-rules.js            download the lists, then compile
 *   node scripts/build-rules.js --offline  reuse the copies in .cache/lists
 * Writes one declarativeNetRequest ruleset per group (rules/<group>.json), its hiding selectors
 * (rules/cosmetic*.json) and rules/lists.json with the counts shown in the settings page.
 * Lists only change when this is re-run and the extension is republished (store rule: no remote code).
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { compileNetwork, compileCosmetic, mergeCosmetic, compileScriptlets } = require('../src/filter-compiler.js');
const scriptletLib = require('../src/scriptlets-lib.js');
const { DEFAULTS } = require('../src/settings.js');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(ROOT, '.cache', 'lists');
const OUT = path.join(ROOT, 'rules');
const MAX_RULES = 30000; // Chrome's guaranteed minimum of enabled static rules (lists on by default must fit)
const UBO = 'https://ublockorigin.github.io/uAssets/filters/';
const UBO_BY = { license: 'GPLv3', by: 'The uBlock Origin team (https://github.com/uBlockOrigin/uAssets)', includes: true };
// "!#if" conditions in uBlock lists: we behave like uBlock Origin Lite (Chromium, Manifest V3).
const ENV = { env_chromium: true, env_mv3: true, ext_ubol: true, cap_user_stylesheet: true };

// One ruleset per switch in the settings page. "without" drops the lines another list already has.
const LISTS = [
  { id: 'easylist', ruleset: 'ads', url: 'https://easylist.to/easylist/easylist.txt',
    license: 'GPLv3 / CC BY-SA 3.0', by: 'The EasyList authors (https://easylist.to/)' },
  { id: 'easylistspanish', ruleset: 'ads', url: 'https://easylist-downloads.adblockplus.org/easylistspanish.txt',
    license: 'GPLv3 / CC BY-SA 3.0', by: 'The EasyList authors (https://easylist.to/)' },
  { id: 'easyprivacy', ruleset: 'privacy', url: 'https://easylist.to/easylist/easyprivacy.txt',
    license: 'GPLv3 / CC BY-SA 3.0', by: 'The EasyList authors (https://easylist.to/)' },
  { id: 'peterlowe', ruleset: 'peterlowe', url: 'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=1&mimetype=plaintext',
    license: 'free to combine and republish (https://pgl.yoyo.org/adservers/)', by: 'Peter Lowe (https://pgl.yoyo.org/)' },
  { id: 'urlhaus', ruleset: 'malware', url: 'https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-agh-online.txt',
    license: 'CC0 / MIT', by: 'curben, data from URLhaus by abuse.ch (https://gitlab.com/malware-filter/urlhaus-filter)' },
  { id: 'ublock-filters', ruleset: 'ublock', url: UBO + 'filters.txt', ...UBO_BY },
  { id: 'ublock-privacy', ruleset: 'ublock', url: UBO + 'privacy.txt', ...UBO_BY },
  { id: 'ublock-badware', ruleset: 'ublock', url: UBO + 'badware.txt', ...UBO_BY },
  { id: 'ublock-quick-fixes', ruleset: 'ublock', url: UBO + 'quick-fixes.txt', ...UBO_BY },
  { id: 'ublock-unbreak', ruleset: 'ublock', url: UBO + 'unbreak.txt', ...UBO_BY },
  { id: 'blockbull-youtube', ruleset: 'ublock', local: 'filters/blockbull-youtube.txt',
    license: 'GPLv3', by: 'BlockBull, based on uBlock Origin filters' },
  { id: 'adguard-url', ruleset: 'urlclean', url: 'https://filters.adtidy.org/extension/ublock/filters/17.txt',
    license: 'GPLv3', by: 'AdGuard (https://github.com/AdguardTeam/AdguardFilters)' },
  { id: 'blockbull-clean-links', ruleset: 'urlclean', local: 'filters/blockbull-clean-links.txt',
    license: 'GPLv3', by: 'BlockBull' },
  { id: 'cookies', ruleset: 'cookies', url: 'https://secure.fanboy.co.nz/fanboy-cookiemonster.txt',
    license: 'CC BY 3.0', by: 'The EasyList authors / Fanboy (https://easylist.to/)' },
  { id: 'annoyances', ruleset: 'annoyances', url: 'https://secure.fanboy.co.nz/fanboy-annoyance.txt', without: 'cookies',
    license: 'CC BY 3.0', by: 'The EasyList authors / Fanboy (https://easylist.to/)' },
  // regional lists: ads on local sites of each country (off by default, the browser's language one is switched on)
  { id: 'easylistgermany', ruleset: 'germany', url: 'https://easylist.to/easylistgermany/easylistgermany.txt',
    license: 'GPLv3 / CC BY-SA 3.0', by: 'The EasyList authors (https://easylist.to/)' },
  { id: 'listefr', ruleset: 'france', url: 'https://easylist-downloads.adblockplus.org/liste_fr.txt',
    license: 'CC BY-SA 3.0', by: 'Liste FR authors (https://forums.lanik.us/viewforum.php?f=91)' },
  { id: 'easylistitaly', ruleset: 'italy', url: 'https://easylist-downloads.adblockplus.org/easylistitaly.txt',
    license: 'GPLv3 / CC BY-SA 3.0', by: 'The EasyList authors (https://easylist.to/)' },
  { id: 'easylistportuguese', ruleset: 'portuguese', url: 'https://easylist-downloads.adblockplus.org/easylistportuguese.txt',
    license: 'GPLv3 / CC BY-SA 3.0', by: 'The EasyList authors (https://easylist.to/)' },
  { id: 'easylistdutch', ruleset: 'dutch', url: 'https://easylist-downloads.adblockplus.org/easylistdutch.txt',
    license: 'GPLv3 / CC BY-SA 3.0', by: 'The EasyList authors (https://easylist.to/)' },
  { id: 'easylistpolish', ruleset: 'polish', url: 'https://easylist-downloads.adblockplus.org/easylistpolish.txt',
    license: 'GPLv3 / CC BY-SA 3.0', by: 'The EasyList authors (https://easylist.to/)' }
];

async function fetchText(url, file, offline) {
  if (!offline) {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) throw new Error(url + ' -> HTTP ' + res.status);
    const text = await res.text();
    if (!/^\s*(\[Adblock Plus|!)/.test(text) || text.length < 200) throw new Error(url + ' does not look like a filter list');
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, text);
  }
  return fs.readFileSync(file, 'utf8');
}

async function load(list, offline) {
  if (list.local) return fs.readFileSync(path.join(ROOT, list.local), 'utf8'); // our own small lists
  const text = await fetchText(list.url, path.join(CACHE, list.id + '.txt'), offline);
  return preprocess(text, list, offline, 0);
}

// "a && !b || c" with the ENV values (no eval).
function condition(expr) {
  const tokens = expr.match(/!|&&|\|\||\(|\)|[A-Za-z_][\w]*/g) || [];
  let i = 0;
  function atom() {
    const t = tokens[i++];
    if (t === '!') return !atom();
    if (t === '(') { const v = or(); i++; return v; }
    return ENV[t] === true;
  }
  function and() { let v = atom(); while (tokens[i] === '&&') { i++; v = atom() && v; } return v; }
  function or() { let v = and(); while (tokens[i] === '||') { i++; v = and() || v; } return v; }
  return or();
}

// uBlock list directives: "!#if cond" / "!#else" / "!#endif" and "!#include file" (same folder only).
async function preprocess(text, list, offline, depth) {
  const out = [];
  const stack = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    let m;
    if ((m = /^!#if\s+(.+)$/.exec(t))) { stack.push(condition(m[1])); continue; }
    if (t === '!#else') { stack[stack.length - 1] = !stack[stack.length - 1]; continue; }
    if (t === '!#endif') { stack.pop(); continue; }
    if (stack.some((v) => !v)) continue;
    if ((m = /^!#include\s+([\w.-]+\.txt)$/.exec(t))) {
      if (!list.includes || depth > 2) continue;
      const url = list.url.replace(/[^/]+$/, m[1]);
      const sub = await fetchText(url, path.join(CACHE, list.id + '--' + m[1]), offline);
      out.push(await preprocess(sub, list, offline, depth + 1));
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

// One page script per group of sites: the scriptlet library + the calls for those sites.
// A site loads its whole group's file in every frame, so groups are kept small (~30 KB of data), and
// the data is written as a JSON string: JSON.parse reads it faster than the same object in JavaScript.
function siteOf(host) {
  const l = host.split('.');
  const sld = /^(co|com|net|org|gov|gob|edu|ac|or|ne|go|mil)$/.test(l[l.length - 2] || '') && (l[l.length - 1] || '').length === 2;
  return l.slice(sld ? -3 : -2).join('.');
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function writeScriptlets(name, data) {
  const hosts = [...new Set([...Object.keys(data.specific), ...Object.keys(data.except)])];
  if (!data.calls.length) return null;
  const shards = Math.max(1, Math.ceil(JSON.stringify(data).length / 30000));
  const groups = Array.from({ length: shards }, () => ({ specific: {}, except: {} }));
  for (const h of hosts) {
    const g = groups[hash(siteOf(h)) % shards];
    if (data.specific[h]) g.specific[h] = data.specific[h];
    if (data.except[h]) g.except[h] = data.except[h];
  }
  const index = [];
  groups.forEach((g, n) => {
    const used = new Set();
    Object.values(g.specific).forEach((a) => a.forEach((i) => used.add(i)));
    if (!used.size) return;
    const remap = new Map(), calls = [];
    [...used].sort((a, b) => a - b).forEach((i) => { remap.set(i, calls.length); calls.push(data.calls[i]); });
    const fix = (map) => Object.fromEntries(Object.entries(map).map(([h, a]) => [h, a.filter((i) => i === -1 || remap.has(i)).map((i) => (i === -1 ? -1 : remap.get(i)))]).filter(([, a]) => a.length));
    const shard = { calls, specific: fix(g.specific), except: fix(g.except) };
    const file = 'scriptlets-' + name + '-' + n + '.js';
    fs.writeFileSync(path.join(OUT, file), [
      '/* Generated by scripts/build-rules.js from the "' + name + '" filter lists: page scripts for the sites they name.',
      ' * Library: src/scriptlets-lib.js. Do not edit by hand. */',
      '(function () {',
      "  'use strict';",
      '  var DATA = JSON.parse(' + JSON.stringify(JSON.stringify(shard)) + ');',
      '  var has = Object.prototype.hasOwnProperty;',
      '  var host = location.hostname;',
      '  if (!host) return;',
      "  var labels = host.split('.');",
      '  var cands = [];',
      "  for (var i = 0; i < labels.length; i++) cands.push(labels.slice(i).join('.'));",
      '  var skip = new Set(), all = false, run = [];',
      '  cands.forEach(function (c) { if (has.call(DATA.except, c)) DATA.except[c].forEach(function (n) { if (n === -1) all = true; else skip.add(n); }); });',
      '  if (all) return;',
      '  cands.forEach(function (c) { if (has.call(DATA.specific, c)) DATA.specific[c].forEach(function (n) { if (!skip.has(n) && run.indexOf(n) === -1) run.push(n); }); });',
      '  if (!run.length) return;',
      '  var lib = (' + scriptletLib.toString() + ')();',
      '  run.forEach(function (n) {',
      '    var call = DATA.calls[n];',
      '    if (!has.call(lib, call[0])) return;',
      '    try { lib[call[0]].apply(null, call.slice(1)); } catch (e) { /* page changed under us */ }',
      '  });',
      '})();',
      ''
    ].join('\n'));
    index.push({ file, hosts: Object.keys(shard.specific).sort() });
  });
  fs.writeFileSync(path.join(OUT, 'scriptlets-' + name + '.json'), JSON.stringify(index));
  return 'scriptlets-' + name + '.json';
}

function header(text, names) {
  for (const name of names) {
    const m = new RegExp('^!\\s*' + name + ':\\s*(.+)$', 'mi').exec(text);
    if (m) return m[1].trim();
  }
  return '?';
}

function cosmeticFile(ruleset) { return ruleset === 'ads' ? 'cosmetic.json' : 'cosmetic-' + ruleset + '.json'; }

function lines(text) { return text.split(/\r?\n/); }

async function main() {
  const offline = process.argv.includes('--offline');
  const texts = {};
  for (const list of LISTS) texts[list.id] = await load(list, offline);

  const byRuleset = new Map();
  const report = [];
  for (const list of LISTS) {
    let text = texts[list.id];
    if (list.without) {
      const other = new Set(lines(texts[list.without]).map((l) => l.trim()));
      text = lines(text).filter((l) => !other.has(l.trim())).join('\n');
    }
    if (!byRuleset.has(list.ruleset)) byRuleset.set(list.ruleset, []);
    byRuleset.get(list.ruleset).push(text);
    const title = header(texts[list.id], ['Title']);
    report.push('| ' + (title === '?' ? list.id : title) + ' | ' + header(texts[list.id], ['Version', 'Last modified']) +
      ' | ' + list.license + ' | ' + list.by + ' | ' + (list.url || list.local) + ' |');
  }

  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^scriptlets-[\w-]+\.(js|json)$/.test(f)) fs.rmSync(path.join(OUT, f)); // old build output
  let total = 0, onByDefault = 1; // + base.json
  const counts = [];
  const meta = [];
  const allowIds = {}; // the popup counts blocked requests: list exceptions must not count
  for (const [name, parts] of byRuleset) {
    const { rules, stats } = compileNetwork(parts.join('\n'));
    total += rules.length;
    if (DEFAULTS.lists[name]) onByDefault += rules.length;
    fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(rules));
    allowIds[name] = rules.filter((r) => r.action.type !== 'block').map((r) => r.id);

    const db = mergeCosmetic(...parts.map(compileCosmetic));
    const nKeyed = Object.values(db.keyed).reduce((n, a) => n + a.length, 0);
    const nSpecific = Object.values(db.specific).reduce((n, a) => n + a.length, 0);
    fs.writeFileSync(path.join(OUT, cosmeticFile(name)), JSON.stringify(db));
    const nProc = Object.values(db.procedural).reduce((n, a) => n + a.length, 0);
    const sl = compileScriptlets(parts.join('\n'), { trusted: name === 'ublock' }); // trusted ones: uBlock's own lists only
    const slFile = writeScriptlets(name, sl);
    const entry = { id: name, rules: rules.length, filters: stats.converted, selectors: nKeyed + db.complex.length + nSpecific + nProc, cosmetic: cosmeticFile(name) };
    if (slFile) { entry.scriptlets = slFile; entry.scriptletCount = Object.values(sl.specific).reduce((n, a) => n + a.length, 0); }
    meta.push(entry);
    counts.push('- ' + name + '.json: ' + rules.length + ' rules (' + stats.converted + ' filters converted, ' + stats.skipped +
      ' skipped); ' + cosmeticFile(name) + ': ' + nKeyed + ' generic keyed, ' + db.complex.length + ' generic complex, ' +
      nSpecific + ' site-specific, ' + nProc + ' procedural' + (slFile ? '; ' + sl.calls.length + ' scriptlets on ' + Object.keys(sl.specific).length + ' sites' : ''));
  }
  // the lists on by default must fit in the guaranteed static rule budget; with everything on, the
  // browser's shared pool usually has room, and the settings page checks before switching a list on
  if (onByDefault >= MAX_RULES) throw new Error('Too many rules on by default: ' + onByDefault + ' >= ' + MAX_RULES);
  if (total >= MAX_RULES) console.warn('Note: all lists together need ' + total + ' rules (guaranteed: ' + MAX_RULES + ')');
  fs.writeFileSync(path.join(OUT, 'allow-ids.json'), JSON.stringify(allowIds));
  fs.writeFileSync(path.join(OUT, 'lists.json'), JSON.stringify(meta));

  fs.writeFileSync(path.join(OUT, 'LISTS.md'), [
    '# Filter lists bundled in BlockBull',
    '',
    'Generated by `node scripts/build-rules.js`. Do not edit the JSON files by hand.',
    '',
    '| List | Version | License | Authors | Source |',
    '|---|---|---|---|---|',
    ...report,
    '',
    "Fanboy's Annoyance List is shipped without the lines it shares with the Easylist Cookie List.",
    '',
    '## Output',
    ...counts,
    '',
    'Network rules on by default: ' + onByDefault + ' (guaranteed ' + MAX_RULES + '); with every list on: ' + total,
    ''
  ].join('\n'));
  console.log(counts.join('\n') + '\nNetwork rules on by default: ' + onByDefault + '; with every list on: ' + total);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
