# Twitch extras and request log — Implementation Plan

> Executed natively in one session (user approved the short plan in chat). Steps use checkboxes.

**Goal:** Ad history and drops progress in the popup, keep-playing in background tabs, catch-up to live, auto "Start watching" on content gates, filter in embedded Twitch players, and a per-tab log of blocked requests.

**Architecture:** Pure, testable helpers go in a new UMD file `src/twitch-tools.js` (same pattern as `src/settings.js`), loaded in the MAIN world, the isolated world, the service worker and the popup. Page → extension data always goes MAIN world → `window.postMessage` → `bridge.js` (validates, rate-limits) → `chrome.runtime.sendMessage` → `background.js` (validates again, stores). The popup only reads `chrome.storage` and renders with `textContent`.

**Tech Stack:** MV3, plain JS, `node --test`.

## Global Constraints
- New settings (all booleans): `keepPlaying` (default true), `catchUp` (true), `autoStart` (true), `autoMature` (false). Cleaned in `TSBSettings.clean`.
- New permission: `declarativeNetRequestFeedback` (user chose "with addresses").
- Texts in en, es, fr, de, it, pt_BR. Console/history notes stay in Spanish.
- Nothing new leaves the browser; no tokens are read.

## Review Focus
- A Twitch page script posting fake notes/progress: bridge rate-limits and caps length; background re-cleans; popup uses `textContent`.
- Unknown/changed Inventory response shape: parser returns `[]`, never throws.
- Twitch resetting `playbackRate`, or the user pausing: catch-up only touches a rate it set itself, never while paused.
- Packed install (no `onRuleMatchedDebug`): popup shows a hint instead of an empty log.
- Tab closed/navigated: its log is dropped; log capped at 100 entries per tab, kept only in `storage.session`.

### Task 1: helpers + ad history
- [ ] `src/twitch-tools.js`: `addNote(list, text, now) -> list` (max 20, text ≤ 160 chars, newest first), `cleanNotes(x) -> list`.
- [ ] Tests `tests/twitch-tools.test.js`.
- [ ] worker `note()` also posts `{type:'note', text}`; main-world forwards notes (and its own `say`) to bridge; bridge → `{type:'note'}` (≤ 1 per 500 ms); background stores `twitchNotes`; popup shows them in a `<details>`.

### Task 2: keep playing + catch-up
- [ ] `catchUpRate(lagSec, speeding) -> 1 | 1.1` (start > 4 s, stop < 2 s). Tests.
- [ ] main-world: `document.hidden`/`visibilityState` getters and `visibilitychange` swallowed while `cfg.keepPlaying`; 1 s timer applies `catchUpRate` to the player video when `cfg.catchUp` and not paused.

### Task 3: content gates
- [ ] `src/twitch-page.js` (isolated): MutationObserver clicks `content-classification-gate-overlay-start-watching-button` (autoStart) and `player-overlay-mature-accept` (autoMature).

### Task 4: drops progress
- [ ] `parseDropsProgress(json) -> [{campaign, game, drop, cur, req, endAt}]` (max 10) and `cleanDropsProgress`. Tests with a fixture in Twitch's Inventory shape.
- [ ] main-world: on `/drops/inventory`, read clones of gql.twitch.tv responses; bridge → background stores `dropsProgress {at, items}`; popup lists them.

### Task 5: embedded players
- [ ] Manifest: MAIN + bridge/twitch-page scripts also on `https://player.twitch.tv/*` with `all_frames`; background accepts stats/notes from that host.

### Task 6: request log
- [ ] `logEntry(info, now)` and `pushLog(list, entry)` (max 100). Tests.
- [ ] background: `onRuleMatchedDebug` → buffer → flush to `storage.session['log:'+tabId]` every 1 s; clear on navigation/close.
- [ ] popup `<details>` on web tabs: time, blocked/allowed, list, address; hint when the event is missing.

### Task 7: verify + security
- [ ] `node --test`, load in the built-in browser on a public channel, security review, privacy policy update, README.
