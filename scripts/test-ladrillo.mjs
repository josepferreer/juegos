// Comprueba cada regla y cada carta de Ladrillo con cantidades exactas, con dados trucados.
// Uso: node scripts/test-ladrillo.mjs   (también lo ejecuta sim-ladrillo.mjs antes de simular)
import { pathToFileURL } from 'node:url';
import {
  newGame, roll, buy, canBuy, endTurn, leaveJail, build, sellHouse, sellStreet, canSellStreet, rentOf, current,
  getPlayer, JAIL_FINE, SALARY, HOTEL,
} from '../js/games/ladrillo/engine.js';
import { DECKS, BOARD24 } from '../js/games/ladrillo/board.js';

const idx = name => BOARD24.findIndex(q => q.n === name);
const OLMO = idx('Camino del Molino'), PINO = idx('Calle del Horno'), SOL = idx('Calle de San Roque'), MAYOR = idx('Plaza de la Iglesia');
const METRO_N = idx('Línea 1'), METRO_S = idx('Línea 2'), LUZ = idx('Compañía de luz'), AGUA = idx('Compañía de agua');
const TORRE = idx('Plaza del Ayuntamiento'), JAIL = idx('Comisaría'), TOJAIL = idx('¡A comisaría!'), TAX = idx('IBI');
const SORPRESA = BOARD24.findIndex(q => q.deck === 'sorpresa'), BARRIO = BOARD24.findIndex(q => q.deck === 'barrio');

export function checkRules() {
  const errors = [];
  const eq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) errors.push(`${what}: sale ${JSON.stringify(got)}, debería ${JSON.stringify(want)}`); };
  const game = (n = 3, laps = 8) => newGame({ board: 24, laps, startStreets: 0 }, Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'J' + (i + 1) })));
  // Dados trucados: cada llamada a rnd devuelve el siguiente valor de la lista.
  const dice = (...v) => () => (v.shift() - 1) / 6 + 0.01;
  // Coloca al jugador de turno para que con a+b caiga justo en `target` sin pasar por la Salida.
  const rollTo = (g, target, a = 1, b = 2) => { const p = current(g); p.pos = target - a - b; if (p.pos < 0) throw new Error('rollTo pasa por la Salida'); g.phase = 'roll'; return roll(g, dice(a, b)); };
  const A = g => g.players[0], B = g => g.players[1], C = g => g.players[2];

  // ---- Alquileres de calle ----
  { const g = game(); g.own[MAYOR] = 'p1'; rollTo(g, MAYOR); eq('alquiler de Plaza de la Iglesia (180)', [A(g).cash, B(g).cash], [1500 - 18, 1500 + 18]); }
  { const g = game(); g.own[SOL] = 'p1'; g.own[MAYOR] = 'p1'; rollTo(g, MAYOR); eq('alquiler con el barrio entero', A(g).cash, 1500 - 36); }
  const mult = { 1: 5, 2: 15, 3: 40, 4: 55, [HOTEL]: 70 };
  for (const hs of [1, 2, 3, 4, HOTEL]) {
    const g = game(); g.own[SOL] = 'p1'; g.own[MAYOR] = 'p1'; g.houses[SOL] = hs; g.houses[MAYOR] = hs;
    rollTo(g, MAYOR); eq(`alquiler con ${hs === HOTEL ? 'hotel' : hs + ' casas'}`, A(g).cash, 1500 - 18 * mult[hs]);
  }
  { const g = game(); g.own[MAYOR] = 'p0'; rollTo(g, MAYOR); eq('caer en tu propia calle no cuesta nada', A(g).cash, 1500); }

  // ---- Metros y compañías ----
  { const g = game(); g.own[METRO_N] = 'p1'; rollTo(g, METRO_N); eq('una línea de metro cobra 25', A(g).cash, 1475); }
  { const g = game(); g.own[METRO_N] = 'p1'; g.own[METRO_S] = 'p1'; rollTo(g, METRO_N); eq('dos líneas cobran 50', A(g).cash, 1450); }
  { const g = game(); g.own[LUZ] = 'p1'; rollTo(g, LUZ, 2, 4); eq('una compañía: 4 × tirada (6)', A(g).cash, 1500 - 24); }
  { const g = game(); g.own[LUZ] = 'p1'; g.own[AGUA] = 'p1'; rollTo(g, LUZ, 2, 4); eq('dos compañías: 10 × tirada (6)', A(g).cash, 1500 - 60); }
  { const g = game(); g.own[LUZ] = 'p1'; eq('rentOf de compañía con tirada 7', rentOf(g, LUZ, 7), 28); }

  // ---- Salida, impuesto y comisaría ----
  { const g = game(); A(g).pos = 22; g.phase = 'roll'; roll(g, dice(1, 2)); eq('pasar por la Salida', [A(g).pos, A(g).cash, A(g).laps], [OLMO, 1500 + SALARY, 1]); }
  { const g = game(); rollTo(g, TAX); eq('impuesto de 100', A(g).cash, 1400); }
  { const g = game(); rollTo(g, TOJAIL); eq('«¡A comisaría!» te lleva sin cobrar', [A(g).pos, A(g).jail, A(g).cash, g.again], [JAIL, 3, 1500, false]); }
  { const g = game(); g.doubles = 2; A(g).pos = 0; g.phase = 'roll'; roll(g, dice(2, 2)); eq('tres dobles seguidos', [A(g).pos, A(g).jail, g.phase], [JAIL, 3, 'end']); }
  { const g = game(); g.own[METRO_N] = 'p0'; A(g).pos = 0; g.phase = 'roll'; roll(g, dice(2, 2)); eq('dobles: repite', [g.again, g.phase], [true, 'end']); endTurn(g); eq('dobles: vuelve a tirar el mismo', [g.turn, g.phase], [0, 'roll']); }
  {
    const g = game(); const p = A(g); p.pos = JAIL; p.jail = 3;
    g.phase = 'roll'; roll(g, dice(1, 2)); eq('comisaría, 1.er intento sin dobles', [p.pos, p.jail], [JAIL, 2]);
    g.phase = 'roll'; roll(g, dice(1, 2)); eq('comisaría, 2.º intento sin dobles', [p.pos, p.jail], [JAIL, 1]);
    g.phase = 'roll'; roll(g, dice(1, 2)); eq('comisaría, al 3.er intento paga y sale', [p.pos, p.jail, p.cash], [JAIL + 3, 0, 1500 - JAIL_FINE]);
  }
  { const g = game(); const p = A(g); p.pos = JAIL; p.jail = 3; g.phase = 'roll'; roll(g, dice(2, 2)); eq('sale de comisaría con dobles y no repite', [p.pos, p.jail, g.again], [JAIL + 4, 0, false]); }
  { const g = game(); const p = A(g); p.pos = JAIL; p.jail = 3; g.phase = 'roll'; leaveJail(g); eq('pagar 50 para salir', [p.jail, p.cash], [0, 1450]); }
  { const g = game(); const p = A(g); p.pos = JAIL; p.jail = 3; p.free = 1; g.phase = 'roll'; leaveJail(g, true); eq('salir con la carta', [p.jail, p.free, p.cash], [0, 0, 1500]); }

  // ---- Comprar ----
  { const g = game(); rollTo(g, TORRE); eq('casilla libre: toca decidir', [g.phase, canBuy(g)], ['buy', true]); buy(g); eq('comprar Plaza del Ayuntamiento (350)', [A(g).cash, g.own[TORRE]], [1150, 'p0']); }
  { const g = game(); g.own[MAYOR] = 'p1'; rollTo(g, MAYOR); eq('alquiler pagado sin marca de impago', g.log.find(e => e.k === 'rent')?.unpaid, undefined); }
  { const g = game(); A(g).cash = 100; rollTo(g, TORRE); eq('no te llega para comprar', canBuy(g), false); buy(g); eq('la compra no se hace', [A(g).cash, g.own[TORRE]], [100, undefined]); }

  // ---- Construir y vender ----
  {
    const g = game(); g.own[OLMO] = 'p0'; g.own[PINO] = 'p0';
    build(g, 'p0', 'co'); eq('1.ª casa va a la calle más cara y cuesta la mitad', [g.houses[PINO], A(g).cash], [1, 1450]);
    build(g, 'p0', 'co'); eq('2.ª casa a la otra calle', [g.houses[OLMO], A(g).cash], [1, 1410]);
    eq('no se vende una calle con casas en el barrio', canSellStreet(g, 'p0', OLMO), false);
    sellHouse(g, 'p0', 'co'); eq('vender una casa: la mitad de lo que costó', [g.houses[OLMO], A(g).cash], [undefined, 1430]);
    sellHouse(g, 'p0', 'co'); sellStreet(g, 'p0', PINO); eq('vender calle: la mitad del precio', [g.own[PINO], A(g).cash], [undefined, 1430 + 25 + 50]);
  }
  { const g = game(); g.own[SOL] = 'p0'; build(g, 'p0', 'mo'); eq('sin el barrio entero no se construye', [g.houses[SOL], A(g).cash], [undefined, 1500]); }
  {
    const g = game(); g.own[OLMO] = 'p0'; g.own[PINO] = 'p0';
    for (let k = 0; k < 12; k++) build(g, 'p0', 'co');
    eq('máximo un hotel por calle', [g.houses[OLMO], g.houses[PINO]], [HOTEL, HOTEL]);
  }

  // ---- No llega el dinero ----
  {
    const g = game(); const p = A(g); p.cash = 0; g.own[OLMO] = 'p0'; g.own[PINO] = 'p0'; g.houses[OLMO] = 1; g.houses[PINO] = 1;
    rollTo(g, TAX);
    // Casas: 25 + 20; calles, primero la más barata: 40 (Camino del Molino) → 85; 50 (Calle del Horno) → 135; paga 100 → 35.
    eq('vende casas y calles para pagar', [p.cash, p.out, Object.keys(g.own).length], [35, false, 0]);
  }
  {
    const g = game(); const p = A(g); p.cash = 10; g.own[PINO] = 'p0';
    g.own[SOL] = 'p1'; g.own[MAYOR] = 'p1'; g.houses[SOL] = HOTEL; g.houses[MAYOR] = HOTEL;
    rollTo(g, MAYOR);
    eq('bancarrota: queda fuera y lo que tenía va al acreedor', [p.out, p.cash, B(g).cash, g.own[PINO], g.status], [true, 0, 1500 + 60, undefined, 'playing']);
    eq('el alquiler que no pudo pagar queda marcado', g.log.find(e => e.k === 'rent')?.unpaid, true);
    g.phase = 'end'; endTurn(g); eq('el eliminado ya no juega', g.turn, 1);
  }
  { const g = game(2); A(g).cash = 5; g.own[MAYOR] = 'p1'; rollTo(g, MAYOR); eq('con dos jugadores, la bancarrota acaba la partida', g.status, 'done'); }

  // ---- Final por vueltas ----
  {
    const g = game(3, 1); A(g).pos = 22; g.phase = 'roll'; roll(g, dice(1, 2));
    eq('completar las vueltas no acaba en el acto', [g.status, g.endAt], ['playing', 1]);
    if (g.phase === 'buy') buy(g);
    endTurn(g); g.phase = 'end'; endTurn(g); eq('…se juega el resto de la ronda', [g.status, g.turn], ['playing', 2]);
    g.phase = 'end'; endTurn(g); eq('…y acaba al cerrar la ronda', g.status, 'done');
  }

  // ---- Cartas: cada una con su efecto exacto ----
  for (const deck of Object.keys(DECKS)) {
    DECKS[deck].forEach((card, k) => {
      const g = game(); const p = A(g), fx = card.fx, at = deck === 'sorpresa' ? SORPRESA : BARRIO;
      g.decks[deck] = [k, ...g.decks[deck].filter(x => x !== k)];
      g.own[METRO_N] = 'p1';
      if (fx.repairs) { g.own[OLMO] = 'p0'; g.own[PINO] = 'p0'; g.houses[OLMO] = 2; g.houses[PINO] = HOTEL; }
      const others = () => [B(g).cash, C(g).cash];
      rollTo(g, at, ...(at < 3 ? [1, 1] : []));
      const tag = `carta «${card.text}»`;
      if (fx.money) eq(tag, p.cash, 1500 + fx.money);
      else if (fx.each) eq(tag, [p.cash, ...others()], [1500 + fx.each * 2, 1500 - fx.each, 1500 - fx.each]);
      else if (fx.to === 0) eq(tag, [p.pos, p.cash], [0, 1500 + SALARY]);
      else if (fx.toName) eq(tag, [p.pos, p.cash, g.phase], [idx(fx.toName), 1500, 'buy']);
      else if (fx.back) eq(tag, p.pos, (at - fx.back + 24) % 24);
      else if (fx.metro) eq(tag, [p.pos, p.cash, B(g).cash], [METRO_N, 1450, 1550]);
      else if (fx.jail) eq(tag, [p.pos, p.jail, p.cash], [JAIL, 3, 1500]);
      else if (fx.free) eq(tag, p.free, 1);
      else if (fx.repairs) eq(tag, p.cash, 1500 - 2 * fx.repairs[0] - fx.repairs[1]);
      else errors.push(`${tag}: efecto sin comprobar`);
    });
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = checkRules();
  if (errors.length) { console.error(`${errors.length} regla(s) mal:\n` + errors.join('\n')); process.exit(1); }
  console.log('Reglas y cartas: todo correcto.');
}
