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
- EN: Watch Twitch without ads and claim your drops automatically. Runs locally, collects no data. Not affiliated with Twitch.
- ES: Mira Twitch sin anuncios y reclama tus drops automáticamente. Funciona en local y no recoge datos. Sin relación con Twitch.

### Descripción — English
```
BlockBull makes watching Twitch better:

• No ads: when an ad break starts, BlockBull switches the player to an ad-free version of the same stream. If none is available, it skips the ad segments instead. Ads that Twitch shows on top of the stream are stopped too.
• Keeps your quality: it only switches to a stream in the same video format, so 1080p and 1440p keep working.
• Drops claimed for you: while a Twitch channel is open, BlockBull checks your drops inventory every few minutes (5–60, you choose) in a muted background tab and presses "Claim" for you.
• Simple panel: turn each feature on or off, see how many ads were skipped and drops claimed, or claim right now.

Privacy first
• No accounts, no analytics, no tracking, no servers of our own.
• It never touches your password, cookies or login token.
• It only talks to Twitch's own servers. Settings stay on your device.

Notes
• Works on www.twitch.tv (not on embedded players on other sites).
• Twitch changes its ad system from time to time; BlockBull is updated to keep up.
• Drop claiming supports Twitch in English, Spanish, French, German, Portuguese, Italian, Polish and Russian.

BlockBull is an independent project. It is not affiliated with, endorsed by or sponsored by Twitch. Twitch is a trademark of Twitch Interactive, Inc.
```

### Descripción — Español
```
BlockBull mejora la experiencia de ver Twitch:

• Sin anuncios: cuando empieza una pausa publicitaria, BlockBull cambia el reproductor a una versión del mismo directo sin anuncios. Si no la hay, se salta los trozos del anuncio. También frena los anuncios que Twitch pone por encima del directo.
• Mantiene tu calidad: solo cambia a una versión con el mismo formato de vídeo, así que 1080p y 1440p siguen funcionando.
• Drops reclamados solos: mientras tengas un canal de Twitch abierto, BlockBull revisa tu inventario de drops cada pocos minutos (de 5 a 60, tú eliges) en una pestaña silenciada de fondo y pulsa "Reclamar" por ti.
• Panel sencillo: activa o desactiva cada función, mira cuántos anuncios se han evitado y cuántos drops se han reclamado, o reclama al momento.

Privacidad ante todo
• Sin cuentas, sin analíticas, sin rastreo, sin servidores propios.
• Nunca toca tu contraseña, tus cookies ni tu token de sesión.
• Solo se comunica con los servidores de Twitch. Los ajustes se quedan en tu dispositivo.

Notas
• Funciona en www.twitch.tv (no en reproductores de Twitch incrustados en otras webs).
• Twitch cambia su sistema de anuncios de vez en cuando; BlockBull se actualiza para seguir funcionando.
• Reclamar drops funciona con Twitch en inglés, español, francés, alemán, portugués, italiano, polaco y ruso.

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
Improve watching Twitch on www.twitch.tv: remove ads from the Twitch player and automatically claim the Twitch drops the user has earned. Both features only act on twitch.tv and serve the same purpose of a better Twitch viewing experience.
```

### Justificación de permisos
**storage**
```
Saves the user's settings (ad blocking on/off, drop claiming on/off, check interval) and two local counters (ads skipped, drops claimed) on the device. Nothing is sent anywhere.
```
**alarms**
```
Runs the periodic drop check (every 5–60 minutes, chosen by the user) and closes the background inventory tab if the page does not finish.
```
**Host permission https://www.twitch.tv/***
```
Required for both features: content scripts on twitch.tv wrap the Twitch video player's worker to replace ad playlists with the ad-free stream, and press the "Claim" buttons on the user's drops inventory page. The extension does not run on any other site.
```

### ¿Usas código remoto? (Remote code)
Marca **No, no uso código remoto**. Justificación si la pide:
```
All JavaScript is included in the package. No code is downloaded or evaluated (no eval, no new Function, no remote scripts). To filter ads, the extension prepends its own packaged functions to the Twitch player's existing Web Worker code on the page; it does not fetch any code from the developer or third parties.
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
To test: open any live channel on https://www.twitch.tv. The extension popup shows two toggles and counters. Ad removal happens inside the Twitch player's worker (src/worker-core.js, src/hls-utils.js). Drop claiming opens https://www.twitch.tv/drops/inventory?tsb=auto in a muted background tab while a channel tab is open, presses visible "Claim" buttons (src/drops.js) and closes the tab. The code is not minified or obfuscated. Unit tests are in the source repository (node --test).
```
