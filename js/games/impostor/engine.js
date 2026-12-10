// Reglas del Impostor, sin DOM: la partida es un objeto plano que se guarda tal cual.
// Cada palabra pasa por cuatro fases: reveal (cada uno mira su papel) → clues (pistas en voz alta)
// → vote (se marca al más votado) → result (se desvela y se reparten puntos).
import { TEMAS } from './words.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const MIN_FOR_TWO = 7; // dos impostores solo a partir de 7 jugadores
export const WORDS_OPTIONS = [3, 5, 8, 10];

export const POINTS = { escape: 2, guess: 1, catch: 1 };

export const defaultConfig = () => ({ hint: 'rel', words: 5, impostors: 1, laps: 2, temas: TEMAS.map(t => t.id) });

// El contador evita ids repetidos al crear varios jugadores en el mismo milisegundo.
let seq = 0;
export const newPlayer = () => ({ id: 'p' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6), name: '' });
/** Repara listas guardadas con versiones anteriores, en las que dos jugadores podían compartir id. */
export function uniqueIds(players) {
  const seen = new Set();
  return players.map(p => {
    if (!p?.id || seen.has(p.id)) p = { ...p, id: newPlayer().id };
    seen.add(p.id);
    return p;
  });
}
export const defaultPlayers = () => Array.from({ length: 4 }, newPlayer);
export const playerName = (p, i) => p.name?.trim() || `Jugador ${i + 1}`;

const pickOne = (a, rnd) => a[Math.floor(rnd() * a.length)];
function shuffle(a, rnd) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/** Impostores que de verdad habrá con estos jugadores. */
export const impostorCount = (config, n) => (config.impostors === 2 && n >= MIN_FOR_TWO ? 2 : 1);

export function newGame(config, players) {
  return {
    config: { ...config },
    players: players.map((p, i) => ({ id: p.id, name: playerName(p, i), points: 0 })),
    wordNo: 0, status: 'playing', round: null, log: [],
  };
}

/** Empieza una palabra nueva con la entrada del banco dada ({ w, tema, hints }). */
export function startRound(g, entry, rnd = Math.random) {
  const ids = shuffle(g.players.map(p => p.id), rnd);
  const impostors = ids.slice(0, impostorCount(g.config, g.players.length));
  const hint = g.config.hint === 'tema' ? entry.tema : g.config.hint === 'rel' ? pickOne(entry.hints, rnd) : null;
  // Empieza siempre alguien que sabe la palabra, y luego se sigue el orden de la mesa.
  const starter = pickOne(g.players.filter(p => !impostors.includes(p.id)), rnd).id;
  const si = g.players.findIndex(p => p.id === starter);
  const order = [...g.players.slice(si), ...g.players.slice(0, si)].map(p => p.id);
  g.wordNo++;
  g.round = { word: entry.w, tema: entry.tema, hint, impostors, order, phase: 'reveal', seen: 0, lap: 1, accused: null, caught: false, guessed: null, scored: false };
}

export const isImpostor = (g, id) => g.round.impostors.includes(id);
export const getPlayer = (g, id) => g.players.find(p => p.id === id);

/** El jugador que ha visto su papel pasa el móvil. Devuelve true cuando ya lo han visto todos. */
export function markSeen(g) {
  g.round.seen++;
  if (g.round.seen >= g.players.length) { g.round.phase = 'clues'; return true; }
  return false;
}

export function nextLap(g) {
  if (g.round.lap < g.config.laps) { g.round.lap++; return false; }
  g.round.phase = 'vote';
  return true;
}

function award(g, ids, n) { ids.forEach(id => { getPlayer(g, id).points += n; }); }

/** Desvela. `accused` es el id del más votado, o null si hubo empate (el impostor se libra). */
export function reveal(g, accused) {
  const r = g.round;
  r.accused = accused;
  r.caught = !!accused && r.impostors.includes(accused);
  r.phase = 'result';
  if (!r.caught) { award(g, r.impostors, POINTS.escape); r.scored = true; }
}

/** Solo si le han pillado: ¿ha acertado la palabra? */
export function answerGuess(g, guessed) {
  const r = g.round;
  r.guessed = guessed;
  if (guessed) award(g, r.impostors, POINTS.guess);
  else award(g, g.players.filter(p => !r.impostors.includes(p.id)).map(p => p.id), POINTS.catch);
  r.scored = true;
}

/** Cierra la palabra y la apunta. Devuelve 'done' si era la última. */
export function finishRound(g) {
  const r = g.round;
  // El historial guarda también la pista y el tema; las partidas anteriores no los tienen (undefined).
  g.log.push({ word: r.word, tema: r.tema, hint: r.hint, impostors: r.impostors, accused: r.accused, caught: r.caught, guessed: r.guessed });
  g.round = null;
  if (g.wordNo >= g.config.words) { g.status = 'done'; return 'done'; }
  return 'next';
}

export const ranking = g => [...g.players].sort((a, b) => b.points - a.points);
export function winners(g) {
  const top = Math.max(...g.players.map(p => p.points));
  return g.players.filter(p => p.points === top);
}
