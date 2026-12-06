// Marcador, empate, ganador, historial y corrección de turnos.
import { h, icon, dot, put } from '../../ui/dom.js';
import { go } from '../../core/router.js';
import { openSheet, openAlert, toast } from '../../ui/overlay.js';
import { sfx } from '../../core/sound.js';
import { confetti } from '../../ui/confetti.js';
import { state, saveGame, clearGame } from './state.js';
import {
  ranking, standings, getTeam, playerLabel, currentSlot, turnPoints, startExtraRound, acceptTie,
  settle, bestActor, newGame,
} from './engine.js';
import { startTurn, roundLabel } from './flow.js';
import { home } from '../../screens/home.js';

const ptsLabel = n => (n === 1 ? '1 punto' : `${n} puntos`);
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

function countUp(el, to) {
  const from = 0, t0 = performance.now(), dur = 700;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    el.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- Marcador ----------
export function scoreboard(el, opts = {}) {
  const g = state.game;
  if (!g) return go(home);
  el.classList.add('has-fab', 'stagger');
  const rk = ranking(g);
  const max = Math.max(1, ...rk.map(r => r.points));
  const pill = opts.outcome === 'next-round' ? `Fin de la ronda ${g.roundNo - 1}` : g.status === 'playing' ? roundLabel(g) : 'Partida terminada';

  const rows = rk.map(r => {
    const num = h('span', { class: 'd tnum', style: 'margin-left:auto;font-size:26px' }, '0');
    const fill = h('i', { style: { width: '0%', background: r.team.color, transition: 'width .8s cubic-bezier(.2,.8,.2,1)' } });
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = `${(r.points / max) * 100}%`; countUp(num, r.points); }));
    return h('div', { class: 'score-row' },
      h('div', { style: 'display:flex;align-items:center;gap:9px;font-size:15px' }, dot(r.team.color), r.team.name, num),
      h('div', { class: 'bar' }, fill));
  });

  let next = null;
  if (g.status === 'playing') {
    const s = currentSlot(g);
    const t = getTeam(g, s.teamId);
    next = h('div', { class: 'row-card', style: 'padding:14px' },
      h('span', { class: 'avatar', style: { color: t.color } }, playerLabel(g, s.teamId, s.playerId).charAt(0).toUpperCase()),
      h('div', { style: 'min-width:0' },
        h('div', { class: 'muted', style: 'font-size:12px' }, 'Siguiente turno'),
        h('div', { style: 'font-size:15px;margin-top:2px' }, `${t.name} · actúa `, h('b', null, playerLabel(g, s.teamId, s.playerId)))));
  }

  const fabLabel = { playing: 'Siguiente turno', tie: 'Resolver el empate', done: 'Ver ganador' }[g.status];
  const fabAction = () => { sfx.pop(); if (g.status === 'playing') startTurn(); else if (g.status === 'tie') tieAlert(); else go(winnerScreen); };

  put(el, 
    h('div', { class: 'topbar' },
      h('span', { class: 'title-pill' }, pill),
      h('button', { class: 'icon-btn', 'aria-label': 'Historial', onClick: () => go(historyScreen, { back: () => go(scoreboard) }) }, icon('history'))),
    h('div', { class: 'd', style: 'font-size:44px;padding:0 2px' }, 'Marcador'),
    h('div', { class: 'card', style: 'display:flex;flex-direction:column;gap:18px' }, rows),
    next,
    g.status === 'playing' && g.extraNo > 0
      ? h('div', { class: 'muted', style: 'font-size:13px;line-height:1.45;padding:0 4px' }, 'Ronda extra: gana el equipo que más puntos haga en esta ronda.')
      : null,
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab', onClick: fabAction }, h('span', { class: 'ball' }, icon(g.status === 'done' ? 'trophy' : 'arrow-right')), fabLabel)),
  );
  if (g.status === 'tie') setTimeout(() => { if (el.isConnected) tieAlert(); }, 700);
}

export async function tieAlert() {
  const g = state.game;
  const res = standings(g);
  const tied = g.tied || res.winners;
  const last = res.steps[res.steps.length - 1];
  const scores = last ? last.scores : res.base;
  const p = scores[tied[0]];
  sfx.tie();
  const v = await openAlert({
    tone: 'info', icon: 'scale',
    title: last ? '¡Empate también en la ronda extra!' : `¡Empate a ${p} puntos!`,
    data: tied.map(id => { const t = getTeam(g, id); return h('div', { class: 'r' }, h('span', null, dot(t.color), t.name), h('b', null, String(scores[id]))); }),
    body: 'En la ronda extra actúan todos los jugadores de los equipos empatados. Gana el que más puntos haga en ella.',
    buttons: [{ label: 'Jugar ronda extra', value: 'extra', kind: 'primary' }, { label: 'Dejarlo en empate', value: 'tie', kind: 'ghost' }],
  });
  if (v === 'extra') { startExtraRound(g); saveGame(); startTurn(); }
  else if (v === 'tie') { acceptTie(g); saveGame(); go(winnerScreen); }
}

// ---------- Ganador ----------
export function winnerScreen(el) {
  const g = state.game;
  if (!g) return go(home);
  if (g.status === 'tie') return go(scoreboard);
  const res = standings(g);
  const winners = res.winners.map(id => getTeam(g, id));
  const isTie = winners.length > 1;
  const rk = ranking(g);
  const tot = res.totals;
  const actor = bestActor(g);

  const hero = isTie
    ? h('div', { class: 'card', style: 'text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px;padding:26px 18px' },
      h('span', { class: 'accent', style: 'font-size:34px' }, icon('scale')),
      h('span', { style: 'font-weight:600' }, 'Empate'),
      h('div', { class: 'd', style: 'font-size:clamp(30px,9vw,40px)' }, winners.map(t => t.name).join(' y ')),
      h('div', { style: 'display:flex;gap:8px' }, winners.map(t => dot(t.color))))
    : h('div', { class: 'card', style: { background: winners[0].color, color: '#170b07', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', padding: '26px 18px' } },
      h('span', { style: 'font-size:38px' }, icon('trophy')),
      h('span', { style: 'font-weight:600;margin-top:4px' }, 'Ganan'),
      h('div', { class: 'd', style: 'font-size:clamp(42px,13vw,56px)' }, winners[0].name),
      h('div', { class: 'd', style: 'font-size:24px' }, ptsLabel(tot[winners[0].id])));

  const others = rk.filter(r => !res.winners.includes(r.team.id));
  el.classList.add('stagger');
  put(el, 
    h('div', { class: 'topbar' },
      h('span', { class: 'title-pill' }, 'Fin de la partida'),
      h('button', { class: 'icon-btn', 'aria-label': 'Historial', onClick: () => go(historyScreen, { back: () => go(winnerScreen) }) }, icon('history'))),
    hero,
    h('div', { class: 'stack', style: 'gap:9px' },
      isTie ? winners.map(t => h('div', { class: 'row-card' }, dot(t.color), t.name, h('span', { class: 'end d', style: 'font-size:20px' }, String(tot[t.id])))) : null,
      others.map(r => h('div', { class: 'row-card' },
        h('span', { class: 'muted tnum' }, String(rk.indexOf(r) + 1)), dot(r.team.color), r.team.name,
        h('span', { class: 'end d', style: 'font-size:20px' }, String(r.points)))),
      actor ? h('div', { class: 'row-card' }, h('span', { class: 'accent' }, icon('star')), `Mejor actor: ${actor.name}`, h('span', { class: 'end muted' }, ptsLabel(actor.points))) : null),
    h('div', { style: 'flex:1' }),
    h('div', { class: 'stack' },
      h('button', { class: 'btn-l', onClick: () => { const teams = g.teams.map(({ tokens, ...t }) => t); state.game = newGame(g.config, teams); saveGame(); startTurn(); } }, 'Revancha'),
      h('button', { class: 'btn-c', onClick: () => { clearGame(); go(home); } }, 'Volver a juegos')),
  );
  if (!g.celebrated) {
    g.celebrated = true; saveGame();
    setTimeout(() => { sfx.win(); confetti(isTie ? winners.map(t => t.color).concat('#fff') : [winners[0].color, '#C8A8F0', '#fff', '#FFD15C']); }, 250);
  }
}

// ---------- Historial ----------
export function historyScreen(el, { back }) {
  const g = state.game;
  if (!g) return go(home);
  let filter = 'all', query = '';
  const liveRound = g.status === 'playing' ? g.roundNo : null;
  const rounds = () => [...new Set(g.turns.map(t => t.roundNo))].sort((a, b) => b - a);
  const open = new Set([rounds()[0]]);
  const scoreBox = h('div', { class: 'mini-score' });
  const filters = h('div', { class: 'filters' });
  const list = h('div', { class: 'stack', style: 'gap:10px' });
  const search = h('input', { class: 'input', id: 'hist-search', placeholder: 'Buscar una palabra', autocomplete: 'off', style: 'background:var(--card);border-color:var(--card);color:#fff', hidden: true });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); render(); });

  put(el, 
    h('div', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Volver', onClick: () => back() }, icon('arrow-left')),
      h('span', { class: 'title-pill' }, 'Historial'),
      h('button', { class: 'icon-btn', 'aria-label': 'Buscar', onClick: () => { search.hidden = !search.hidden; if (!search.hidden) search.focus(); else { search.value = ''; query = ''; render(); } } }, icon('search'))),
    search,
    h('div', { style: 'display:flex;justify-content:space-between;align-items:flex-end;padding:0 2px' },
      h('div', { class: 'd', style: 'font-size:40px' }, 'Historial'),
      h('span', { class: 'muted', style: 'font-size:12px;margin-bottom:8px' }, `${rounds().length} ${rounds().length === 1 ? 'ronda' : 'rondas'} · ${g.turns.length} turnos`)),
    scoreBox, filters, list,
  );

  function render() {
    scoreBox.replaceChildren(...ranking(g).map(r => h('div', null, dot(r.team.color), h('span', { class: 'nm' }, r.team.name), h('b', null, String(r.points)))));
    const edited = g.turns.some(t => t.edits);
    const fl = [['all', 'Todos', null], ...g.teams.map(t => [t.id, t.name, t.color]), ...(edited ? [['edited', 'Corregidos', 'pencil']] : [])];
    filters.replaceChildren(...fl.map(([id, label, c]) => h('button', { class: 'chip' + (filter === id ? ' light' : ''), onClick: () => { filter = id; sfx.tap(); render(); } },
      c === 'pencil' ? icon('pencil') : c ? dot(c) : null, label)));

    const match = t => (filter === 'all' || (filter === 'edited' ? t.edits : t.teamId === filter)) && (!query || t.cards.some(c => c.w.toLowerCase().includes(query)));
    const blocks = rounds().map(rn => {
      const turns = g.turns.filter(t => t.roundNo === rn);
      const shown = turns.filter(match);
      if (!shown.length) return null;
      const isOpen = open.has(rn) || filter !== 'all' || query;
      const extra = turns[0]?.extra;
      const sum = {};
      turns.forEach(t => { sum[t.teamId] = (sum[t.teamId] || 0) + turnPoints(t); });
      const head = h('div', { class: 'round-head', role: 'button', tabindex: '0', 'aria-expanded': String(!!isOpen), onClick: () => { open.has(rn) ? open.delete(rn) : open.add(rn); render(); } },
        h('span', { class: 'd', style: 'font-size:20px' }, extra ? 'Ronda extra' : `Ronda ${rn}`),
        rn === liveRound ? h('span', { class: 'tag-now' }, 'En juego') : null,
        turns.some(t => t.edits) ? h('span', { class: 'edited' }, icon('pencil')) : null,
        h('span', { class: 'sum' }, Object.entries(sum).map(([id, p]) => h('span', null, dot(getTeam(g, id)?.color || '#888'), String(p)))),
        h('span', { class: 'chev' }, icon('chev-down')));
      return h('div', { class: 'round-block' + (isOpen ? ' open' : '') }, head, isOpen ? shown.slice().reverse().map(turnRow) : null);
    }).filter(Boolean);
    list.replaceChildren(...(blocks.length ? blocks : [h('div', { class: 'card muted', style: 'text-align:center' },
      g.turns.length ? 'Ningún turno coincide con el filtro.' : 'Todavía no se ha jugado ningún turno.')]));
  }

  function turnRow(t) {
    const team = getTeam(g, t.teamId);
    const name = playerLabel(g, t.teamId, t.playerId);
    return h('div', { class: 'turn-row', role: 'button', tabindex: '0', onClick: () => openCorrection(t, render) },
      h('span', { class: 'avatar', style: { color: team.color } }, name.charAt(0).toUpperCase()),
      h('div', { style: 'flex:1;min-width:0' },
        h('div', null, name, h('span', { class: 'muted' }, ` · ${team.name}`)),
        h('div', { class: 'words' }, t.cards.map(c => h('span', { class: c.ok === true ? '' : c.ok === false ? 'x' : 'n' }, c.w))),
        t.edits ? h('div', { class: 'edited', style: 'margin-top:7px' }, icon('pencil'), `Corregido: ${t.delta > 0 ? '+' : ''}${t.delta}`) : null),
      h('span', { class: 'd', style: 'font-size:20px' }, `+${turnPoints(t)}`));
  }

  render();
}

// ---------- Corregir turno ----------
export function openCorrection(turn, onSaved) {
  const g = state.game;
  const team = getTeam(g, turn.teamId);
  const name = playerLabel(g, turn.teamId, turn.playerId);
  const guessers = team.players.filter(p => p.id !== turn.playerId).map(p => playerLabel(g, team.id, p.id));
  const guessText = guessers.length === 1 ? `adivinaba ${guessers[0]}` : `adivinaban ${guessers.slice(0, -1).join(', ')} y ${guessers.at(-1)}`;
  let draft = turn.cards.map(c => ({ ...c }));
  const changed = () => draft.some((c, i) => c.ok !== turn.cards[i].ok);
  const rankOf = (game, id) => ranking(game).findIndex(r => r.team.id === id) + 1;
  const simulate = () => {
    const sim = JSON.parse(JSON.stringify(g));
    sim.turns.find(t => t.id === turn.id).cards = draft.map(c => ({ ...c }));
    return sim;
  };

  const body = () => {
    const sim = simulate();
    const oldTot = ranking(g).find(r => r.team.id === team.id).points;
    const newTot = ranking(sim).find(r => r.team.id === team.id).points;
    const r0 = rankOf(g, team.id), r1 = rankOf(sim, team.id);
    return [
      h('div', { style: 'display:flex;align-items:center;gap:12px;padding:2px 2px 6px' },
        h('span', { class: 'avatar', style: { width: '44px', height: '44px', background: '#f1f1f1', color: '#111', fontSize: '17px', boxShadow: `inset 0 0 0 3px ${team.color}` } }, name.charAt(0).toUpperCase()),
        h('div', null, h('div', { style: 'font-weight:600;font-size:15px' }, `${name} · ${team.name}`),
          h('div', { class: 'rw', style: 'min-height:0;border:0;padding:0' }, h('span', { class: 'sub' }, `${turn.extra ? 'Ronda extra' : `Ronda ${turn.roundNo}`} · ${guessText}`)))),
      h('div', { style: 'display:flex;justify-content:space-between;padding:0 4px;font-size:12px;color:var(--sheet-muted)' },
        h('span', null, 'Carta'), h('span', { style: 'display:flex;gap:28px;padding-right:20px' }, h('span', null, 'Sí'), h('span', null, 'No'))),
      h('div', { class: 'grp' }, draft.map((c, i) => {
        const diff = c.ok !== turn.cards[i].ok;
        const yes = h('button', { class: 'ok' + (c.ok === true ? ' on' : ''), 'aria-label': `${c.w}: acertada`, 'aria-pressed': String(c.ok === true) }, icon('check'));
        const no = h('button', { class: 'no' + (c.ok !== true ? ' on' : ''), 'aria-label': `${c.w}: no acertada`, 'aria-pressed': String(c.ok !== true) }, icon('x'));
        yes.addEventListener('click', () => { c.ok = true; sfx.tap(); refresh(); });
        no.addEventListener('click', () => { c.ok = turn.cards[i].ok === null ? null : false; sfx.tap(); refresh(); });
        return h('div', { class: 'rw' + (diff ? ' changed' : ''), style: diff ? 'background:#fffbef;margin:0 -14px;padding:4px 14px' : null },
          h('div', { style: 'min-width:0;flex:1' },
            h('div', { style: `font-weight:600;${c.ok ? '' : 'color:#aaa;text-decoration:line-through'}` }, c.w),
            h('div', { class: 'sub' }, `${ptsLabel(c.h ? 2 : 1)}${turn.cards[i].ok === null ? ' · sin jugar' : ''}`, diff ? h('span', { style: 'color:var(--warn-ink);font-weight:600' }, ' · cambiada') : null)),
          h('div', { class: 'yn' }, yes, no));
      })),
      h('div', { class: 'data' },
        h('div', { class: 'r' }, h('span', null, dot(team.color), team.name),
          h('span', null, oldTot !== newTot ? [h('span', { style: 'color:#999' }, String(oldTot)), ' ', icon('arrow-right'), ' '] : null,
            h('b', { style: { color: newTot < oldTot ? 'var(--danger-ink)' : newTot > oldTot ? '#1d8a4f' : '#111' } }, String(newTot)))),
        h('div', { class: 'r' }, h('span', { style: 'color:#888' }, 'Posición'),
          h('span', { style: r0 === r1 ? 'color:#888' : 'color:var(--warn-ink);font-weight:600' }, r0 === r1 ? `${r0}.º, sin cambios` : `${r0}.º → ${r1}.º`))),
    ];
  };

  const api = openSheet({
    title: 'Corregir turno', body: body(),
    primary: { label: 'Guardar corrección', onClick: save },
    secondary: { label: 'Descartar cambios', onClick: () => { draft = turn.cards.map(c => ({ ...c })); refresh(); } },
  });
  function refresh() { api.setBody(body()); api.setPrimary(null, changed()); api.secondaryBtn.disabled = !changed(); }
  refresh();

  async function save() {
    if (!changed()) return;
    const finished = g.status === 'done' || g.status === 'tie';
    if (finished) {
      const before = standings(g).winners, after = standings(simulate()).winners;
      if (!sameSet(before, after)) {
        const totB = standings(g).totals, totA = standings(simulate()).totals;
        const ids = [...new Set([...before, ...after])];
        const single = after.length === 1;
        const ok = await openAlert({
          tone: 'warn', icon: 'alert',
          title: single ? 'Esta corrección cambia el ganador' : 'Esta corrección deja un empate',
          data: ids.map(id => { const t = getTeam(g, id); return h('div', { class: 'r' }, h('span', null, dot(t.color), t.name),
            h('span', null, totB[id] !== totA[id] ? [h('span', { style: 'color:#999' }, String(totB[id])), ' ', icon('arrow-right'), ' '] : null, h('b', null, String(totA[id])))); }),
          body: single ? `Si guardas, gana ${getTeam(g, after[0]).name}.` : 'Si guardas, podréis jugar una ronda extra para desempatar.',
          buttons: [{ label: single ? 'Guardar y cambiar ganador' : 'Guardar', value: true, kind: 'primary' }, { label: 'Cancelar', value: false, kind: 'ghost' }],
        });
        if (!ok) return;
      }
    }
    const snapshot = { cards: turn.cards, edits: turn.edits, delta: turn.delta, status: g.status, tied: g.tied, acceptedTie: g.acceptedTie, celebrated: g.celebrated };
    const oldPts = turnPoints(turn);
    turn.cards = draft.map(c => ({ ...c }));
    turn.edits = (turn.edits || 0) + 1;
    turn.delta = (turn.delta || 0) + turnPoints(turn) - oldPts;
    if (finished) {
      const prevWinners = standings({ ...g, turns: g.turns.map(t => t.id === turn.id ? { ...t, cards: snapshot.cards } : t) }).winners;
      g.status = 'done';
      settle(g);
      if (!sameSet(prevWinners, standings(g).winners)) g.celebrated = false;
    }
    saveGame(); sfx.ok(); api.close();
    toast('Corrección guardada', { label: 'Deshacer', onClick: () => {
      Object.assign(turn, { cards: snapshot.cards, edits: snapshot.edits, delta: snapshot.delta });
      Object.assign(g, { status: snapshot.status, tied: snapshot.tied, acceptedTie: snapshot.acceptedTie, celebrated: snapshot.celebrated });
      saveGame(); onSaved?.();
    } });
    onSaved?.();
  }
}

