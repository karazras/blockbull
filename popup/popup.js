(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var settings = TSBSettings.clean(null);

  var MESSAGES = {
    opened: 'Abriendo tu inventario de drops en segundo plano…',
    'inventory-open': 'Tu inventario ya está abierto: se reclama ahí.',
    busy: 'Ya se está revisando, espera unos segundos.',
    off: 'Activa "Reclamar drops solo" primero.',
    error: 'No se pudo revisar ahora.'
  };

  TSBSettings.INTERVALS.forEach(function (m) {
    var o = document.createElement('option');
    o.value = String(m);
    o.textContent = m + ' min';
    $('interval').appendChild(o);
  });

  function render(stats) {
    $('ads').checked = settings.ads;
    $('drops').checked = settings.drops;
    $('interval').value = String(settings.intervalMin);
    $('interval').disabled = !settings.drops;
    if (stats) {
      $('nAds').textContent = String(Number(stats.ads) || 0);
      $('nDrops').textContent = String(Number(stats.drops) || 0);
    }
  }

  function save() {
    settings = TSBSettings.clean({
      ads: $('ads').checked,
      drops: $('drops').checked,
      intervalMin: parseInt($('interval').value, 10)
    });
    chrome.storage.local.set({ settings: settings });
    render();
  }

  chrome.storage.local.get(['settings', 'stats']).then(function (r) {
    settings = TSBSettings.clean(r.settings);
    render(r.stats || {});
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === 'local' && changes.stats) render(changes.stats.newValue || {});
  });

  $('ads').addEventListener('change', function () {
    save();
    $('status').textContent = settings.ads ? 'Anuncios bloqueados.' : 'Bloqueo desactivado. Recarga Twitch si ya había un anuncio.';
  });
  $('drops').addEventListener('change', save);
  $('interval').addEventListener('change', save);

  $('checkNow').addEventListener('click', function () {
    $('status').textContent = 'Revisando…';
    chrome.runtime.sendMessage({ type: 'check-now' }).then(function (r) {
      $('status').textContent = MESSAGES[r && r.result] || MESSAGES.error;
    }).catch(function () { $('status').textContent = MESSAGES.error; });
  });

  $('reset').addEventListener('click', function () {
    chrome.runtime.sendMessage({ type: 'reset-stats' }).then(function (r) {
      $('status').textContent = r && r.ok ? 'Contadores a cero.' : MESSAGES.error;
    }).catch(function () { $('status').textContent = MESSAGES.error; });
  });
})();
