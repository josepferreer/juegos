// Lógica pura de la mímica: equipos, rondas, turnos, puntos, mazo y desempates.
// No toca el DOM, así que se puede probar por separado.
import { CATEGORIES } from './words.js';

export const TEAM_COLORS = ['#FF6B5B', '#4FD1C5', '#FFD15C', '#C8A8F0', '#6EA8FF', '#FF8FC8'];
export const COLOR_NAMES = ['Coral', 'Turquesa', 'Mostaza', 'Lila', 'Azul', 'Rosa'];
export const TOKENS_PER_TEAM = 3;
export const PREP_SECONDS = 15;
export const MIN_TEAMS = 2, MAX_TEAMS = 6, MIN_PLAYERS = 2, MAX_PLAYERS = 8;
export const MIN_ROUNDS = 2, MAX_ROUNDS = 6;

let seq = 0;
export const uid = p => p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
const clone = o => JSON.parse(JSON.stringify(o));

// ---------- Equipos ----------
export function newTeam(existing = []) {
  const usedColors = new Set(existing.map(t => t.color));
  const ci = Math.max(0, TEAM_COLORS.findIndex(c => !usedColors.has(c)));
  return {
    id: uid('t'), name: 'Equipo ' + COLOR_NAMES[ci], color: TEAM_COLORS[ci],
    players: [{ id: uid('p'), name: '' }, { id: uid('p'), name: '' }],
  };
}
export function defaultTeams() { const a = newTeam(); return [a, newTeam([a])]; }
export const playerDisplay = (team, i) => team.players[i]?.name?.trim() || `Jugador ${i + 1}`;

// ---------- Configuración ----------
export function defaultConfig() {
  return { time: 60, cards: 4, level: 'mix', passLimit: 0, rounds: 3, cats: CATEGORIES.map(c => c.id).concat('mis') };
}
export const catName = id => id === 'mis' ? 'Mis palabras' : (CATEGORIES.find(c => c.id === id)?.name || id);

// ---------- Partida ----------
export function newGame(config, teams) {
  const g = {
    v: 1, id: uid('g'), createdAt: Date.now(), config: clone(config),
    teams: clone(teams).map(t => ({ ...t, tokens: TOKENS_PER_TEAM })),
    roundNo: 1, extraNo: 0, tied: null, queue: [], qi: 0, turns: [], used: [],
    status: 'playing', acceptedTie: false,
  };
  buildQueue(g);
  return g;
}

export const getTeam = (g, id) => g.teams.find(t => t.id === id);
export const activeTeams = g => g.tied ? g.teams.filter(t => g.tied.includes(t.id)) : g.teams;

/** Orden de turnos de la ronda: alterna equipos; en equipos pequeños repite un jugador distinto cada ronda. */
export function buildQueue(g) {
  const teams = activeTeams(g);
  const max = Math.max(...teams.map(t => t.players.length));
  const r = g.roundNo - 1;
  g.queue = [];
  for (let k = 0; k < max; k++) {
    for (const t of teams) {
      const s = t.players.length;
      g.queue.push({ teamId: t.id, playerId: t.players[(r * max + k) % s].id });
    }
  }
  g.qi = 0;
}

export function playerLabel(g, teamId, playerId) {
  const t = getTeam(g, teamId);
  if (!t) return 'Jugador';
  const i = t.players.findIndex(p => p.id === playerId);
  return i < 0 ? 'Jugador' : playerDisplay(t, i);
}
export const currentSlot = g => g.queue[g.qi] || null;
export const nextSlot = g => g.queue[g.qi + 1] || null;
export const turnInRound = g => ({ n: g.qi + 1, of: g.queue.length });

// ---------- Puntos ----------
export const cardPoints = c => (c.ok === true ? (c.h ? 2 : 1) : 0);
export const turnPoints = t => t.cards.reduce((a, c) => a + cardPoints(c), 0);

export function totals(g) {
  const m = {};
  g.teams.forEach(t => { m[t.id] = 0; });
  g.turns.forEach(t => { m[t.teamId] = (m[t.teamId] || 0) + turnPoints(t); });
  return m;
}

export function ranking(g) {
  const tot = totals(g);
  return g.teams.map(t => ({ team: t, points: tot[t.id] })).sort((a, b) => b.points - a.points);
}

function topOf(scores, ids) {
  const max = Math.max(...ids.map(i => scores[i] ?? 0));
  return ids.filter(i => (scores[i] ?? 0) === max);
}

/** Quién va ganando: primero las rondas normales y, si hay empate, cada ronda extra en orden. */
export function standings(g) {
  const base = {};
  g.teams.forEach(t => { base[t.id] = 0; });
  g.turns.filter(t => !t.extra).forEach(t => { base[t.teamId] += turnPoints(t); });
  let contenders = topOf(base, g.teams.map(t => t.id));
  const extraRounds = [...new Set(g.turns.filter(t => t.extra).map(t => t.roundNo))].sort((a, b) => a - b);
  const steps = [];
  for (const rn of extraRounds) {
    if (contenders.length <= 1) break;
    const sc = {};
    contenders.forEach(id => { sc[id] = 0; });
    g.turns.filter(t => t.extra && t.roundNo === rn && t.teamId in sc).forEach(t => { sc[t.teamId] += turnPoints(t); });
    steps.push({ roundNo: rn, scores: sc });
    contenders = topOf(sc, contenders);
  }
  return { winners: contenders, base, steps, totals: totals(g) };
}

// ---------- Flujo de turnos ----------
export function recordTurn(g, slot, cards) {
  const t = {
    id: uid('u'), roundNo: g.roundNo, extra: g.extraNo > 0, teamId: slot.teamId, playerId: slot.playerId,
    cards, at: Date.now(), edits: 0, delta: 0,
  };
  g.turns.push(t);
  g.qi++;
  return t;
}

/** Tras guardar un turno: 'next' | 'next-round' | 'tie' | 'done'. */
export function advance(g) {
  if (g.qi < g.queue.length) return 'next';
  const inExtra = g.extraNo > 0;
  if (!inExtra && g.roundNo < g.config.rounds) {
    g.roundNo++;
    buildQueue(g);
    return 'next-round';
  }
  return settle(g);
}

/** Decide ganador o empate con el estado actual. */
export function settle(g) {
  const res = standings(g);
  if (res.winners.length === 1) { g.status = 'done'; g.acceptedTie = false; g.tied = null; return 'done'; }
  if (g.acceptedTie && g.status === 'done') return 'done';
  g.status = 'tie';
  g.tied = res.winners;
  return 'tie';
}

export function startExtraRound(g) {
  g.status = 'playing';
  g.acceptedTie = false;
  g.extraNo++;
  g.roundNo++;
  buildQueue(g);
}

export function acceptTie(g) { g.status = 'done'; g.acceptedTie = true; }

export function winners(g) { return standings(g).winners; }

export function bestActor(g) {
  const m = new Map();
  for (const t of g.turns) {
    const k = t.teamId + '|' + t.playerId;
    m.set(k, (m.get(k) || 0) + turnPoints(t));
  }
  let best = null;
  for (const [k, pts] of m) if (!best || pts > best.pts) best = { k, pts };
  if (!best || best.pts === 0) return null;
  const [teamId, playerId] = best.k.split('|');
  return { teamId, playerId, points: best.pts, name: playerLabel(g, teamId, playerId) };
}

// ---------- Mazo ----------
export function buildPool(config, myWords = []) {
  const out = [];
  const lv = config.level;
  for (const id of config.cats) {
    if (id === 'mis') {
      for (const w of myWords) {
        if ((lv === 'easy' && w.h) || (lv === 'hard' && !w.h)) continue;
        out.push({ w: w.w, c: 'mis', h: !!w.h });
      }
      continue;
    }
    const cat = CATEGORIES.find(c => c.id === id);
    if (!cat) continue;
    if (lv !== 'hard') cat.easy.forEach(w => out.push({ w, c: id, h: false }));
    if (lv !== 'easy') cat.hard.forEach(w => out.push({ w, c: id, h: true }));
  }
  return out;
}

/**
 * Saca n cartas sin repetir ninguna de la partida. Si `noRepeat`, evita además las salidas en partidas
 * anteriores (globalUsed) mientras queden; cuando se agotan, se reinician las de este mazo.
 * Devuelve las cartas y, si hubo que reiniciar, las palabras a quitar de globalUsed.
 */
export function drawCards(g, n, { myWords = [], globalUsed = new Set(), noRepeat = true } = {}) {
  const pool = buildPool(g.config, myWords);
  if (!pool.length) return { cards: [], released: [] };
  const inGame = new Set(g.used);
  let cand = pool.filter(c => !inGame.has(c.w));
  if (cand.length < n) { g.used = []; cand = pool.slice(); }
  let fresh = noRepeat ? cand.filter(c => !globalUsed.has(c.w)) : cand;
  let released = [];
  if (fresh.length < n) { fresh = cand; released = pool.map(c => c.w); }
  const arr = fresh.slice(), picked = [];
  while (picked.length < n && arr.length) picked.push(arr.splice(Math.floor(Math.random() * arr.length), 1)[0]);
  picked.forEach(c => g.used.push(c.w));
  return { cards: picked.map(c => ({ ...c, ok: null })), released };
}

export const poolSize = (config, myWords) => buildPool(config, myWords).length;
