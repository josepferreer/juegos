// Estado del Impostor en el móvil: configuración, jugadores, partida en curso y palabras ya salidas.
// Todo con prefijo «impostor:», separado de la mímica: cada juego lleva su banco y su historial.
import { load, save, remove, settings } from '../../core/store.js';
import { defaultConfig, defaultPlayers, startRound, uniqueIds } from './engine.js';
import { TEMAS, buildBank } from './words.js';

const cfg = Object.assign(defaultConfig(), load('impostor:config', {}));
cfg.temas = cfg.temas.filter(id => TEMAS.some(t => t.id === id));
if (!cfg.temas.length) cfg.temas = defaultConfig().temas;

export const state = {
  config: cfg,
  players: uniqueIds(load('impostor:players', null) || defaultPlayers()),
  game: load('impostor:game', null),
  used: new Set(load('impostor:used', [])),
};

export function saveSetup() { save('impostor:config', state.config); save('impostor:players', state.players); }
export function saveGame() {
  if (state.game) { save('impostor:game', state.game); save('last', 'impostor'); }
  else remove('impostor:game');
}
export function clearGame() { state.game = null; saveGame(); }

export const poolSize = temas => buildBank(temas).size;

/** Saca una palabra de estos temas, sin repetir entre partidas si así está en Ajustes, y la apunta como usada. */
export function pickEntry(temas) {
  const bank = [...buildBank(temas).values()];
  const norm = w => w.toLowerCase();
  let pool = settings.noRepeat ? bank.filter(e => !state.used.has(norm(e.w))) : bank;
  // Agotadas las de estos temas: vuelven a valer todas.
  if (!pool.length) { bank.forEach(e => state.used.delete(norm(e.w))); pool = bank; }
  const entry = pool[Math.floor(Math.random() * pool.length)];
  state.used.add(norm(entry.w));
  save('impostor:used', [...state.used]);
  return entry;
}

/** Empieza la siguiente palabra de la partida de este móvil. */
export function nextWord() {
  startRound(state.game, pickEntry(state.game.config.temas));
  saveGame();
}

export function resetUsedWords() { state.used.clear(); save('impostor:used', []); }
