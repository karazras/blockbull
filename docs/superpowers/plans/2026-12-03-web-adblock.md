# Web-wide ad blocking Implementation Plan

> Executed natively in this session (user approved the outline on 2026-12-03).

**Goal:** BlockBull also blocks ads and trackers on every website, like uBlock Origin Lite, without changing the Twitch ad filter or the drops feature.

**Architecture:** Filter lists (EasyList, EasyList Spanish, EasyPrivacy) are compiled at build time by a Node script into declarativeNetRequest static rulesets (network blocking done by the browser) plus a cosmetic database (CSS hiding). A content script on all sites asks the service worker for the hiding CSS of its host and for generic selectors keyed by the classes/ids present in the page; the worker injects it with `chrome.scripting.insertCSS` (user origin). twitch.tv is excluded by a priority-1000 `allowAllRequests` rule, so Twitch keeps running only the existing worker filter.

**Tech Stack:** MV3, declarativeNetRequest, scripting, Node 24 (`node --test`, built-in `fetch`, `url.domainToASCII`), no npm dependencies.

## Global Constraints
- Chrome Web Store: MV3, no remote code, lists only change when the extension is republished.
- `minimum_chrome_version` becomes 121 (case-insensitive urlFilter default, 30k safe dynamic rules).
- Enabled static rules must stay under 30,000 (guaranteed minimum).
- Regex filters, procedural cosmetic filters, scriptlets, `popup`, `redirect`, `csp`, `rewrite`, `removeparam` are skipped (v1).
- Lists are GPLv3 / CC BY-SA 3.0 → BlockBull becomes GPL-3.0 with credits.
- Twitch: no change in behaviour; `twitch.tv` and subdomains never get list rules or cosmetic CSS.

## Files
- Create `scripts/filter-compiler.js` — pure: `compileNetwork(text) -> {rules, stats}`, `compileCosmetic(text) -> db`, `mergeCosmetic(a, b)`.
- Create `scripts/build-rules.js` — downloads lists to `.cache/lists/` (`--offline` reuses them), writes `rules/ads.json`, `rules/privacy.json`, `rules/cosmetic.json`, `rules/LISTS.md`.
- Create `rules/base.json` — Twitch allow rule (hand written).
- Create `src/web-rules.js` — pure helpers for the worker: `hostCandidates(host)`, `normalizeHost(s)`, `cssForHost(db, host)`, `cssForTokens(db, host, tokens)`, `isTwitchHost(host)`.
- Create `src/cosmetic.js` — content script (all sites, all frames).
- Modify `src/background.js` — ruleset sync, per-site dynamic rule, cosmetic messages, badge counter.
- Modify `src/settings.js` — `web: true` default, `cleanSites(list)`.
- Modify `popup/*`, `_locales/*` — "Block ads on all websites" toggle, "On this site" toggle.
- Modify `manifest.json`, `scripts/package.ps1`, README, store listing, privacy policy, add `LICENSE`.
- Tests: `tests/filter-compiler.test.js`, `tests/web-rules.test.js`.

## Review Focus
1. A list line with an unsupported option must be skipped, never turned into a broader rule.
2. Generic exceptions (`#@#`) and `~domain` exclusions must win over generic hiding.
3. Turning the site switch off must stop both network and cosmetic blocking after reload.
4. Twitch (www, player, clips) must not get any list rule or CSS.
5. Rule count after compile must be < 30,000 total (build fails otherwise).
