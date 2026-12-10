// Simula muchas partidas de la mímica con el motor real (js/games/mimica/engine.js) y comprueba sus reglas.
// Uso: node scripts/sim-mimica.mjs [partidas]   (por defecto 2000)
// Falla si algo no cuadra: orden de turnos, cartas repetidas, puntos, rondas, desempates o final.
import {
  MIN_TEAMS, MAX_TEAMS, MIN_PLAYERS, MAX_PLAYERS, MIN_ROUNDS, MAX_ROUNDS, defaultConfig, newTeam, newGame,
  currentSlot, recordTurn, advance, startExtraRound, acceptTie, standings, totals, ranking, turnPoints,
  drawCards, poolSize, activeTeams,
} from '../js/games/mimica/engine.js';
import { CATEGORIES } from '../js/games/mimica/words.js';

const GAMES = Number(process.argv[2]) || 2000;
const errors = [];
const fail = (n, msg) => { if (errors.length < 30) errors.push(`partida ${n}: ${msg}`); };
const pick = a => a[Math.floor(Math.random() * a.length)];
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

let turnsPlayed = 0, extras = 0, acceptedTies = 0;
const globalUsed = new Set();

for (let n = 1; n <= GAMES; n++) {
  const config = defaultConfig();
  config.rounds = int(MIN_ROUNDS, MAX_ROUNDS);
  config.cards = pick([4, 6, 8]);
  config.level = pick(['mix', 'easy', 'hard']);
  if (Math.random() < 0.3) config.cats = [pick(CATEGORIES).id];
  const pool = poolSize(config, []);
  if (!pool) { fail(n, 'mazo vacío'); continue; }

  const teams = [];
  for (let i = int(MIN_TEAMS, MAX_TEAMS); i > 0; i--) {
    const t = newTeam(teams);
    while (t.players.length < int(MIN_PLAYERS, MAX_PLAYERS)) t.players.push({ id: 'p' + Math.random().toString(36).slice(2, 9), name: '' });
    teams.push(t);
  }
  if (new Set(teams.map(t => t.color)).size !== teams.length) fail(n, 'dos equipos con el mismo color');

  const g = newGame(config, teams);
  const acted = new Map(); // equipo → jugadores que ya han actuado en rondas normales
  const seenInGame = new Set();
  let resets = 0;

  for (let guard = 0; g.status !== 'done'; guard++) {
    if (guard > 500) { fail(n, 'la partida no termina'); break; }
    if (g.status === 'tie') {
      const tied = g.tied;
      if (!tied || tied.length < 2) fail(n, 'empate con menos de dos equipos');
      if (Math.random() < 0.15) { acceptTie(g); acceptedTies++; break; }
      startExtraRound(g);
      extras++;
      const qTeams = new Set(g.queue.map(s => s.teamId));
      if ([...qTeams].some(id => !tied.includes(id)) || qTeams.size !== tied.length) fail(n, 'en la ronda extra juegan equipos no empatados');
      continue;
    }

    const slot = currentSlot(g);
    if (!slot) { fail(n, 'turno sin jugador'); break; }
    const team = g.teams.find(t => t.id === slot.teamId);
    if (!team.players.some(p => p.id === slot.playerId)) fail(n, 'actúa alguien de otro equipo');
    if (g.extraNo === 0) {
      if (!acted.has(team.id)) acted.set(team.id, new Set());
      acted.get(team.id).add(slot.playerId);
    }

    const usedBefore = g.used.length;
    const { cards, released } = drawCards(g, config.cards, { globalUsed, noRepeat: true });
    released.forEach(w => globalUsed.delete(w));
    cards.forEach(c => globalUsed.add(c.w));
    if (g.used.length < usedBefore) { resets++; seenInGame.clear(); }
    if (cards.length !== Math.min(config.cards, pool)) fail(n, `${cards.length} cartas, tocaban ${config.cards}`);
    if (new Set(cards.map(c => c.w)).size !== cards.length) fail(n, 'carta repetida en la misma mano');
    for (const c of cards) {
      if (seenInGame.has(c.w)) fail(n, `«${c.w}» repetida en la partida sin agotar el mazo`);
      seenInGame.add(c.w);
      if (config.level === 'easy' && c.h) fail(n, 'carta difícil en nivel fácil');
      if (config.level === 'hard' && !c.h) fail(n, 'carta fácil en nivel difícil');
      c.ok = pick([true, false, null]);
    }

    const before = totals(g)[team.id];
    const t = recordTurn(g, slot, cards);
    if (totals(g)[team.id] !== before + turnPoints(t)) fail(n, 'los puntos del turno no se suman');
    turnsPlayed++;

    const out = advance(g);
    if (!['next', 'next-round', 'tie', 'done'].includes(out)) fail(n, 'resultado de turno raro: ' + out);
    if (out === 'next-round' && g.extraNo) fail(n, 'ronda normal después de una extra');
  }

  // Rondas normales: todos los equipos han jugado config.rounds rondas
  const normal = g.turns.filter(t => !t.extra);
  const roundsSeen = new Set(normal.map(t => t.roundNo));
  if (roundsSeen.size !== config.rounds) fail(n, `${roundsSeen.size} rondas, tocaban ${config.rounds}`);
  const maxP = Math.max(...teams.map(t => t.players.length));
  for (const t of teams) {
    const nT = normal.filter(x => x.teamId === t.id).length;
    if (nT !== maxP * config.rounds) fail(n, `${t.name} jugó ${nT} turnos, tocaban ${maxP * config.rounds}`);
    // Si hay turnos de sobra, todos los del equipo actúan alguna vez
    if (maxP * config.rounds >= t.players.length && acted.get(t.id)?.size !== t.players.length) fail(n, `en ${t.name} alguien no ha actuado nunca`);
  }

  // Final
  const st = standings(g);
  if (g.status !== 'done') fail(n, 'no termina en «done»');
  if (!g.acceptedTie && st.winners.length !== 1) fail(n, 'termina sin un único ganador');
  if (g.acceptedTie && st.winners.length < 2) fail(n, 'empate aceptado sin empate');
  const rk = ranking(g);
  if (rk.some((r, i) => i && rk[i - 1].points < r.points)) fail(n, 'marcador mal ordenado');
  const sum = Object.values(totals(g)).reduce((a, b) => a + b, 0);
  if (sum !== g.turns.reduce((a, t) => a + turnPoints(t), 0)) fail(n, 'el total no cuadra con los turnos');
  if (activeTeams(g).length < 1) fail(n, 'sin equipos activos');
}

console.log(`Mímica: ${GAMES} partidas, ${turnsPlayed} turnos, ${extras} rondas extra, ${acceptedTies} empates aceptados.`);
if (errors.length) { console.error(`\n${errors.length} fallo(s):\n` + errors.join('\n')); process.exit(1); }
console.log('Todo correcto.');
