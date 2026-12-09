# Chrome Web Store — texts to copy and paste

Everything the developer dashboard (https://chrome.google.com/webstore/devconsole) asks for, tab by tab.
Copy the text of each block as it is.

---

## 1. Package

Upload `dist/blockbull-<version>.zip` (built by `.\scripts\package.ps1`).

## 2. Store listing

**Default language:** English. Also add **Spanish** with "Add localized listing". The extension is already in English, Spanish, French, German, Italian and Brazilian Portuguese: the store shows its name and short description (`extDesc`) in those languages; the long description below is only in English and Spanish.

### Name
`BlockBull` (taken from the manifest)

### Summary (taken from the manifest, max. 132 characters)
- EN: Blocks ads, trackers, cookie notices and annoyances on every website. Hide anything with one click. No tracking.
- ES: Bloquea anuncios, rastreadores, avisos de cookies y molestias en todas las webs. Oculta lo que quieras con un clic.

### Description — English
```
BlockBull is a fast, private ad blocker for every website.

• Ads and trackers blocked everywhere: BlockBull ships with well-known filter lists (EasyList, EasyList Spanish, uBlock filters, EasyPrivacy and Peter Lowe's list). Your browser blocks those requests itself, and the empty boxes ads leave behind are hidden.
• Beats "turn off your ad blocker" walls: the uBlock filters come with small packaged page scripts that switch off ad code and ad-blocker detection on the sites that need it.
• Dangerous sites: known malware and scam addresses from the Malicious URL Blocklist (URLhaus) show a warning page first, with a button to go back or to enter anyway.
• Clean links: removes tracking tags such as utm_source or fbclid from web addresses before the page loads.
• Works in your country: optional regional lists for sites in German, French, Italian, Portuguese (Portugal and Brazil), Dutch and Polish. The one for your browser's language is switched on automatically.
• Cookie notices and annoyances: switch on the Easylist Cookie List and Fanboy's Annoyance List to hide cookie banners, newsletter pop-ups, chat bubbles and "allow notifications" prompts.
• Hide an element: press the button or right-click → "Hide this element…", click anything on the page (a banner, a sticky bar) and it stays hidden on that site. Undo it any time. Or remove things just until you reload the page.
• Per-site switches: block pop-ups, external fonts, video and audio, other sites' scripts and frames, switch off all JavaScript on a site, stop hiding elements on a site, or block or allow each other site a page uses.
• Advanced mode: a table like other advanced blockers have, to block or allow each kind of request (everything from other sites, images, the site's own scripts, other sites' scripts and frames) and each other site, on this site only or on every site.
• Lists from other sources: paste the https:// address of any filter list (hosts files too). It is downloaded only when you add it or press "Update"; its blocking and hiding filters are used, never page scripts.
• Keyboard shortcuts to hide an element, remove one for now, or switch BlockBull off on a site.
• My filters: write your own rules, in the same format as other well-known blockers: block a domain with ||example.com^, hide something with example.com##.banner, or use advanced filters such as :has-text(), :upward(), :remove() and :style().
• Your choice, per site: switch blocking off for any site in one click, and manage that list in Settings.
• Backup: export all your settings and filters to a file and import them on another computer. Or switch on sync to keep them the same on your computers through your browser's own sync.
• Works on hard sites too. Example: Twitch puts ads inside the video stream, so BlockBull uses a special filter there. It switches the player to an ad-free version of the same stream; if there is none, the ad plays and the stream comes back on its own, never frozen (in Settings you can have BlockBull cover and mute it instead). It also works in Twitch players embedded in other sites, keeps the stream at full quality when its tab is in the background, presses "Start watching" on content-classification notices, and the panel lists what it did in each ad break. Optional, off by default: claim your Twitch drops while you watch and see each campaign's progress in the panel.
• Simple panel: see how many requests were blocked on the page, switch the site off, hide an element or open Settings.

Privacy first
• No accounts, no analytics, no tracking, no servers of our own.
• It never touches your password, cookies or login token.
• On normal websites it makes no network requests at all: the bundled filter lists only change when the extension is updated. It only connects to the address of a list you add yourself (when you add or update it) and to Twitch's own servers while you use twitch.tv.
• Settings and your own filters stay on your device, unless you switch on sync: then they go through your browser's own sync, never to us.

Notes
• The Twitch filter works on www.twitch.tv and in Twitch players embedded in other sites. Drop claiming (off by default) supports Twitch in English, Spanish, French, German, Portuguese, Italian, Polish and Russian.
• Page scripts (scriptlets) come only from the bundled lists, never from My filters: extensions may not run code written after install.

Filter lists by their authors: EasyList, EasyList Spanish and EasyPrivacy by The EasyList authors (GPLv3 / CC BY-SA 3.0); uBlock filters by the uBlock Origin team (GPLv3); AdGuard URL Tracking filter by AdGuard (GPLv3); Easylist Cookie List and Fanboy's Annoyance List by The EasyList authors / Fanboy (CC BY 3.0); Peter Lowe's list (pgl.yoyo.org); Malicious URL Blocklist by curben with data from URLhaus by abuse.ch (CC0 / MIT); EasyList Germany, Italy, Portuguese, Dutch and Polish by The EasyList authors (GPLv3 / CC BY-SA 3.0); Liste FR by its authors (CC BY-SA 3.0). BlockBull is open source under GPL-3.0.

BlockBull is an independent project. It is not affiliated with, endorsed by or sponsored by Twitch or by the filter list authors. Twitch is a trademark of Twitch Interactive, Inc.

BlockBull is free. If it is useful to you, you can support it with a donation: https://paypal.me/karazras
```

### Description — Spanish
```
BlockBull es un bloqueador de anuncios rápido y privado para todas las webs.

• Anuncios y rastreadores bloqueados en todas partes: BlockBull trae listas de filtros conocidas (EasyList, EasyList Spanish, filtros de uBlock, EasyPrivacy y la lista de Peter Lowe). El propio navegador bloquea esas peticiones y se ocultan los huecos que dejan los anuncios.
• Contra los muros de "desactiva tu bloqueador": los filtros de uBlock traen pequeños scripts incluidos en la extensión que apagan el código de anuncios y la detección del bloqueador en las webs que lo necesitan.
• Webs peligrosas: antes de abrir una dirección conocida de malware o estafa (Malicious URL Blocklist, URLhaus) sale un aviso, con un botón para volver o entrar igualmente.
• Enlaces limpios: quita de las direcciones web etiquetas de rastreo como utm_source o fbclid antes de que cargue la página.
• Funciona en tu país: listas regionales opcionales para webs en alemán, francés, italiano, portugués (Portugal y Brasil), neerlandés y polaco. La del idioma de tu navegador se activa sola.
• Avisos de cookies y molestias: activa la Easylist Cookie List y la Fanboy's Annoyance List para ocultar avisos de cookies, ventanas de newsletter, burbujas de chat y avisos de "permitir notificaciones".
• Ocultar un elemento: pulsa el botón o clic derecho → "Ocultar este elemento…", haz clic en cualquier cosa de la página (un banner, una barra fija) y queda oculta en esa web. Puedes deshacerlo cuando quieras. O quítala solo hasta que recargues la página.
• Ajustes por web: bloquea ventanas emergentes, fuentes externas, vídeo y audio, scripts y marcos de otras webs, apaga todo el JavaScript de una web, deja de ocultar elementos en una web, o bloquea o permite cada una de las otras webs que usa la página.
• Modo avanzado: una tabla como la de otros bloqueadores avanzados para bloquear o permitir cada tipo de cosa (todo lo de otras webs, imágenes, scripts propios, scripts y marcos de otras webs) y cada web, solo en esa web o en todas.
• Listas de otras fuentes: pega la dirección https:// de cualquier lista de filtros (también archivos hosts). Se descarga solo cuando la añades o pulsas «Actualizar»; se usan sus bloqueos y sus filtros para ocultar, nunca scripts.
• Atajos de teclado para ocultar un elemento, quitar uno un rato o apagar BlockBull en una web.
• Mis filtros: escribe tus propias reglas, con el mismo formato que otros bloqueadores conocidos: bloquea un dominio con ||ejemplo.com^, oculta algo con ejemplo.com##.banner o usa filtros avanzados como :has-text(), :upward(), :remove() y :style().
• Tú decides en cada web: apaga el bloqueo en cualquier web con un clic y gestiona esa lista en Ajustes.
• Copia de seguridad: exporta todos tus ajustes y filtros a un archivo e impórtalos en otro ordenador. O activa la sincronización para tenerlos igual en tus ordenadores con la sincronización del propio navegador.
• Funciona también en webs difíciles. Por ejemplo, Twitch mete los anuncios dentro del vídeo, así que BlockBull usa allí un filtro especial: cambia el reproductor a una versión del mismo directo sin anuncios; si no la hay, se ve el anuncio y el directo vuelve solo, sin congelarse (en Ajustes puedes elegir que BlockBull lo tape y lo silencie). Funciona también en el reproductor de Twitch metido en otras webs, mantiene la calidad cuando la pestaña está en segundo plano, pulsa «Empezar a ver» en los avisos de contenido y el panel cuenta qué hizo en cada pausa de anuncios. Opcional, apagado por defecto: reclamar tus drops de Twitch mientras ves y ver en el panel el progreso de cada campaña.
• Panel sencillo: mira cuántas peticiones se han bloqueado en la página, apágalo en esa web, oculta un elemento o abre Ajustes.

Privacidad ante todo
• Sin cuentas, sin analíticas, sin rastreo, sin servidores propios.
• Nunca toca tu contraseña, tus cookies ni tu token de sesión.
• En las webs normales no hace ninguna conexión: las listas incluidas solo cambian al actualizar la extensión. Solo se conecta a la dirección de una lista que añadas tú (al añadirla o actualizarla) y a los servidores de Twitch mientras usas twitch.tv.
• Los ajustes y tus filtros se quedan en tu dispositivo, salvo que actives la sincronización: entonces van por la sincronización de tu navegador, nunca a nosotros.

Notas
• El filtro de Twitch funciona en www.twitch.tv y en el reproductor de Twitch metido en otras webs. Reclamar drops (apagado por defecto) funciona con Twitch en inglés, español, francés, alemán, portugués, italiano, polaco y ruso.
• Los scripts de página (scriptlets) solo vienen en las listas incluidas, nunca en Mis filtros: las extensiones no pueden ejecutar código escrito después de instalarlas.

Listas de filtros de sus autores: EasyList, EasyList Spanish y EasyPrivacy de The EasyList authors (GPLv3 / CC BY-SA 3.0); filtros de uBlock del equipo de uBlock Origin (GPLv3); AdGuard URL Tracking filter de AdGuard (GPLv3); Easylist Cookie List y Fanboy's Annoyance List de The EasyList authors / Fanboy (CC BY 3.0); lista de Peter Lowe (pgl.yoyo.org); Malicious URL Blocklist de curben con datos de URLhaus de abuse.ch (CC0 / MIT); EasyList Germany, Italy, Portuguese, Dutch y Polish de The EasyList authors (GPLv3 / CC BY-SA 3.0); Liste FR de sus autores (CC BY-SA 3.0). BlockBull es código abierto con licencia GPL-3.0.

BlockBull es un proyecto independiente. No tiene relación con Twitch ni con los autores de las listas, ni está respaldado ni patrocinado por ellos. Twitch es una marca de Twitch Interactive, Inc.

BlockBull es gratis. Si te resulta útil, puedes apoyarlo con una donación: https://paypal.me/karazras
```

### Category
Productivity → Tools. It is a blocker for every website.

### Images (`store-images/` folder)
- Store icon 128×128: `icons/icon128.png`
- Screenshots 1280×800: `screenshot-en-1280x800.png` (English listing) and `screenshot-es-1280x800.png` (Spanish listing)
- Small promo tile 440×280: `promo-440x280.png`

### Official website / support
Optional: https://github.com/karazras/blockbull

## 3. Privacy practices

### Single purpose
```
Ad blocking: block ads, trackers and other unwanted page elements on websites, using bundled filter lists, the user's own filters and an element picker. On sites that serve ads inside the video stream, such as Twitch, a dedicated filter removes those ads. The few Twitch-only extras serve the same uninterrupted, ad-free viewing (keep the stream playing in a background tab, press "Start watching" on content-classification notices, show what happened in each ad break) and, only if the user switches it on (off by default), claim the Twitch drops the user has earned while watching.
```

### Permission justifications
**storage**
```
Saves the user's settings (web blocking on/off, which bundled filter lists are on, the user's own filters including elements hidden with the picker, sites where blocking is switched off, per-site switches and advanced-mode rules, filter lists the user added by address with their compiled rules, the Twitch switches, drop claiming on/off, check interval), two local counters (Twitch ads skipped, drops claimed), the last Twitch ad-break notes and the drops progress shown in the panel, all on the device (chrome.storage.local). chrome.storage.session (memory only) holds short-lived state: the id of the background drops tab and the element picker's pending selection. Only if the user switches on "Sync my settings" are the settings (not the counters) also written to chrome.storage.sync, the browser's own sync, with a random per-computer code so a computer does not re-apply its own changes; nothing is sent to the developer or anyone else.
```
**declarativeNetRequest**
```
Core of the ad blocker: the bundled rulesets (EasyList, uBlock filters, EasyPrivacy, Peter Lowe's list, URLhaus, AdGuard URL Tracking, and optionally the cookie, annoyance and regional lists) let the browser block ad, tracker and malware requests, remove tracking parameters from addresses, and swap scripts that pages need for packaged harmless stand-ins (resources/), without the extension reading the requests. Dynamic rules apply the user's own blocking filters, filter lists the user added by address, per-site switches and advanced-mode rules (including a Content-Security-Policy response header "script-src 'none'" on sites where the user switched JavaScript off), show a local warning page (blocked/blocked.html) instead of known malware sites, and switch blocking off on the sites the user chooses. The toolbar badge shows the number of blocked requests on the page.
```
**activeTab**
```
When the user opens the popup, it shows how many requests were blocked on the current page (declarativeNetRequest.getMatchedRules for that tab only).
```
**scripting**
```
Inserts CSS (chrome.scripting.insertCSS) that hides ad containers on the page, using the selectors from the bundled filter lists and the user's own filters. When the user presses "Hide an element" in the popup or the right-click menu, it injects the packaged element picker (src/picker.js) into that tab only. It registers packaged page scripts (rules/scriptlets-*.js, built from the uBlock filter lists) only on the sites those lists name, to switch off ad code and ad-blocker detection, and a packaged pop-up blocker (src/no-popups.js) on sites where the user asked for it. When the popup is open it reads which other sites the current page loaded files from (performance entries), to list them for per-site blocking; nothing is stored unless the user chooses to block or allow one.
```
**commands** (no permission needed, listed for clarity)
```
Keyboard shortcuts for "Hide an element", "Remove an element for now" and switching BlockBull on/off on the current site.
```
**contextMenus**
```
Adds "Hide this element…" and "Remove this element" to the right-click menu, which start the packaged element picker on that tab.
```
**alarms**
```
Only if the user switches drop claiming on (off by default): runs the periodic drop check (every 5–60 minutes, chosen by the user), which loads the drops inventory in a hidden frame inside the Twitch tab the user is watching and removes it when done. No tab or window is opened.
```
**Host permissions http://*/* and https://*/***
```
Ad blocking works on every site the user visits, so the extension needs access to all of them: a small content script reads the class/id names of page elements to hide matching ad containers with CSS. It reads nothing else and sends nothing out. On www.twitch.tv and in Twitch players embedded in other sites (player.twitch.tv) the same access lets content scripts wrap the Twitch video player's worker to replace ad playlists with the ad-free stream, keep the page reporting itself as visible so the stream does not drop quality in a background tab, and press the "Start watching" button on content-classification notices. Only if the user switched drop claiming on, it presses the "Claim" buttons on the user's drops inventory page and reads that page's own inventory response to show each campaign's progress in the panel (kept on the device).
```

### Remote code
Choose **No, I am not using remote code**. Justification, if asked:
```
All JavaScript is included in the package. No code is downloaded or evaluated (no eval, no new Function, no remote scripts). The only download is a filter list whose https:// address the user pastes in Settings ("Lists from other sources"), fetched only when the user adds or updates it: it is data, compiled into declarativeNetRequest rules and CSS selectors; page-script lines ("##+js(...)") in it are ignored. The page scripts for ad-blocker walls (rules/scriptlets-*.js) are generated at build time from the uBlock filter lists and packaged; the user's own filters can never add page scripts. To filter ads, the extension prepends its own packaged functions to the Twitch player's existing Web Worker code on the page; it does not fetch any code from the developer or third parties.
```

### Data usage
- Tick **none** of the collected data boxes (it collects no data).
- Tick the three certifications:
  - I do not sell or transfer user data to third parties, outside of the approved use cases.
  - I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
  - I do not use or transfer user data to determine creditworthiness or for lending purposes.

### Privacy policy URL
https://karazras.github.io/blockbull/privacy-policy.html

For contact, the policy points to the developer email the store itself shows.

## 4. Distribution
- Visibility: **Public** (or "Unlisted" to share it only by link).
- Regions: all.
- Trader declaration: free personal project, so **non-trader**.

## 5. Notes for reviewers (if the field is shown)
```
To test web blocking: open any news site; ad requests are blocked by the bundled rulesets (rules/*.json, built from public filter lists by scripts/build-rules.js) and the badge shows the count. The popup can switch blocking off for the current site and start the element picker ("Hide an element"). The settings page (Options) switches each filter list on or off, edits "My filters", the list of switched-off sites and per-site settings, and exports/imports a backup file. "Lists from other sources" in Settings adds a filter list by https:// address (try https://easylist-downloads.adblockplus.org/easylistspanish.txt). "Advanced mode" in Settings turns the popup's site panel into a block/allow table. "Sync my settings" (off by default) uses chrome.storage.sync. Keyboard shortcuts: Alt+Shift+H, Alt+Shift+K, Alt+Shift+O. Right-click on a page offers "Hide this element…" and "Remove this element". The popup's "Settings for this site" panel has per-site switches. Page scripts for anti-adblock walls are in rules/scriptlets-*.js (library: src/scriptlets-lib.js). To test the Twitch filter: open any live channel on https://www.twitch.tv. Ad removal happens inside the Twitch player's worker (src/worker-core.js, src/hls-utils.js). Drop claiming is off by default (switch it on in the popup or in Settings > Twitch); when on, it opens https://www.twitch.tv/drops/inventory?tsb=auto in a muted background tab while a channel tab is open, presses visible "Claim" buttons (src/drops.js) and closes the tab. The code is not minified or obfuscated. Unit tests are in the source repository (node --test).
```
