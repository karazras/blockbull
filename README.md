# BlockBull

Extensión para Brave y Chrome que:

- **Quita los anuncios de Twitch.** Igual que la app Twitch Soberano: desde el principio reproduce la versión "embed" del directo (casi no lleva anuncios) si tiene las mismas calidades; si no, usa la normal. Cuando empieza un anuncio, cambia a otra versión del mismo directo sin anuncios y con el mismo formato de vídeo, así que el 1080p y el 1440p siguen funcionando. Si no hay ninguna, se salta los trozos del anuncio y el vídeo espera cargando hasta que acaba.
- **Quita también los anuncios "aparte".** Twitch ahora a veces deja el directo limpio y pone el anuncio por encima, descargándolo de sus servidores de anuncios. BlockBull borra la señal que lo activa y corta esas descargas (solo `edge.ads.twitch.tv` y `vaes.amazon-adsystem.com`).
- **Reclama tus drops solo.** Mientras tengas un canal de Twitch abierto, cada X minutos abre tu inventario de drops en una pestaña silenciada de fondo, pulsa "Reclamar" y la cierra.

Todo funciona en tu navegador: sin servidores propios, sin recoger datos y sin tocar tu contraseña ni tu sesión.
No tiene relación con Twitch.

## Instalar en modo desarrollador

1. Abre `brave://extensions` (o `chrome://extensions`).
2. Activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige esta carpeta.
4. Recarga las pestañas de Twitch.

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

Para volver a generar el icono y las imágenes de la tienda desde `assets/`:

```powershell
.\scripts\render-store.ps1
```

| Archivo | Qué hace |
|---|---|
| `src/hls-utils.js` | Lee y limpia las listas de vídeo (HLS) y elige calidades del mismo formato |
| `src/worker-core.js` | Filtro dentro del reproductor de Twitch: cambia a la versión sin anuncios |
| `src/main-world.js` | Mete el filtro en el reproductor de Twitch al cargar la página |
| `src/bridge.js` | Pasa los ajustes a la página y los contadores a la extensión |
| `src/drops.js` | Pulsa "Reclamar" en el inventario de drops |
| `src/background.js` | Temporizador de drops, pestaña de fondo y contadores |
| `popup/`, `_locales/` | Panel de la extensión, en inglés y español |
| `assets/` | Logo (SVG) y plantillas de las imágenes de la tienda |

## Límites

- Twitch cambia su sistema de anuncios a menudo. Durante un anuncio puede salir un rato la pantalla de carga en vez del anuncio.
- Reclamar drops funciona con Twitch en inglés, español, francés, alemán, portugués, italiano, polaco y ruso (textos del botón en `src/drops.js`).
- Solo funciona en www.twitch.tv, no en reproductores de Twitch incrustados en otras webs.
- Los scripts de la propia web de Twitch podrían falsear los contadores o apagar el bloqueo en esa pestaña. No tienen acceso a tu cuenta ni a la extensión.
- Las normas de Twitch no permiten bloquear anuncios ni automatizar acciones. Se usa bajo la responsabilidad de cada uno.
