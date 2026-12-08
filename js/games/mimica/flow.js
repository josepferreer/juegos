// Navegación de la partida: decide qué pantalla toca según el estado.
import { go } from '../../core/router.js';
import { keepAwake } from '../../core/sound.js';
import { state, saveGame, clearGame } from './state.js';
import { currentSlot, recordTurn, advance } from './engine.js';
import { turnIntro } from './turn.js';
import { scoreboard, winnerScreen } from './results.js';
import { home } from '../../screens/home.js';

export function startTurn() { go(turnIntro); }

export function resumeGame() {
  const g = state.game;
  if (!g) return go(home);
  if (g.status === 'done') return go(winnerScreen);
  if (g.status === 'tie') return go(scoreboard);
  return go(turnIntro);
}

export function finishTurn(cards) {
  const g = state.game;
  const slot = currentSlot(g);
  g.turnSpent = 0;
  recordTurn(g, slot, cards);
  const outcome = advance(g);
  saveGame();
  keepAwake(false);
  go(scoreboard, { outcome });
}

export function exitToHome() { keepAwake(false); go(home); }
export function endGame() { clearGame(); keepAwake(false); go(home); }

export const roundLabel = g => g.extraNo > 0
  ? `Ronda extra${g.extraNo > 1 ? ' ' + g.extraNo : ''}`
  : `Ronda ${Math.min(g.roundNo, g.config.rounds)} de ${g.config.rounds}`;
