# BlockBull

Bloqueador de anuncios para Brave y Chrome, al estilo de uBlock Origin Lite:

- **Bloquea anuncios y rastreadores en todas las webs.** Lleva dentro listas de filtros públicas convertidas en reglas que aplica el propio navegador, y oculta los huecos que dejan los anuncios.
- **Listas que eliges tú** desde la página de ajustes:
  - Anuncios (EasyList y EasyList Spanish)
  - Filtros de uBlock (las listas propias de uBlock Origin, con sus scripts que desactivan el código de anuncios y los avisos de "desactiva tu bloqueador")
  - Rastreadores (EasyPrivacy)
  - Servidores de anuncios y rastreo (lista de Peter Lowe)
  - Webs peligrosas (URLhaus): en vez de abrir la web sale un aviso, con un botón para entrar igualmente
  - Enlaces limpios (AdGuard URL Tracking y una lista propia): quita de las direcciones etiquetas de rastreo como `utm_source` o `fbclid`
  - Avisos de cookies y Molestias (listas de Fanboy), que vienen apagadas
  - Listas regionales para webs de otros países: alemán, francés, italiano, portugués (Portugal y Brasil), neerlandés y polaco. Al instalar se activa la del idioma del navegador.
- **Listas de otras fuentes.** Pegas la dirección `https://` de cualquier lista de filtros (también archivos *hosts*) y BlockBull la descarga y la usa, como en uBlock Origin. Hasta 5 listas de 5 MB. Solo se descarga cuando la añades o pulsas «Actualizar». Se usan sus bloqueos y sus filtros para ocultar, nunca sus scripts.
- **Ocultar un elemento.** Desde el panel, o con clic derecho → "Ocultar este elemento…", pulsas cualquier cosa de una web (un banner, un aviso) y queda oculta para siempre en esa web.
- **Quitar un rato.** Quita elementos de la página solo hasta que la recargues (también con clic derecho → "Quitar este elemento").
- **Ajustes por web**, desde el panel: bloquear ventanas emergentes, fuentes externas, vídeo y audio, scripts y marcos de otras webs; apagar todo el JavaScript de la web (el texto pensado para navegadores sin JavaScript se muestra); no ocultar elementos en esa web; y bloquear o permitir cada una de las otras webs que usa la página. Se ven y se borran en ajustes.
- **Modo avanzado** (se enciende en ajustes): en el panel aparece una tabla como la de uBlock Origin para bloquear o permitir cada tipo de cosa (todo lo de otras webs, imágenes, scripts propios y de otras webs, marcos) y cada web, **solo en esta web** o **en todas**. Lo más concreto manda: una web sobre un tipo, y «Aquí» sobre «Todas». Nunca se aplica en Twitch.
- **Atajos de teclado:** `Alt+Mayús+H` oculta un elemento, `Alt+Mayús+K` quita uno un rato y `Alt+Mayús+O` enciende o apaga BlockBull en la web. Se cambian en `brave://extensions/shortcuts`.
- **Filtros avanzados**, como en uBlock Origin: filtros por texto (`web.com##.post:has-text(Patrocinado)`), subir al elemento padre (`:upward()`), quitar (`:remove()`) o cambiar estilos (`:style()`); y archivos de sustitución inofensivos para los scripts que, si se bloquean, rompen la web (`$redirect`).
- **Copia de seguridad.** Exporta e importa todos tus ajustes y filtros en un archivo.
- **Sincronizar entre ordenadores** (apagado por defecto): guarda tus ajustes en la sincronización del propio navegador (en Brave, Brave Sync). Si tu cuenta ya tiene ajustes de otro ordenador, te pregunta cuáles quedarte. Caben unos 65 KB; si «Mis filtros» es más grande, usa la copia de seguridad.
- **Mis filtros.** Puedes escribir tus propias reglas con la misma forma que uBlock Origin o Adblock Plus. Por ejemplo, `||dominio.com^` bloquea un dominio y `web.com##.banner` oculta algo en una web. Los scripts (`##+js()`) solo vienen en las listas: el navegador no deja a las extensiones ejecutar código escrito después de instalarlas. Sí puedes apagarlos en una web con `web.com#@#+js()`.
- **Webs desactivadas.** Apagas el bloqueo en una web desde el panel, y la lista se puede editar en ajustes.
- **Funciona también en webs difíciles, como Twitch.** Twitch mete los anuncios dentro del vídeo, así que ahí BlockBull usa un filtro especial:
  - Cuando empieza un anuncio, cambia a otra versión del mismo directo sin anuncios y con el mismo formato de vídeo.
  - Si no hay ninguna, deja ver el anuncio de Twitch y luego sigue el directo. En ajustes puedes elegir que lo tape y lo silencie hasta que acabe la pausa.
  - Además puede reclamar tus drops solo (viene apagado: se enciende en ajustes), y en el panel se ve el progreso de cada campaña.
  - En el panel, «Últimos anuncios» cuenta qué hizo BlockBull en cada pausa de anuncios.
  - Sigue a buena calidad aunque la pestaña de Twitch esté en segundo plano.
  - Pulsa solo «Empezar a ver» en los avisos de contenido. El aviso de mayores de 18 nunca lo acepta por ti.
  - Funciona también en el reproductor de Twitch metido dentro de otras webs.
- **Registro de esta pestaña** (en el panel, como el registro de uBlock): qué direcciones se han bloqueado, dejado pasar o limpiado en la pestaña. El navegador solo lo permite con la extensión instalada a mano en modo desarrollador, así que el zip de la tienda no pide ese permiso (`declarativeNetRequestFeedback`) y no muestra el registro. Se guarda en memoria y se borra al cerrar la pestaña.

Todo funciona en tu navegador: sin servidores propios, sin recoger datos y sin tocar tu contraseña ni tu sesión.
No tiene relación con Twitch ni con los autores de las listas.

## Instalar en modo desarrollador

1. Abre `brave://extensions` (o `chrome://extensions`).
2. Activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige esta carpeta.
4. Recarga las pestañas que tengas abiertas.

## Publicar en la Chrome Web Store

1. Crea el paquete:
   ```powershell
   .\scripts\package.ps1
   ```
   Pasa las pruebas, busca datos personales o claves y genera `dist\blockbull-<versión>.zip` solo con lo necesario.
2. En el [panel de desarrollador](https://chrome.google.com/webstore/devconsole), sube el .zip y copia los textos de [docs/store-listing.md](docs/store-listing.md).
3. Imágenes en `store-images/` e icono en `icons/icon128.png`.
4. Política de privacidad: [docs/privacy-policy.md](docs/privacy-policy.md). Está publicada como página web en https://karazras.github.io/blockbull/privacy-policy.html (GitHub Pages, carpeta docs): esa es la dirección que va en la ficha.

Para una versión nueva, sube `version` en `manifest.json` y vuelve a ejecutar el script.

## Desarrollo

```powershell
node --test "tests/*.test.js"
```

Para actualizar las listas de filtros (las descarga todas y regenera `rules/`):

```powershell
node scripts/build-rules.js
```

Luego sube la versión y vuelve a publicar: las listas incluidas solo se actualizan con cada versión de la extensión. Las que añades por dirección se actualizan con su botón «Actualizar».

Para volver a generar el icono y las imágenes de la tienda desde `assets/`:

```powershell
.\scripts\render-store.ps1
```

| Archivo | Qué hace |
|---|---|
| `src/background.js` | Activa las listas elegidas, aplica Mis filtros, las webs desactivadas, el selector de elementos, el temporizador de drops y los contadores |
| `src/filter-compiler.js` | Convierte listas y Mis filtros en reglas del navegador y selectores (lo usan el script de listas y la extensión) |
| `src/cosmetic.js` | En cada web, pide el CSS que oculta los huecos de anuncios y arranca los filtros avanzados |
| `src/procedural.js` | Aplica los filtros avanzados (`:has-text()`, `:upward()`, `:remove()`...) y los repite cuando la página cambia |
| `src/scriptlets-lib.js` | Los scripts de las listas (scriptlets): `set-constant`, `json-prune`, `no-setTimeout-if`... y los que limpian lo que manda el servidor (`json-prune-fetch-response`, `trusted-replace-xhr-response`...; con estos se quitan los anuncios de vídeo de YouTube; los `trusted-` solo se aceptan de las listas de uBlock). El script de listas los empaqueta en `rules/scriptlets-*.js` |
| `src/site-rules.js` | Ajustes por web y modo avanzado: los convierte en reglas del navegador |
| `src/no-popups.js` | Bloquea ventanas emergentes en las webs que lo piden |
| `src/backup.js` | Crea y comprueba la copia de seguridad (también la usa la sincronización) |
| `src/custom-lists.js`, `src/bg-custom-lists.js` | Listas de otras fuentes: comprueba la dirección y la respuesta, convierte archivos *hosts*, descarga con límite de tamaño y aplica las reglas |
| `src/sync-data.js`, `src/bg-sync.js` | Sincronizar entre ordenadores: trocea los ajustes para la sincronización del navegador y aplica los que llegan de otro equipo |
| `blocked/` | Aviso de web peligrosa |
| `resources/` | Archivos de sustitución inofensivos para `$redirect` |
| `src/web-rules.js` | Decide qué selectores ocultar en cada web |
| `src/picker.js` | El selector de "Ocultar un elemento" y de "Quitar un rato" |
| `src/settings.js` | Ajustes por defecto y su validación |
| `src/hls-utils.js` | Twitch: lee y limpia las listas de vídeo (HLS) y elige calidades del mismo formato |
| `src/worker-core.js` | Twitch: filtro dentro del reproductor, cambia a la versión sin anuncios |
| `src/main-world.js` | Twitch: mete el filtro en el reproductor y, si lo eliges en ajustes, tapa los anuncios que no se pueden quitar |
| `src/bridge.js` | Twitch: pasa los ajustes a la página y los contadores a la extensión |
| `src/drops.js` | Twitch: pulsa "Reclamar" en el inventario de drops |
| `src/twitch-page.js` | Twitch: pulsa «Empezar a ver» en los avisos de contenido |
| `src/twitch-tools.js` | Historial de anuncios, progreso de drops (leído de la respuesta del inventario) y entradas del registro de peticiones |
| `scripts/build-rules.js` | Descarga las listas y genera `rules/` |
| `rules/` | Reglas generadas (no editar a mano) y `base.json`, que deja Twitch fuera de las listas |
| `popup/` | Panel de la extensión |
| `options/` | Página de ajustes: listas (también las de otras fuentes), Mis filtros, webs desactivadas, ajustes por web, modo avanzado, atajos, copia de seguridad, sincronización, Twitch y créditos |
| `_locales/` | Textos en inglés, español, francés, alemán, italiano y portugués de Brasil |
| `assets/` | Logo (SVG) y plantillas de las imágenes de la tienda |

## Límites

- Twitch cambia su sistema de anuncios a menudo. Durante un anuncio puede salir un rato la pantalla de carga en vez del anuncio.
- Reclamar drops funciona con Twitch en inglés, español, francés, alemán, portugués, italiano, polaco y ruso (textos del botón en `src/drops.js`).
- En el reproductor de Twitch dentro de otras webs no se reclaman drops.
- Twitch ya vuelve solo al directo si el vídeo se queda atrás, y no deja cambiar la velocidad, así que BlockBull no lo hace.
- Los scripts de la propia web de Twitch podrían falsear los contadores o apagar el bloqueo en esa pestaña. No tienen acceso a tu cuenta ni a la extensión.
- Faltan algunas cosas de uBlock Origin: las listas no se actualizan solas (solo con cada versión), el registro de peticiones solo funciona instalando la extensión a mano (modo desarrollador) y algunos scripts raros de las listas no están (se saltan). En YouTube y webs con anti-bloqueo puede no quitarlo todo.
- Con todas las listas activadas hay unas 34.000 reglas; el navegador garantiza 30.000 a cada extensión. Si no caben, la página de ajustes avisa y no activa la lista.
- Mis filtros admite hasta 5.000 reglas de bloqueo (es lo que el navegador garantiza a cada extensión).
- Las listas de otras fuentes no pueden usar scripts de página (`##+js()`): las extensiones no pueden ejecutar código descargado. Entre todas caben 15.000 reglas del navegador; si una no cabe entera, la página de ajustes lo avisa.
- Sincronizar usa la sincronización del navegador. En Brave depende de Brave Sync: si no sincroniza los datos de extensiones, los ajustes se quedan en el ordenador. Caben unos 65 KB.
- El selector de elementos solo funciona en la página principal, no dentro de marcos (iframes), y no en Twitch.
- Las normas de Twitch no permiten bloquear anuncios ni automatizar acciones. Se usa bajo la responsabilidad de cada uno.

## Licencia

GPL-3.0 (ver `LICENSE`). Las listas de filtros son de sus autores; licencias y créditos en `rules/LISTS.md`:

- EasyList, EasyList Spanish y EasyPrivacy: The EasyList authors (https://easylist.to/), GPLv3 / CC BY-SA 3.0.
- Easylist Cookie List y Fanboy's Annoyance List: The EasyList authors / Fanboy, CC BY 3.0.
- uBlock filters (filters, privacy, badware, quick fixes, unbreak): The uBlock Origin team (https://github.com/uBlockOrigin/uAssets), GPLv3.
- AdGuard URL Tracking filter: AdGuard (https://github.com/AdguardTeam/AdguardFilters), GPLv3.
- Lista de Peter Lowe (https://pgl.yoyo.org/adservers/), que su autor permite combinar y volver a publicar.
- Malicious URL Blocklist (https://gitlab.com/malware-filter/urlhaus-filter), con datos de URLhaus (abuse.ch), CC0 / MIT.
- EasyList Germany, Italy, Portuguese, Dutch y Polish: The EasyList authors, GPLv3 / CC BY-SA 3.0. Liste FR: sus autores (https://forums.lanik.us/), CC BY-SA 3.0.
