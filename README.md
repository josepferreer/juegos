# Jaleo

Web de juegos de grupo para jugar con amigos. Es una PWA estática, sin servidor ni base de datos, pensada para GitHub Pages.

Primer juego: **Mímica** (modo de un solo móvil). Las normas completas están en la ficha del juego.

## Probar en local

```bash
python3 -m http.server 5173
```

Después, abre http://localhost:5173 en el navegador.

## Modo sala

Cada jugador usa su móvil. Un móvil crea la sala (anfitrión) y guarda la partida; los demás entran con el código, el QR o el enlace `…/#sala-CODIGO`. La conexión es directa entre móviles con [PeerJS](https://peerjs.com/), cuyo servidor público solo sirve para presentarlos.

Para probarlo sin internet, abre varias pestañas con `?net=local` en la URL: cada pestaña hace de un móvil y se comunican por `BroadcastChannel`. Desde la consola, `window.__net` permite simular retrasos (`delay`, `jitter`), pérdidas (`drop`) y cortes (`offline: true`).

## Publicar en GitHub Pages

1. Sube el repositorio a GitHub.
2. Ve a Settings → Pages → «Deploy from a branch», elige `main` y la carpeta `/ (root)`.
3. En cada despliegue, sube `VERSION` en `sw.js` para que los móviles instalados cojan los cambios.

## Estructura

- `js/core`: navegación, sonidos, vibración y almacenamiento local.
- `js/ui`: piezas visuales comunes (hojas, alertas, avisos, iconos, confeti).
- `js/screens`: portada y ajustes.
- `js/games/mimica`: lógica (`engine.js`), banco de palabras (`words.js`) y pantallas.
- `js/net`: conexión entre móviles (PeerJS o red simulada).
- `js/sala`: modo sala: anfitrión, cliente y pantallas por papel.
- `scripts/make-icons.py`: genera los iconos PNG de la app.
- `scripts/check-words.py`: comprueba que cada categoría tenga al menos 100 palabras por nivel y que no haya repetidas.
