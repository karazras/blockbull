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

  const PRIORITY = { block: 10, allow: 10, allowAll: 20, important: 30 };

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
    let important = false, docException = false, removeParam = '';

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

  function compileNetwork(text) {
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
      const rule = convertNetwork(line);
      if (!rule) { stats.skipped++; continue; }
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
    return { keyed: {}, complex: [], specific: {}, except: {}, genericHide: [], elemHide: [], unhide: [] };
  }

  function push(map, key, val) {
    const a = map[key] || (map[key] = []);
    if (a.indexOf(val) === -1) a.push(val);
  }

  // Generic rules run on every site: never let one hide the whole page.
  const PAGE_SELECTORS = new Set(['html', 'body', '*', ':root', 'html > body', 'html body']);

  function addGeneric(db, sel, topComma) {
    if (PAGE_SELECTORS.has(sel.toLowerCase())) return;
    const key = topComma ? null : selectorKey(sel);
    if (key) push(db.keyed, key, sel);
    else if (db.complex.indexOf(sel) === -1) db.complex.push(sel);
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
      if (!m || m[3]) continue; // procedural (#?#), snippets (#$#), raw JS (#%#)
      const exception = !!m[2];
      const sel = m[4].trim();
      if (sel.startsWith('+js(') || sel.charAt(0) === '^' || PROCEDURAL_RE.test(sel)) continue;
      const chk = checkSelector(sel);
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
        if (!inc.length) { if (db.unhide.indexOf(sel) === -1) db.unhide.push(sel); }
        else inc.forEach((d) => push(db.except, d, sel));
        continue;
      }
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
      db.complex.forEach((s) => { if (out.complex.indexOf(s) === -1) out.complex.push(s); });
      for (const [k, v] of Object.entries(db.specific)) v.forEach((s) => push(out.specific, k, s));
      for (const [k, v] of Object.entries(db.except)) v.forEach((s) => push(out.except, k, s));
      db.genericHide.forEach((d) => ghide.add(d));
      db.elemHide.forEach((d) => ehide.add(d));
      db.unhide.forEach((s) => { if (out.unhide.indexOf(s) === -1) out.unhide.push(s); });
    }
    out.genericHide = [...ghide].sort();
    out.elemHide = [...ehide].sort();
    return applyUnhide(out);
  }

  function cosmeticSize(db) {
    return Object.keys(db.keyed).length + db.complex.length + Object.keys(db.specific).length +
      Object.keys(db.except).length + db.unhide.length + db.genericHide.length + db.elemHide.length;
  }

  // For the "My filters" box: how many lines block requests, how many hide things, and which are not understood.
  function analyzeFilters(text) {
    const out = { network: 0, cosmetic: 0, bad: [] };
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.charAt(0) === '!' || line.charAt(0) === '[') continue;
      if (!isCosmeticLine(line) && compileNetwork(line).rules.length) out.network++;
      else if (cosmeticSize(compileCosmetic(line))) out.cosmetic++;
      else out.bad.push(line);
    }
    return out;
  }

  const api = { compileNetwork, compileCosmetic, mergeCosmetic, analyzeFilters, checkSelector, selectorKey, PRIORITY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BBFilters = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
