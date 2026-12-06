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
- EN: Blocks ads and trackers on every website, removes Twitch ads and claims your drops. Runs locally, collects no data.
- ES: Bloquea anuncios y rastreadores en todas las webs, quita los de Twitch y reclama tus drops. Todo en local, sin recoger datos.

### Descripción — English
```
BlockBull is an ad blocker with a special filter for Twitch:

• Ads and trackers blocked on every website: BlockBull includes the EasyList, EasyList Spanish and EasyPrivacy filter lists. Your browser blocks those requests itself, and empty ad boxes are hidden. You can switch it off for any site from the panel.
• No Twitch ads: when an ad break starts, BlockBull switches the player to an ad-free version of the same stream. If none is available, it covers and mutes the player until the break is over, so the stream never freezes. Ads that Twitch shows on top of the stream are stopped too.
• Keeps your quality: it only switches to a stream in the same video format, so 1080p and 1440p keep working.
• Drops claimed for you: while a Twitch channel is open, BlockBull checks your drops inventory every few minutes (5–60, you choose) in a muted background tab and presses "Claim" for you.
• Simple panel: turn each feature on or off, switch blocking off for the current site, see how many Twitch ads were skipped and drops claimed, or claim right now. The icon shows how many requests were blocked on the current page.

Privacy first
• No accounts, no analytics, no tracking, no servers of our own.
• It never touches your password, cookies or login token.
• It only talks to Twitch's own servers, and only on twitch.tv. On other sites it makes no requests; the filter lists are bundled and only change when the extension is updated.
• Settings stay on your device.

Notes
• The Twitch ad remover works on www.twitch.tv (not on embedded players on other sites).
• Twitch changes its ad system from time to time; BlockBull is updated to keep up.
• Drop claiming supports Twitch in English, Spanish, French, German, Portuguese, Italian, Polish and Russian.

Filter lists by The EasyList authors (https://easylist.to/), GPLv3 / CC BY-SA 3.0. BlockBull is open source under GPL-3.0.

BlockBull is an independent project. It is not affiliated with, endorsed by or sponsored by Twitch. Twitch is a trademark of Twitch Interactive, Inc.
```

### Descripción — Español
```
BlockBull es un bloqueador de anuncios con un filtro especial para Twitch:

• Anuncios y rastreadores bloqueados en todas las webs: BlockBull incluye las listas EasyList, EasyList Spanish y EasyPrivacy. El propio navegador bloquea esas peticiones y se ocultan los huecos de los anuncios. Puedes apagarlo en cualquier web desde el panel.
• Sin anuncios en Twitch: cuando empieza una pausa publicitaria, BlockBull cambia el reproductor a una versión del mismo directo sin anuncios. Si no la hay, tapa y silencia el reproductor hasta que acaba la pausa, sin que el directo se congele. También frena los anuncios que Twitch pone por encima del directo.
• Mantiene tu calidad: solo cambia a una versión con el mismo formato de vídeo, así que 1080p y 1440p siguen funcionando.
• Drops reclamados solos: mientras tengas un canal de Twitch abierto, BlockBull revisa tu inventario de drops cada pocos minutos (de 5 a 60, tú eliges) en una pestaña silenciada de fondo y pulsa "Reclamar" por ti.
• Panel sencillo: activa o desactiva cada función, apaga el bloqueo en la web actual, mira cuántos anuncios de Twitch se han evitado y cuántos drops se han reclamado, o reclama al momento. El icono muestra cuántas peticiones se han bloqueado en la página actual.

Privacidad ante todo
• Sin cuentas, sin analíticas, sin rastreo, sin servidores propios.
• Nunca toca tu contraseña, tus cookies ni tu token de sesión.
• Solo se comunica con los servidores de Twitch, y solo en twitch.tv. En las demás webs no hace ninguna conexión; las listas de filtros van incluidas y solo cambian al actualizar la extensión.
• Los ajustes se quedan en tu dispositivo.

Notas
• El filtro de Twitch funciona en www.twitch.tv (no en reproductores de Twitch incrustados en otras webs).
• Twitch cambia su sistema de anuncios de vez en cuando; BlockBull se actualiza para seguir funcionando.
• Reclamar drops funciona con Twitch en inglés, español, francés, alemán, portugués, italiano, polaco y ruso.

Listas de filtros de los autores de EasyList (https://easylist.to/), GPLv3 / CC BY-SA 3.0. BlockBull es código abierto con licencia GPL-3.0.

BlockBull es un proyecto independiente. No tiene relación con Twitch, ni está respaldado ni patrocinado por Twitch. Twitch es una marca de Twitch Interactive, Inc.
```

### Categoría
Entertainment (Entretenimiento) — o "Tools / Herramientas".

### Imágenes (carpeta `store-images/`)
- Icono de la tienda 128×128: `icons/icon128.png`
- Capturas 1280×800: `screenshot-en-1280x800.png` (ficha en inglés) y `screenshot-es-1280x800.png` (ficha en español)
- Imagen promocional pequeña 440×280: `promo-440x280.png`

### Web oficial / soporte
Opcional. Si no tienes, déjalo vacío.

## 3. Prácticas de privacidad (Privacy practices)

### Propósito único (Single purpose)
```
Ad-free browsing: block ads and trackers on websites using bundled filter lists, with a dedicated ad remover for the Twitch player. As part of the same ad-free Twitch viewing experience, it can also claim the Twitch drops the user has earned while watching.
```

### Justificación de permisos
**storage**
```
Saves the user's settings (Twitch ad blocking on/off, web blocking on/off, sites where blocking is switched off, drop claiming on/off, check interval) and two local counters (Twitch ads skipped, drops claimed) on the device. Nothing is sent anywhere.
```
**declarativeNetRequest**
```
Core of the ad blocker: the bundled EasyList / EasyPrivacy rulesets let the browser block ad and tracker requests without the extension reading the requests. One dynamic rule switches blocking off on the sites the user chooses. The toolbar badge shows the number of blocked requests on the page.
```
**activeTab**
```
When the user opens the popup, it shows how many requests were blocked on the current page (declarativeNetRequest.getMatchedRules for that tab only).
```
**scripting**
```
Inserts CSS (chrome.scripting.insertCSS) that hides empty ad containers on the page, using the selectors from the bundled filter lists. No scripts are injected with this permission.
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
To test web blocking: open any news site; ad requests are blocked by the bundled rulesets (rules/*.json, built from EasyList/EasyPrivacy by scripts/build-rules.js) and the badge shows the count. The popup can switch blocking off for the current site. To test Twitch: open any live channel on https://www.twitch.tv. Ad removal happens inside the Twitch player's worker (src/worker-core.js, src/hls-utils.js). Drop claiming opens https://www.twitch.tv/drops/inventory?tsb=auto in a muted background tab while a channel tab is open, presses visible "Claim" buttons (src/drops.js) and closes the tab. The code is not minified or obfuscated. Unit tests are in the source repository (node --test).
```
