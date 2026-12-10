// Simula muchas partidas de Ladrillo con el motor real (js/games/ladrillo/engine.js) y comprueba sus reglas.
// Uso: node scripts/sim-ladrillo.mjs [partidas]   (por defecto 2000)
// Los jugadores simulados compran si les sobra dinero, construyen, hacen algún trato y salen de comisaría.
// Falla si el dinero no cuadra, hay casas desparejas, una calle con dos dueños, la partida no acaba, etc.
import {
  MIN_PLAYERS, MAX_PLAYERS, LAPS_OPTIONS, HOTEL, defaultConfig, newPlayer, newGame, roll, buy, decline, endTurn,
  canBuy, leaveJail, build, canBuild, sellHouse, sellStreet, canSellStreet, trade, tradeProblem, current, alive,
  ownedBy, streetsOf, housesOf, square, boardOf, worth, ranking, winners, ownsBarrio, getPlayer,
} from '../js/games/ladrillo/engine.js';
import { BARRIOS } from '../js/games/ladrillo/board.js';
import { checkRules } from './test-ladrillo.mjs';

// Primero las reglas una a una con cantidades exactas; luego las partidas al azar.
const ruleErrors = checkRules();
if (ruleErrors.length) { console.error(`${ruleErrors.length} regla(s) mal:\n` + ruleErrors.join('\n')); process.exit(1); }
console.log('Reglas y cartas: todo correcto.');

const GAMES = Number(process.argv[2]) || 2000;
const errors = [];
const fail = (n, msg) => { if (errors.length < 30) errors.push(`partida ${n}: ${msg}`); };
const pick = a => a[Math.floor(Math.random() * a.length)];
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

let totalTurns = 0, bankruptEnds = 0, lapEnds = 0, trades = 0, builds = 0;
const turnsBy = {};

function check(n, g) {
  // Cada casilla con dueño pertenece a un jugador vivo; casas solo en barrios completos y parejas.
  for (const [i, pid] of Object.entries(g.own)) {
    const p = getPlayer(g, pid);
    if (!p || p.out) fail(n, `casilla ${i} de alguien eliminado`);
  }
  for (const gid of Object.keys(BARRIOS)) {
    const ids = streetsOf(g, gid), hs = ids.map(i => housesOf(g, i));
    if (hs.some(h => h > 0)) {
      const o = g.own[ids[0]];
      if (!ownsBarrio(g, o, gid)) fail(n, `casas en ${gid} sin tener el barrio`);
      if (Math.max(...hs) - Math.min(...hs) > 1) fail(n, `casas desparejas en ${gid}: ${hs}`);
      if (Math.max(...hs) > HOTEL) fail(n, 'más de un hotel');
    }
  }
  for (const p of g.players) {
    if (p.cash < 0) fail(n, `${p.name} con dinero negativo`);
    if (p.out && ownedBy(g, p.id).length) fail(n, `${p.name} eliminado con calles`);
    if (p.pos < 0 || p.pos >= boardOf(g).length) fail(n, 'ficha fuera del tablero');
  }
}

for (let n = 1; n <= GAMES; n++) {
  const config = defaultConfig();
  config.laps = pick(LAPS_OPTIONS);
  const np = int(MIN_PLAYERS, MAX_PLAYERS);
  const players = Array.from({ length: np }, newPlayer);
  const g = newGame(config, players);
  const startStreets = Object.keys(g.own).length;
  if (startStreets !== Math.min(np * config.startStreets, 12)) fail(n, `reparto inicial de ${startStreets} calles`);
  if (new Set(Object.keys(g.own)).size !== startStreets) fail(n, 'calle repartida dos veces');

  let turns = 0;
  for (let guard = 0; g.status === 'playing'; guard++) {
    if (guard > 20000) { fail(n, 'la partida no termina'); break; }
    const p = current(g);
    if (p.out) { fail(n, 'le toca a un eliminado'); break; }
    // Antes de tirar: a veces sale pagando de comisaría, construye si le sobra.
    if (p.jail && Math.random() < 0.4) leaveJail(g, p.free > 0);
    for (const gid of Object.keys(BARRIOS)) while (canBuild(g, p.id, gid) && p.cash > 500) { build(g, p.id, gid); builds++; }
    if (Math.random() < 0.02) {
      const other = pick(alive(g).filter(o => o !== p));
      const mine = ownedBy(g, p.id), theirs = ownedBy(g, other.id);
      const t = { from: p.id, to: other.id, give: mine.length ? [pick(mine)] : [], get: theirs.length ? [pick(theirs)] : [], money: int(-50, 50) };
      const before = p.cash + other.cash;
      if (!tradeProblem(g, t)) { trade(g, t); trades++; if (p.cash + other.cash !== before) fail(n, 'el trato crea o destruye dinero'); }
    }
    if (Math.random() < 0.01) { const mine = ownedBy(g, p.id).filter(i => canSellStreet(g, p.id, i)); if (mine.length) sellStreet(g, p.id, pick(mine)); }
    if (Math.random() < 0.01) { const gid = pick(Object.keys(BARRIOS)); sellHouse(g, p.id, gid); }

    const before = p.pos;
    const { path } = roll(g);
    turns++;
    if (g.phase === 'buy') {
      const q = square(g, g.pending.sq);
      if (canBuy(g) && p.cash - q.p > 150) buy(g); else decline(g);
      if (g.pending) fail(n, 'compra pendiente tras decidir');
    }
    if (g.status !== 'playing') break;
    if (g.phase !== 'end') { fail(n, `fase ${g.phase} tras tirar`); break; }
    if (path.length && path[path.length - 1] !== p.pos && !p.jail && !p.out) fail(n, 'la ficha no acaba donde dice el recorrido');
    check(n, g);
    endTurn(g);
    if (g.status === 'playing' && g.phase !== 'roll') { fail(n, 'no pasa al siguiente turno'); break; }
    void before;
  }

  check(n, g);
  totalTurns += turns;
  (turnsBy[np] ||= []).push(turns);
  if (alive(g).length === 1) bankruptEnds++; else lapEnds++;
  if (g.status !== 'done') fail(n, 'no termina en «done»');
  if (alive(g).length > 1 && !g.players.some(p => p.laps >= config.laps)) fail(n, 'acaba sin que nadie complete las vueltas');
  const w = winners(g), top = Math.max(...alive(g).map(p => worth(g, p.id)));
  if (!w.length || w.some(p => worth(g, p.id) !== top)) fail(n, 'ganador mal calculado');
  const rk = ranking(g);
  if (rk.some((p, i) => i && !rk[i - 1].out && !p.out && worth(g, rk[i - 1].id) < worth(g, p.id))) fail(n, 'clasificación mal ordenada');
}

const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0);
console.log(`Ladrillo: ${GAMES} partidas, ${totalTurns} tiradas, ${trades} tratos, ${builds} casas. Acaban por vueltas ${lapEnds}, por bancarrota ${bankruptEnds}.`);
console.log('Tiradas por partida según jugadores: ' + Object.keys(turnsBy).sort().map(k => `${k} → ${avg(turnsBy[k])}`).join(' · '));
if (errors.length) { console.error(`\n${errors.length} fallo(s):\n` + errors.join('\n')); process.exit(1); }
console.log('Todo correcto.');
