// Hoja de nueva partida de Ladrillo (versión rápida, un móvil).
import { h, icon } from '../../ui/dom.js';
import { openSheet, openAlert, toast } from '../../ui/overlay.js';
import { seg, field } from '../../ui/form.js';
import { state, saveSetup, saveGame } from './state.js';
import { newGame, newPlayer, MIN_PLAYERS, MAX_PLAYERS, LAPS_OPTIONS } from './engine.js';
import { startGame } from './screens.js';

export function openNewGame() {
  const c = state.config;
  const playersBox = h('div');

  function renderPlayers() {
    const rows = state.players.map((p, i) => {
      const inp = h('input', { class: 'input', style: 'border:0;background:transparent;padding:12px 0', value: p.name, placeholder: `Jugador ${i + 1}`, maxlength: '16', autocomplete: 'off', 'aria-label': `Jugador ${i + 1}` });
      inp.addEventListener('input', () => { p.name = inp.value; saveSetup(); });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') playersBox.querySelectorAll('input')[i + 1]?.focus(); });
      const del = state.players.length > MIN_PLAYERS
        ? h('button', { class: 'icon-btn ghost', style: 'width:44px;height:44px;color:#b5b5b5', 'aria-label': 'Quitar jugador', onClick: () => { state.players.splice(i, 1); saveSetup(); renderPlayers(); } }, icon('trash'))
        : null;
      return h('div', { class: 'rw', style: 'padding:0' }, inp, del);
    });
    if (state.players.length < MAX_PLAYERS) {
      rows.push(h('div', { class: 'rw tap', role: 'button', tabindex: '0', onClick: () => {
        state.players.push(newPlayer()); saveSetup(); renderPlayers();
        playersBox.querySelectorAll('input')[state.players.length - 1]?.focus();
      } }, h('span', { class: 'link' }, icon('plus'), 'Añadir jugador')));
    }
    playersBox.replaceChildren(field(`Jugadores · ${state.players.length}`, h('div', { class: 'grp' }, rows)));
  }
  renderPlayers();

  const body = h('div', { class: 'form' },
    playersBox,
    field('Vueltas al tablero', seg(LAPS_OPTIONS.map(n => [n, String(n)]), c.laps, v => { c.laps = v; saveSetup(); }, true)),
  );
  const api = openSheet({ title: 'Nueva partida', body, primary: { label: 'Empezar', onClick: () => start() } });

  async function start() {
    state.players.forEach(p => { p.name = p.name.trim(); });
    const names = state.players.map(p => p.name.toLowerCase()).filter(Boolean);
    if (new Set(names).size !== names.length) { toast('Hay dos jugadores con el mismo nombre'); return; }
    if (state.game && state.game.status !== 'done') {
      const ok = await openAlert({
        title: '¿Empezar una partida nueva?',
        body: 'Se perderá la partida de Ladrillo en curso. No se puede deshacer.',
        buttons: [{ label: 'Empezar de nuevo', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }],
      });
      if (!ok) return;
    }
    saveSetup();
    state.game = newGame(c, state.players);
    saveGame();
    api.close();
    startGame();
  }
}
