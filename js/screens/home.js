// Portada: un juego por tarjeta.
import { h, icon, dot, put } from '../ui/dom.js';
import { go } from '../core/router.js';
import { openSettings } from './settings.js';
import { state } from '../games/mimica/state.js';
import { openNewGame } from '../games/mimica/setup.js';
import { resumeGame } from '../games/mimica/flow.js';

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
function greeting() {
  const d = new Date(), hr = d.getHours();
  const part = hr >= 6 && hr < 14 ? 'mañana' : hr >= 14 && hr < 21 ? 'tarde' : 'noche';
  const day = hr < 6 ? DAYS[(d.getDay() + 6) % 7] : DAYS[d.getDay()];
  return `${day} ${part}`;
}

export function home(el) {
  const g = state.game;
  const canResume = g && g.status !== 'done';
  if (canResume) el.classList.add('has-fab');
  el.classList.add('stagger');

  put(el, 
    h('div', { class: 'topbar' },
      h('div', { class: 'logo' }, h('span', { class: 'mark' }, icon('cards')), 'Juegos'),
      h('button', { class: 'icon-btn', 'aria-label': 'Ajustes', onClick: () => openSettings() }, icon('sliders'))),
    h('div', { style: 'padding:6px 2px 0' },
      h('div', { class: 'muted', style: 'font-size:13px;font-weight:500' }, greeting()),
      h('h1', { class: 'd', style: 'font-size:clamp(46px,14vw,60px);margin:10px 0 0' }, '¿A qué', h('br'), 'jugamos?')),
    h('div', { class: 'card tap game-hero', role: 'button', tabindex: '0', 'aria-label': 'Jugar a Mímica', onClick: () => openNewGame(),
      onKeydown: e => { if (e.key === 'Enter') openNewGame(); } },
      h('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:12px' },
        h('span', { style: 'display:flex;align-items:center;gap:7px;color:#9a9a9a;font-size:12px;font-weight:500;margin-top:6px' }, dot('#C8A8F0'), 'Por equipos'),
        h('span', { class: 'play' }, icon('play'))),
      h('div', { class: 'd', style: 'font-size:clamp(58px,17vw,74px);margin-top:4px' }, 'Mímica'),
      h('p', { style: 'color:#a8a8a8;font-size:14px;line-height:1.45;margin:8px 0 0;max-width:260px' }, 'Representa palabras sin hablar. Solo tu equipo puede adivinarlas.'),
      h('div', { style: 'display:flex;gap:7px;flex-wrap:wrap;margin-top:16px' },
        h('span', { class: 'chip' }, icon('users'), '2 a 6 equipos'),
        h('span', { class: 'chip' }, icon('clock'), `${state.config.time} s`),
        h('span', { class: 'chip' }, icon('cards'), state.config.cards ? `${state.config.cards} cartas` : 'Sin límite'))),
    h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;margin-top:6px;padding:0 2px' },
      h('span', { class: 'label' }, 'Próximamente'), h('span', { style: 'font-size:12px;color:var(--faint)' }, '3 juegos')),
    h('div', { class: 'soon-grid' },
      soon('brush', '#FF6B5B', '#2a1512', 'Dibujar', 'Dibuja la palabra, tu equipo adivina'),
      soon('spy', '#FFD15C', '#2a2410', 'Impostor', 'Uno no sabe la palabra. ¿Quién es?')),
    h('div', { class: 'soon', style: 'flex-direction:row;align-items:center;gap:14px' },
      h('span', { class: 'ico', style: 'background:#0f2523;color:#4FD1C5;width:48px;height:48px' }, icon('beer')),
      h('div', { style: 'flex:1;min-width:0' },
        h('div', { class: 'd', style: 'font-size:25px;color:#e6e6e6' }, 'Juegos de beber'),
        h('div', { class: 'sub' }, 'Para la previa, con moderación')),
      h('span', { style: 'font-size:12px;font-weight:600;background:#2a1414;color:#FF8A7D;padding:5px 10px;border-radius:99px;align-self:flex-start' }, '+18')),
  );

  if (canResume) {
    const label = g.extraNo > 0 ? 'Mímica · ronda extra' : `Mímica · ronda ${Math.min(g.roundNo, g.config.rounds)} de ${g.config.rounds}`;
    put(el, h('div', { class: 'fab-wrap' },
      h('button', { class: 'fab', onClick: () => resumeGame() },
        h('span', { class: 'ball' }, icon('play')),
        h('span', { style: 'line-height:1.25' }, 'Continuar partida', h('span', { class: 'sub' }, label)))));
  }
}

function soon(ic, color, bg, title, sub) {
  return h('div', { class: 'soon' },
    h('span', { class: 'ico', style: `background:${bg};color:${color}` }, icon(ic)),
    h('div', null, h('div', { class: 'd', style: 'font-size:25px;color:#e6e6e6' }, title), h('div', { class: 'sub' }, sub)));
}

export const goHome = () => go(home);
