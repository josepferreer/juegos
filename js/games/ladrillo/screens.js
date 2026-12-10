// Pantallas de Ladrillo con un móvil: tablero, tarjeta de cada casilla, compra, mis calles, tratos,
// historial y final. El móvil pasa de mano en mano; todos ven el mismo tablero.
import { h, icon, put, wait, reducedMotion } from '../../ui/dom.js';
import { go } from '../../core/router.js';
import { openSheet, openAlert, toast, closeAllOverlays } from '../../ui/overlay.js';
import { sfx, keepAwake, vibrate } from '../../core/sound.js';
import { confetti } from '../../ui/confetti.js';
import { state, saveGame, clearGame } from './state.js';
import { BARRIOS, DECKS } from './board.js';
import {
  HOTEL, JAIL_FINE, boardOf, square, current, alive, getPlayer, ownerOf, housesOf, ownedBy, ownsBarrio, streetsOf,
  rentOf, rentTable, worth, ranking, winners, labels, lapNow, roll, buy, decline, canBuy, endTurn, endNow,
  leaveJail, build, canBuild, sellHouse, canSellHouse, sellStreet, canSellStreet, trade, tradeProblem, houseCost,
  newGame,
} from './engine.js';
import { home } from '../../screens/home.js';

/** 1240 → «1.240» (también con 4 cifras, que es lo que se lee en un juego de dinero). */
export const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const DECK_NAME = { sorpresa: 'Sorpresa', barrio: 'Barrio' };
const ICON = { salida: 'start', comisaria: 'lock', parking: 'parking', acomisaria: 'siren', impuesto: 'receipt', metro: 'train' };
const sqIcon = q => q.t === 'carta' ? (q.deck === 'sorpresa' ? 'help' : 'home') : q.t === 'serv' ? q.icon : ICON[q.t];
const isCorner = q => ['salida', 'comisaria', 'parking', 'acomisaria'].includes(q.t);

export function startGame() { keepAwake(true); go(boardScreen); }
export function resumeGame() { const g = state.game; if (!g) return go(home); keepAwake(g.status === 'playing'); go(g.status === 'done' ? winnerScreen : boardScreen); }

// Posición en la cuadrícula: la Salida abajo a la derecha y se avanza hacia la izquierda.
function cellPos(i, n) {
  const s = n / 4;
  if (i <= s) return { col: s - i, row: s, side: 'b' };
  if (i < 2 * s) return { col: 0, row: s - (i - s), side: 'l' };
  if (i <= 3 * s) return { col: i - 2 * s, row: 0, side: 't' };
  return { col: s, row: i - 3 * s, side: 'r' };
}

// ---------- Tablero ----------
function boardGrid(g, { onTap, tokenAt = null, center }) {
  const b = boardOf(g), n = b.length, s = n / 4, lab = labels(g), cur = current(g);
  const grid = h('div', { class: 'ld-board', style: { gridTemplateColumns: `repeat(${s + 1}, 1fr)`, gridTemplateRows: `repeat(${s + 1}, 1fr)` } });
  b.forEach((q, i) => {
    const { col, row, side } = cellPos(i, n);
    const o = ownerOf(g, i), hs = housesOf(g, i);
    const here = g.players.filter(p => !p.out && (tokenAt?.[p.id] ?? p.pos) === i);
    const cell = h('button', {
      class: `ld-cell side-${side}` + (isCorner(q) ? ' corner' : '') + (o && !here.length && q.t !== 'calle' ? ' owned' : ''), style: { gridColumn: col + 1, gridRow: row + 1 },
      'aria-label': `${q.n}${o ? ', de ' + getPlayer(g, o).name : ''}`, onClick: () => onTap(i),
    },
      q.t === 'calle' ? h('span', { class: 'strip', style: { background: BARRIOS[q.g].color } }) : h('span', { class: 'sq-ic' }, icon(sqIcon(q))),
      hs ? h('span', { class: 'hs' }, hs === HOTEL ? h('i', { class: 'hotel' }) : Array.from({ length: hs }, () => h('i'))) : null,
      o && !here.length ? h('span', { class: 'own' }, lab[o]) : null,
      here.length ? h('span', { class: 'tks' }, (() => {
        const main = here.includes(cur) ? cur : here[0];
        return [h('span', { class: 'tk' + (main === cur && g.status === 'playing' ? ' cur' : '') }, lab[main.id]),
          here.length > 1 ? h('span', { class: 'tk-more' }, '+' + (here.length - 1)) : null];
      })()) : null);
    grid.append(cell);
  });
  grid.append(h('div', { class: 'ld-mid', style: { gridColumn: `2 / ${s + 1}`, gridRow: `2 / ${s + 1}` } }, center));
  return grid;
}

const die = v => h('span', { class: 'ld-die' }, String(v));

export function boardScreen(el) {
  const g = state.game;
  if (!g) return go(home);
  if (g.status === 'done') return go(winnerScreen);
  el.classList.add('has-fab', 'ld-screen');
  let busy = false, tokenAt = null, rolling = null;

  function draw() {
    const p = current(g), lab = labels(g);
    const mid = [
      h('div', { class: 'muted', style: 'font-size:13px' }, p.jail ? 'En comisaría' : g.phase === 'roll' && g.again ? 'Dobles: repite' : 'Te toca'),
      h('div', { class: 'd fit', style: 'font-size:clamp(26px,8vw,34px)' }, p.name),
      h('div', { class: 'd tnum', style: 'font-size:22px;color:var(--accent)' }, fmt(p.cash)),
      h('div', { class: 'ld-dice' }, (rolling || g.dice || [null, null]).map(v => v ? die(v) : h('span', { class: 'ld-die off' }, icon('dice')))),
      g.lastLine && !rolling && !tokenAt ? h('div', { class: 'ld-last' }, g.lastLine) : null,
    ];
    const players = h('div', { class: 'ld-players' }, g.players.map(o => h('button', { class: 'ld-pl' + (o === p ? ' cur' : '') + (o.out ? ' out' : ''), 'aria-label': `Calles de ${o.name}`, onClick: () => mineSheet(g, o.id, draw, o !== p) },
      h('span', { class: 'tk' + (o === p ? ' cur' : '') }, lab[o.id]),
      h('span', { class: 'txt' }, h('span', { class: 'nm' }, o.name), h('span', { class: 'tnum cash' }, o.out ? 'Fuera' : fmt(o.cash))))));
    players.classList.toggle('three', g.players.length > 4);
    let fabLabel = 'Tirar los dados', fabAct = doRoll;
    if (g.phase === 'roll' && p.jail) { fabLabel = 'Salir de comisaría'; fabAct = jailMenu; }
    else if (g.phase === 'buy') { fabLabel = 'Decidir la compra'; fabAct = () => openBuy(); }
    else if (g.phase === 'end') { fabLabel = g.again && !p.jail ? 'Tirar otra vez' : `Pasar a ${nextName()}`; fabAct = doEnd; }
    el.replaceChildren();
    put(el,
      h('div', { class: 'topbar' },
        h('span', { class: 'screen-meta' }, g.endAt !== null ? 'Última ronda' : `Vuelta ${lapNow(g)} de ${g.config.laps}`),
        h('div', { style: 'display:flex;gap:8px' },
          h('button', { class: 'icon-btn', 'aria-label': 'Mis calles', onClick: () => openMine() }, icon('building')),
          h('button', { class: 'icon-btn', 'aria-label': 'Hacer un trato', onClick: () => openTrade() }, icon('swap')),
          h('button', { class: 'icon-btn', 'aria-label': 'Historial', onClick: () => go(historyScreen, { back: () => go(boardScreen) }) }, icon('history')),
          h('button', { class: 'icon-btn', 'aria-label': 'Menú de la partida', onClick: () => gameMenu() }, icon('dots')))),
      boardGrid(g, { onTap: i => openSquare(i), tokenAt, center: mid }),
      h('div', { style: 'flex:1' }),
      players,
      h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', disabled: busy, onClick: () => { if (!busy) fabAct(); } }, fabLabel)),
    );
  }
  const nextName = () => {
    const n = g.players.length; let k = g.turn;
    do { k = (k + 1) % n; } while (g.players[k].out && k !== g.turn);
    return g.players[k].name;
  };

  async function jailMenu() {
    const p = current(g);
    const v = await openAlert({
      title: `${p.name}, estás en comisaría`, body: p.jail > 1 ? `Te quedan ${p.jail} intentos para sacar dobles.` : 'Último intento: si no sacas dobles, pagas y sales.', menu: true,
      buttons: [
        { label: 'Tirar buscando dobles', value: 'roll' },
        p.cash >= JAIL_FINE ? { label: `Pagar ${JAIL_FINE} y salir`, value: 'pay' } : null,
        p.free ? { label: 'Usar la carta y salir', value: 'card' } : null,
        { label: 'Cancelar', value: null, cancel: true },
      ].filter(Boolean),
    });
    if (v === 'roll') doRoll();
    else if (v === 'pay' || v === 'card') { act(() => leaveJail(g, v === 'card')); sfx.ok(); }
  }

  function act(fn) { const r = fn(); note(r.events); saveGame(); draw(); return r; }
  function note(events) {
    // Comprar o no se añade a la línea de la tirada («cae en X · compra X»); lo demás la sustituye.
    const follow = events[0] && (events[0].k === 'buy' || events[0].k === 'pass') && g.lastLine;
    const t = summary(g, events, !!follow);
    if (t) g.lastLine = follow ? `${g.lastLine} · ${t}` : t;
  }

  async function doRoll() {
    busy = true; sfx.pop();
    const p = current(g), from = p.pos;
    const res = roll(g);
    note(res.events);
    saveGame();
    // Dados que bailan un momento y ficha que avanza casilla a casilla.
    if (!reducedMotion()) {
      for (let k = 0; k < 6; k++) { rolling = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]; draw(); sfx.tick(); await wait(60); }
    }
    rolling = null;
    if (res.path.length && !reducedMotion()) {
      tokenAt = { [p.id]: from };
      for (const pos of res.path) { tokenAt[p.id] = pos; draw(); sfx.tap(); await wait(140); }
    }
    tokenAt = null; draw();
    await narrate(res.events);
    busy = false; draw();
    if (g.status === 'done') return finishGame();
    if (g.phase === 'buy') openBuy();
  }

  async function doEnd() {
    const res = endTurn(g); saveGame();
    await narrate(res.events);
    if (g.status === 'done') return finishGame();
    sfx.swap(); draw();
  }

  function openBuy() {
    if (g.phase !== 'buy') return;
    const i = g.pending.sq, q = square(g, i), p = current(g);
    const ok = canBuy(g);
    openSheet({
      title: 'Casilla libre', body: (() => {
        // Lo que decide la compra va arriba, antes de la tabla de alquileres.
        const card = squareCard(g, i);
        card.insertBefore(h('div', { class: 'data' },
          h('div', { class: 'r' }, h('span', null, 'Precio'), h('b', null, fmt(q.p))),
          h('div', { class: 'r' }, h('span', null, 'Tienes'), h('b', null, fmt(p.cash))),
          h('div', { class: 'r' }, h('span', null, 'Te quedarías con'), h('b', { style: { color: ok ? '#111' : 'var(--danger-ink)' } }, ok ? fmt(p.cash - q.p) : 'No te llega'))), card.children[1]);
        card.querySelector('.r.sep')?.remove();
        return card;
      })(),
      primary: { label: ok ? `Comprar por ${fmt(q.p)}` : 'No te llega', onClick: a => { if (!canBuy(g)) return; a.close(); sfx.ok(); vibrate(20); act(() => buy(g)); } },
      secondary: { label: 'No comprar', onClick: a => { a.close(); act(() => decline(g)); } },
    }).setPrimary(null, ok);
  }

  function gameMenu() {
    openAlert({
      title: 'Partida', menu: true,
      buttons: [
        { label: 'Terminar ahora (gana el más rico)', value: 'end' },
        { label: 'Salir y guardar', value: 'exit' },
        { label: 'Seguir jugando', value: null, cancel: true },
      ],
    }).then(async v => {
      if (v === 'exit') { keepAwake(false); closeAllOverlays(); go(home); }
      if (v === 'end') {
        const ok = await openAlert({ title: '¿Terminar la partida ya?', body: 'Gana quien tenga más patrimonio ahora mismo.',
          buttons: [{ label: 'Terminar', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }] });
        if (ok) { endNow(g); saveGame(); finishGame(); }
      }
    });
  }

  function finishGame() { keepAwake(false); closeAllOverlays(); document.querySelector('.toast')?.remove(); go(winnerScreen); }

  function openSquare(start) { squareSheet(g, start, { onSell: i => { act(() => sellStreet(g, current(g).id, i)); } }); }
  function openMine() { mineSheet(g, current(g).id, draw); }
  function openTrade() { tradeSheet(g, current(g).id, draw); }

  draw();
  return () => {};
}

// ---------- Contar lo que ha pasado ----------
/** Una línea con lo esencial de una acción, para el centro del tablero. */
function summary(g, events, bare = false) {
  const parts = [];
  let who = null, card = null;
  for (const e of events) {
    const sq = () => square(g, e.sq).n;
    if (!who && e.pid) who = nameOf(g, e.pid);
    if (e.k === 'land') { const t = square(g, e.sq).t; if (t !== 'carta' && t !== 'acomisaria') parts.push(`cae en ${sq()}`); }
    else if (e.k === 'salary') { if (card?.fx.to !== 0) parts.push(`cobra ${fmt(e.amount)} de la Salida`); }
    else if (e.k === 'rent') parts.push(`${e.unpaid ? 'debe' : 'paga'} ${fmt(e.amount)} a ${nameOf(g, e.to)}`);
    else if (e.k === 'tax') parts.push(`${e.unpaid ? 'debe' : 'paga'} ${fmt(e.amount)}`);
    else if (e.k === 'card') { card = DECKS[e.deck][e.idx]; const t = card.text.replace(/\.$/, ''); parts.push(`saca carta: ${t[0].toLowerCase()}${t.slice(1)}`); }
    else if (e.k === 'buy') parts.push(bare ? 'la compra' : `compra ${sq()}`);
    else if (e.k === 'pass') parts.push(bare ? 'no la compra' : `no compra ${sq()}`);
    else if (e.k === 'jail') parts.push('va a comisaría');
    else if (e.k === 'jailStay') parts.push('sigue en comisaría');
    else if (e.k === 'jailOut') parts.push('sale de comisaría');
    else if (e.k === 'bankrupt') parts.push('bancarrota');
  }
  if (!parts.length) return null;
  return bare ? parts.join(' · ') : `${who} ${parts.join(' · ')}`;
}

const nameOf = (g, id) => getPlayer(g, id)?.name || 'Jugador';
async function narrate(events) {
  const g = state.game;
  // Un aviso pequeño no debe tapar una alerta: si viene alguna, se quita antes.
  const big = new Set(['card', 'jail', 'liquidate', 'bankrupt', 'lastRound']);
  const alertAhead = i => events.slice(i).some(e => big.has(e.k));
  for (const [i, e] of events.entries()) {
    if (big.has(e.k)) document.querySelector('.toast')?.remove();
    if (alertAhead(i + 1) && (e.k === 'salary' || e.k === 'rent' || e.k === 'tax' || e.k === 'jailOut' || e.k === 'jailStay')) continue;
    const who = nameOf(g, e.pid);
    if (e.k === 'salary') { toast(`${who} pasa por la Salida: +${fmt(e.amount)}`); sfx.ok(); }
    else if ((e.k === 'rent' || e.k === 'tax') && e.unpaid) { /* lo cuenta la alerta de bancarrota */ }
    else if (e.k === 'rent') { toast(`${who} paga ${fmt(e.amount)} a ${nameOf(g, e.to)}`); sfx.nope(); }
    else if (e.k === 'tax') { toast(`${who} paga ${fmt(e.amount)} de ${square(g, e.sq).n}`); sfx.nope(); }
    else if (e.k === 'card') {
      sfx.pop();
      await openAlert({ title: `Carta de ${DECK_NAME[e.deck]}`, body: DECKS[e.deck][e.idx].text, buttons: [{ label: 'Vale', value: true, kind: 'primary' }] });
    } else if (e.k === 'jail') {
      sfx.buzz(); vibrate([60, 40, 60]);
      const why = e.why === 'dobles' ? 'Tres dobles seguidos.' : e.why === 'carta' ? 'Lo dice la carta.' : 'Has caído en «¡A comisaría!».';
      await openAlert({ title: `${who} va a comisaría`, body: `${why} Sales sacando dobles, pagando ${JAIL_FINE} o con una carta.`, buttons: [{ label: 'Vale', value: true, kind: 'primary' }] });
    } else if (e.k === 'jailOut') toast(e.how === 'dobles' ? `¡Dobles! ${who} sale de comisaría` : e.how === 'carta' ? `${who} usa la carta y sale` : `${who} paga ${JAIL_FINE} y sale`);
    else if (e.k === 'jailStay') toast(`${who} sigue en comisaría`);
    else if (e.k === 'liquidate') {
      await openAlert({ title: `${who} vende para poder pagar`, body: [e.houses ? `${e.houses} ${e.houses === 1 ? 'casa' : 'casas'}` : null, e.streets.length ? e.streets.map(i => square(g, i).n).join(', ') : null].filter(Boolean).join(' y ') + ` al banco por ${fmt(e.amount)}.`, buttons: [{ label: 'Vale', value: true, kind: 'primary' }] });
    } else if (e.k === 'bankrupt') {
      sfx.buzz();
      await openAlert({ title: `${who} está en bancarrota`, body: e.to ? `Lo que le quedaba pasa a ${nameOf(g, e.to)} y sus calles vuelven a estar libres.` : 'Sus calles vuelven a estar libres.', buttons: [{ label: 'Vale', value: true, kind: 'primary' }] });
    } else if (e.k === 'lastRound') {
      await openAlert({ title: 'Última ronda', body: `${who} ha completado las ${g.config.laps} vueltas. Al acabar esta ronda gana quien tenga más patrimonio.`, buttons: [{ label: 'Vale', value: true, kind: 'primary' }] });
    }
  }
}

// ---------- Tarjeta de una casilla ----------
export function squareCard(g, i) {
  const q = square(g, i), o = ownerOf(g, i);
  const rows = [];
  let head;
  if (q.t === 'calle') {
    const b = BARRIOS[q.g], t = rentTable(q), hs = housesOf(g, i);
    head = h('div', { class: 'ld-card', style: { background: b.color, color: b.ink } },
      h('span', { class: 'bz' }, b.name), h('span', { class: 'd fit nm' }, q.n));
    const line = (label, v, on) => h('div', { class: 'r' + (on ? ' on' : '') }, h('span', null, label), h('b', null, fmt(v)));
    rows.push(line('Alquiler', t.base, o && !hs && !ownsBarrio(g, o, q.g)), line('Con el barrio entero', t.barrio, o && !hs && ownsBarrio(g, o, q.g)));
    t.houses.forEach((v, k) => rows.push(line(k === 4 ? 'Con hotel' : `Con ${k + 1} ${k ? 'casas' : 'casa'}`, v, hs === k + 1)));
    rows.push(h('div', { class: 'r muted-r' }, h('span', null, 'Cada casa cuesta'), h('span', null, fmt(t.cost))));
  } else {
    head = h('div', { class: 'ld-card plain' }, h('span', { class: 'd fit nm', style: 'display:flex;align-items:center;gap:10px' }, icon(sqIcon(q)), q.n));
    const txt = {
      salida: 'Cobras 200 cada vez que pasas o caes aquí.',
      comisaria: `Si solo pasas, estás de visita. Si te traen, sales sacando dobles, pagando ${JAIL_FINE} o con una carta; al tercer intento pagas y sales.`,
      parking: 'Aquí no pasa nada. Descansa.',
      acomisaria: 'Vas directo a comisaría, sin pasar por la Salida.',
      impuesto: `Pagas ${q.amount} al banco.`,
      carta: `Robas una carta de ${DECK_NAME[q.deck]}: puede darte dinero, moverte o costarte caro.`,
      serv: 'Se cobra 4 veces lo que saque quien cae, o 10 veces si el dueño tiene las dos compañías.',
      metro: 'Cobra 25 si el dueño tiene una línea y 50 si tiene las dos.',
    }[q.t];
    rows.push(h('div', { style: 'font-size:15px;line-height:1.45' }, txt));
  }
  if (q.p) rows.push(o
    ? h('div', { class: 'r sep' }, h('span', null, 'Dueño'), h('b', null, nameOf(g, o) + (housesOf(g, i) ? ` · ${housesOf(g, i) === HOTEL ? 'hotel' : housesOf(g, i) + (housesOf(g, i) > 1 ? ' casas' : ' casa')}` : '')))
    : h('div', { class: 'r sep' }, h('span', null, 'Precio'), h('b', null, `${fmt(q.p)} · libre`)));
  if (o && q.t !== 'calle') rows.push(h('div', { class: 'r' }, h('span', null, 'Cobra ahora'), h('b', null, q.t === 'serv' ? `${rentOf(g, i, 1)} × tirada` : fmt(rentOf(g, i)))));
  return h('div', { class: 'stack', style: 'gap:12px' }, head, h('div', { class: 'data' }, rows));
}

function squareSheet(g, start, { onSell } = {}) {
  const n = boardOf(g).length;
  let i = start;
  const prev = () => (i - 1 + n) % n, next = () => (i + 1) % n;
  const nav = () => h('div', { class: 'ld-nav' },
    h('button', { class: 'icon-btn', 'aria-label': `Anterior: ${square(g, prev()).n}`, onClick: () => { i = prev(); refresh(); } }, icon('chev-left'), h('span', { class: 't' }, square(g, prev()).n)),
    h('button', { class: 'icon-btn nx', 'aria-label': `Siguiente: ${square(g, next()).n}`, onClick: () => { i = next(); refresh(); } }, h('span', { class: 't' }, square(g, next()).n), icon('chev-right')));
  const api = openSheet({ title: `Casilla ${i + 1} de ${n}`, body: [] });
  function refresh() {
    const me = current(g).id;
    const sell = onSell && g.status === 'playing' && canSellStreet(g, me, i)
      ? h('button', { class: 'btn ghost', style: 'margin-top:4px', onClick: async () => {
        const v = Math.round(square(g, i).p / 2);
        const ok = await openAlert({ title: `¿Vender ${square(g, i).n}?`, body: `El banco te da ${fmt(v)} y la calle vuelve a estar libre.`, buttons: [{ label: `Vender por ${fmt(v)}`, value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }] });
        if (ok) { onSell(i); api.close(); }
      } }, 'Vender al banco') : null;
    api.setTitle(`Casilla ${i + 1} de ${n}`);
    api.setBody([nav(), squareCard(g, i), sell]);
  }
  refresh();
}

// ---------- Mis calles ----------
function mineSheet(g, pid, redraw, readOnly = false) {
  const p = getPlayer(g, pid);
  const api = openSheet({ title: `Calles de ${p.name}`, body: [] });
  function refresh() {
    const mine = ownedBy(g, pid);
    const groups = Object.keys(BARRIOS).filter(gid => streetsOf(g, gid).some(i => mine.includes(i)));
    const others = mine.filter(i => square(g, i).t !== 'calle').sort((a, b) => square(g, a).t.localeCompare(square(g, b).t) || a - b);
    const blocks = groups.map(gid => {
      const ids = streetsOf(g, gid), full = ownsBarrio(g, pid, gid), b = BARRIOS[gid];
      const cost = houseCost(square(g, ids[0]));
      return h('div', { class: 'grp', style: 'padding:6px 14px 12px' },
        h('div', { class: 'rw', style: 'border:0;min-height:44px' }, h('span', { class: 'dot', style: { background: b.color, width: '12px', height: '12px' } }),
          h('b', null, b.name), h('span', { style: 'margin-left:auto;color:var(--sheet-muted);font-size:15px' }, `${ids.filter(i => mine.includes(i)).length} de ${ids.length}`)),
        ids.filter(i => mine.includes(i)).map(i => h('div', { class: 'rw', style: 'min-height:48px;font-size:16px' }, h('span', null, square(g, i).n),
          housesOf(g, i) === HOTEL ? h('span', { class: 'ld-hotel', style: 'margin-left:auto' }, 'Hotel')
            : h('span', { class: 'ld-hs', style: 'margin-left:auto' }, Array.from({ length: 4 }, (_, k) => h('i', { class: k < housesOf(g, i) ? 'on' : '' }))))),
        readOnly ? null : full ? h('div', { style: 'display:flex;gap:8px;padding-top:10px' },
          h('button', { class: 'btn ghost', style: 'flex:1', disabled: !canSellHouse(g, pid, gid), onClick: () => { sellHouse(g, pid, gid); saveGame(); sfx.tap(); refresh(); redraw(); } }, 'Vender casa'),
          h('button', { class: 'btn', style: 'flex:1', disabled: !canBuild(g, pid, gid), onClick: () => { build(g, pid, gid); saveGame(); sfx.ok(); refresh(); redraw(); } },
            ids.every(i => housesOf(g, i) === HOTEL) ? 'Todo con hotel' : `Construir · ${fmt(cost)}`))
          : h('div', { style: 'font-size:14px;color:var(--sheet-muted);padding-top:8px' }, 'Consigue el barrio entero para construir.'));
    });
    const rest = others.length ? h('div', { class: 'grp' }, others.map(i => h('div', { class: 'rw' }, icon(sqIcon(square(g, i))), h('span', null, square(g, i).n),
      h('span', { style: 'margin-left:auto;color:var(--sheet-muted);font-size:15px' }, `cobra ${square(g, i).t === 'serv' ? rentOf(g, i, 1) + ' × tirada' : fmt(rentOf(g, i))}`)))) : null;
    api.setBody(h('div', { class: 'form', style: 'gap:14px' },
      h('div', { class: 'data' }, h('div', { class: 'r' }, h('span', null, 'Dinero'), h('b', null, fmt(p.cash))), h('div', { class: 'r' }, h('span', null, 'Patrimonio'), h('b', null, fmt(worth(g, pid))))),
      mine.length ? [blocks, rest] : h('div', { style: 'text-align:center;color:var(--sheet-muted);padding:20px 0' }, readOnly ? 'Aún no tiene calles' : 'Aún no tienes calles'),
      mine.length && !readOnly ? h('div', { style: 'font-size:14px;color:var(--sheet-muted);text-align:center' }, 'Para vender una calle al banco, tócala en el tablero.') : null));
  }
  refresh();
}

// ---------- Tratos ----------
function tradeSheet(g, pid, redraw) {
  const others = alive(g).filter(p => p.id !== pid);
  if (!others.length) { toast('No queda nadie con quien tratar'); return; }
  const t = { from: pid, to: others[0].id, give: [], get: [], money: 0 };
  const A = getPlayer(g, pid);
  const api = openSheet({ title: 'Trato', body: [], primary: { label: 'Proponer trato', onClick: () => propose() } });
  const pickRow = (i, list) => {
    const on = list.includes(i), q = square(g, i);
    const busy = q.t === 'calle' && streetsOf(g, q.g).some(k => housesOf(g, k));
    const mark = q.t === 'calle' ? h('span', { class: 'dot', style: { background: BARRIOS[q.g].color, width: '12px', height: '12px' } }) : icon(sqIcon(q));
    if (busy) return h('div', { class: 'rw', style: 'color:var(--sheet-muted)' }, mark, h('span', null, q.n), h('span', { style: 'margin-left:auto;font-size:14px' }, 'con casas'));
    return h('div', { class: 'rw tap', role: 'button', tabindex: '0', 'aria-pressed': String(on), onClick: () => { on ? list.splice(list.indexOf(i), 1) : list.push(i); sfx.tap(); refresh(); } },
      mark, h('span', null, q.n), h('span', { class: 'ld-check' + (on ? ' on' : ''), style: 'margin-left:auto' }, on ? icon('check') : null));
  };
  const moneyRow = () => {
    const B = getPlayer(g, t.to);
    const step = d => { t.money = Math.max(-B.cash, Math.min(A.cash, t.money + d)); sfx.tap(); refresh(); };
    const lbl = t.money > 0 ? `${A.name} da ${fmt(t.money)}` : t.money < 0 ? `${B.name} da ${fmt(-t.money)}` : 'Sin dinero';
    return h('div', { class: 'grp' }, h('div', { class: 'rw', style: 'border:0' }, h('b', null, lbl),
      t.money ? h('button', { class: 'link', style: 'margin-left:auto;min-height:44px', onClick: () => { t.money = 0; sfx.tap(); refresh(); } }, 'Quitar') : null),
      h('div', { class: 'ld-money' },
        h('button', { class: 'btn', disabled: t.money >= A.cash, onClick: () => step(50) }, h('span', { class: 'who' }, A.name), h('span', { class: 'sub' }, 'pone 50')),
        h('button', { class: 'btn', disabled: -t.money >= B.cash, onClick: () => step(-50) }, h('span', { class: 'who' }, B.name), h('span', { class: 'sub' }, 'pone 50'))));
  };
  function refresh() {
    const B = getPlayer(g, t.to);
    const mine = ownedBy(g, pid), theirs = ownedBy(g, t.to);
    const prob = tradeProblem(g, t);
    api.setBody(h('div', { class: 'form', style: 'gap:16px' },
      others.length > 1 ? seg2(others.map(o => [o.id, o.name]), t.to, v => { t.to = v; t.get = []; t.money = 0; refresh(); }) : null,
      h('div', { class: 'field' }, h('div', { class: 'f-label' }, `${A.name} da`), mine.length ? h('div', { class: 'grp' }, mine.map(i => pickRow(i, t.give))) : h('div', { class: 'f-label' }, 'No tienes calles')),
      h('div', { class: 'field' }, h('div', { class: 'f-label' }, `${B.name} da`), theirs.length ? h('div', { class: 'grp' }, theirs.map(i => pickRow(i, t.get))) : h('div', { class: 'f-label' }, `${B.name} no tiene calles`)),
      h('div', { class: 'field' }, h('div', { class: 'f-label' }, 'Dinero'), moneyRow()),
      h('div', { class: 'data' },
        h('div', { class: 'r' }, h('span', null, A.name), h('span', null, `${fmt(A.cash)} → `, h('b', null, fmt(A.cash - t.money)))),
        h('div', { class: 'r' }, h('span', null, B.name), h('span', null, `${fmt(B.cash)} → `, h('b', null, fmt(B.cash + t.money))))),
      prob && (t.give.length || t.get.length || t.money) ? h('div', { style: 'color:var(--danger-ink);font-size:15px;text-align:center' }, prob) : null));
    api.setPrimary(`Proponer a ${B.name}`, !prob);
  }
  async function propose() {
    if (tradeProblem(g, t)) return;
    const B = getPlayer(g, t.to);
    const list = ids => ids.map(i => square(g, i).n).join(', ');
    const lines = [
      t.give.length ? `${A.name} da: ${list(t.give)}` : null,
      t.get.length ? `${B.name} da: ${list(t.get)}` : null,
      t.money ? `${t.money > 0 ? A.name : B.name} paga ${fmt(Math.abs(t.money))}` : null,
    ].filter(Boolean);
    const ok = await openAlert({ title: `${B.name}, ¿aceptas el trato?`, body: lines.join('. ') + '.',
      buttons: [{ label: 'Aceptar', value: true, kind: 'primary' }, { label: 'Rechazar', value: false, kind: 'ghost' }] });
    if (!ok) { toast(`${B.name} rechaza el trato`); return; }
    trade(g, t); saveGame(); sfx.ok(); api.close(); redraw();
    toast('Trato hecho');
  }
  refresh();
}
// Selector segmentado con desplazamiento lateral si hay muchos nombres.
function seg2(options, value, onPick) {
  return h('div', { class: 'seg full ld-seg', role: 'radiogroup' }, options.map(([v, label]) =>
    h('button', { class: v === value ? 'on' : '', role: 'radio', 'aria-checked': String(v === value), onClick: () => { sfx.tap(); onPick(v); } }, label)));
}

// ---------- Historial ----------
const describe = (g, e) => {
  const sq = i => square(g, i).n, who = nameOf(g, e.pid);
  switch (e.k) {
    case 'buy': return [who, `compra ${sq(e.sq)}`, -e.amount];
    case 'rent': return e.unpaid ? [who, `no puede pagar ${fmt(e.amount)} de alquiler a ${nameOf(g, e.to)} · ${sq(e.sq)}`, null] : [who, `paga alquiler a ${nameOf(g, e.to)} · ${sq(e.sq)}`, -e.amount];
    case 'tax': return e.unpaid ? [who, `no puede pagar ${fmt(e.amount)} de ${sq(e.sq)}`, null] : [who, sq(e.sq), -e.amount];
    case 'salary': return [who, 'pasa por la Salida', e.amount];
    case 'card': { const fx = DECKS[e.deck][e.idx].fx; return [who, `${DECK_NAME[e.deck]}: ${DECKS[e.deck][e.idx].text}`, fx.money || null]; }
    case 'build': return [who, `construye en ${sq(e.sq)} (${e.houses === HOTEL ? 'hotel' : e.houses + (e.houses > 1 ? ' casas' : ' casa')})`, -e.amount];
    case 'sellHouse': return [who, `vende una casa de ${sq(e.sq)}`, e.amount];
    case 'sellStreet': return [who, `vende ${sq(e.sq)} al banco`, e.amount];
    case 'liquidate': return [who, 'vende al banco para poder pagar', e.amount];
    case 'trade': return [who, [`trato con ${nameOf(g, e.to)}`, e.give.length ? `da ${e.give.map(sq).join(', ')}` : null, e.get.length ? `recibe ${e.get.map(sq).join(', ')}` : null].filter(Boolean).join(' · '), -e.money];
    case 'jail': return [who, 'va a comisaría', null];
    case 'jailOut': return [who, e.how === 'multa' ? 'paga y sale de comisaría' : e.how === 'dobles' ? 'sale de comisaría con dobles' : 'sale de comisaría con la carta', e.how === 'multa' ? -e.amount : null];
    case 'bankrupt': return [who, 'queda en bancarrota', null];
    default: return null;
  }
};

export function historyScreen(el, { back }) {
  const g = state.game;
  if (!g) return go(home);
  let query = '';
  const list = h('div', { class: 'stack', style: 'gap:9px' });
  const search = h('input', { class: 'input', id: 'ld-hist-search', placeholder: 'Buscar calle o jugador', autocomplete: 'off', style: 'background:var(--card);border-color:var(--card);color:#fff', hidden: true });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); render(); });
  put(el,
    h('div', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Volver', onClick: () => back() }, icon('arrow-left')),
      h('button', { class: 'icon-btn', 'aria-label': 'Buscar', onClick: () => { search.hidden = !search.hidden; if (!search.hidden) search.focus(); else { search.value = ''; query = ''; render(); } } }, icon('search'))),
    h('div', { class: 'd', style: 'font-size:40px;padding:0 2px' }, 'Historial'),
    search, list);
  const rounds = () => [...new Set(g.log.map(e => e.round))].sort((a, b) => b - a);
  const open = new Set([rounds()[0]]);
  function render() {
    const out = [];
    for (const rn of rounds()) {
      const rows = g.log.filter(e => e.round === rn).map(e => [e, describe(g, e)]).filter(([, d]) => d && (!query || (d[0] + ' ' + d[1]).toLowerCase().includes(query)));
      if (!rows.length) continue;
      const isOpen = open.has(rn) || !!query;
      out.push(h('button', { class: 'round-label', 'aria-expanded': String(isOpen), onClick: () => { open.has(rn) ? open.delete(rn) : open.add(rn); render(); } }, `Ronda ${rn}`, isOpen ? null : icon('chev-right')));
      if (isOpen) rows.reverse().forEach(([, [who, what, amount]]) => out.push(h('div', { class: 'row-card', style: 'flex-direction:column;align-items:stretch;gap:5px' },
        h('div', { style: 'display:flex;align-items:center;gap:8px' }, h('b', null, who),
          amount ? h('span', { class: 'd tnum', style: { marginLeft: 'auto', fontSize: '20px', color: amount > 0 ? 'var(--accent)' : '#fff' } }, (amount > 0 ? '+' : '−') + fmt(Math.abs(amount))) : null),
        h('div', { class: 'word-line', style: 'color:var(--muted)' }, what))));
    }
    list.replaceChildren(...(out.length ? out : [h('div', { class: 'muted', style: 'text-align:center;padding:30px 0' }, g.log.length ? 'Sin resultados' : 'Aún no ha pasado nada')]));
  }
  render();
}

// ---------- Final ----------
export function winnerScreen(el) {
  const g = state.game;
  if (!g) return go(home);
  keepAwake(false);
  const win = winners(g);
  const rk = ranking(g).filter(p => !win.includes(p));
  el.classList.add('stagger');
  put(el,
    h('div', { class: 'topbar' }, h('span', { class: 'screen-meta' }, 'Final'),
      h('button', { class: 'icon-btn', 'aria-label': 'Historial', onClick: () => go(historyScreen, { back: () => go(winnerScreen) }) }, icon('history'))),
    h('div', { class: 'team-card', style: { background: '#6EA8FF', color: '#071a38', flex: '1 0 auto' } },
      h('div', { style: 'font-size:17px;font-weight:600;opacity:.7;margin-bottom:4px' }, win.length > 1 ? 'Empate' : 'Gana'),
      h('div', { class: 'd fit', style: 'font-size:clamp(48px,15vw,68px)' }, win.map(p => p.name).join(' y ')),
      h('div', { class: 'd', style: 'font-size:28px;margin-top:6px' }, `${fmt(worth(g, win[0].id))} de patrimonio`)),
    rk.map(p => h('div', { class: 'muted', style: 'display:flex;justify-content:space-between;padding:0 6px;font-size:17px' }, h('span', null, p.name), h('span', { class: 'tnum' }, p.out ? 'Bancarrota' : fmt(worth(g, p.id))))),
    h('div', { class: 'stack' },
      h('button', { class: 'btn-l', onClick: () => { state.game = newGame(g.config, g.players.map(({ id, name }) => ({ id, name }))); saveGame(); startGame(); } }, 'Revancha'),
      h('button', { class: 'btn-c', onClick: () => { clearGame(); go(home); } }, 'Salir')),
  );
  if (!g.celebrated) {
    g.celebrated = true; saveGame();
    setTimeout(() => { sfx.win(); confetti(['#6EA8FF', '#FFD15C', '#fff', '#FF6B5B']); }, 250);
  }
}
