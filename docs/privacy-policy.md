# BlockBull — Privacy Policy / Política de privacidad

Last updated / Última actualización: 6 December 2026 / 6 de diciembre de 2026

---

## English

BlockBull is a browser extension that blocks ads, trackers, cookie notices and other annoyances on websites, and lets you hide page elements and write your own filters. On hard sites like Twitch it also removes stream ads and can claim your drops. It is not affiliated with, endorsed by or sponsored by Twitch.

**What we collect: nothing.** BlockBull does not collect, store, sell or share any personal data. It has no accounts, no analytics, no tracking and no servers of its own.

**What stays on your device.** Your settings (blocking on websites on/off, which filter lists are on, your own filters including the elements you hid, the sites where you switched blocking off, Twitch ad blocking on/off, drop claiming on/off, check interval) and two counters (ads skipped, drops claimed) are saved with the browser's extension storage (`chrome.storage.local`) on your computer. They never leave your device. Uninstalling the extension deletes them.

**Ad blocking on websites.** BlockBull blocks ads and trackers with filter lists that are included inside the extension: EasyList, EasyList Spanish, EasyPrivacy, Peter Lowe's list, the Malicious URL Blocklist (URLhaus), and, if you switch them on, the Easylist Cookie List, Fanboy's Annoyance List and regional lists (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). When the extension is installed, the regional list for your browser's language is switched on; the language is read inside the browser and not sent anywhere. Your browser applies them by itself (declarativeNetRequest), so BlockBull does not see or record the pages you visit or what gets blocked. To hide empty ad boxes, a small script on each page reads the names (class and id) of the page's elements and asks the extension which ones to hide. This happens inside your browser; nothing is stored or sent. The lists only change when the extension is updated: BlockBull downloads nothing. When you press "Hide an element", a picker is added to that page only; the site name and the element you chose are saved in your own filters, on your device.

**Network requests.** BlockBull only talks to Twitch's own servers, and only while you use twitch.tv. On other websites it makes no requests at all:

- `gql.twitch.tv`: to ask for an ad-free version of the stream you are watching. These requests are anonymous. They send no cookies and no login token.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: Twitch's video servers, to load that ad-free version.
- `www.twitch.tv/drops/inventory`: your drops inventory page, opened in a muted background tab to press the "Claim" buttons, exactly as you would by hand.

Nothing is sent to the developer or to any third party.

**Your Twitch account.** BlockBull never reads, stores or sends your password, cookies or login token. Drops are claimed by pressing the buttons on Twitch's own page, inside your normal browser session.

**Permissions.**

- `storage`: saves your settings and counters on your device.
- `alarms`: checks for claimable drops every few minutes.
- Access to `https://www.twitch.tv/*`: needed to remove ads from the Twitch player and to claim drops on Twitch.
- `declarativeNetRequest`: lets the browser block ad and tracker requests using the bundled filter lists.
- `scripting`: inserts the CSS that hides empty ad boxes and, when you press "Hide an element", adds the element picker to that page.
- `activeTab`: when you open the panel, counts the requests blocked on the current page. The count is shown and not stored.
- Access to all websites (`http://*/*`, `https://*/*`): needed to hide ad boxes on any site you visit. The extension reads nothing else from the pages.

**Children.** BlockBull is not directed at children and collects no data from anyone.

**Changes.** If this policy changes, the new version will be published at this same address with a new date.

**Contact:** use the developer email shown on BlockBull's page in the Chrome Web Store.

---

## Español

BlockBull es una extensión del navegador que bloquea anuncios, rastreadores, avisos de cookies y otras molestias en las webs, y te deja ocultar elementos de una página y escribir tus propios filtros. En webs difíciles como Twitch también quita los anuncios de los directos y puede reclamar tus drops. No tiene relación con Twitch, ni está respaldada ni patrocinada por Twitch.

**Qué datos recogemos: ninguno.** BlockBull no recoge, guarda, vende ni comparte ningún dato personal. No tiene cuentas, ni analíticas, ni rastreo, ni servidores propios.

**Lo que se queda en tu dispositivo.** Tus ajustes (bloquear en todas las webs sí/no, qué listas de filtros están activas, tus propios filtros incluidos los elementos que ocultaste, las webs donde lo apagaste, quitar anuncios de Twitch sí/no, reclamar drops sí/no, cada cuántos minutos) y dos contadores (anuncios evitados, drops reclamados) se guardan en el almacenamiento de extensiones del navegador (`chrome.storage.local`), en tu ordenador. Nunca salen de tu dispositivo. Al desinstalar la extensión se borran.

**Bloqueo de anuncios en las webs.** BlockBull bloquea anuncios y rastreadores con listas de filtros que van dentro de la extensión: EasyList, EasyList Spanish, EasyPrivacy, la lista de Peter Lowe, la Malicious URL Blocklist (URLhaus) y, si las activas, la Easylist Cookie List, la Fanboy's Annoyance List y las listas regionales (EasyList Germany, Liste FR, EasyList Italy, EasyList Portuguese, EasyList Dutch, EasyList Polish). Al instalar la extensión se activa la lista regional del idioma de tu navegador; el idioma se lee dentro del navegador y no se envía a ningún sitio. Las aplica el propio navegador (declarativeNetRequest), así que BlockBull no ve ni registra las páginas que visitas ni lo que se bloquea. Para ocultar los huecos de los anuncios, un pequeño script en cada página lee los nombres (class e id) de los elementos y pregunta a la extensión cuáles ocultar. Todo pasa dentro de tu navegador: no se guarda ni se envía nada. Las listas solo cambian cuando se actualiza la extensión: BlockBull no descarga nada. Cuando pulsas "Ocultar un elemento", el selector se añade solo a esa página; el nombre de la web y el elemento que eliges se guardan en tus propios filtros, en tu dispositivo.

**Conexiones.** BlockBull solo se comunica con los servidores de Twitch, y solo mientras usas twitch.tv. En las demás webs no hace ninguna conexión:

- `gql.twitch.tv`: para pedir una versión sin anuncios del directo que estás viendo. Estas peticiones son anónimas: no envían cookies ni tu token de sesión.
- `usher.ttvnw.net`, `*.ttvnw.net`, `*.live-video.net`: los servidores de vídeo de Twitch, para cargar esa versión sin anuncios.
- `www.twitch.tv/drops/inventory`: tu inventario de drops, que se abre en una pestaña silenciada de fondo para pulsar los botones "Reclamar", igual que harías tú a mano.

No se envía nada al desarrollador ni a terceros.

**Tu cuenta de Twitch.** BlockBull nunca lee, guarda ni envía tu contraseña, tus cookies ni tu token de sesión. Los drops se reclaman pulsando los botones de la propia página de Twitch, dentro de tu sesión normal del navegador.

**Permisos.**

- `storage`: guarda tus ajustes y contadores en tu dispositivo.
- `alarms`: revisa cada pocos minutos si hay drops para reclamar.
- Acceso a `https://www.twitch.tv/*`: necesario para quitar los anuncios del reproductor de Twitch y reclamar los drops en Twitch.
- `declarativeNetRequest`: permite al navegador bloquear anuncios y rastreadores con las listas incluidas.
- `scripting`: inserta el CSS que oculta los huecos de los anuncios y, cuando pulsas "Ocultar un elemento", añade el selector a esa página.
- `activeTab`: al abrir el panel, cuenta las peticiones bloqueadas en la página actual. Solo se muestra, no se guarda.
- Acceso a todas las webs (`http://*/*`, `https://*/*`): necesario para ocultar los huecos de anuncios en cualquier web. La extensión no lee nada más de las páginas.

**Menores.** BlockBull no está dirigida a menores y no recoge datos de nadie.

**Cambios.** Si esta política cambia, la nueva versión se publicará en esta misma dirección con una fecha nueva.

**Contacto:** usa el correo del desarrollador que aparece en la página de BlockBull en la Chrome Web Store.
