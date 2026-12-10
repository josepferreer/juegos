// Reglas de Ladrillo, sin DOM: la partida es un objeto plano que se guarda tal cual.
// Cada acción pública (tirar, comprar, construir, tratos…) devuelve la lista de sucesos que ha provocado,
// para que la pantalla los cuente, y los apunta en g.log para el historial.
import { BOARDS, BARRIOS, DECKS } from './board.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const START_CASH = 1500;
export const SALARY = 200;
export const JAIL_FINE = 50;
export const JAIL_TURNS = 3;
export const LAPS_OPTIONS = [6, 8, 10];
export const HOUSE_MULT = [1, 5, 15, 40, 55, 70]; // índice = casas; 5 = hotel
export const HOTEL = 5;

export const defaultConfig = () => ({ board: 24, laps: 8, startStreets: 2 });

let seq = 0;
export const newPlayer = () => ({ id: 'p' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6), name: '' });
export const defaultPlayers = () => Array.from({ length: 4 }, newPlayer);
export const playerName = (p, i) => p.name?.trim() || `Jugador ${i + 1}`;

const d6 = rnd => 1 + Math.floor(rnd() * 6);
function shuffle(a, rnd) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

// ---------- Consultas ----------
export const boardOf = g => BOARDS[g.config.board];
export const square = (g, i) => boardOf(g)[i];
export const barrio = id => BARRIOS[id];
export const getPlayer = (g, id) => g.players.find(p => p.id === id);
export const current = g => g.players[g.turn];
export const alive = g => g.players.filter(p => !p.out);
export const ownerOf = (g, i) => g.own[i] ?? null;
export const housesOf = (g, i) => g.houses[i] || 0;
export const streetsOf = (g, gid) => boardOf(g).map((q, i) => (q.t === 'calle' && q.g === gid ? i : -1)).filter(i => i >= 0);
export const ownedBy = (g, pid) => Object.keys(g.own).map(Number).filter(i => g.own[i] === pid).sort((a, b) => a - b);
export const ownsBarrio = (g, pid, gid) => streetsOf(g, gid).every(i => g.own[i] === pid);
export const houseCost = q => Math.round(q.p / 2);
export const buyable = q => q.t === 'calle' || q.t === 'metro' || q.t === 'serv';
const jailIndex = g => boardOf(g).findIndex(q => q.t === 'comisaria');

/** Alquiler que cobraría ahora esa casilla (roll hace falta para las compañías). */
export function rentOf(g, i, roll = 7) {
  const o = ownerOf(g, i);
  if (o === null) return 0;
  const q = square(g, i);
  const count = t => ownedBy(g, o).filter(k => square(g, k).t === t).length;
  if (q.t === 'calle') {
    const base = Math.round(q.p / 10), h = housesOf(g, i);
    return h ? base * HOUSE_MULT[h] : ownsBarrio(g, o, q.g) ? base * 2 : base;
  }
  if (q.t === 'metro') return 25 * 2 ** (count('metro') - 1);
  if (q.t === 'serv') return roll * (count('serv') >= 2 ? 10 : 4);
  return 0;
}

/** Tabla de alquileres de una calle para la tarjeta. */
export function rentTable(q) {
  const base = Math.round(q.p / 10);
  return { base, barrio: base * 2, houses: HOUSE_MULT.slice(1).map(m => base * m), cost: houseCost(q) };
}

export const worth = (g, pid) => {
  const p = getPlayer(g, pid);
  if (p.out) return 0;
  return p.cash + ownedBy(g, pid).reduce((a, i) => {
    const q = square(g, i);
    return a + q.p + (q.t === 'calle' ? housesOf(g, i) * houseCost(q) : 0);
  }, 0);
};
export const ranking = g => [...g.players].sort((a, b) => (a.out - b.out) || worth(g, b.id) - worth(g, a.id));
export function winners(g) {
  const top = Math.max(...alive(g).map(p => worth(g, p.id)));
  return alive(g).filter(p => worth(g, p.id) === top);
}
/** Vuelta en la que va la partida: la del jugador más adelantado (1 = primera vuelta). */
export const lapNow = g => Math.min(g.config.laps, Math.max(...alive(g).map(p => p.laps)) + 1);

/** Etiqueta corta y única de cada jugador para las fichas: «M», o «Ma» / «Mr» si dos empiezan igual. */
export function labels(g) {
  const out = {}, used = new Set();
  const clean = p => p.name.trim().replace(/[^a-záéíóúñü]/gi, '');
  const first = p => clean(p)[0]?.toUpperCase() || '?';
  for (const p of g.players) {
    const f = first(p);
    if (g.players.filter(o => first(o) === f).length === 1) { out[p.id] = f; used.add(f); continue; }
    // Inicial + la primera letra del nombre que no esté ya cogida: «Ma», «Mi», «Mr»…
    const lab = [...clean(p).slice(1).toLowerCase()].map(c => f + c).find(l => !used.has(l)) || f + (g.players.indexOf(p) + 1);
    out[p.id] = lab; used.add(lab);
  }
  return out;
}

// ---------- Partida ----------
export function newGame(config, players, rnd = Math.random) {
  const b = BOARDS[config.board];
  const g = {
    v: 1, config: { ...config },
    players: players.map((p, i) => ({ id: p.id, name: playerName(p, i), cash: START_CASH, pos: 0, laps: 0, jail: 0, free: 0, out: false })),
    own: {}, houses: {},
    turn: 0, round: 1, phase: 'roll', dice: null, doubles: 0, again: false, pending: null, endAt: null,
    decks: Object.fromEntries(Object.keys(DECKS).map(k => [k, shuffle(DECKS[k].map((_, i) => i), rnd)])),
    log: [], status: 'playing', celebrated: false,
  };
  // Versión rápida: cada jugador empieza con unas calles al azar, para que haya alquileres desde el principio.
  const streets = shuffle(b.map((q, i) => (q.t === 'calle' ? i : -1)).filter(i => i >= 0), rnd);
  for (let k = 0; k < (config.startStreets || 0); k++) for (const p of g.players) { const i = streets.pop(); if (i !== undefined) g.own[i] = p.id; }
  return g;
}

// Sucesos: se acumulan mientras dura una acción y se devuelven al terminarla.
function ev(g, e) {
  const full = { ...e, round: g.round };
  (g._ev ||= []).push(full);
  g.log.push(full);
  if (g.log.length > 600) g.log.splice(0, g.log.length - 600);
  return full;
}
function flush(g) { const out = g._ev || []; delete g._ev; return out; }

function finish(g) { g.status = 'done'; g.phase = 'done'; g.pending = null; ev(g, { k: 'end' }); }

/** Cobra `amount` a p (para `to`, o para el banco si es null). Si no le llega, vende casas y calles al banco
 *  por la mitad; si aun así no llega, queda en bancarrota y lo que tenga pasa al acreedor. */
function pay(g, p, amount, to = null, why = {}) {
  if (amount <= 0 || p.out) return;
  if (p.cash < amount) liquidate(g, p, amount);
  const creditor = to ? getPlayer(g, to) : null;
  if (p.cash >= amount) {
    p.cash -= amount;
    if (creditor) creditor.cash += amount;
    return;
  }
  // Bancarrota: todo su dinero al acreedor; sus calles vuelven al banco, libres.
  if (creditor) creditor.cash += p.cash;
  p.cash = 0; p.out = true; p.jail = 0;
  for (const i of ownedBy(g, p.id)) { delete g.own[i]; delete g.houses[i]; }
  ev(g, { k: 'bankrupt', pid: p.id, to, ...why });
  if (alive(g).length <= 1) finish(g);
}

function liquidate(g, p, need) {
  let houses = 0, got = 0;
  const streets = [];
  // Primero casas (siempre de la calle con más, para que el barrio quede parejo), luego calles sin casas.
  for (;;) {
    if (p.cash >= need) break;
    const withH = ownedBy(g, p.id).filter(i => housesOf(g, i) > 0);
    if (!withH.length) break;
    const i = withH.sort((a, b) => housesOf(g, b) - housesOf(g, a) || square(g, b).p - square(g, a).p)[0];
    g.houses[i]--; if (!g.houses[i]) delete g.houses[i];
    const v = Math.round(houseCost(square(g, i)) / 2); p.cash += v; got += v; houses++;
  }
  for (const i of ownedBy(g, p.id).sort((a, b) => square(g, a).p - square(g, b).p)) {
    if (p.cash >= need) break;
    const v = Math.round(square(g, i).p / 2);
    delete g.own[i]; p.cash += v; got += v; streets.push(i);
  }
  if (houses || streets.length) ev(g, { k: 'liquidate', pid: p.id, houses, streets, amount: got });
}

function sendJail(g, p, why) {
  p.pos = jailIndex(g); p.jail = JAIL_TURNS;
  g.again = false; g.doubles = 0;
  ev(g, { k: 'jail', pid: p.id, why });
}

function walk(g, p, steps) {
  const n = boardOf(g).length;
  const path = [];
  for (let s = 0; s < steps; s++) {
    p.pos = (p.pos + 1) % n;
    path.push(p.pos);
    if (p.pos === 0) passSalida(g, p);
  }
  (g._path ||= []).push(...path);
}
function walkTo(g, p, target) { const n = boardOf(g).length; walk(g, p, (target - p.pos + n) % n || n); }
function passSalida(g, p) {
  p.laps++; p.cash += SALARY;
  ev(g, { k: 'salary', pid: p.id, amount: SALARY });
  if (p.laps >= g.config.laps && g.endAt === null) { g.endAt = g.round; ev(g, { k: 'lastRound', pid: p.id }); }
}

function land(g, p, roll, opts = {}) {
  const q = square(g, p.pos);
  if (buyable(q)) {
    const o = ownerOf(g, p.pos);
    if (o === null) { g.pending = { k: 'buy', sq: p.pos }; return; }
    if (o !== p.id) {
      const amount = rentOf(g, p.pos, roll) * (opts.double ? 2 : 1);
      if (amount > 0) {
        const e = ev(g, { k: 'rent', pid: p.id, to: o, amount, sq: p.pos });
        pay(g, p, amount, o, { sq: p.pos });
        if (p.out) e.unpaid = true; // no le llegó: en bancarrota
      }
    }
    return;
  }
  if (q.t === 'impuesto') { const e = ev(g, { k: 'tax', pid: p.id, amount: q.amount, sq: p.pos }); pay(g, p, q.amount, null, { sq: p.pos }); if (p.out) e.unpaid = true; return; }
  if (q.t === 'acomisaria') { sendJail(g, p, 'casilla'); return; }
  if (q.t === 'carta') { drawCard(g, p, q.deck, roll); }
}

function drawCard(g, p, deck, roll) {
  const order = g.decks[deck];
  const idx = order.shift(); order.push(idx);
  const card = DECKS[deck][idx];
  ev(g, { k: 'card', pid: p.id, deck, idx });
  const fx = card.fx, n = boardOf(g).length;
  if (fx.money > 0) { p.cash += fx.money; }
  else if (fx.money < 0) pay(g, p, -fx.money, null, { deck });
  else if (fx.each > 0) { for (const o of alive(g)) if (o !== p) pay(g, o, fx.each, p.id, { deck }); }
  else if (fx.each < 0) { for (const o of alive(g)) if (o !== p && !p.out) pay(g, p, -fx.each, o.id, { deck }); }
  else if (fx.to !== undefined) { walkTo(g, p, fx.to); land(g, p, roll); }
  else if (fx.toName) { walkTo(g, p, boardOf(g).findIndex(q => q.n === fx.toName)); land(g, p, roll); }
  else if (fx.back) { p.pos = (p.pos - fx.back + n) % n; (g._path ||= []).push(p.pos); land(g, p, roll); }
  else if (fx.metro) {
    let i = p.pos; do { i = (i + 1) % n; } while (square(g, i).t !== 'metro');
    walkTo(g, p, i); land(g, p, roll, { double: true });
  } else if (fx.jail) sendJail(g, p, 'carta');
  else if (fx.free) p.free++;
  else if (fx.repairs) {
    const [perH, perHotel] = fx.repairs;
    const total = ownedBy(g, p.id).reduce((a, i) => { const h = housesOf(g, i); return a + (h === HOTEL ? perHotel : h * perH); }, 0);
    if (total) pay(g, p, total, null, { deck });
  }
}

const result = g => { const path = g._path || []; delete g._path; return { events: flush(g), path }; };

/** Tira los dados el jugador de turno. Devuelve { events, path } (path: casillas que recorre la ficha). */
export function roll(g, rnd = Math.random) {
  if (g.status !== 'playing' || g.phase !== 'roll') return result(g);
  const p = current(g);
  const a = d6(rnd), b = d6(rnd), dbl = a === b, sum = a + b;
  g.dice = [a, b];
  ev(g, { k: 'roll', pid: p.id, dice: [a, b] });
  if (p.jail > 0) {
    g.again = false;
    if (dbl) { p.jail = 0; ev(g, { k: 'jailOut', pid: p.id, how: 'dobles' }); }
    else if (--p.jail === 0) { ev(g, { k: 'jailOut', pid: p.id, how: 'multa', amount: JAIL_FINE }); pay(g, p, JAIL_FINE); }
    else { ev(g, { k: 'jailStay', pid: p.id, left: p.jail }); g.phase = 'end'; return result(g); }
    if (p.out) { g.phase = 'end'; return result(g); }
  } else if (dbl) {
    g.doubles++;
    if (g.doubles >= 3) { sendJail(g, p, 'dobles'); g.phase = 'end'; return result(g); }
    g.again = true;
  } else g.again = false;
  walk(g, p, sum);
  ev(g, { k: 'land', pid: p.id, sq: p.pos });
  land(g, p, sum);
  if (g.status === 'playing') g.phase = g.pending ? 'buy' : 'end';
  return result(g);
}

export function canBuy(g) { const pd = g.pending; return !!pd && pd.k === 'buy' && current(g).cash >= square(g, pd.sq).p; }
export function buy(g) {
  if (!canBuy(g)) return result(g);
  const p = current(g), i = g.pending.sq, q = square(g, i);
  p.cash -= q.p; g.own[i] = p.id; g.pending = null; g.phase = 'end';
  ev(g, { k: 'buy', pid: p.id, sq: i, amount: q.p });
  return result(g);
}
export function decline(g) {
  if (g.pending?.k !== 'buy') return result(g);
  ev(g, { k: 'pass', pid: current(g).id, sq: g.pending.sq });
  g.pending = null; g.phase = 'end';
  return result(g);
}

/** Pagar la multa (o usar la carta) antes de tirar, para salir de comisaría. */
export function leaveJail(g, useCard = false) {
  const p = current(g);
  if (g.phase !== 'roll' || !p.jail) return result(g);
  if (useCard) { if (!p.free) return result(g); p.free--; p.jail = 0; ev(g, { k: 'jailOut', pid: p.id, how: 'carta' }); }
  else { if (p.cash < JAIL_FINE) return result(g); p.cash -= JAIL_FINE; p.jail = 0; ev(g, { k: 'jailOut', pid: p.id, how: 'multa', amount: JAIL_FINE }); }
  return result(g);
}

/** Cierra el turno: repite quien sacó dobles; si no, pasa al siguiente. Acaba la partida al terminar
 *  la ronda en la que alguien completó las vueltas, o si solo queda un jugador. */
export function endTurn(g) {
  if (g.status !== 'playing' || g.phase !== 'end') return result(g);
  const p = current(g);
  if (g.again && !p.out && !p.jail) { g.again = false; g.phase = 'roll'; return result(g); }
  g.again = false; g.doubles = 0; g.dice = null;
  const n = g.players.length;
  let next = g.turn;
  do { next = (next + 1) % n; } while (g.players[next].out && next !== g.turn);
  if (next <= g.turn) {
    // Empieza una ronda nueva.
    if (g.endAt !== null) { finish(g); return result(g); }
    g.round++;
  }
  g.turn = next; g.phase = 'roll';
  return result(g);
}

/** Terminar ya: gana quien tenga más patrimonio. */
export function endNow(g) { if (g.status === 'playing') finish(g); return result(g); }

// ---------- Construir y vender ----------
export function canBuild(g, pid, gid) {
  if (g.status !== 'playing' || !ownsBarrio(g, pid, gid)) return false;
  const ids = streetsOf(g, gid), min = Math.min(...ids.map(i => housesOf(g, i)));
  if (min >= HOTEL) return false;
  const i = ids.find(k => housesOf(g, k) === min);
  return getPlayer(g, pid).cash >= houseCost(square(g, i));
}
/** Construye una casa en el barrio, en la calle que menos tiene (así siempre queda parejo). */
export function build(g, pid, gid) {
  if (!canBuild(g, pid, gid)) return result(g);
  const ids = streetsOf(g, gid), min = Math.min(...ids.map(i => housesOf(g, i)));
  const i = ids.filter(k => housesOf(g, k) === min).sort((a, b) => square(g, b).p - square(g, a).p)[0];
  const cost = houseCost(square(g, i));
  getPlayer(g, pid).cash -= cost; g.houses[i] = min + 1;
  ev(g, { k: 'build', pid, sq: i, houses: min + 1, amount: cost });
  return result(g);
}
export const canSellHouse = (g, pid, gid) => g.status === 'playing' && ownsBarrio(g, pid, gid) && streetsOf(g, gid).some(i => housesOf(g, i) > 0);
/** Vende una casa del barrio al banco por la mitad de lo que costó, de la calle que más tiene. */
export function sellHouse(g, pid, gid) {
  if (!canSellHouse(g, pid, gid)) return result(g);
  const ids = streetsOf(g, gid), max = Math.max(...ids.map(i => housesOf(g, i)));
  const i = ids.filter(k => housesOf(g, k) === max).sort((a, b) => square(g, a).p - square(g, b).p)[0];
  const v = Math.round(houseCost(square(g, i)) / 2);
  g.houses[i] = max - 1; if (!g.houses[i]) delete g.houses[i];
  getPlayer(g, pid).cash += v;
  ev(g, { k: 'sellHouse', pid, sq: i, houses: max - 1, amount: v });
  return result(g);
}
const barrioClear = (g, i) => { const q = square(g, i); return q.t !== 'calle' || streetsOf(g, q.g).every(k => !housesOf(g, k)); };
export const canSellStreet = (g, pid, i) => g.status === 'playing' && ownerOf(g, i) === pid && barrioClear(g, i);
/** Vende una calle (o metro / compañía) al banco por la mitad de su precio. */
export function sellStreet(g, pid, i) {
  if (!canSellStreet(g, pid, i)) return result(g);
  const v = Math.round(square(g, i).p / 2);
  delete g.own[i]; getPlayer(g, pid).cash += v;
  ev(g, { k: 'sellStreet', pid, sq: i, amount: v });
  return result(g);
}

// ---------- Tratos ----------
/** t = { from, to, give: [casillas de from], get: [casillas de to], money } · money > 0: from paga a to; < 0: to paga a from. */
export function tradeProblem(g, t) {
  if (g.status !== 'playing') return 'La partida ha terminado';
  const A = getPlayer(g, t.from), B = getPlayer(g, t.to);
  if (!A || !B || A.out || B.out || A === B) return 'Elige con quién';
  if (!t.give.length && !t.get.length && !t.money) return 'El trato está vacío';
  if (t.give.some(i => ownerOf(g, i) !== A.id) || t.get.some(i => ownerOf(g, i) !== B.id)) return 'Alguna calle ya no es de quien la ofrece';
  if ([...t.give, ...t.get].some(i => !barrioClear(g, i))) return 'Primero hay que vender las casas de esos barrios';
  if (t.money > 0 && A.cash < t.money) return `${A.name} no tiene tanto dinero`;
  if (t.money < 0 && B.cash < -t.money) return `${B.name} no tiene tanto dinero`;
  return null;
}
export function trade(g, t) {
  if (tradeProblem(g, t)) return result(g);
  const A = getPlayer(g, t.from), B = getPlayer(g, t.to);
  t.give.forEach(i => { g.own[i] = B.id; });
  t.get.forEach(i => { g.own[i] = A.id; });
  A.cash -= t.money; B.cash += t.money;
  ev(g, { k: 'trade', pid: A.id, to: B.id, give: [...t.give], get: [...t.get], money: t.money });
  return result(g);
}
