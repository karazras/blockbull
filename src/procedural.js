/*
 * Runs the procedural hiding filters for this site (":has-text()", ":upward()", ":remove()"...),
 * parsed by the service worker (src/filter-compiler.js parseProcedural) and handed over by cosmetic.js.
 * Re-checks the page when it changes, at most a few times per second.
 * Content script (isolated world): the page can't see or change this code.
 */
(function () {
  'use strict';
  if (window.BBProcedural) return;

  var MAX_FILTERS = 300;
  var MAX_ELEMENTS = 5000;   // per selection step, so a broad filter can't freeze the page
  var REGEX_RE = /^\/(.+)\/([imsu]*)$/;
  var MAX_REGEX_TEXT = 5000; // a regex only reads this much text, so even the slowest one allowed stays fast

  function matcher(s) {
    var m = REGEX_RE.exec(s);
    if (m) {
      try {
        var re = new RegExp(m[1], m[2]);
        return function (t) { return re.test(t.length > MAX_REGEX_TEXT ? t.slice(0, MAX_REGEX_TEXT) : t); };
      } catch (e) { return null; }
    }
    return function (t) { return t.indexOf(s) !== -1; };
  }

  function isEl(n) { return n && n.nodeType === 1 && n !== document.documentElement && n !== document.body; }

  function cap(list) { return list.length > MAX_ELEMENTS ? list.slice(0, MAX_ELEMENTS) : list; }

  function selectFrom(roots, sel) {
    var out = [];
    roots.forEach(function (r) {
      var found;
      try {
        if (r.nodeType === 9) found = r.querySelectorAll(sel);
        else if (/^[+~]/.test(sel)) found = siblings(r, sel);
        else found = r.querySelectorAll(':scope ' + sel);
      } catch (e) { found = []; }
      for (var i = 0; i < found.length && out.length < MAX_ELEMENTS; i++) out.push(found[i]);
    });
    return out;
  }

  // "+ x" / "~ x" from an element: the next sibling(s) matching x
  function siblings(el, sel) {
    var rest = sel.slice(1).trim();
    var out = [];
    for (var n = el.nextElementSibling; n; n = n.nextElementSibling) {
      try { if (n.matches(rest)) out.push(n); } catch (e) { return []; }
      if (sel.charAt(0) === '+') break;
    }
    return out;
  }

  function apply(task, list) {
    var op = task[0], arg = task[1], out = [];
    if (op === 'has-text') {
      var test = matcher(arg);
      return test ? list.filter(function (el) { return test(el.textContent || ''); }) : [];
    }
    if (op === 'min-text-length') return list.filter(function (el) { return (el.textContent || '').length >= arg; });
    if (op === 'matches-path') {
      var p = matcher(arg);
      return p && p(location.pathname + location.search) ? list : [];
    }
    if (op === 'matches-css') {
      var val = matcher(arg[2]);
      if (!val) return [];
      return list.filter(function (el) {
        if (el.nodeType !== 1) return false;
        var v = getComputedStyle(el, arg[0] || null).getPropertyValue(arg[1]);
        return REGEX_RE.test(arg[2]) ? val(v) : v === arg[2];
      });
    }
    if (op === 'upward') {
      list.forEach(function (el) {
        var n = el.nodeType === 1 ? el : null;
        if (typeof arg === 'number') { for (var i = 0; i < arg && n; i++) n = n.parentElement; }
        else { try { n = n && n.parentElement ? n.parentElement.closest(arg) : null; } catch (e) { n = null; } }
        if (n && out.indexOf(n) === -1) out.push(n);
      });
      return out;
    }
    if (op === 'xpath') {
      list.forEach(function (root) {
        try {
          var r = document.evaluate(arg, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
          for (var i = 0; i < r.snapshotLength && out.length < MAX_ELEMENTS; i++) if (r.snapshotItem(i).nodeType === 1) out.push(r.snapshotItem(i));
        } catch (e) { /* bad expression */ }
      });
      return out;
    }
    if (op === 'spath') return selectFrom(list, arg);
    if (op === 'has') return list.filter(function (el) { return el.nodeType === 1 && run(arg, [el], true).length > 0; });
    if (op === 'not') return list.filter(function (el) { return el.nodeType === 1 && !selfMatches(arg, el); });
    return [];
  }

  // Elements a parsed filter selects inside roots (inner = relative to each root).
  function run(f, roots, inner) {
    var list;
    if (f.sel) list = selectFrom(roots, f.sel);
    else if (inner) list = selectFrom(roots, '*');
    else list = roots;
    for (var i = 0; i < f.tasks.length && list.length; i++) list = cap(apply(f.tasks[i], list));
    return list;
  }

  // Does el itself match the parsed filter? (for :not())
  function selfMatches(f, el) {
    try { if (f.sel && !el.matches(f.sel)) return false; } catch (e) { return false; }
    var list = [el];
    for (var i = 0; i < f.tasks.length && list.length; i++) list = apply(f.tasks[i], list);
    return list.length > 0;
  }

  // Each filter remembers the elements it already handled, so several filters on one element all apply.
  function act(f, el) {
    var styling = f.action && f.action[0] === 'style';
    // never hide or remove the whole page; restyling it (e.g. giving back scrolling) is fine
    if (!el || el.nodeType !== 1 || (!styling && !isEl(el))) return;
    var done = f.done || (f.done = new WeakSet());
    if (done.has(el)) return;
    done.add(el);
    if (f.action && f.action[0] === 'remove') { el.remove(); return; }
    if (f.action && f.action[0] === 'style') {
      f.action[1].forEach(function (d) { el.style.setProperty(d[0], d[1], d[2] ? 'important' : ''); });
      return;
    }
    el.style.setProperty('display', 'none', 'important');
  }

  var filters = [];
  var timer = 0, last = 0;
  function check() {
    timer = 0;
    last = Date.now();
    filters.forEach(function (f) {
      try { run(f, [document], false).forEach(function (el) { act(f, el); }); } catch (e) { /* skip this filter */ }
    });
  }

  function soon() {
    if (timer) return;
    timer = setTimeout(check, Math.max(50, 250 - (Date.now() - last)));
  }

  function valid(f) {
    return f && typeof f === 'object' && typeof f.sel === 'string' && Array.isArray(f.tasks);
  }

  window.BBProcedural = {
    start: function (list) {
      if (!Array.isArray(list) || !list.length || filters.length) return;
      filters = list.filter(valid).slice(0, MAX_FILTERS);
      if (!filters.length) return;
      soon();
      new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', soon, { once: true });
    }
  };
})();
