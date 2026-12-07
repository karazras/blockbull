# BlockBull — Privacy Policy / Política de privacidad

Last updated / Última actualización: 7 December 2026 / 7 de diciembre de 2026

---

## English

BlockBull is a browser extension that blocks ads, trackers, cookie notices and other annoyances on websites, and lets you hide page elements and write your own filters. On hard sites like Twitch it also removes stream ads and can claim your drops. It is not affiliated with, endorsed by or sponsored by Twitch.

**What we collect: nothing.** BlockBull does not collect, store, sell or share any personal data. It has no accounts, no analytics, no tracking and no servers of its own.

**What stays on your device.** Your settings (blocking on websites on/off, which filter lists are on, your own filters including the elements you hid, the sites where you switched blocking off, your per-site settings, Twitch ad blocking on/off, drop claiming on/off, check interval) and two counters (ads skipped, drops claimed) are saved with the browser's extension storage (`chrome.storage.local`) on your computer. They never leave your device, unless you switch on “Sync my settings” (see “Sync”). Uninstalling the extension deletes them.

**Ad blocking on websites.** BlockBull blocks ads and trackers with filter lists that are included inside the extension: EasyList, EasyList Spanish, uBlock filters, EasyPrivacy, Peter Lowe's list, the Malicious URL Blocklist (URLhaus), the AdGuard URL Tracking filter, and, if you switch them on, the Easylist Cookie List, Fanboy's Annoyance List and regional lists (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). When the extension is installed, the regional list for your browser's language is switched on; the language is read inside the browser and not sent anywhere. Your browser applies them by itself (declarativeNetRequest), so BlockBull does not see or record the pages you visit or what gets blocked. To hide empty ad boxes, a small script on each page reads the names (class and id) of the page's elements and asks the extension which ones to hide. This happens inside your browser; nothing is stored or sent. The bundled lists only change when the extension is updated. BlockBull downloads a list only if you add one yourself by its address (see “Network requests”); from such a list it uses the blocking and hiding filters, never page scripts. When you press "Hide an element", a picker is added to that page only; the site name and the element you chose are saved in your own filters, on your device. Some sites hide content or break when they detect an ad blocker. For those sites only, the uBlock filter lists include small page scripts; they are packaged inside the extension, run only on the sites the lists name, and read or send nothing. Addresses on the malware list show a warning page that is part of the extension, with buttons to go back or to enter anyway; nothing is sent anywhere. The clean-links list removes tracking tags such as utm_source or fbclid from addresses inside your browser. When you open the panel's “Settings for this site”, it reads which other sites the current page loaded files from, to list them; that list is not stored unless you choose to block or allow one of them. “Export backup” saves your settings to a file on your computer, and “Import backup” reads a file you choose; neither sends anything. Per-site settings can also switch off JavaScript or element hiding on a site, and “Advanced mode” lets you block or allow kinds of requests and other sites; these are rules your browser applies, kept on your device.

**Network requests.** BlockBull makes only these requests; on other websites it makes none:

- `gql.twitch.tv`: to ask for an ad-free version of the stream you are watching. These requests are anonymous. They send no cookies and no login token.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: Twitch's video servers, to load that ad-free version.
- `www.twitch.tv/drops/inventory`: your drops inventory page, opened in a muted background tab to press the "Claim" buttons, exactly as you would by hand.
- The address of a filter list you add yourself under “Lists from other sources”, only when you add it or press “Update” (also when you restore a backup or sync from a computer that has such lists). The request carries no cookies and no data about you; like any download, that site sees your IP address.

Nothing is sent to the developer or to any third party.

**Sync (off by default).** If you switch on “Sync my settings”, your settings, your own filters, your sites and the addresses of your added lists (not the counters) are also saved in your browser's own sync storage (`chrome.storage.sync`), so the browser can copy them to your other computers signed in to the same browser account (in Brave, Brave Sync). This goes through your browser's sync service, under its own privacy terms; BlockBull and its developer never receive it. Switching sync off stops it.

**Your Twitch account.** BlockBull never reads, stores or sends your password, cookies or login token. Drops are claimed by pressing the buttons on Twitch's own page, inside your normal browser session.

**Permissions.**

- `storage`: saves your settings and counters on your device and, only if you switch on sync, your settings in the browser's sync storage.
- `alarms`: checks for claimable drops every few minutes.
- Access to `https://www.twitch.tv/*`: needed to remove ads from the Twitch player and to claim drops on Twitch.
- `declarativeNetRequest`: lets the browser block ad and tracker requests, clean tracking tags from addresses and show the malware warning, using the bundled filter lists and your own settings.
- `contextMenus`: adds “Hide this element…” and “Remove this element” to the right-click menu.
- `scripting`: inserts the CSS that hides empty ad boxes; when you press "Hide an element", adds the element picker to that page; runs the packaged page scripts of the uBlock lists on the sites they name, and the pop-up blocker on the sites where you switched it on.
- `activeTab`: when you open the panel, counts the requests blocked on the current page. The count is shown and not stored.
- Access to all websites (`http://*/*`, `https://*/*`): needed to hide ad boxes and apply your per-site settings on any site you visit. The extension reads nothing else from the pages.

**Children.** BlockBull is not directed at children and collects no data from anyone.

**Changes.** If this policy changes, the new version will be published at this same address with a new date.

**Contact:** use the developer email shown on BlockBull's page in the Chrome Web Store.

---

## Español

BlockBull es una extensión del navegador que bloquea anuncios, rastreadores, avisos de cookies y otras molestias en las webs, y te deja ocultar elementos de una página y escribir tus propios filtros. En webs difíciles como Twitch también quita los anuncios de los directos y puede reclamar tus drops. No tiene relación con Twitch, ni está respaldada ni patrocinada por Twitch.

**Qué datos recogemos: ninguno.** BlockBull no recoge, guarda, vende ni comparte ningún dato personal. No tiene cuentas, ni analíticas, ni rastreo, ni servidores propios.

**Lo que se queda en tu dispositivo.** Tus ajustes (bloquear en todas las webs sí/no, qué listas de filtros están activas, tus propios filtros incluidos los elementos que ocultaste, las webs donde lo apagaste, tus ajustes por web, quitar anuncios de Twitch sí/no, reclamar drops sí/no, cada cuántos minutos) y dos contadores (anuncios evitados, drops reclamados) se guardan en el almacenamiento de extensiones del navegador (`chrome.storage.local`), en tu ordenador. Nunca salen de tu dispositivo, salvo que actives «Sincronizar mis ajustes» (ver «Sincronización»). Al desinstalar la extensión se borran.

**Bloqueo de anuncios en las webs.** BlockBull bloquea anuncios y rastreadores con listas de filtros que van dentro de la extensión: EasyList, EasyList Spanish, los filtros de uBlock, EasyPrivacy, la lista de Peter Lowe, la Malicious URL Blocklist (URLhaus), el AdGuard URL Tracking filter y, si las activas, la Easylist Cookie List, la Fanboy's Annoyance List y las listas regionales (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). Al instalar la extensión se activa la lista regional del idioma de tu navegador; el idioma se lee dentro del navegador y no se envía a ningún sitio. Las aplica el propio navegador (declarativeNetRequest), así que BlockBull no ve ni registra las páginas que visitas ni lo que se bloquea. Para ocultar los huecos de los anuncios, un pequeño script en cada página lee los nombres (class e id) de los elementos y pregunta a la extensión cuáles ocultar. Todo pasa dentro de tu navegador: no se guarda ni se envía nada. Las listas incluidas solo cambian cuando se actualiza la extensión. BlockBull solo descarga una lista si la añades tú por su dirección (ver «Conexiones»); de esa lista usa los filtros de bloqueo y de ocultar, nunca scripts de página. Cuando pulsas "Ocultar un elemento", el selector se añade solo a esa página; el nombre de la web y el elemento que eliges se guardan en tus propios filtros, en tu dispositivo. Algunas webs ocultan contenido o se rompen cuando detectan un bloqueador. Solo para esas webs, las listas de uBlock traen pequeños scripts de página; van dentro de la extensión, solo se ejecutan en las webs que nombran las listas y no leen ni envían nada. Las direcciones de la lista de malware muestran un aviso que forma parte de la extensión, con botones para volver o entrar igualmente; no se envía nada. La lista de enlaces limpios quita de las direcciones etiquetas de rastreo como utm_source o fbclid dentro de tu navegador. Cuando abres «Ajustes de esta web» en el panel, lee de qué otras webs ha cargado archivos la página actual para mostrarlas; esa lista no se guarda salvo que decidas bloquear o permitir alguna. «Exportar copia» guarda tus ajustes en un archivo de tu ordenador, e «Importar copia» lee el archivo que elijas; ninguna de las dos envía nada. Los ajustes por web también pueden apagar el JavaScript o la ocultación de elementos en una web, y el «Modo avanzado» te deja bloquear o permitir tipos de peticiones y otras webs; son reglas que aplica tu navegador y se guardan en tu dispositivo.

**Conexiones.** BlockBull solo hace estas conexiones; en las demás webs no hace ninguna:

- `gql.twitch.tv`: para pedir una versión sin anuncios del directo que estás viendo. Estas peticiones son anónimas: no envían cookies ni tu token de sesión.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: los servidores de vídeo de Twitch, para cargar esa versión sin anuncios.
- `www.twitch.tv/drops/inventory`: tu inventario de drops, que se abre en una pestaña silenciada de fondo para pulsar los botones "Reclamar", igual que harías tú a mano.
- La dirección de una lista de filtros que añadas tú en «Listas de otras fuentes», solo al añadirla o pulsar «Actualizar» (también al restaurar una copia o sincronizar desde un ordenador que tenga esas listas). La petición no lleva cookies ni datos sobre ti; como en cualquier descarga, esa web ve tu dirección IP.

No se envía nada al desarrollador ni a terceros.

**Sincronización (apagada por defecto).** Si activas «Sincronizar mis ajustes», tus ajustes, tus filtros, tus webs y las direcciones de tus listas añadidas (no los contadores) se guardan también en el almacenamiento sincronizado de tu navegador (`chrome.storage.sync`), para que el navegador los copie a tus otros ordenadores con la misma cuenta del navegador (en Brave, Brave Sync). Pasa por el servicio de sincronización de tu navegador, con sus propias condiciones de privacidad; BlockBull y su desarrollador nunca lo reciben. Al apagar la sincronización se deja de hacer.

**Tu cuenta de Twitch.** BlockBull nunca lee, guarda ni envía tu contraseña, tus cookies ni tu token de sesión. Los drops se reclaman pulsando los botones de la propia página de Twitch, dentro de tu sesión normal del navegador.

**Permisos.**

- `storage`: guarda tus ajustes y contadores en tu dispositivo y, solo si activas la sincronización, tus ajustes en el almacenamiento sincronizado del navegador.
- `alarms`: revisa cada pocos minutos si hay drops para reclamar.
- Acceso a `https://www.twitch.tv/*`: necesario para quitar los anuncios del reproductor de Twitch y reclamar los drops en Twitch.
- `declarativeNetRequest`: permite al navegador bloquear anuncios y rastreadores, limpiar las etiquetas de rastreo de las direcciones y mostrar el aviso de malware, con las listas incluidas y tus ajustes.
- `contextMenus`: añade «Ocultar este elemento…» y «Quitar este elemento» al menú del clic derecho.
- `scripting`: inserta el CSS que oculta los huecos de los anuncios; cuando pulsas "Ocultar un elemento", añade el selector a esa página; ejecuta los scripts de página incluidos en las listas de uBlock en las webs que nombran, y el bloqueo de ventanas emergentes en las webs donde lo activaste.
- `activeTab`: al abrir el panel, cuenta las peticiones bloqueadas en la página actual. Solo se muestra, no se guarda.
- Acceso a todas las webs (`http://*/*`, `https://*/*`): necesario para ocultar los huecos de anuncios y aplicar tus ajustes por web en cualquier web. La extensión no lee nada más de las páginas.

**Menores.** BlockBull no está dirigida a menores y no recoge datos de nadie.

**Cambios.** Si esta política cambia, la nueva versión se publicará en esta misma dirección con una fecha nueva.

**Contacto:** usa el correo del desarrollador que aparece en la página de BlockBull en la Chrome Web Store.
