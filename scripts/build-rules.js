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
const { compileNetwork, compileCosmetic, mergeCosmetic } = require('../src/filter-compiler.js');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(ROOT, '.cache', 'lists');
const OUT = path.join(ROOT, 'rules');
const MAX_RULES = 30000; // Chrome's guaranteed minimum of enabled static rules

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

async function load(list, offline) {
  if (list.local) return fs.readFileSync(path.join(ROOT, list.local), 'utf8'); // our own small lists
  const file = path.join(CACHE, list.id + '.txt');
  if (!offline) {
    const res = await fetch(list.url, { redirect: 'follow' });
    if (!res.ok) throw new Error(list.url + ' -> HTTP ' + res.status);
    const text = await res.text();
    if (!/^\s*(\[Adblock Plus|!)/.test(text) || text.length < 1000) throw new Error(list.url + ' does not look like a filter list');
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, text);
  }
  return fs.readFileSync(file, 'utf8');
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
  let total = 0;
  const counts = [];
  const meta = [];
  const allowIds = {}; // the popup counts blocked requests: list exceptions must not count
  for (const [name, parts] of byRuleset) {
    const { rules, stats } = compileNetwork(parts.join('\n'));
    total += rules.length;
    fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(rules));
    allowIds[name] = rules.filter((r) => r.action.type !== 'block').map((r) => r.id);

    const db = mergeCosmetic(...parts.map(compileCosmetic));
    const nKeyed = Object.values(db.keyed).reduce((n, a) => n + a.length, 0);
    const nSpecific = Object.values(db.specific).reduce((n, a) => n + a.length, 0);
    fs.writeFileSync(path.join(OUT, cosmeticFile(name)), JSON.stringify(db));
    meta.push({ id: name, rules: rules.length, filters: stats.converted, selectors: nKeyed + db.complex.length + nSpecific, cosmetic: cosmeticFile(name) });
    counts.push('- ' + name + '.json: ' + rules.length + ' rules (' + stats.converted + ' filters converted, ' + stats.skipped +
      ' skipped); ' + cosmeticFile(name) + ': ' + nKeyed + ' generic keyed, ' + db.complex.length + ' generic complex, ' +
      nSpecific + ' site-specific');
  }
  // every list can be switched on at once: the total must fit in the guaranteed static rule budget
  if (total >= MAX_RULES) throw new Error('Too many rules: ' + total + ' >= ' + MAX_RULES);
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
    'Total network rules: ' + total + ' (limit ' + MAX_RULES + ')',
    ''
  ].join('\n'));
  console.log(counts.join('\n') + '\nTotal network rules: ' + total);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
