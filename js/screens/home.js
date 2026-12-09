// Portada: una tarjeta de color por juego, con su ilustración.
import { h, icon, put } from '../ui/dom.js';
import { go } from '../core/router.js';
import { openSettings } from './settings.js';
import { state } from '../games/mimica/state.js';
import { openNewGame } from '../games/mimica/setup.js';
import { resumeGame } from '../games/mimica/flow.js';
import { ART, LOGO } from '../ui/art.js';
import { savedSession } from '../sala/client.js';
import { joinScreen, resumeRoom } from '../sala/screens.js';
import { toast } from '../ui/overlay.js';

function gameCard({ id, name, bg, ink, size, onClick, cls = '' }) {
  const card = h('div', {
    class: `game-card ${cls}`, style: { background: bg, color: ink },
    role: onClick ? 'button' : null, tabindex: onClick ? '0' : null, 'aria-label': onClick ? `Jugar a ${name}` : `${name}, próximamente`,
    onClick, onKeydown: onClick ? e => { if (e.key === 'Enter') onClick(); } : null,
  });
  const art = h('div', { class: `art art-${id}` });
  art.innerHTML = ART[id];
  card.append(art, h('span', { class: 'd name', style: { fontSize: size } }, name));
  return card;
}

export function home(el) {
  const g = state.game;
  const room = savedSession();
  const canResume = room || (g && g.status !== 'done');
  el.classList.add('stagger');
  if (canResume) el.classList.add('has-fab');

  const logo = h('span', { class: 'logo-mark', 'aria-label': 'Jaleo', role: 'img' });
  logo.innerHTML = LOGO;

  put(el,
    h('div', { class: 'topbar' }, logo,
      h('button', { class: 'icon-btn', 'aria-label': 'Ajustes', onClick: () => openSettings() }, icon('sliders'))),
    h('h1', { class: 'd', style: 'font-size:clamp(46px,14vw,58px);margin:10px 0 4px;text-align:center' }, '¿A qué', h('br'), 'jugamos?'),
    h('button', { class: 'join-pill', onClick: () => go(joinScreen, { home }) }, 'Unirse a una sala'),
    gameCard({ id: 'mimica', name: 'Mímica', bg: '#C8A8F0', ink: '#1a1033', size: 'clamp(56px,17vw,72px)', cls: 'hero', onClick: () => openNewGame() }),
    h('div', { class: 'soon-label' }, 'Próximamente'),
    h('div', { class: 'soon-grid' },
      gameCard({ id: 'dibujar', name: 'Dibujar', bg: '#FF6B5B', ink: '#2a0b07', size: '26px' }),
      gameCard({ id: 'impostor', name: 'Impostor', bg: '#FFD15C', ink: '#2a2108', size: '26px' })),
    gameCard({ id: 'beber', name: 'Juegos de beber', bg: '#4FD1C5', ink: '#06231f', size: '30px', cls: 'wide' }),
    canResume ? h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: () => {
      if (room) resumeRoom(room, home).catch(() => toast('No se ha podido volver a la sala'));
      else resumeGame();
    } }, room ? 'Volver a la sala' : 'Continuar partida')) : null,
  );
}

export const goHome = () => go(home);
