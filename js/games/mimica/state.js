// Estado de la mímica en el móvil: configuración, equipos, partida en curso y palabras ya salidas.
import { load, save, remove, settings } from '../../core/store.js';
import { defaultConfig, defaultTeams, drawCards } from './engine.js';
import { CATEGORIES } from './words.js';

const validCats = ids => ids.filter(id => id === 'mis' || CATEGORIES.some(c => c.id === id));
const cfg = Object.assign(defaultConfig(), load('mimica:config', {}));
cfg.cats = validCats(cfg.cats);
if (!cfg.cats.length) cfg.cats = defaultConfig().cats;

export const state = {
  config: cfg,
  teams: load('mimica:teams', null) || defaultTeams(),
  game: load('mimica:game', null),
  myWords: load('myWords', []),
  globalUsed: new Set(load('usedWords', [])),
};

export function saveSetup() { save('mimica:config', state.config); save('mimica:teams', state.teams); }
export function saveGame() {
  if (state.game) { save('mimica:game', state.game); save('last', 'mimica'); }
  else remove('mimica:game');
}
export function clearGame() { state.game = null; saveGame(); }
export function saveMyWords() { save('myWords', state.myWords); }
export function saveUsed() { save('usedWords', [...state.globalUsed]); }

/** Saca n cartas para la partida en curso y apunta las palabras como usadas. */
export function draw(n) {
  const { cards, released } = drawCards(state.game, n, {
    myWords: state.myWords, globalUsed: state.globalUsed, noRepeat: settings.noRepeat,
  });
  released.forEach(w => state.globalUsed.delete(w));
  cards.forEach(c => state.globalUsed.add(c.w));
  saveUsed();
  saveGame();
  return cards;
}

export function resetUsedWords() { state.globalUsed.clear(); saveUsed(); }
