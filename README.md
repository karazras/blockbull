# BlockBull

An ad blocker for Brave and Chrome, in the style of uBlock Origin Lite:

- **Blocks ads and trackers on every site.** It ships public filter lists turned into rules the browser applies by itself, and hides the empty boxes ads leave behind.
- **Lists you choose** in the settings page:
  - Ads (EasyList and EasyList Spanish)
  - uBlock filters (uBlock Origin's own lists, with their scripts that switch off ad code and "disable your ad blocker" notices)
  - Trackers (EasyPrivacy)
  - Ad and tracking servers (Peter Lowe's list)
  - Dangerous sites (URLhaus): instead of opening the site you get a warning, with a button to go in anyway
  - Clean links (AdGuard URL Tracking and a list of our own): removes tracking tags such as `utm_source` or `fbclid` from addresses
  - Cookie notices and Annoyances (Fanboy's lists), off by default
  - Regional lists for sites from other countries: German, French, Italian, Portuguese (Portugal and Brazil), Dutch and Polish. On install, the one for the browser's language is switched on.
- **Lists from other sources.** Paste the `https://` address of any filter list (*hosts* files too) and BlockBull downloads and uses it, as in uBlock Origin. Up to 5 lists of 5 MB. It is only downloaded when you add it or press "Update". Its blocking and hiding filters are used, never its scripts.
- **Hide an element.** From the panel, or with right click → "Hide this element…", click anything on a site (a banner, a notice) and it stays hidden on that site for good.
- **Remove for now.** Removes elements from the page only until you reload it (also with right click → "Remove this element (until reload)").
- **Settings for this site**, from the panel: block pop-ups, external fonts, video and audio, scripts and frames from other sites; switch off all JavaScript on the site (text meant for browsers without JavaScript is shown); don't hide elements on that site; and block or allow each of the other sites the page uses. You can see and delete them in Settings.
- **Advanced mode** (switched on in Settings): the panel shows a table like uBlock Origin's to block or allow each kind of request (everything from other sites, images, own and third-party scripts, frames) and each site, **only on this site** or **on every site**. The most specific rule wins: a site over a kind, and "Here" over "All". It never applies on Twitch.
- **Keyboard shortcuts:** `Alt+Shift+H` hides an element, `Alt+Shift+K` removes one for now and `Alt+Shift+O` switches BlockBull on or off for the site. Change them at `brave://extensions/shortcuts`.
- **Advanced filters**, as in uBlock Origin: text filters (`site.com##.post:has-text(Sponsored)`), go up to the parent element (`:upward()`), remove (`:remove()`) or change styles (`:style()`); and harmless replacement files for scripts that break the site when blocked (`$redirect`).
- **Backup.** Export and import all your settings and filters in one file.
- **Sync between computers** (off by default): keeps your settings in the browser's own sync (in Brave, Brave Sync). If your account already has settings from another computer, it asks which ones to keep. About 65 KB fit; if "My filters" is bigger, use the backup.
- **My filters.** Write your own rules in the same format as uBlock Origin or Adblock Plus. For example, `||domain.com^` blocks a domain and `site.com##.banner` hides something on a site. Scripts (`##+js()`) only come from the lists: the browser doesn't let extensions run code written after they are installed. You can still switch them off on a site with `site.com#@#+js()`.
- **Sites switched off.** Switch blocking off for a site from the panel; the list can be edited in Settings.
- **Also works on hard sites like Twitch.** Twitch puts its ads inside the video, so there BlockBull uses a special filter:
  - When an ad starts, it switches to another version of the same stream with no ads and the same video format.
  - If there is none, it lets Twitch's ad play and then the stream goes on. In Settings you can have it covered and muted until the break ends.
  - It can also claim your drops by itself (off by default: switch it on in Settings), without opening tabs or windows: it loads your drops page hidden inside the Twitch tab you are watching. The panel shows each campaign's progress.
  - In the panel, "Recent ad breaks" shows what BlockBull did in each ad break.
  - It keeps good quality even when the Twitch tab is in the background.
  - It presses "Start watching" on content warnings for you. It never accepts the 18+ warning for you.
  - It also works in the Twitch player embedded in other sites.
- **This tab's log** (in the panel, like uBlock's logger): which addresses were blocked, allowed or cleaned in the tab. The browser only allows it when the extension is loaded by hand in developer mode, so the store zip doesn't ask for that permission (`declarativeNetRequestFeedback`) and doesn't show the log. It is kept in memory and deleted when the tab closes.

Everything runs in your browser: no servers of its own, no data collection, and it never touches your password or your session.
It is not affiliated with Twitch or with the list authors.

## Install in developer mode

1. Open `brave://extensions` (or `chrome://extensions`).
2. Switch on **Developer mode**.
3. Press **Load unpacked** and pick this folder.
4. Reload the tabs you have open.

## Publish on the Chrome Web Store

1. Build the package:
   ```powershell
   .\scripts\package.ps1
   ```
   It runs the tests, looks for personal data or keys and builds `dist\blockbull-<version>.zip` with only what is needed.
2. In the [developer dashboard](https://chrome.google.com/webstore/devconsole), upload the .zip and copy the texts from [docs/store-listing.md](docs/store-listing.md).
3. Images are in `store-images/` and the icon is `icons/icon128.png`.
4. Privacy policy: [docs/privacy-policy.md](docs/privacy-policy.md). It is published as a web page at https://karazras.github.io/blockbull/privacy-policy.html (GitHub Pages, docs folder): that is the address for the listing.

For a new version, raise `version` in `manifest.json` and run the script again.

## Development

```powershell
node --test "tests/*.test.js"
```

To update the filter lists (downloads them all and regenerates `rules/`):

```powershell
node scripts/build-rules.js
```

Then raise the version and publish again: the bundled lists only update with each version of the extension. Lists added by address update with their "Update" button.

To regenerate the icon and the store images from `assets/`:

```powershell
.\scripts\render-store.ps1
```

| File | What it does |
|---|---|
| `src/background.js` | Turns on the chosen lists, applies My filters, the sites switched off, the element picker, the drops timer and the counters |
| `src/filter-compiler.js` | Turns lists and My filters into browser rules and selectors (used by the list script and the extension) |
| `src/cosmetic.js` | On each site, asks for the CSS that hides empty ad boxes and starts the advanced filters |
| `src/procedural.js` | Applies the advanced filters (`:has-text()`, `:upward()`, `:remove()`...) and repeats them when the page changes |
| `src/scriptlets-lib.js` | The lists' scripts (scriptlets): `set-constant`, `json-prune`, `no-setTimeout-if`... and the ones that clean what the server sends (`json-prune-fetch-response`, `trusted-replace-xhr-response`...; these remove YouTube's video ads; `trusted-` ones are only accepted from the uBlock lists). The list script packs them into `rules/scriptlets-*.js` |
| `src/site-rules.js` | Per-site settings and advanced mode: turns them into browser rules |
| `src/no-popups.js` | Blocks pop-ups on the sites that ask for it |
| `src/backup.js` | Creates and checks the backup (sync uses it too) |
| `src/custom-lists.js`, `src/bg-custom-lists.js` | Lists from other sources: checks the address and the response, converts *hosts* files, downloads with a size limit and applies the rules |
| `src/sync-data.js`, `src/bg-sync.js` | Sync between computers: splits the settings into pieces for the browser's sync and applies the ones that come from another computer |
| `blocked/` | Dangerous site warning |
| `resources/` | Harmless replacement files for `$redirect` |
| `src/web-rules.js` | Decides which selectors to hide on each site |
| `src/picker.js` | The picker for "Hide an element" and "Remove for now" |
| `src/settings.js` | Default settings and their validation |
| `src/hls-utils.js` | Twitch: reads and cleans the video lists (HLS) and picks qualities of the same format |
| `src/worker-core.js` | Twitch: filter inside the player, switches to the ad-free version |
| `src/main-world.js` | Twitch: puts the filter into the player and, if chosen in Settings, covers the ads that can't be removed |
| `src/bridge.js` | Twitch: passes the settings to the page and the counters to the extension |
| `src/drops.js` | Twitch: presses "Claim" on the drops inventory, which it loads in a hidden frame of the Twitch tab |
| `src/drops-frame.js` | Twitch: keeps that hidden page from taking the keyboard focus |
| `src/twitch-page.js` | Twitch: presses "Start watching" on content warnings |
| `src/twitch-tools.js` | Ad history, drops progress (read from the inventory response), the Twitch tab that loads the drops page and request log entries |
| `scripts/build-rules.js` | Downloads the lists and builds `rules/` |
| `rules/` | Generated rules (don't edit by hand) and `base.json`, which keeps Twitch out of the lists |
| `popup/` | The extension's panel |
| `options/` | Settings page: lists (including the ones from other sources), My filters, sites switched off, per-site settings, advanced mode, shortcuts, backup, sync, Twitch and credits |
| `_locales/` | Texts in English, Spanish, French, German, Italian and Brazilian Portuguese |
| `assets/` | Logo (SVG) and the store image templates |

## Limits

- Twitch changes its ad system often. During an ad, the loading screen may show for a while instead of the ad.
- Drop claiming works with Twitch in English, Spanish, French, German, Portuguese, Italian, Polish and Russian (button texts in `src/drops.js`).
- Drops are not claimed in the Twitch player embedded in other sites.
- Twitch already goes back to live on its own when the video falls behind, and doesn't allow changing the speed, so BlockBull doesn't do it.
- Twitch's own page scripts could fake the counters or switch blocking off in that tab. They have no access to your account or to the extension.
- Some uBlock Origin features are missing: lists don't update on their own (only with each version), the request log only works when the extension is loaded by hand (developer mode) and a few rare list scripts aren't there (they are skipped). On YouTube and sites with anti-adblock, not everything may be removed. When YouTube shows its "ad blockers violate YouTube's Terms of Service" screen, BlockBull asks for the video again, and when the same notice comes as a window over the page, it takes the window out (uBlock's filters, plus `filters/blockbull-youtube.txt`); YouTube changes this often, so it can come back until the next version.
- With every list switched on there are about 34,000 rules; the browser guarantees 30,000 to each extension. If they don't fit, the settings page says so and doesn't switch the list on.
- My filters takes up to 5,000 blocking rules (what the browser guarantees to each extension).
- Exceptions (`@@`) in My filters and in lists from other sources must name a site (not every address, and not a whole ending like `co.uk`), and `$important` doesn't make them stronger than your own per-site settings. Regexes in hiding filters that could freeze a page on long text are refused.
- Lists from other sources can't use page scripts (`##+js()`): extensions can't run downloaded code. Together they fit 15,000 browser rules; if one doesn't fit whole, the settings page says so.
- Sync uses the browser's sync. In Brave it depends on Brave Sync: if it doesn't sync extension data, the settings stay on that computer. About 65 KB fit.
- The element picker only works on the main page, not inside frames (iframes), and not on Twitch.
- Twitch's terms don't allow blocking ads or automating actions. Use it at your own risk.

## License

GPL-3.0 (see `LICENSE`). The filter lists belong to their authors; licenses and credits in `rules/LISTS.md`:

- EasyList, EasyList Spanish and EasyPrivacy: The EasyList authors (https://easylist.to/), GPLv3 / CC BY-SA 3.0.
- Easylist Cookie List and Fanboy's Annoyance List: The EasyList authors / Fanboy, CC BY 3.0.
- uBlock filters (filters, privacy, badware, quick fixes, unbreak): The uBlock Origin team (https://github.com/uBlockOrigin/uAssets), GPLv3.
- AdGuard URL Tracking filter: AdGuard (https://github.com/AdguardTeam/AdguardFilters), GPLv3.
- Peter Lowe's list (https://pgl.yoyo.org/adservers/), which its author allows to be combined and republished.
- Malicious URL Blocklist (https://gitlab.com/malware-filter/urlhaus-filter), with data from URLhaus (abuse.ch), CC0 / MIT.
- EasyList Germany, Italy, Portuguese, Dutch and Polish: The EasyList authors, GPLv3 / CC BY-SA 3.0. Liste FR: its authors (https://forums.lanik.us/), CC BY-SA 3.0.
