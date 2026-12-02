# Twitch Soberano para Brave

Extensión para Brave (y Chrome) que:

- **Quita los anuncios de Twitch** con el mismo método que la app Android *Twitch Soberano*. Cuando la lista de trozos del vídeo trae un anuncio, pide a Twitch otra versión del directo sin anuncios. Si no la hay, quita los trozos del anuncio.
- **Reclama tus drops automáticamente** mientras ves un directo. Cada X minutos abre tu inventario de drops en una pestaña silenciada de fondo, pulsa "Reclamar" y la cierra.

Todo funciona en tu navegador: sin servidores intermedios y sin pedir tu usuario ni tu contraseña.

## Instalar

1. Abre `brave://extensions` en Brave.
2. Activa **Modo de desarrollador** (arriba a la derecha).
3. Pulsa **Cargar descomprimida** y elige esta carpeta (`twitch-soberano-brave`).
4. Recarga las pestañas de Twitch que tuvieras abiertas.

Si tienes los escudos de Brave activos en Twitch, déjalos como estén: la extensión no los necesita.

## Uso

Pulsa el icono morado "S" de la barra:

- **Quitar anuncios**: actívalo o desactívalo al momento.
- **Reclamar drops solo**: y cada cuántos minutos revisa (5–60).
- **Reclamar drops ahora**: revisa en ese momento.
- Contadores de anuncios evitados y de drops reclamados.

## Límites

- Twitch cambia su sistema de anuncios a menudo. Durante un anuncio puede bajar la calidad un momento o salir la pantalla de carga en vez del anuncio.
- Los drops se reclaman pulsando el botón real de la página. Si Twitch cambia el texto del botón, hay que añadirlo en `src/drops.js` (`LABELS`).
- Si en todo el tramo visible solo hay anuncio y no se encuentra versión sin anuncios, se deja el original para no congelar el vídeo.
- Los scripts de la propia web de Twitch podrían falsear los contadores o apagar el bloqueo en esa pestaña. No tienen acceso a tu cuenta ni a la extensión.
- Las normas de Twitch no permiten bloquear anuncios ni automatizar acciones. Lo usas bajo tu responsabilidad.

## Desarrollo

Pruebas automáticas (Node 18 o superior):

```powershell
node --test "tests/*.test.js"
```

| Archivo | Qué hace |
|---|---|
| `src/hls-utils.js` | Lee y limpia las listas de vídeo (HLS) |
| `src/worker-core.js` | Filtro dentro del reproductor de Twitch: cambia a la versión sin anuncios |
| `src/main-world.js` | Mete el filtro en el reproductor de Twitch al cargar la página |
| `src/bridge.js` | Pasa los ajustes a la página y los contadores a la extensión |
| `src/drops.js` | Pulsa "Reclamar" en el inventario de drops |
| `src/background.js` | Temporizador de drops, pestaña de fondo y contadores |
| `popup/` | Panel de la extensión |
