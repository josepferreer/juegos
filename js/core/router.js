// Navegación entre pantallas de juego. Cada pantalla es una función que rellena un contenedor
// y puede devolver una función de limpieza (timers, listeners…).
import { h } from '../ui/dom.js';

let current = null;

export function go(build, ...args) {
  const app = document.getElementById('app');
  const prev = current;
  if (prev) {
    try { prev.cleanup?.(); } catch (e) { console.error(e); }
    prev.el.classList.add('out');
    setTimeout(() => prev.el.remove(), 220);
  }
  const el = h('div', { class: 'screen' });
  app.append(el);
  current = { el, cleanup: null };
  const me = current;
  try {
    const cleanup = build(el, ...args);
    me.cleanup = typeof cleanup === 'function' ? cleanup : null;
  } catch (e) {
    console.error(e);
    el.append(h('div', { class: 'card' }, 'Algo ha fallado al abrir esta pantalla.'));
  }
  return el;
}

export function isCurrent(el) { return current?.el === el; }
