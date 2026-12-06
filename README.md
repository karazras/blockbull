# BlockBull

Bloqueador de anuncios para Brave y Chrome, al estilo de uBlock Origin Lite:

- **Bloquea anuncios y rastreadores en todas las webs.** Lleva dentro listas de filtros públicas convertidas en reglas que aplica el propio navegador, y oculta los huecos que dejan los anuncios.
- **Listas que eliges tú** desde la página de ajustes:
  - Anuncios (EasyList y EasyList Spanish)
  - Rastreadores (EasyPrivacy)
  - Servidores de anuncios y rastreo (lista de Peter Lowe)
  - Webs peligrosas (URLhaus)
  - Avisos de cookies y Molestias (listas de Fanboy), que vienen apagadas
  - Listas regionales para webs de otros países: alemán, francés, italiano, portugués (Portugal y Brasil), neerlandés y polaco. Al instalar se activa la del idioma del navegador.
- **Ocultar un elemento.** Desde el panel pulsas cualquier cosa de una web (un banner, un aviso) y queda oculta para siempre en esa web.
- **Mis filtros.** Puedes escribir tus propias reglas con la misma forma que uBlock Origin o Adblock Plus. Por ejemplo, `||dominio.com^` bloquea un dominio y `web.com##.banner` oculta algo en una web.
- **Webs desactivadas.** Apagas el bloqueo en una web desde el panel, y la lista se puede editar en ajustes.
- **Funciona también en webs difíciles, como Twitch.** Twitch mete los anuncios dentro del vídeo, así que ahí BlockBull usa un filtro especial:
  - Cuando empieza un anuncio, cambia a otra versión del mismo directo sin anuncios y con el mismo formato de vídeo.
  - Si no hay ninguna, tapa el reproductor y lo silencia hasta que acaba la pausa.
  - Además puede reclamar tus drops solo.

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
4. Política de privacidad: [docs/privacy-policy.md](docs/privacy-policy.md). Está publicada también como página web: usa su enlace público en la ficha.

Para una versión nueva, sube `version` en `manifest.json` y vuelve a ejecutar el script.

## Desarrollo

```powershell
node --test "tests/*.test.js"
```

Para actualizar las listas de filtros (las descarga todas y regenera `rules/`):

```powershell
node scripts/build-rules.js
```

Luego sube la versión y vuelve a publicar: las listas solo se actualizan con cada versión de la extensión (la tienda no permite descargar reglas por fuera).

Para volver a generar el icono y las imágenes de la tienda desde `assets/`:

```powershell
.\scripts\render-store.ps1
```

| Archivo | Qué hace |
|---|---|
| `src/background.js` | Activa las listas elegidas, aplica Mis filtros, las webs desactivadas, el selector de elementos, el temporizador de drops y los contadores |
| `src/filter-compiler.js` | Convierte listas y Mis filtros en reglas del navegador y selectores (lo usan el script de listas y la extensión) |
| `src/cosmetic.js` | En cada web, pide el CSS que oculta los huecos de anuncios |
| `src/web-rules.js` | Decide qué selectores ocultar en cada web |
| `src/picker.js` | El selector de "Ocultar un elemento" |
| `src/settings.js` | Ajustes por defecto y su validación |
| `src/hls-utils.js` | Twitch: lee y limpia las listas de vídeo (HLS) y elige calidades del mismo formato |
| `src/worker-core.js` | Twitch: filtro dentro del reproductor, cambia a la versión sin anuncios |
| `src/main-world.js` | Twitch: mete el filtro en el reproductor y tapa el vídeo si hace falta |
| `src/bridge.js` | Twitch: pasa los ajustes a la página y los contadores a la extensión |
| `src/drops.js` | Twitch: pulsa "Reclamar" en el inventario de drops |
| `scripts/build-rules.js` | Descarga las listas y genera `rules/` |
| `rules/` | Reglas generadas (no editar a mano) y `base.json`, que deja Twitch fuera de las listas |
| `popup/` | Panel de la extensión |
| `options/` | Página de ajustes: listas, Mis filtros, webs desactivadas, Twitch y créditos |
| `_locales/` | Textos en inglés y español |
| `assets/` | Logo (SVG) y plantillas de las imágenes de la tienda |

## Límites

- Twitch cambia su sistema de anuncios a menudo. Durante un anuncio puede salir un rato la pantalla de carga en vez del anuncio.
- Reclamar drops funciona con Twitch en inglés, español, francés, alemán, portugués, italiano, polaco y ruso (textos del botón en `src/drops.js`).
- Solo funciona en www.twitch.tv, no en reproductores de Twitch incrustados en otras webs.
- Los scripts de la propia web de Twitch podrían falsear los contadores o apagar el bloqueo en esa pestaña. No tienen acceso a tu cuenta ni a la extensión.
- El bloqueo en webs no tiene los filtros avanzados de uBlock Origin (scriptlets, filtros por texto ni ventanas emergentes). En YouTube y webs con anti-bloqueo puede no quitarlo todo. En Mis filtros esas reglas se marcan como "sin entender".
- Mis filtros admite hasta 5.000 reglas de bloqueo (es lo que el navegador garantiza a cada extensión).
- El selector de elementos solo funciona en la página principal, no dentro de marcos (iframes), y no en Twitch.
- Las normas de Twitch no permiten bloquear anuncios ni automatizar acciones. Se usa bajo la responsabilidad de cada uno.

## Licencia

GPL-3.0 (ver `LICENSE`). Las listas de filtros son de sus autores; licencias y créditos en `rules/LISTS.md`:

- EasyList, EasyList Spanish y EasyPrivacy: The EasyList authors (https://easylist.to/), GPLv3 / CC BY-SA 3.0.
- Easylist Cookie List y Fanboy's Annoyance List: The EasyList authors / Fanboy, CC BY 3.0.
- Lista de Peter Lowe (https://pgl.yoyo.org/adservers/), que su autor permite combinar y volver a publicar.
- Malicious URL Blocklist (https://gitlab.com/malware-filter/urlhaus-filter), con datos de URLhaus (abuse.ch), CC0 / MIT.
- EasyList Germany, Italy, Portuguese, Dutch y Polish: The EasyList authors, GPLv3 / CC BY-SA 3.0. Liste FR: sus autores (https://forums.lanik.us/), CC BY-SA 3.0.
