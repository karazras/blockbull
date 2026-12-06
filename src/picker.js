/*
 * Element picker, injected by the service worker into the active tab. Three modes, set by the
 * worker in window.__bbPickerMode just before this file runs:
 *  - "pick" (popup "Hide an element"): move the mouse to highlight, click to choose, then confirm:
 *    the element is hidden now and a "site##selector" line is added to My filters.
 *  - "ctx" (right-click "Hide this element"): same, starting with the element you right-clicked.
 *  - "zap" (popup "Remove temporarily"): every click removes an element until the page reloads;
 *    nothing is saved and nothing is sent to the worker.
 * Esc or the grey button closes it. The UI lives in a closed shadow root so the page can't restyle it.
 */
(function () {
  'use strict';
  if (window.__bbPicker) return;
  window.__bbPicker = true;
  var mode = window.__bbPickerMode === 'zap' || window.__bbPickerMode === 'ctx' ? window.__bbPickerMode : 'pick';
  window.__bbPickerMode = '';

  var t = function (key) { return chrome.i18n.getMessage(key) || key; };
  var ID_RE = /^-?[A-Za-z_][A-Za-z0-9_-]*$/;
  var MAX_SELECTOR = 500;

  var host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
  var root = host.attachShadow({ mode: 'closed' });
  root.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '.box{position:fixed;pointer-events:none;background:rgba(224,49,63,.18);outline:2px solid #e0313f;border-radius:2px;display:none}' +
    '.bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);pointer-events:auto;max-width:min(640px,calc(100vw - 32px));' +
    'background:#121212;color:#f3ede2;border:1px solid #2a2a2a;border-radius:12px;padding:10px 12px;box-shadow:0 12px 40px rgba(0,0,0,.5);' +
    'font:13px/1.4 system-ui,"Segoe UI",sans-serif;display:flex;flex-direction:column;gap:8px}' +
    '.hint{color:#b8afa3}' +
    'code{display:block;background:#1c1c1c;border:1px solid #2a2a2a;border-radius:6px;padding:6px 8px;color:#f3ede2;' +
    'font:12px ui-monospace,Consolas,monospace;word-break:break-all;max-height:80px;overflow:auto}' +
    '.row{display:flex;gap:8px;justify-content:flex-end}' +
    'button{font:600 12px system-ui,"Segoe UI",sans-serif;border:0;border-radius:999px;padding:7px 14px;cursor:pointer}' +
    '.ok{background:#e0313f;color:#fff}.ok:disabled{opacity:.5;cursor:default}' +
    '.no{background:transparent;color:#b8afa3;box-shadow:inset 0 0 0 1px #3a3a3a}' +
    '</style>' +
    '<div class="box"></div>' +
    '<div class="bar"><span class="hint"></span><code hidden></code>' +
    '<div class="row"><button class="no" type="button"></button><button class="ok" type="button" disabled></button></div></div>';

  var box = root.querySelector('.box');
  var hint = root.querySelector('.hint');
  var code = root.querySelector('code');
  var ok = root.querySelector('.ok');
  var no = root.querySelector('.no');
  hint.textContent = t(mode === 'zap' ? 'zapperHint' : 'pickerHint');
  ok.textContent = t('pickerHide');
  no.textContent = t(mode === 'zap' ? 'zapperDone' : 'pickerCancel');
  ok.hidden = mode === 'zap';

  var current = null;   // element under the mouse
  var chosen = null;    // { el, selector } after a click

  function cssEscape(s) { return window.CSS && CSS.escape ? CSS.escape(s) : s; }

  function unique(sel) {
    try { return document.querySelectorAll(sel).length === 1; } catch (e) { return false; }
  }

  // Short, stable selector for el: id, else tag + classes, else a path with :nth-of-type.
  function selectorFor(el) {
    if (el.id && ID_RE.test(el.id) && unique('#' + cssEscape(el.id))) return '#' + cssEscape(el.id);
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1 && node !== document.body && node !== document.documentElement) {
      var part = node.localName;
      if (node.id && ID_RE.test(node.id)) { parts.unshift('#' + cssEscape(node.id)); break; }
      var classes = Array.prototype.filter.call(node.classList, function (c) { return ID_RE.test(c) && c.length < 60; }).slice(0, 3);
      if (classes.length) part += '.' + classes.map(cssEscape).join('.');
      var parent = node.parentElement;
      if (parent) {
        var same = Array.prototype.filter.call(parent.children, function (c) { return c.localName === node.localName; });
        if (same.length > 1 && !classes.length) part += ':nth-of-type(' + (same.indexOf(node) + 1) + ')';
      }
      parts.unshift(part);
      var sel = parts.join(' > ');
      if (unique(sel)) return sel;
      node = parent;
    }
    return parts.join(' > ');
  }

  function place(el) {
    var r = el.getBoundingClientRect();
    box.style.display = 'block';
    box.style.left = r.left + 'px';
    box.style.top = r.top + 'px';
    box.style.width = r.width + 'px';
    box.style.height = r.height + 'px';
  }

  function pageElementAt(x, y) {
    var el = document.elementFromPoint(x, y);
    return el && el !== host && el !== document.documentElement && el !== document.body ? el : null;
  }

  function onMove(e) {
    if (chosen || !e.isTrusted) return;
    var el = pageElementAt(e.clientX, e.clientY);
    if (el && el !== current) { current = el; place(el); }
  }

  function onClick(e) {
    if (e.composedPath && e.composedPath().indexOf(host) !== -1) return; // our own buttons
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (!e.isTrusted) return; // the page's own scripts can't choose for you
    var el = pageElementAt(e.clientX, e.clientY);
    if (!el) return;
    if (mode === 'zap') {
      el.remove();
      current = null;
      box.style.display = 'none';
      return;
    }
    choose(el);
  }

  function choose(el) {
    var sel = selectorFor(el);
    if (!sel || sel.length > MAX_SELECTOR) return;
    chosen = { el: el, selector: sel };
    place(el);
    code.textContent = sel;
    code.hidden = false;
    hint.textContent = t('pickerConfirm');
    ok.disabled = false;
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(true); }
  }

  var blockers = ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick', 'dblclick'];
  function block(e) {
    if (e.composedPath && e.composedPath().indexOf(host) !== -1) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function close(cancelled) {
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    blockers.forEach(function (n) { document.removeEventListener(n, block, true); });
    host.remove();
    window.__bbPicker = false;
    if (cancelled && mode !== 'zap') chrome.runtime.sendMessage({ type: 'picker-cancel' }).catch(function () { /* fine */ });
  }

  ok.addEventListener('click', function (e) {
    if (!chosen || !e.isTrusted) return;
    ok.disabled = true;
    var sel = chosen.selector;
    try { document.querySelectorAll(sel).forEach(function (n) { n.style.setProperty('display', 'none', 'important'); }); } catch (e) { /* bad selector */ }
    chrome.runtime.sendMessage({ type: 'picker-add', selector: sel }).then(function (r) {
      hint.textContent = r && r.ok ? t('pickerSaved') : t('pickerFailed');
      code.hidden = true;
      setTimeout(function () { close(false); }, 1200);
    }).catch(function () { close(false); });
  });
  no.addEventListener('click', function (e) { if (e.isTrusted) close(true); });

  // the bar itself takes clicks; the overlay host lets the mouse reach the page
  host.style.pointerEvents = 'none';
  (document.body || document.documentElement).appendChild(host);
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  blockers.forEach(function (n) { document.addEventListener(n, block, true); });

  // Right-click start: cosmetic.js remembered what you right-clicked a moment ago.
  var ctx = window.__bbCtx;
  if (mode === 'ctx' && ctx && ctx.el && ctx.el.isConnected && Date.now() - ctx.at < 10000 &&
      ctx.el !== document.documentElement && ctx.el !== document.body) {
    choose(ctx.el);
  }
})();
