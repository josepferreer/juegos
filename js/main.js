// Arranque de la app.
import { go } from './core/router.js';
import { unlockAudio } from './core/sound.js';
import { home } from './screens/home.js';

go(home);

// Los navegadores móviles solo dejan sonar el audio tras un primer toque.
window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });

// Evita el zoom con doble toque en iOS durante el juego.
let lastTouch = 0;
document.addEventListener('touchend', e => {
  const now = Date.now();
  if (now - lastTouch < 300 && !e.target.closest('input')) e.preventDefault();
  lastTouch = now;
}, { passive: false });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
