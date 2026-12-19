/*
 * Turns Adblock Plus / EasyList filter lists into:
 *  - declarativeNetRequest rules (network blocking done by the browser), and
 *  - a cosmetic database (CSS selectors that hide ad boxes).
 * Written for BlockBull from the public filter syntax docs; no code from other blockers.
 * Anything we can't express exactly is skipped: a skipped filter lets an ad through,
 * a wrongly broadened one would break websites.
 * Runs in Node (scripts/build-rules.js) and in the extension (your own filters, see background.js).
 */
(function (root) {
  'use strict';

  // Punycode for non-ASCII domains; plain ASCII is returned as is and checked by the caller.
  function domainToASCII(s) {
    if (/^[\x00-\x7f]*$/.test(s)) return s;
    if (/[/?#@:%]/.test(s) || /\s/.test(s) || s.indexOf(String.fromCharCode(92)) !== -1) return ''; // no paths, ports, users, spaces or backslashes
    try { return new URL('http://' + s + '/').hostname; } catch (e) { return ''; }
  }

  // A stub redirect must beat the block of the same filter, and a list exception must beat both.
  const PRIORITY = { block: 10, redirect: 11, allow: 12, allowAll: 20, important: 30 };

  // Stubs bundled in resources/ (written for BlockBull), by the names lists use for them.
  const STUBS = {
    'noop.js': ['noop.js', 'noopjs', 'abp-resource:blank-js'],
    'noop.html': ['noop.html', 'noopframe', 'abp-resource:blank-html'],
    'noop.txt': ['noop.txt', 'nooptext', 'abp-resource:blank-text'],
    'noop.css': ['noop.css', 'noopcss', 'abp-resource:blank-css'],
    'noop.json': ['noop.json', 'noopjson'],
    '1x1.gif': ['1x1.gif', '1x1-transparent.gif', 'abp-resource:1x1-transparent-gif'],
    '2x2.png': ['2x2.png', '2x2-transparent.png', 'abp-resource:2x2-transparent-png'],
    '3x2.png': ['3x2.png', '3x2-transparent.png', 'abp-resource:3x2-transparent-png'],
    '32x32.png': ['32x32.png', '32x32-transparent.png', 'abp-resource:32x32-transparent-png'],
    'googletagmanager_gtm.js': ['googletagmanager_gtm.js', 'googletagmanager.com/gtm.js'],
    'google-analytics_analytics.js': ['google-analytics_analytics.js', 'google-analytics.com/analytics.js'],
    'google-analytics_ga.js': ['google-analytics_ga.js', 'google-analytics.com/ga.js'],
    'googletagservices_gpt.js': ['googletagservices_gpt.js', 'googletagservices.com/gpt.js'],
    'googlesyndication_adsbygoogle.js': ['googlesyndication_adsbygoogle.js', 'googlesyndication.com/adsbygoogle.js'],
    'amazon_apstag.js': ['amazon_apstag.js'],
    'scorecardresearch_beacon.js': ['scorecardresearch_beacon.js', 'scorecardresearch.com/beacon.js'],
    'prebid-ads.js': ['prebid-ads.js'],
    'fuckadblock.js': ['fuckadblock.js-3.2.0', 'nofab']
  };
  const STUB_BY_NAME = {};
  Object.keys(STUBS).forEach((file) => STUBS[file].forEach((n) => { STUB_BY_NAME[n] = file; }));
  const STUB_TYPES = { js: ['script'], html: ['sub_frame'], txt: ['xmlhttprequest', 'other'], json: ['xmlhttprequest', 'other'],
    css: ['stylesheet'], gif: ['image'], png: ['image'] };

  const TYPE_MAP = {
    script: ['script'], image: ['image'], stylesheet: ['stylesheet'], css: ['stylesheet'],
    object: ['object'], xmlhttprequest: ['xmlhttprequest'], xhr: ['xmlhttprequest'],
    subdocument: ['sub_frame'], frame: ['sub_frame'], ping: ['ping'], beacon: ['ping'],
    media: ['media'], font: ['font'], websocket: ['websocket'], other: ['other'],
    document: ['main_frame', 'sub_frame'], doc: ['main_frame', 'sub_frame']
  };
  const PARAM_RE = /^[A-Za-z0-9_.-]{1,100}$/;
  const METHODS = ['connect', 'delete', 'get', 'head', 'options', 'patch', 'post', 'put'];
  const COSMETIC_ONLY =new Set(['elemhide', 'ehide', 'generichide', 'ghide', 'specifichide', 'shide', 'genericblock']);

  // ---------- helpers ----------

  function toDomain(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/\.$/, '');
    if (!s || s.indexOf('*') !== -1) return null;
    const a = domainToASCII(s);
    return a && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a) ? a : null;
  }

  // A whole ending, not a site: "com", or "co.uk" / "com.br" (same test as site-rules.js isSuffix).
  const SLD = { co: 1, com: 1, net: 1, org: 1, gov: 1, gob: 1, edu: 1, ac: 1, or: 1, ne: 1, go: 1, mil: 1 };
  function wholeEnding(d) {
    const l = String(d || '').split('.');
    return l.length < 2 || (l.length === 2 && SLD[l[0]] === 1 && l[1].length === 2);
  }

  // "a.com|~b.com" -> {inc, exc}; null when any entry can't be expressed (e.g. "site.*").
  function parseDomainList(value, sep) {
    const inc = [], exc = [];
    for (const part of value.split(sep)) {
      if (!part) continue;
      const neg = part.charAt(0) === '~';
      const d = toDomain(neg ? part.slice(1) : part);
      if (!d) return null;
      (neg ? exc : inc).push(d);
    }
    return { inc, exc };
  }

  function splitFilter(body) {
    if (body.charAt(0) === '/' && /\/(\$|$)/.test(body.slice(1))) return null; // regex filter
    const i = body.lastIndexOf('$');
    if (i === -1) return { pattern: body, options: [] };
    return { pattern: body.slice(0, i), options: body.slice(i + 1).split(',').map((o) => o.trim()).filter(Boolean) };
  }

  function normalizeKey(line) {
    const exception = line.startsWith('@@');
    const sp = splitFilter(exception ? line.slice(2) : line);
    if (!sp) return line;
    const opts = sp.options.filter((o) => o !== 'badfilter').sort();
    return (exception ? '@@' : '') + sp.pattern + (opts.length ? '$' + opts.join(',') : '');
  }

  function isCosmeticLine(line) {
    return /^[^\s/|$#@]*#@?[?$%]?#/.test(line);
  }

  // ---------- network ----------

  function convertNetwork(line) {
    const exception = line.startsWith('@@');
    const sp = splitFilter(exception ? line.slice(2) : line);
    if (!sp) return null;

    const cond = {};
    const types = new Set(), notTypes = new Set();
    let important = false, docException = false, removeParam = '', stub = '';

    for (const raw of sp.options) {
      const neg = raw.charAt(0) === '~';
      const name = (neg ? raw.slice(1) : raw).toLowerCase();
      const eq = name.indexOf('=');
      const key = eq === -1 ? name : name.slice(0, eq);
      const val = eq === -1 ? '' : raw.slice(raw.indexOf('=') + 1);

      if (TYPE_MAP[key] && eq === -1) {
        if ((key === 'document' || key === 'doc') && exception && !neg) docException = true;
        else if (docException || (exception && !neg && types.has('main_frame'))) return null; // "$document" mixed with other types
        TYPE_MAP[key].forEach((t) => (neg ? notTypes : types).add(t));
      } else if (key === 'popup' && !neg) {
        types.add('popup');
      } else if (key === 'third-party' || key === '3p') {
        cond.domainType = neg ? 'firstParty' : 'thirdParty';
      } else if (key === 'first-party' || key === '1p') {
        cond.domainType = neg ? 'thirdParty' : 'firstParty';
      } else if ((key === 'domain' || key === 'from') && !neg) {
        const d = parseDomainList(val, '|');
        if (!d) return null;
        if (d.inc.length) cond.initiatorDomains = d.inc;
        if (d.exc.length) cond.excludedInitiatorDomains = d.exc;
      } else if (key === 'to' && !neg) {
        const d = parseDomainList(val, '|');
        if (!d) return null;
        if (d.inc.length) cond.requestDomains = d.inc;
        if (d.exc.length) cond.excludedRequestDomains = d.exc;
      } else if (key === 'denyallow' && !neg) {
        const d = parseDomainList(val, '|');
        if (!d || d.exc.length) return null;
        cond.excludedRequestDomains = d.inc;
      } else if (key === 'match-case' && !neg) {
        cond.isUrlFilterCaseSensitive = true;
      } else if (key === 'important' && !neg) {
        important = true;
      } else if ((key === 'redirect' || key === 'rewrite') && !neg && !exception) {
        const name = key === 'redirect' ? val.replace(/:\d+$/, '') : val;
        if (key === 'rewrite' && name.indexOf('abp-resource:') !== 0) return null;
        if (!Object.prototype.hasOwnProperty.call(STUB_BY_NAME, name)) return null; // no stub of ours: skip, never just block
        stub = STUB_BY_NAME[name];
      } else if (key === 'removeparam' && !neg && !exception) {
        if (!PARAM_RE.test(val)) return null; // regex, negated or "all parameters": can't express exactly
        removeParam = val;
      } else if (key === 'method' && !neg) {
        const inc = [], exc = [];
        for (const part of val.toLowerCase().split('|')) {
          const n = part.charAt(0) === '~';
          const m = n ? part.slice(1) : part;
          if (METHODS.indexOf(m) === -1) return null;
          (n ? exc : inc).push(m);
        }
        if (inc.length) cond.requestMethods = inc;
        if (exc.length) cond.excludedRequestMethods = exc;
      } else {
        return null; // cosmetic-only, csp, unknown...
      }
    }

    if (types.has('popup')) {
      types.delete('popup');
      if (!types.size) return null; // DNR can't block popups
    }

    let pattern = sp.pattern.replace(/^\*+/, '').replace(/\*+$/, '');
    if (pattern === '||' || pattern === '|') pattern = '';
    if (pattern && !/^[\x21-\x7e]+$/.test(pattern)) {
      // allow a non-ASCII host only in the plain "||host^" form
      const m = /^\|\|([^/^*|:?]+)\^$/.exec(pattern);
      const d = m && toDomain(m[1]);
      if (!d) return null;
      pattern = '||' + d + '^';
    }

    const host = /^\|\|([a-z0-9.-]+)\^?$/i.exec(pattern);
    if (host && (removeParam || pattern.slice(-1) === '^') && !cond.isUrlFilterCaseSensitive && toDomain(host[1]) && !cond.requestDomains) {
      cond.requestDomains = [toDomain(host[1])];
    } else if (pattern) {
      if (pattern.startsWith('||*') || removeParam) return null; // clean links: only whole sites
      cond.urlFilter = pattern;
    }

    if (removeParam) {
      // Clean links: the browser drops the parameter and reloads the address without it.
      // The urlFilter keeps the rule off addresses that don't carry the parameter at all.
      cond.urlFilter = removeParam + '=';
      if (!types.size && !notTypes.size) cond.resourceTypes = ['main_frame', 'sub_frame'];
    }

    if (!cond.urlFilter && !cond.requestDomains && !cond.initiatorDomains) return null; // would match everything

    const action = removeParam
      ? { type: 'redirect', redirect: { transform: { queryTransform: { removeParams: [removeParam] } } } }
      : { type: exception ? 'allow' : 'block' };
    const rule = { priority: PRIORITY.block, action: action, condition: cond };
    if (docException) {
      if (types.size > 2 || notTypes.size) return null; // only plain "$document" exceptions
      rule.action.type = 'allowAllRequests';
      rule.priority = PRIORITY.allowAll;
      cond.resourceTypes = ['main_frame', 'sub_frame'];
    } else {
      if (types.size) {
        notTypes.forEach((t) => types.delete(t));
        if (!types.size) return null;
        cond.resourceTypes = [...types].sort();
      } else if (notTypes.size) {
        cond.excludedResourceTypes = [...notTypes].sort();
      }
      if (exception) rule.priority = PRIORITY.allow;
    }
    if (important) rule.priority = PRIORITY.important;
    if (stub) {
      if (removeParam || docException) return null;
      rule.stub = stub;
    }
    return rule;
  }

  // "@@||shop.com^$removeparam=ref" keeps "ref" on shop.com. Exceptions we can't express as
  // whole sites drop every rule for that parameter (a kept tracker is better than a broken shop).
  // An empty name ("$removeparam" alone) stands for every parameter.
  const REMOVEPARAM_RE = /[$,]removeparam(=|,|$)/;
  function removeparamExceptions(lines) {
    const sites = new Map(), dropped = new Set();
    for (const line of lines) {
      if (!line.startsWith('@@') || !REMOVEPARAM_RE.test(line)) continue;
      const sp = splitFilter(line.slice(2));
      const opt = sp && sp.options.find((o) => /^removeparam(=|$)/.test(o));
      if (!opt) continue;
      const name = opt.indexOf('=') === -1 ? '' : opt.slice(opt.indexOf('=') + 1);
      if (name && !PARAM_RE.test(name)) continue; // exception for a regex rule we never made
      if (sp.options.some((o) => /^app=/.test(o))) continue; // for a desktop app, not the browser
      // Keep the parameter on the whole site named by the pattern or by domain= (broader than
      // the exception, so it can only keep more parameters, never break the page).
      const found = [];
      const m = /^\|\|([^/^*|:?$]+)/.exec(sp.pattern);
      if (m && toDomain(m[1])) found.push(toDomain(m[1]));
      const dom = sp.options.find((o) => /^(domain|from)=/.test(o));
      const list = dom ? parseDomainList(dom.slice(dom.indexOf('=') + 1), '|') : null;
      if (list) list.inc.forEach((d) => found.push(d));
      if (found.length) {
        if (!sites.has(name)) sites.set(name, []);
        found.forEach((d) => sites.get(name).push(d));
      } else if (!(m || dom)) {
        dropped.add(name); // no site at all: e.g. "@@/login?$removeparam=x"
      } // a site we can't express ("archive.*"): ignored
    }
    return { sites, dropped };
  }

  // Lists added by address and "My filters" (which a backup or sync can fill) are not trusted like the
  // bundled lists: an exception from them must name a site (not "co.uk", not every address like
  // "@@|http$document") and can't use $important to beat the user's own per-site blocks.
  function limitException(rule) {
    const type = rule.action.type;
    if (type !== 'allow' && type !== 'allowAllRequests') return rule;
    const c = rule.condition;
    for (const k of ['requestDomains', 'initiatorDomains']) {
      if (!c[k]) continue;
      c[k] = c[k].filter((d) => !wholeEnding(d));
      if (!c[k].length) return null;
    }
    const host = /^\|\|([a-z0-9.-]+)(?:[/^:?]|$)/i.exec(c.urlFilter || '');
    if (!c.requestDomains && !c.initiatorDomains && !(host && toDomain(host[1]) && !wholeEnding(toDomain(host[1])))) return null;
    if (rule.priority > PRIORITY.allowAll) rule.priority = type === 'allow' ? PRIORITY.allow : PRIORITY.allowAll;
    return rule;
  }

  // opts.strict: the filters come from a list added by address or from "My filters" (see limitException).
  function compileNetwork(text, opts) {
    const strict = !!(opts && opts.strict);
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim());
    const bad = new Set();
    for (const l of lines) if (/[$,]badfilter(,|$)/.test(l)) bad.add(normalizeKey(l));

    const stats = { total: 0, converted: 0, skipped: 0 };
    const merged = new Map();  // condition-without-domains -> rule with requestDomains set
    const singles = new Map(); // dedupe
    const keep = removeparamExceptions(lines);
    for (const line of lines) {
      if (!line || line.charAt(0) === '!' || line.charAt(0) === '[' || isCosmeticLine(line)) continue;
      stats.total++;
      if (/[$,]badfilter(,|$)/.test(line) || bad.has(normalizeKey(line))) { stats.skipped++; continue; }
      if (line.startsWith('@@') && REMOVEPARAM_RE.test(line)) { stats.converted++; continue; } // read by removeparamExceptions
      let rule = convertNetwork(line);
      if (rule && strict) rule = limitException(rule);
      if (!rule) { stats.skipped++; continue; }
      if (rule.stub) {
        // "$redirect": the block stays, and a slightly stronger rule serves the stub instead.
        const file = rule.stub;
        delete rule.stub;
        const cond = JSON.parse(JSON.stringify(rule.condition));
        if (!cond.resourceTypes) { cond.resourceTypes = STUB_TYPES[file.split('.').pop()]; delete cond.excludedResourceTypes; }
        const red = { priority: rule.priority === PRIORITY.important ? PRIORITY.important + 1 : PRIORITY.redirect,
          action: { type: 'redirect', redirect: { extensionPath: '/resources/' + file } }, condition: cond };
        singles.set(JSON.stringify(red), red);
      }
      const c = rule.condition;
      if (rule.action.type === 'redirect' && rule.action.redirect.transform) {
        const name = rule.action.redirect.transform.queryTransform.removeParams[0];
        if (keep.dropped.has(name) || keep.dropped.has('')) { stats.skipped++; continue; }
        const ex = [...(keep.sites.get(name) || []), ...(keep.sites.get('') || [])];
        if (ex.length) c.excludedRequestDomains = [...new Set([...(c.excludedRequestDomains || []), ...ex])].sort();
      }
      stats.converted++;
      if (c.requestDomains && (!c.urlFilter || rule.action.type === 'redirect')) {
        const { requestDomains, ...rest } = c;
        const key = JSON.stringify([rule.priority, rule.action, rest]);
        let m = merged.get(key);
        if (!m) { m = { rule: { ...rule, condition: { ...rest } }, domains: new Set() }; merged.set(key, m); }
        requestDomains.forEach((d) => m.domains.add(d));
      } else {
        singles.set(JSON.stringify(rule), rule);
      }
    }

    const rules = [];
    for (const m of merged.values()) {
      rules.push({ ...m.rule, condition: { requestDomains: [...m.domains].sort(), ...m.rule.condition } });
    }
    for (const r of singles.values()) rules.push(r);
    rules.forEach((r, i) => { r.id = i + 1; });
    return { rules: rules.map((r) => ({ id: r.id, priority: r.priority, action: r.action, condition: r.condition })), stats };
  }

  // ---------- cosmetic ----------

  const PROCEDURAL_RE = /:(-abp-|has-text|contains|xpath|matches-|upward|remove|style|watch-attr|min-text-length|others|if\(|if-not|nth-ancestor|spath)/i;

  // Safe to put in "<selector>{display:none!important}": quotes closed, brackets matched by type,
  // no braces, comments or trailing backslash (any of those could swallow the next CSS rule),
  // and outside quotes no "@" (at-rules such as @import), ";" or url()/image-set() that could load a file.
  // Returns {ok, topComma}.
  const LOADS_RE = /^(url|image-set|image|src)\(/i;
  function checkSelector(sel) {
    if (!sel || sel.length > 1000 || /[{}\r\n\u0000-\u001f]|\/\*|\*\//.test(sel)) return { ok: false };
    const stack = [];
    let quote = '', topComma = false;
    for (let i = 0; i < sel.length; i++) {
      const ch = sel.charAt(i);
      if (ch === '\\') { if (i === sel.length - 1) return { ok: false }; i++; continue; }
      if (quote) { if (ch === quote) quote = ''; continue; }
      if (ch === '@' || ch === ';') return { ok: false };
      if (LOADS_RE.test(sel.slice(i, i + 10)) && !/[a-z0-9_-]/i.test(sel.charAt(i - 1))) return { ok: false };
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '[') stack.push(']');
      else if (ch === '(') stack.push(')');
      else if (ch === ']' || ch === ')') { if (stack.pop() !== ch) return { ok: false }; }
      else if (ch === ',' && !stack.length) topComma = true;
    }
    return { ok: !quote && !stack.length, topComma };
  }

  // ---------- procedural hiding filters ----------
  // "div.post:has-text(Sponsored)", "span:has-text(Ad):upward(2)", ".x:remove()"...: things CSS can't say.
  // Parsed here into { sel, tasks: [[op, arg], ...], action } and run in the page by src/procedural.js.
  // Anything unknown or unsafe makes the whole filter null (skipped).

  const PROC_ALIAS = {
    'has-text': 'has-text', 'contains': 'has-text', '-abp-contains': 'has-text',
    'has': 'has', '-abp-has': 'has', 'if': 'has', 'not': 'not', 'if-not': 'not',
    'upward': 'upward', 'nth-ancestor': 'upward',
    'matches-css': 'matches-css', 'matches-css-before': 'matches-css', 'matches-css-after': 'matches-css',
    'min-text-length': 'min-text-length', 'matches-path': 'matches-path', 'xpath': 'xpath',
    'remove': 'remove', 'style': 'style'
  };
  const PROC_NAME_RE = /^:(-abp-[a-z-]+|[a-z-]+)\(/;
  const ANY_PROC_RE = /:(-abp-[a-z-]+|has-text|contains|upward|nth-ancestor|matches-css(-before|-after)?|min-text-length|matches-path|xpath|remove|style|if|if-not|others|watch-attr|matches-attr|matches-prop|matches-media)\(/;

  // Index of the ")" closing the "(" at open, honouring quotes and escapes; -1 if unbalanced.
  function closeParen(s, open) {
    let depth = 0, quote = '';
    for (let i = open; i < s.length; i++) {
      const ch = s.charAt(i);
      if (ch === '\\') { i++; continue; }
      if (quote) { if (ch === quote) quote = ''; continue; }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') { depth--; if (depth === 0) return i; }
    }
    return -1;
  }

  // Is the ":name(" at i procedural? :has/:not only when there is procedural syntax inside.
  function procAt(s, i) {
    const m = PROC_NAME_RE.exec(s.slice(i));
    if (!m) return null;
    const name = m[1];
    if (!PROC_ALIAS[name]) return ANY_PROC_RE.test(':' + name + '(') ? { name: '', bad: true } : null;
    const open = i + m[0].length - 1;
    const close = closeParen(s, open);
    if (close === -1) return { name: '', bad: true };
    const arg = s.slice(open + 1, close);
    if ((name === 'has' || name === 'not') && !ANY_PROC_RE.test(arg)) return null; // native CSS
    return { name: PROC_ALIAS[name], raw: name, arg: arg, end: close + 1 };
  }

  // First top-level procedural operator from position from; -1 when none.
  function findProc(s, from) {
    let depth = 0, quote = '';
    for (let i = from; i < s.length; i++) {
      const ch = s.charAt(i);
      if (ch === '\\') { i++; continue; }
      if (quote) { if (ch === quote) quote = ''; continue; }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '[' || ch === '(') depth++;
      else if (ch === ']' || ch === ')') depth--;
      else if (ch === ':' && depth === 0 && procAt(s, i)) return i;
    }
    return -1;
  }

  // Regexes from lists run on page text, so one that takes ages on long text freezes the tab.
  // Refused: a repeated group that holds a repeat or alternatives, like (a+)+, (\w\w?)+ or (a|aa)+
  // (time doubles with every character), and more than one open-ended repeat (* + {n,}) unless the
  // regex is anchored with ^ (.*.*x or \s*\s*x grow with the cube of the text length). With at most
  // that, and the text cut to 5000 characters in procedural.js, the worst case stays in milliseconds.
  const SAFE_REPEATS = 1, SAFE_REPEATS_ANCHORED = 2;
  function slowRegex(src) {
    let s = src
      .replace(/\\./g, 'x')                                       // an escape is one character
      .replace(/\[[^\]]*\]/g, 'x')                                // so is a character class
      .replace(/\((?:\?(?:[:=!]|<[=!]|<[A-Za-z]\w*>))/g, '(');    // (?: (?= (?! (?<= (?<! (?<name>
    const anchored = s.charAt(0) === '^' && !/^[^()]*\|/.test(s);
    for (let i = 0; i < 100; i++) { // innermost group first, folded into one character
      const m = /\(([^()]*)\)(\*|\+|\?|\{\d*,?\d*\})?/.exec(s);
      if (!m) break;
      const inner = m[1], q = m[2] || '';
      const repeats = /^(\*|\+|\{\d+,\d*\})$/.test(q);
      if (repeats && (/[*+?}\x01]/.test(inner) || inner.indexOf('|') !== -1)) return true;
      const folded = /[*+}\x01]/.test(inner) || /^(\*|\+|\{\d+,\})$/.test(q) ? '\x01' : 'x';
      s = s.slice(0, m.index) + folded + s.slice(m.index + m[0].length);
    }
    const open = (s.match(/[*+\x01]|\{\d+,\}/g) || []).length; // open-ended repeats (a folded group counts once)
    return open > (anchored ? SAFE_REPEATS_ANCHORED : SAFE_REPEATS);
  }
  function validRegexOrText(s) {
    if (!s || s.length > 500) return false;
    const m = /^\/(.+)\/([imsu]*)$/.exec(s);
    if (!m) return true;
    if (m[1].length > 200 || slowRegex(m[1])) return false;
    try { new RegExp(m[1], m[2]); return true; } catch (e) { return false; }
  }

  // "overflow: auto !important; position: static" -> [[prop, value, important]], null if unsafe.
  function parseStyle(text) {
    if (!text || text.length > 500 || /[{}<>@\\]|\/\*|url\s*\(|image-set|image\s*\(|expression|javascript:/i.test(text)) return null;
    const out = [];
    for (const part of text.split(';')) {
      if (!part.trim()) continue;
      const m = /^\s*(-?[a-z][a-z-]*)\s*:\s*([^;]+?)\s*(!\s*important)?\s*$/i.exec(part);
      if (!m) return null;
      out.push([m[1].toLowerCase(), m[2], !!m[3]]);
    }
    return out.length ? out : null;
  }

  function parseTask(op, arg, depth) {
    switch (op.name) {
      case 'has-text':
      case 'matches-path':
        return validRegexOrText(arg) ? [op.name, arg] : null;
      case 'has':
      case 'not': {
        const sub = parseProceduralAt(arg.trim(), depth + 1, true);
        return sub ? [op.name, sub] : null;
      }
      case 'upward': {
        const a = arg.trim();
        if (/^\d+$/.test(a)) { const n = Number(a); return n >= 1 && n <= 256 ? ['upward', n] : null; }
        return op.raw === 'upward' && checkSelector(a).ok ? ['upward', a] : null;
      }
      case 'matches-css': {
        const m = /^\s*([a-z-]+)\s*:\s*(.+?)\s*$/i.exec(arg);
        if (!m || !validRegexOrText(m[2])) return null;
        const pseudo = op.raw === 'matches-css-before' ? '::before' : op.raw === 'matches-css-after' ? '::after' : '';
        return ['matches-css', [pseudo, m[1].toLowerCase(), m[2]]];
      }
      case 'min-text-length': {
        const n = Number(arg.trim());
        return Number.isInteger(n) && n > 0 && n < 1e6 ? ['min-text-length', n] : null;
      }
      case 'xpath':
        return arg && arg.length <= 1000 ? ['xpath', arg] : null;
      default:
        return null;
    }
  }

  function parseProceduralAt(raw, depth, inner) {
    if (depth > 4 || !raw || raw.length > 1000 || /[{}\r\n]/.test(raw)) return null;
    let i = findProc(raw, 0);
    const sel = (i === -1 ? raw : raw.slice(0, i)).trim();
    if (sel && !checkSelector(sel).ok) return null;
    const out = { sel: sel, tasks: [], action: null };
    if (i === -1) return inner ? out : null; // nothing procedural
    while (i < raw.length) {
      if (out.action) return null; // :remove()/:style() must be last
      const op = procAt(raw, i);
      if (op) {
        if (op.bad) return null;
        if (op.name === 'remove') { if (op.arg.trim()) return null; out.action = ['remove']; }
        else if (op.name === 'style') { const st = parseStyle(op.arg); if (!st) return null; out.action = ['style', st]; }
        else { const t = parseTask(op, op.arg, depth); if (!t) return null; out.tasks.push(t); }
        i = op.end;
        continue;
      }
      // CSS after an operator: only "> x", "+ x", "~ x" or " x" (descendants), run from each match
      const next = findProc(raw, i);
      const css = (next === -1 ? raw.slice(i) : raw.slice(i, next));
      if (!/^\s|^[>+~]/.test(css) || !css.trim() || !checkSelector(css.trim()).ok) return null;
      out.tasks.push(['spath', css.trim()]);
      i = next === -1 ? raw.length : next;
    }
    if (!out.sel && !out.tasks.length) return null;
    if (!out.sel && !inner && out.tasks[0][0] !== 'xpath' && out.tasks[0][0] !== 'matches-path') return null;
    return out;
  }

  function parseProcedural(raw) {
    return parseProceduralAt(String(raw || '').trim(), 0, false);
  }

  function selectorKey(sel) {
    const m = /^(?:[a-zA-Z][a-zA-Z0-9-]*)?([.#])(-?[A-Za-z_][A-Za-z0-9_-]*)/.exec(sel);
    if (!m || sel.charAt(m[0].length) === '\\') return null;
    return m[1] + m[2];
  }

  function cosmeticDomain(raw) {
    const s = raw.trim().toLowerCase();
    if (/^[^*]+\.\*$/.test(s)) { // entity: "google.*"
      const base = toDomain(s.slice(0, -2) + '.x');
      return base ? base.slice(0, -2) + '.*' : (/^[a-z0-9-]+$/.test(s.slice(0, -2)) ? s : null);
    }
    return toDomain(s);
  }

  function emptyDb() {
    return { keyed: {}, complex: [], specific: {}, except: {}, procedural: {}, genericHide: [], elemHide: [], unhide: [] };
  }

  // Adds val to the list once. A Set kept beside each list makes this fast: searching the list itself
  // took minutes (and froze the service worker) on a huge list with hundreds of thousands of filters.
  const seenIn = new WeakMap();
  function addOnce(a, val) {
    let seen = seenIn.get(a);
    if (!seen) { seen = new Set(a); seenIn.set(a, seen); }
    if (seen.has(val)) return;
    seen.add(val);
    a.push(val);
  }

  function push(map, key, val) {
    if (key === '__proto__') return;
    // own keys only: a site named "constructor" must not reach Object.prototype
    const a = Object.prototype.hasOwnProperty.call(map, key) ? map[key] : (map[key] = []);
    addOnce(a, val);
  }

  // Generic rules run on every site: never let one hide the whole page.
  const PAGE_SELECTORS = new Set(['html', 'body', '*', ':root', 'html > body', 'html body']);

  function addGeneric(db, sel, topComma) {
    if (PAGE_SELECTORS.has(sel.toLowerCase())) return;
    const key = topComma ? null : selectorKey(sel);
    if (key) push(db.keyed, key, sel);
    else addOnce(db.complex, sel);
  }

  function applyUnhide(db) {
    const un = new Set(db.unhide);
    if (!un.size) return db;
    for (const k of Object.keys(db.keyed)) {
      db.keyed[k] = db.keyed[k].filter((s) => !un.has(s));
      if (!db.keyed[k].length) delete db.keyed[k];
    }
    db.complex = db.complex.filter((s) => !un.has(s));
    return db;
  }

  function compileCosmetic(text) {
    const db = emptyDb();
    const ghide = new Set(), ehide = new Set();
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.charAt(0) === '!' || line.charAt(0) === '[') continue;

      if (line.startsWith('@@')) { // network exceptions that switch cosmetics off for a site
        const m = /^@@\|\|([^/^$*|]+)\^?\$(.+)$/.exec(line);
        if (!m) continue;
        const d = toDomain(m[1]);
        const opts = m[2].toLowerCase().split(',');
        if (!d) continue;
        if (opts.some((o) => o === 'elemhide' || o === 'ehide' || o === 'document' || o === 'doc')) { ehide.add(d); ghide.add(d); }
        else if (opts.some((o) => o === 'generichide' || o === 'ghide')) ghide.add(d);
        continue;
      }

      const m = /^([^\s/|$#@]*)#(@)?([?$%])?#(.+)$/.exec(line);
      if (!m || (m[3] && m[3] !== '?')) continue; // snippets (#$#), raw JS (#%#)
      const exception = !!m[2];
      const sel = m[4].trim();
      if (sel.startsWith('+js(') || sel.charAt(0) === '^') continue;
      const procedural = m[3] === '?' || PROCEDURAL_RE.test(sel) || ANY_PROC_RE.test(sel);
      const chk = procedural ? { ok: !!parseProcedural(sel) } : checkSelector(sel);
      if (!chk.ok) continue;

      const inc = [], exc = [];
      let bad = false;
      for (const part of m[1] ? m[1].split(',') : []) {
        const neg = part.charAt(0) === '~';
        const d = cosmeticDomain(neg ? part.slice(1) : part);
        if (!d) { bad = true; break; }
        (neg ? exc : inc).push(d);
      }
      if (bad) continue;

      if (exception) {
        if (!inc.length) addOnce(db.unhide, sel);
        else inc.forEach((d) => push(db.except, d, sel));
        continue;
      }
      if (procedural) { inc.forEach((d) => push(db.procedural, d, sel)); continue; } // site-specific only
      if (inc.length) inc.forEach((d) => push(db.specific, d, sel));
      else addGeneric(db, sel, chk.topComma);
      exc.forEach((d) => push(db.except, d, sel));
    }
    db.genericHide = [...ghide].sort();
    db.elemHide = [...ehide].sort();
    return applyUnhide(db);
  }

  function mergeCosmetic(...dbs) {
    const out = emptyDb();
    const ghide = new Set(), ehide = new Set();
    for (const db of dbs) {
      for (const [k, v] of Object.entries(db.keyed)) v.forEach((s) => push(out.keyed, k, s));
      db.complex.forEach((s) => addOnce(out.complex, s));
      for (const [k, v] of Object.entries(db.specific)) v.forEach((s) => push(out.specific, k, s));
      for (const [k, v] of Object.entries(db.except)) v.forEach((s) => push(out.except, k, s));
      for (const [k, v] of Object.entries(db.procedural || {})) v.forEach((s) => push(out.procedural, k, s));
      db.genericHide.forEach((d) => ghide.add(d));
      db.elemHide.forEach((d) => ehide.add(d));
      db.unhide.forEach((s) => addOnce(out.unhide, s));
    }
    out.genericHide = [...ghide].sort();
    out.elemHide = [...ehide].sort();
    return applyUnhide(out);
  }

  function cosmeticSize(db) {
    return Object.keys(db.keyed).length + db.complex.length + Object.keys(db.specific).length +
      Object.keys(db.except).length + Object.keys(db.procedural || {}).length + db.unhide.length + db.genericHide.length + db.elemHide.length;
  }

  // ---------- scriptlets ("site##+js(name, args...)") ----------
  // Names (and uBlock Origin's short aliases) of the scriptlets in src/scriptlets-lib.js.
  const SCRIPTLETS = Object.create(null); // no "constructor", "toString"... from Object.prototype
  [
    ['set-constant', 'set'],
    ['abort-on-property-read', 'aopr'],
    ['abort-on-property-write', 'aopw'],
    ['abort-current-script', 'acs', 'abort-current-inline-script', 'acis'],
    ['abort-on-stack-trace', 'aost'],
    ['no-setTimeout-if', 'nostif', 'setTimeout-defuser', 'prevent-setTimeout'],
    ['no-setInterval-if', 'nosiif', 'setInterval-defuser', 'prevent-setInterval'],
    ['adjust-setTimeout', 'nano-stb', 'nano-setTimeout-booster'],
    ['adjust-setInterval', 'nano-sib', 'nano-setInterval-booster'],
    ['noeval-if', 'prevent-eval-if', 'noeval'],
    ['addEventListener-defuser', 'aeld', 'prevent-addEventListener'],
    ['no-window-open-if', 'nowoif', 'window.open-defuser', 'prevent-window-open'],
    ['no-fetch-if', 'prevent-fetch'],
    ['no-xhr-if', 'prevent-xhr'],
    ['json-prune'],
    ['json-prune-fetch-response'],
    ['json-prune-xhr-response'],
    ['trusted-replace-fetch-response', 'trusted-rpfr'],
    ['trusted-replace-xhr-response'],
    ['trusted-prevent-dom-bypass'],
    ['trusted-edit-inbound-object'],
    ['youtube-notice-retry'], // BlockBull's own, for filters/blockbull-youtube.txt
    ['remove-node-text', 'rmnt'],
    ['replace-node-text', 'rpnt'],
    ['remove-attr', 'ra'],
    ['remove-class', 'rc'],
    ['remove-cookie', 'cookie-remover'],
    ['set-local-storage-item'],
    ['set-session-storage-item']
  ].forEach((names) => names.forEach((n) => { SCRIPTLETS[n] = names[0]; }));
  // They rewrite what a site's server sends: only uBlock Origin's own lists may use them (as in uBlock).
  const TRUSTED = new Set(['trusted-replace-fetch-response', 'trusted-replace-xhr-response', 'trusted-prevent-dom-bypass',
    'trusted-edit-inbound-object', 'youtube-notice-retry']);
  // Longest filter and longest argument. uBlock's own lists have a few long ones (YouTube's is about 4,500).
  const SCRIPTLET_MAX = { line: 4000, arg: 1000 };
  const SCRIPTLET_MAX_TRUSTED = { line: 12000, arg: 10000 };

  // "+js(name, a\, b, 'c, d')" -> [canonical name, "a, b", "c, d"]; null when unknown or malformed
  // (and for the trusted ones unless opts.trusted).
  function parseScriptlet(raw, opts) {
    const s = String(raw || '').trim();
    const max = opts && opts.trusted ? SCRIPTLET_MAX_TRUSTED : SCRIPTLET_MAX;
    if (!s.startsWith('+js(') || s.charAt(s.length - 1) !== ')' || s.length > max.line) return null;
    const body = s.slice(4, -1);
    const args = [];
    let cur = '';
    for (let i = 0; i < body.length; i++) {
      const ch = body.charAt(i);
      if (ch === '\\' && body.charAt(i + 1) === ',') { cur += ','; i++; continue; }
      if (ch === ',') { args.push(cur); cur = ''; continue; }
      cur += ch;
    }
    args.push(cur);
    // quoted arguments may hold commas: re-join pieces split inside quotes
    const joined = [];
    for (let i = 0; i < args.length; i++) {
      let a = args[i].trim();
      const q = a.charAt(0);
      if ((q === '"' || q === "'") && !(a.length > 1 && a.charAt(a.length - 1) === q)) {
        let j = i + 1;
        while (j < args.length && !args[j].trim().endsWith(q)) j++;
        if (j >= args.length) return null;
        a = args.slice(i, j + 1).join(',').trim();
        i = j;
      }
      joined.push((q === '"' || q === "'") && a.length > 1 && a.charAt(a.length - 1) === q ? a.slice(1, -1) : a);
    }
    const name = SCRIPTLETS[(joined[0] || '').replace(/\.js$/, '')];
    if (!name || joined.length > 10 || joined.some((a) => a.length > max.arg)) return null;
    if (TRUSTED.has(name) && !(opts && opts.trusted)) return null;
    return [name].concat(joined.slice(1));
  }

  // Site scriptlets of a list: { calls: [[name, ...args]], specific: {host: [i]}, except: {host: [i | -1 for all]} }.
  // Generic ones and "site.*" forms are skipped (they can't be limited to the right pages).
  function compileScriptlets(text, opts) {
    const calls = [], index = new Map(), specific = {}, except = {}, off = new Set();
    const entries = [];
    for (const rawLine of String(text || '').split(/\r?\n/)) {
      const line = rawLine.trim();
      const m = /^([^\s/|$#@]*)#(@)?#(\+js\(.*\))$/.exec(line);
      if (!m) continue;
      const exception = !!m[2];
      const doms = m[1] ? m[1].split(',') : [];
      if (exception && m[3] === '+js()') {
        doms.forEach((d) => { const h = toDomain(d); if (h) push(except, h, -1); });
        continue;
      }
      const call = parseScriptlet(m[3], opts);
      if (!call) continue;
      const key = JSON.stringify(call);
      if (exception && !doms.length) { off.add(key); continue; }
      entries.push({ exception, doms, call, key });
    }
    for (const e of entries) {
      if (off.has(e.key)) continue;
      const inc = [], exc = [];
      let bad = false;
      for (const part of e.doms) {
        const neg = part.charAt(0) === '~';
        const d = toDomain(neg ? part.slice(1) : part);
        if (!d) { bad = true; break; }
        (neg ? exc : inc).push(d);
      }
      if (bad || (!e.exception && !inc.length)) continue;
      let i = index.get(e.key);
      if (i === undefined) {
        if (e.exception) { i = -2; } else { i = calls.length; calls.push(e.call); index.set(e.key, i); }
      }
      if (e.exception) {
        if (i === -2) { i = calls.length; calls.push(e.call); index.set(e.key, i); } // an exception for a call seen later
        inc.forEach((d) => push(except, d, i));
        continue;
      }
      inc.forEach((d) => push(specific, d, i));
      exc.forEach((d) => push(except, d, i));
    }
    // drop calls only exceptions refer to
    const used = new Set();
    Object.values(specific).forEach((a) => a.forEach((i) => used.add(i)));
    const remap = new Map(), kept = [];
    calls.forEach((c, i) => { if (used.has(i)) { remap.set(i, kept.length); kept.push(c); } });
    const fix = (map) => {
      const out = {};
      for (const [h, a] of Object.entries(map)) {
        const b = a.filter((i) => i === -1 || remap.has(i)).map((i) => (i === -1 ? -1 : remap.get(i)));
        if (b.length) out[h] = b;
      }
      return out;
    };
    return { calls: kept, specific: fix(specific), except: fix(except) };
  }

  // For the "My filters" box: how many lines block requests, how many hide things, and which are not understood.
  function analyzeFilters(text, opts) {
    const out = { network: 0, cosmetic: 0, bad: [] };
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.charAt(0) === '!' || line.charAt(0) === '[') continue;
      if (!isCosmeticLine(line) && compileNetwork(line, opts).rules.length) out.network++;
      else if (cosmeticSize(compileCosmetic(line))) out.cosmetic++;
      else out.bad.push(line);
    }
    return out;
  }

  const api = { compileNetwork, compileCosmetic, mergeCosmetic, analyzeFilters, checkSelector, selectorKey, parseProcedural, parseStyle, parseScriptlet, compileScriptlets, SCRIPTLETS, PRIORITY, STUBS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BBFilters = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
