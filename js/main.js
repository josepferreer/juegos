// Arranque de la app.
import { go } from './core/router.js';
import { unlockAudio } from './core/sound.js';
import { home } from './screens/home.js';
import { joinScreen } from './sala/screens.js';
import { startFitting } from './ui/fit.js';

// Enlace de invitación: …/#sala-KQ7M abre directamente «Unirse» con el código puesto.
const invite = location.hash.match(/^#sala-([A-Za-z0-9]{4})$/);
if (invite) {
  history.replaceState(null, '', location.pathname + location.search);
  go(joinScreen, { code: invite[1].toUpperCase(), home });
} else {
  go(home);
}

// Titulares con palabras largas: se encogen antes que partir una palabra.
startFitting();

// Los navegadores móviles solo dejan sonar el audio tras un primer toque.
window.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });

// El contorno de foco solo se enseña a quien navega con teclado; con el dedo no aparece nunca,
// ni cuando la app enfoca un botón por su cuenta (p. ej. el «Vale» de una alerta).
const root = document.documentElement;
window.addEventListener('keydown', e => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) root.classList.add('kbd'); }, true);
window.addEventListener('pointerdown', () => root.classList.remove('kbd'), true);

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
