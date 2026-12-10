// Estado de Ladrillo en el móvil: configuración, jugadores y partida en curso (prefijo «ladrillo:»).
import { load, save, remove } from '../../core/store.js';
import { defaultConfig, defaultPlayers, LAPS_OPTIONS } from './engine.js';

const cfg = Object.assign(defaultConfig(), load('ladrillo:config', {}));
if (!LAPS_OPTIONS.includes(cfg.laps)) cfg.laps = defaultConfig().laps;

export const state = {
  config: cfg,
  players: load('ladrillo:players', null) || defaultPlayers(),
  game: load('ladrillo:game', null),
};

export function saveSetup() { save('ladrillo:config', state.config); save('ladrillo:players', state.players); }
export function saveGame() {
  if (state.game) { save('ladrillo:game', state.game); save('last', 'ladrillo'); }
  else remove('ladrillo:game');
}
export function clearGame() { state.game = null; saveGame(); }
