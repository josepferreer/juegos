// Marcador, empate, ganador, historial y corrección de turnos.
import { h, icon, dot, put } from '../../ui/dom.js';
import { go } from '../../core/router.js';
import { openSheet, openAlert, toast } from '../../ui/overlay.js';
import { sfx } from '../../core/sound.js';
import { confetti } from '../../ui/confetti.js';
import { state, saveGame, clearGame } from './state.js';
import {
  ranking, standings, getTeam, playerLabel, currentSlot, turnPoints, startExtraRound, acceptTie,
  settle, newGame,
} from './engine.js';
import { startTurn } from './flow.js';
import { home } from '../../screens/home.js';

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
const INK = '#170b07';
const metaRound = g => g.extraNo > 0 ? `Ronda extra${g.extraNo > 1 ? ' ' + g.extraNo : ''}` : `Ronda ${Math.min(g.roundNo, g.config.rounds)} · ${g.config.rounds}`;
const roundName = (g, rn) => {
  const extras = [...new Set(g.turns.filter(t => t.extra).map(t => t.roundNo))].sort((a, b) => a - b);
  const i = extras.indexOf(rn);
  return i < 0 ? `Ronda ${rn}` : i === 0 ? 'Ronda extra' : `Ronda extra ${i + 1}`;
};

export function scoreboard(el, opts = {}) {
  const g = state.game;
  if (!g) return go(home);
  el.classList.add('has-fab', 'stagger');
  const meta = opts.outcome === 'next-round' ? `Fin de la ronda ${g.roundNo - 1}` : g.status === 'playing' ? metaRound(g) : g.status === 'tie' ? 'Empate' : 'Final';

  const cards = ranking(g).map(r => {
    const num = h('span', { class: 'd tnum', style: 'font-size:44px' }, '0');
    requestAnimationFrame(() => countUp(num, r.points));
    return h('div', { class: 'team-card row', style: { background: r.team.color, color: INK } },
      h('span', { class: 'd fit', style: 'font-size:28px;min-width:0;flex:1' }, r.team.name), num);
  });

  let fabLabel = 'Ver ganador';
  if (g.status === 'playing') { const s = currentSlot(g); fabLabel = `Turno de ${playerLabel(g, s.teamId, s.playerId)}`; }
  else if (g.status === 'tie') fabLabel = 'Desempatar';
  const fabAction = () => { sfx.pop(); if (g.status === 'playing') startTurn(); else if (g.status === 'tie') tieAlert(); else go(winnerScreen); };

  put(el,
    h('div', { class: 'topbar' },
      h('span', { class: 'screen-meta' }, meta),
      h('button', { class: 'icon-btn', 'aria-label': 'Historial', onClick: () => go(historyScreen, { back: () => go(scoreboard) }) }, icon('history'))),
    cards,
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: fabAction }, fabLabel)),
  );
  if (g.status === 'tie') setTimeout(() => { if (el.isConnected) tieAlert(); }, 700);
}

export async function tieAlert() {
  const g = state.game;
  const res = standings(g);
  const tied = g.tied || res.winners;
  const last = res.steps[res.steps.length - 1];
  const scores = last ? last.scores : res.base;
  sfx.tie();
  const v = await openAlert({
    tone: 'info', icon: 'scale', title: '¡Empate!',
    data: tied.map(id => { const t = getTeam(g, id); return h('div', { class: 'r' }, h('span', null, dot(t.color), t.name), h('b', null, String(scores[id]))); }),
    buttons: [{ label: 'Ronda extra', value: 'extra', kind: 'primary' }, { label: 'Dejarlo así', value: 'tie', kind: 'ghost' }],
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
  const tot = res.totals;
  const others = ranking(g).filter(r => !res.winners.includes(r.team.id));

  const hero = isTie
    ? h('div', { class: 'team-card', style: { background: 'var(--card)', flex: '1 0 auto' } },
      h('div', { class: 'd fit', style: 'font-size:clamp(40px,12vw,54px)' }, winners.map(t => t.name).join(' y ')),
      h('div', { class: 'd', style: 'font-size:26px;margin-top:6px' }, `Empate · ${tot[winners[0].id]}`))
    : h('div', { class: 'team-card', style: { background: winners[0].color, color: INK, flex: '1 0 auto' } },
      h('div', { style: 'font-size:16px;font-weight:600;opacity:.7;margin-bottom:4px' }, 'Ganan'),
      h('div', { class: 'd fit', style: 'font-size:clamp(52px,16vw,72px)' }, winners[0].name),
      h('div', { class: 'd', style: 'font-size:28px;margin-top:6px' }, String(tot[winners[0].id])));

  el.classList.add('stagger');
  put(el,
    h('div', { class: 'topbar' }, h('span'),
      h('button', { class: 'icon-btn', 'aria-label': 'Historial', onClick: () => go(historyScreen, { back: () => go(winnerScreen) }) }, icon('history'))),
    hero,
    others.map(r => h('div', { class: 'muted', style: 'display:flex;justify-content:space-between;padding:0 6px;font-size:15px' }, h('span', null, r.team.name), h('span', { class: 'tnum' }, String(r.points)))),
    h('div', { class: 'stack' },
      h('button', { class: 'btn-l', onClick: () => { const teams = g.teams.map(({ tokens, ...t }) => t); state.game = newGame(g.config, teams); saveGame(); startTurn(); } }, 'Revancha'),
      h('button', { class: 'btn-c', onClick: () => { clearGame(); go(home); } }, 'Salir')),
  );
  if (!g.celebrated) {
    g.celebrated = true; saveGame();
    setTimeout(() => { sfx.win(); confetti(isTie ? winners.map(t => t.color).concat('#fff') : [winners[0].color, '#C8A8F0', '#fff', '#FFD15C']); }, 250);
  }
}

// ---------- Historial ----------
// El historial y las correcciones trabajan sobre un «contexto»: la partida de este móvil
// o, en el modo sala, la del anfitrión (que además la reparte a los demás al guardar).
const singleCtx = { get game() { return state.game; }, save: () => saveGame() };

export function historyScreen(el, { back, ctx = singleCtx }) {
  const g = ctx.game;
  if (!g) return go(home);
  let query = '';
  const rounds = () => [...new Set(g.turns.map(t => t.roundNo))].sort((a, b) => b - a);
  const open = new Set([rounds()[0]]);
  const list = h('div', { class: 'stack', style: 'gap:9px' });
  const search = h('input', { class: 'input', id: 'hist-search', placeholder: 'Buscar palabra', autocomplete: 'off', style: 'background:var(--card);border-color:var(--card);color:#fff', hidden: true });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); render(); });

  put(el,
    h('div', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Volver', onClick: () => back() }, icon('arrow-left')),
      h('button', { class: 'icon-btn', 'aria-label': 'Buscar', onClick: () => { search.hidden = !search.hidden; if (!search.hidden) search.focus(); else { search.value = ''; query = ''; render(); } } }, icon('search'))),
    h('div', { class: 'd', style: 'font-size:40px;padding:0 2px' }, 'Historial'),
    search, list,
  );

  function render() {
    const match = t => !query || t.cards.some(c => c.w.toLowerCase().includes(query));
    const out = [];
    for (const rn of rounds()) {
      const turns = g.turns.filter(t => t.roundNo === rn && match(t));
      if (!turns.length) continue;
      const isOpen = open.has(rn) || !!query;
      out.push(h('button', { class: 'round-label', 'aria-expanded': String(isOpen), onClick: () => { open.has(rn) ? open.delete(rn) : open.add(rn); render(); } },
        roundName(g, rn), isOpen ? null : icon('chev-right')));
      if (isOpen) turns.slice().reverse().forEach(t => out.push(turnRow(t)));
    }
    list.replaceChildren(...(out.length ? out : [h('div', { class: 'muted', style: 'text-align:center;padding:30px 0' }, g.turns.length ? 'Sin resultados' : 'Aún no hay turnos')]));
  }

  function turnRow(t) {
    const team = getTeam(g, t.teamId);
    const skipped = !t.cards.length; // turno saltado en la sala: no hay nada que corregir
    return h('div', { class: 'row-card', role: skipped ? null : 'button', tabindex: skipped ? null : '0', style: `flex-direction:column;align-items:stretch;gap:7px;${skipped ? '' : 'cursor:pointer'}`, onClick: skipped ? null : () => openCorrection(t, render, ctx) },
      h('div', { style: 'display:flex;align-items:center;gap:8px' }, dot(team.color), h('b', null, playerLabel(g, t.teamId, t.playerId)),
        t.edits ? h('span', { class: 'edited' }, icon('pencil')) : null,
        h('span', { class: 'd', style: 'margin-left:auto;font-size:20px' }, `+${turnPoints(t)}`)),
      skipped ? h('div', { class: 'muted', style: 'font-size:15px' }, 'Turno saltado') : h('div', { class: 'word-line' }, t.cards.map((c, i) => [i ? h('span', { class: 'sep' }, ' · ') : null,
        h('span', { class: c.ok === true ? 'ok' : c.ok === false ? 'x' : 'n' }, c.w)])));
  }

  render();
}

// ---------- Corregir turno ----------
export function openCorrection(turn, onSaved, ctx = singleCtx) {
  const g = ctx.game;
  const team = getTeam(g, turn.teamId);
  const name = playerLabel(g, turn.teamId, turn.playerId);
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
      h('div', { style: 'display:flex;align-items:center;gap:10px;padding:2px 4px 6px;font-size:15px' }, dot(team.color),
        h('b', null, name), h('span', { style: 'color:var(--sheet-muted);margin-left:auto' }, roundName(g, turn.roundNo))),
      h('div', { class: 'grp' }, draft.map((c, i) => {
        const diff = c.ok !== turn.cards[i].ok;
        const yes = h('button', { class: 'ok' + (c.ok === true ? ' on' : ''), 'aria-label': `${c.w}: acertada`, 'aria-pressed': String(c.ok === true) }, icon('check'));
        const no = h('button', { class: 'no' + (c.ok !== true ? ' on' : ''), 'aria-label': `${c.w}: no acertada`, 'aria-pressed': String(c.ok !== true) }, icon('x'));
        yes.addEventListener('click', () => { c.ok = true; sfx.tap(); refresh(); });
        no.addEventListener('click', () => { c.ok = turn.cards[i].ok === null ? null : false; sfx.tap(); refresh(); });
        return h('div', { class: 'rw' + (diff ? ' changed' : ''), style: diff ? 'background:#fffbef;margin:0 -14px;padding:4px 14px' : null },
          h('div', { style: `min-width:0;flex:1;font-weight:600;${c.ok ? '' : 'color:#aaa;text-decoration:line-through'}` }, c.w),
          c.h ? h('span', { class: 'hard-dot on', 'aria-label': 'Difícil, vale 2' }) : null,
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
    ctx.save(); sfx.ok(); api.close();
    toast('Corrección guardada', { label: 'Deshacer', onClick: () => {
      Object.assign(turn, { cards: snapshot.cards, edits: snapshot.edits, delta: snapshot.delta });
      Object.assign(g, { status: snapshot.status, tied: snapshot.tied, acceptedTie: snapshot.acceptedTie, celebrated: snapshot.celebrated });
      ctx.save(); onSaved?.();
    } });
    onSaved?.();
  }
}

