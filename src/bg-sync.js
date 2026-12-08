/*
 * Service worker part of "Sync my settings" (helpers in sync-data.js, data cleaned by backup.js).
 * Off by default. chrome.storage.local keeps, for this device only:
 *   syncOn (bool), deviceId, syncHash (the last save sent or applied), syncAt, syncError
 * A change here is sent a few seconds later; a save from another device is cleaned like a backup
 * file and applied. Lists added by web address travel as addresses and are downloaded again.
 */
var SYNC_KEYS = ['settings', 'userFilters', 'sitesOff', 'siteRules', 'globalRules', 'customLists'];
var SYNC_DELAY_MS = 3000;
var syncTimer = 0;
var syncApplying = false;

async function syncState() {
  var r = await chrome.storage.local.get(['syncOn', 'deviceId', 'syncHash', 'syncAt', 'syncError']);
  if (typeof r.deviceId !== 'string' || !r.deviceId) {
    r.deviceId = crypto.randomUUID();
    await chrome.storage.local.set({ deviceId: r.deviceId });
  }
  return r;
}

async function localBackup() {
  return BBBackup.makeBackup(await chrome.storage.local.get(SYNC_KEYS), chrome.runtime.getManifest().version);
}

async function remoteSave() {
  return BBSync.fromItems(await chrome.storage.sync.get(BBSync.allKeys()));
}

// Send this device's settings now (unless they are what was last sent or applied).
async function syncPush(force) {
  var st = await syncState();
  if (!st.syncOn || syncApplying) return;
  var backup = await localBackup();
  var hash = BBSync.hashOf(backup);
  if (!force && hash === st.syncHash) return;
  var items;
  try {
    items = BBSync.toItems(backup, st.deviceId, Date.now());
  } catch (e) {
    await chrome.storage.local.set({ syncError: 'too-big' });
    return;
  }
  await chrome.storage.sync.set(items);
  var n = items[BBSync.META].n;
  await chrome.storage.sync.remove(BBSync.staleKeys(n));
  await chrome.storage.local.set({ syncHash: hash, syncAt: Date.now(), syncError: '' });
}

function syncSoon() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(function () { customSerial(function () { return syncPush(false); }).catch(function () { /* next change */ }); }, SYNC_DELAY_MS);
}

// Apply a save made on another device.
async function syncPull() {
  var st = await syncState();
  if (!st.syncOn) return;
  var remote = await remoteSave();
  if (!remote || remote.meta.device === st.deviceId || remote.meta.hash === st.syncHash) return;
  await applyRemote(remote);
}

async function applyRemote(remote) {
  var data = BBBackup.parseBackup(remote.text);
  if (!data) return false;
  syncApplying = true;
  try {
    var urls = data.customLists;
    delete data.customLists;
    await chrome.storage.local.set(data);
    await customSet(urls);
    // what this device has now counts as sent, so it isn't sent straight back
    var hash = BBSync.hashOf(await localBackup());
    await chrome.storage.local.set({ syncHash: hash, syncAt: Date.now(), syncError: '' });
  } finally {
    syncApplying = false;
  }
  return true;
}

// For the settings page: is sync on, and is there a save from another device?
async function syncStatus() {
  var st = await syncState();
  var remote = await remoteSave().catch(function () { return null; });
  return {
    on: st.syncOn === true, at: Number(st.syncAt) || 0, error: st.syncError || '',
    remoteAt: remote && remote.meta.device !== st.deviceId ? remote.meta.at : 0
  };
}

// mode "download": take the account's settings first; "upload": replace them with this device's.
async function syncEnable(mode) {
  await chrome.storage.local.set({ syncOn: true, syncHash: '', syncError: '' });
  try {
    if (mode === 'download') {
      var remote = await remoteSave();
      if (remote) await applyRemote(remote);
    }
    await syncPush(mode !== 'download');
  } catch (e) {
    await chrome.storage.local.set({ syncOn: false }); // didn't work (e.g. the browser's sync quota): stays off
    throw e;
  }
  return syncStatus();
}

async function syncDisable() {
  clearTimeout(syncTimer);
  await chrome.storage.local.set({ syncOn: false });
  return syncStatus();
}
