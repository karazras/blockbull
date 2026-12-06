/*
 * Warning page shown instead of a site from the malware list (the service worker redirects the
 * page load here with the original address after "#"). "Enter anyway" asks the worker to let
 * that site through until the browser is closed.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var t = function (key, sub) { return chrome.i18n.getMessage(key, sub) || key; };

  document.documentElement.lang = chrome.i18n.getUILanguage().split('-')[0];
  document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
  document.title = 'BlockBull · ' + t('blockedTitle');

  var url = null;
  try { url = new URL(location.hash.slice(1)); } catch (e) { url = null; }
  if (url && url.protocol !== 'http:' && url.protocol !== 'https:') url = null;

  $('lead').textContent = t('blockedLead', [url ? url.hostname : '?']);
  $('url').textContent = url ? url.href : '';
  $('url').hidden = !url;
  // inside a frame another page could hide what this button does, so it only works as a whole tab
  $('proceed').hidden = !url || window.top !== window;

  $('back').addEventListener('click', function () {
    if (history.length > 1) { history.back(); return; }
    chrome.tabs.getCurrent().then(function (tab) { if (tab) chrome.tabs.remove(tab.id); });
  });

  $('proceed').addEventListener('click', function () {
    if (!url) return;
    $('proceed').disabled = true;
    chrome.runtime.sendMessage({ type: 'malware-proceed', url: url.href }).then(function (r) {
      if (!r || !r.ok) { $('status').textContent = t('msgError'); $('proceed').disabled = false; }
    }).catch(function () { $('status').textContent = t('msgError'); $('proceed').disabled = false; });
  });
})();
