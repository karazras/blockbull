# Chrome Web Store — textos para copiar y pegar

Todo lo que pide el panel de desarrollador (https://chrome.google.com/webstore/devconsole), pestaña por pestaña.
Copia el texto de cada bloque tal cual.

---

## 1. Paquete

Sube `dist/blockbull-<versión>.zip` (lo crea `.\scripts\package.ps1`).

## 2. Ficha de la tienda (Store listing)

**Idioma por defecto:** English. Añade también **Español** con "Add localized listing" (o "Añadir idioma").

### Nombre
`BlockBull` (sale solo del manifest)

### Resumen (lo toma del manifest, máx. 132 caracteres)
- EN: Blocks ads, trackers, cookie notices and annoyances on every website. Hide anything with one click. Runs locally.
- ES: Bloquea anuncios, rastreadores, avisos de cookies y molestias en todas las webs. Oculta lo que quieras con un clic.

### Descripción — English
```
BlockBull is a fast, private ad blocker for every website.

• Ads and trackers blocked everywhere: BlockBull ships with well-known filter lists (EasyList, EasyList Spanish, EasyPrivacy and Peter Lowe's list). Your browser blocks those requests itself, and the empty boxes ads leave behind are hidden.
• Dangerous sites blocked: known malware and scam addresses from the Malicious URL Blocklist (URLhaus).
• Works in your country: optional regional lists for sites in German, French, Italian, Portuguese (Portugal and Brazil), Dutch and Polish. The one for your browser's language is switched on automatically.
• Cookie notices and annoyances: switch on the Easylist Cookie List and Fanboy's Annoyance List to hide cookie banners, newsletter pop-ups, chat bubbles and "allow notifications" prompts.
• Hide an element: press the button, click anything on the page (a banner, a sticky bar) and it stays hidden on that site. Undo it any time.
• My filters: write your own rules, in the same format as other well-known blockers: block a domain with ||example.com^ or hide something with example.com##.banner.
• Your choice, per site: switch blocking off for any site in one click, and manage that list in Settings.
• Works on hard sites too. Example: Twitch puts ads inside the video stream, so BlockBull uses a special filter there. It switches the player to an ad-free version of the same stream, or covers and mutes the player until the break is over, so the stream never freezes. It can also claim your Twitch drops for you while you watch.
• Simple panel: see how many requests were blocked on the page, switch the site off, hide an element or open Settings.

Privacy first
• No accounts, no analytics, no tracking, no servers of our own.
• It never touches your password, cookies or login token.
• On normal websites it makes no network requests at all: the filter lists are bundled and only change when the extension is updated. The only requests it makes are to Twitch's own servers, while you use twitch.tv.
• Settings and your own filters stay on your device.

Notes
• The Twitch filter works on www.twitch.tv (not on embedded players on other sites). Drop claiming supports Twitch in English, Spanish, French, German, Portuguese, Italian, Polish and Russian.
• Advanced rules (scriptlets, procedural filters) are not supported; they are listed as "not understood" in My filters.

Filter lists by their authors: EasyList, EasyList Spanish and EasyPrivacy by The EasyList authors (GPLv3 / CC BY-SA 3.0); Easylist Cookie List and Fanboy's Annoyance List by The EasyList authors / Fanboy (CC BY 3.0); Peter Lowe's list (pgl.yoyo.org); Malicious URL Blocklist by curben with data from URLhaus by abuse.ch (CC0 / MIT); EasyList Germany, Italy, Portuguese, Dutch and Polish by The EasyList authors (GPLv3 / CC BY-SA 3.0); Liste FR by its authors (CC BY-SA 3.0). BlockBull is open source under GPL-3.0.

BlockBull is an independent project. It is not affiliated with, endorsed by or sponsored by Twitch or by the filter list authors. Twitch is a trademark of Twitch Interactive, Inc.
```

### Descripción — Español
```
BlockBull es un bloqueador de anuncios rápido y privado para todas las webs.

• Anuncios y rastreadores bloqueados en todas partes: BlockBull trae listas de filtros conocidas (EasyList, EasyList Spanish, EasyPrivacy y la lista de Peter Lowe). El propio navegador bloquea esas peticiones y se ocultan los huecos que dejan los anuncios.
• Webs peligrosas bloqueadas: direcciones conocidas de malware y estafas de la Malicious URL Blocklist (URLhaus).
• Funciona en tu país: listas regionales opcionales para webs en alemán, francés, italiano, portugués (Portugal y Brasil), neerlandés y polaco. La del idioma de tu navegador se activa sola.
• Avisos de cookies y molestias: activa la Easylist Cookie List y la Fanboy's Annoyance List para ocultar avisos de cookies, ventanas de newsletter, burbujas de chat y avisos de "permitir notificaciones".
• Ocultar un elemento: pulsa el botón, haz clic en cualquier cosa de la página (un banner, una barra fija) y queda oculta en esa web. Puedes deshacerlo cuando quieras.
• Mis filtros: escribe tus propias reglas, con el mismo formato que otros bloqueadores conocidos: bloquea un dominio con ||ejemplo.com^ u oculta algo con ejemplo.com##.banner.
• Tú decides en cada web: apaga el bloqueo en cualquier web con un clic y gestiona esa lista en Ajustes.
• Funciona también en webs difíciles. Por ejemplo, Twitch mete los anuncios dentro del vídeo, así que BlockBull usa allí un filtro especial: cambia el reproductor a una versión del mismo directo sin anuncios o, si no la hay, lo tapa y lo silencia hasta que acaba la pausa, sin que el directo se congele. También puede reclamar tus drops de Twitch mientras ves.
• Panel sencillo: mira cuántas peticiones se han bloqueado en la página, apágalo en esa web, oculta un elemento o abre Ajustes.

Privacidad ante todo
• Sin cuentas, sin analíticas, sin rastreo, sin servidores propios.
• Nunca toca tu contraseña, tus cookies ni tu token de sesión.
• En las webs normales no hace ninguna conexión: las listas van incluidas y solo cambian al actualizar la extensión. Las únicas conexiones son a los servidores de Twitch, mientras usas twitch.tv.
• Los ajustes y tus filtros se quedan en tu dispositivo.

Notas
• El filtro de Twitch funciona en www.twitch.tv (no en reproductores de Twitch incrustados en otras webs). Reclamar drops funciona con Twitch en inglés, español, francés, alemán, portugués, italiano, polaco y ruso.
• Las reglas avanzadas (scriptlets, filtros procedurales) no se admiten; en Mis filtros salen como "sin entender".

Listas de filtros de sus autores: EasyList, EasyList Spanish y EasyPrivacy de The EasyList authors (GPLv3 / CC BY-SA 3.0); Easylist Cookie List y Fanboy's Annoyance List de The EasyList authors / Fanboy (CC BY 3.0); lista de Peter Lowe (pgl.yoyo.org); Malicious URL Blocklist de curben con datos de URLhaus de abuse.ch (CC0 / MIT); EasyList Germany, Italy, Portuguese, Dutch y Polish de The EasyList authors (GPLv3 / CC BY-SA 3.0); Liste FR de sus autores (CC BY-SA 3.0). BlockBull es código abierto con licencia GPL-3.0.

BlockBull es un proyecto independiente. No tiene relación con Twitch ni con los autores de las listas, ni está respaldado ni patrocinado por ellos. Twitch es una marca de Twitch Interactive, Inc.
```

### Categoría
Productivity → Tools (Herramientas). Es un bloqueador para todas las webs.

### Imágenes (carpeta `store-images/`)
- Icono de la tienda 128×128: `icons/icon128.png`
- Capturas 1280×800: `screenshot-en-1280x800.png` (ficha en inglés) y `screenshot-es-1280x800.png` (ficha en español)
- Imagen promocional pequeña 440×280: `promo-440x280.png`

### Web oficial / soporte
Opcional. Si no tienes, déjalo vacío.

## 3. Prácticas de privacidad (Privacy practices)

### Propósito único (Single purpose)
```
Ad blocking: block ads, trackers and other unwanted page elements on websites, using bundled filter lists, the user's own filters and an element picker. On sites that serve ads inside the video stream, such as Twitch, a dedicated filter removes those ads; as part of the same ad-free Twitch viewing experience, it can also claim the Twitch drops the user has earned while watching.
```

### Justificación de permisos
**storage**
```
Saves the user's settings (web blocking on/off, which bundled filter lists are on, the user's own filters including elements hidden with the picker, sites where blocking is switched off, Twitch ad blocking on/off, drop claiming on/off, check interval) and two local counters (Twitch ads skipped, drops claimed) on the device. Nothing is sent anywhere.
```
**declarativeNetRequest**
```
Core of the ad blocker: the bundled rulesets (EasyList, EasyPrivacy, Peter Lowe's list, URLhaus, and optionally the cookie, annoyance and regional lists) let the browser block ad, tracker and malware requests without the extension reading the requests. Dynamic rules apply the user's own blocking filters and switch blocking off on the sites the user chooses. The toolbar badge shows the number of blocked requests on the page.
```
**activeTab**
```
When the user opens the popup, it shows how many requests were blocked on the current page (declarativeNetRequest.getMatchedRules for that tab only).
```
**scripting**
```
Inserts CSS (chrome.scripting.insertCSS) that hides ad containers on the page, using the selectors from the bundled filter lists and the user's own filters. When the user presses "Hide an element" in the popup, it injects the packaged element picker (src/picker.js) into that tab only, so the user can click the element to hide.
```
**alarms**
```
Runs the periodic drop check (every 5–60 minutes, chosen by the user) and closes the background inventory tab if the page does not finish.
```
**Host permissions http://*/* and https://*/***
```
Ad blocking works on every site the user visits, so the extension needs access to all of them: a small content script reads the class/id names of page elements to hide matching ad containers with CSS. It reads nothing else and sends nothing out. On www.twitch.tv the same access lets content scripts wrap the Twitch video player's worker to replace ad playlists with the ad-free stream, and press the "Claim" buttons on the user's drops inventory page.
```

### ¿Usas código remoto? (Remote code)
Marca **No, no uso código remoto**. Justificación si la pide:
```
All JavaScript and all filter lists are included in the package. No code or filter list is downloaded or evaluated (no eval, no new Function, no remote scripts). To filter ads, the extension prepends its own packaged functions to the Twitch player's existing Web Worker code on the page; it does not fetch any code from the developer or third parties.
```

### Uso de datos (Data usage)
- No marques **ninguna** casilla de datos recogidos (no recoge ningún dato).
- Marca las tres certificaciones:
  - No vendo ni transfiero datos a terceros fuera de los casos permitidos.
  - No uso ni transfiero datos para fines no relacionados con el propósito único.
  - No uso ni transfiero datos para determinar solvencia o conceder préstamos.

### URL de la política de privacidad
La dirección pública de la política (ver README). El contacto remite al correo de desarrollador que muestra la propia tienda.

## 4. Distribución
- Visibilidad: **Pública** (o "No listada" si solo quieres compartirla con un enlace).
- Regiones: todas.
- Declaración de comerciante (trader): proyecto personal y gratuito → **No soy comerciante**.

## 5. Notas para el revisor (campo "Notes for reviewers", si aparece)
```
To test web blocking: open any news site; ad requests are blocked by the bundled rulesets (rules/*.json, built from public filter lists by scripts/build-rules.js) and the badge shows the count. The popup can switch blocking off for the current site and start the element picker ("Hide an element"). The settings page (Options) switches each filter list on or off, edits "My filters" and the list of switched-off sites. To test the Twitch filter: open any live channel on https://www.twitch.tv. Ad removal happens inside the Twitch player's worker (src/worker-core.js, src/hls-utils.js). Drop claiming opens https://www.twitch.tv/drops/inventory?tsb=auto in a muted background tab while a channel tab is open, presses visible "Claim" buttons (src/drops.js) and closes the tab. The code is not minified or obfuscated. Unit tests are in the source repository (node --test).
```
