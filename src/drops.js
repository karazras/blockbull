/*
 * Content script (isolated world) on twitch.tv: on the drops inventory page it presses the real
 * "Claim" buttons, the same as clicking them by hand. No hidden API calls, no tokens.
 * - Opened by the extension (?tsb=auto): claims, then tells the service worker to close the tab.
 * - Opened by you: keeps claiming every 30 s while the page stays open.
 */
(function () {
  'use strict';
  // Claim button labels in the languages Twitch uses most (whole label must match).
  var LABELS = /^(claim|claim now|claim reward|reclamar|reclamar ahora|réclamer|réclamer maintenant|abholen|jetzt abholen|resgatar|resgatar agora|riscatta|riscatta ora|odbierz|odbierz teraz|забрать)$/i;
  var MAX_PER_RUN = 20;
  var clicked = new WeakSet();
  var running = false;

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function isInventory() { return location.pathname.replace(/\/+$/, '') === '/drops/inventory'; }
  function isAuto() { return new URLSearchParams(location.search).get('tsb') === 'auto'; }
  function label(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }
  // sendMessage throws right away if the extension was reloaded while this page stayed open
  function send(msg) {
    try { chrome.runtime.sendMessage(msg).catch(function () { /* worker asleep */ }); } catch (e) { /* context gone */ }
  }

  async function enabled() {
    try {
      var r = await chrome.storage.local.get('settings');
      return TSBSettings.clean(r.settings).drops;
    } catch (e) { return false; }
  }

  function claimButtons() {
    var root = document.querySelector('main') || document.body;
    if (!root) return [];
    return Array.prototype.filter.call(root.querySelectorAll('button'), function (b) {
      return !b.disabled && !clicked.has(b) && !b.closest('form, a') &&
        b.getClientRects().length > 0 && LABELS.test(label(b));
    });
  }

  async function sweep() {
    if (running || !isInventory() || !(await enabled())) return 0;
    running = true;
    var n = 0;
    try {
      for (var i = 0; i < MAX_PER_RUN; i++) {
        var b = claimButtons()[0];
        if (!b) break;
        clicked.add(b);
        b.click();
        await sleep(2500); // let Twitch process the claim before the next one
        // count it only if the button went away or got disabled (the claim went through)
        if (!b.isConnected || b.disabled || !LABELS.test(label(b))) {
          n++;
          send({ type: 'stat', kind: 'drop' });
        }
      }
    } finally {
      running = false;
    }
    return n;
  }

  async function autoRun() {
    // the inventory renders late: look a few times, then report back so the tab can be closed
    for (var i = 0; i < 6; i++) {
      await sleep(4000);
      await sweep();
    }
    send({ type: 'drops-done' });
  }

  if (isInventory() && isAuto()) autoRun();
  // Twitch is a single-page app: also catch the inventory if you navigate to it later.
  setInterval(function () { if (isInventory() && !isAuto()) sweep(); }, 30000);
  if (isInventory() && !isAuto()) setTimeout(sweep, 5000);
})();
