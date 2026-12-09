// Hojas de preparación: nueva partida, equipos, editar equipo y categorías.
import { h, icon, dot } from '../../ui/dom.js';
import { openSheet, openAlert, toast } from '../../ui/overlay.js';
import { sfx } from '../../core/sound.js';
import { state, saveSetup, saveGame } from './state.js';
import { CATEGORIES } from './words.js';
import {
  newGame, newTeam, poolSize, playerDisplay, TEAM_COLORS, MIN_TEAMS, MAX_TEAMS, MIN_PLAYERS, MAX_PLAYERS,
  MIN_ROUNDS, MAX_ROUNDS,
} from './engine.js';
import { startTurn } from './flow.js';
import { load, save } from '../../core/store.js';
import { createRoom } from '../../sala/screens.js';
import { home } from '../../screens/home.js';

const fmt = n => n.toLocaleString('es-ES');

function seg(options, value, onPick, full = false) {
  const wrap = h('div', { class: full ? 'seg full' : 'seg', role: 'radiogroup' });
  options.forEach(([v, label]) => {
    const b = h('button', { class: v === value ? 'on' : '', role: 'radio', 'aria-checked': String(v === value) }, label);
    b.addEventListener('click', () => {
      [...wrap.children].forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
      b.classList.add('on'); b.setAttribute('aria-checked', 'true'); sfx.tap(); onPick(v);
    });
    wrap.append(b);
  });
  return wrap;
}

function stepper(value, min, max, onChange) {
  const val = h('span', { class: 'tnum', style: 'min-width:14px;text-align:center' }, String(value));
  const minus = h('button', { 'aria-label': 'Menos' }, icon('minus'));
  const plus = h('button', { 'aria-label': 'Más' }, icon('plus'));
  const sync = () => { val.textContent = value; minus.disabled = value <= min; plus.disabled = value >= max; };
  minus.addEventListener('click', () => { if (value > min) { value--; sync(); sfx.tap(); onChange(value); } });
  plus.addEventListener('click', () => { if (value < max) { value++; sync(); sfx.tap(); onChange(value); } });
  sync();
  return h('div', { class: 'stepper' }, minus, val, plus);
}

const navRow = (label, value, onClick) => h('div', { class: 'rw tap', role: 'button', tabindex: '0', onClick },
  h('span', { class: 'lbl' }, label), h('span', { class: 'end' }, h('span', { class: 'v' }, value), icon('chev-right')));

const field = (label, control) => h('div', { class: 'field' }, h('div', { class: 'f-label' }, label), control);

const LEVELS = [['easy', 'Fácil'], ['mix', 'Mix'], ['hard', 'Difícil']];
const activeCats = () => state.config.cats.filter(id => id !== 'mis' || state.myWords.length).length;
const totalCats = () => CATEGORIES.length + (state.myWords.length ? 1 : 0);

/** Resumen corto de «Más opciones» para que quepa en una línea: dificultad y categorías. */
function moreSummary() {
  const n = activeCats();
  return `${LEVELS.find(([v]) => v === state.config.level)?.[1] || 'Mix'} · ${n} ${n === 1 ? 'categoría' : 'categorías'}`;
}

// ---------- Nueva partida ----------
export function openNewGame() {
  const c = state.config;
  let mode = load('mimica:mode', 'single');
  const nameIn = h('input', { class: 'input', id: 'host-name', value: load('sala:name', ''), maxlength: '20', placeholder: 'Tu nombre', autocomplete: 'given-name', style: 'border:0;background:transparent;padding:12px 0;text-align:right;width:60%;margin-left:auto' });
  const teamRow = t => h('div', { class: 'rw tap team-rw', role: 'button', tabindex: '0', onClick: () => openTeamEditor(t, refresh) },
    dot(t.color),
    h('div', { style: 'min-width:0' }, h('div', { class: 'nm' }, t.name),
      // En modo sala cada uno elige equipo desde su móvil: aquí no hay jugadores que enseñar.
      mode === 'sala' ? null : h('div', { class: 'sub' }, t.players.map((_, i) => playerDisplay(t, i)).join(', '))),
    h('span', { class: 'end' }, icon('chev-right')));
  const body = () => h('div', { class: 'form' },
    seg([['single', 'Un móvil'], ['sala', 'Sala']], mode, v => { mode = v; save('mimica:mode', v); refresh(); }, true),
    mode === 'sala' ? h('div', { class: 'grp' }, h('div', { class: 'rw' }, h('span', null, 'Tu nombre'), nameIn)) : null,
    field('Equipos', h('div', { class: 'grp' },
      state.teams.map(teamRow),
      state.teams.length < MAX_TEAMS
        ? h('div', { class: 'rw tap', role: 'button', tabindex: '0', onClick: () => openTeamEditor(null, refresh) }, h('span', { class: 'link' }, icon('plus'), 'Añadir equipo'))
        : null)),
    field('Tiempo por turno', seg([[30, '30 s'], [45, '45 s'], [60, '60 s'], [90, '90 s']], c.time, v => { c.time = v; saveSetup(); }, true)),
    field('Cartas por turno', seg([[4, '4'], [6, '6'], [8, '8'], [0, 'Sin límite']], c.cards, v => { c.cards = v; saveSetup(); }, true)),
    h('div', { class: 'grp' },
      h('div', { class: 'rw' }, h('span', null, 'Rondas'), stepper(c.rounds, MIN_ROUNDS, MAX_ROUNDS, v => { c.rounds = v; saveSetup(); })),
      navRow('Más opciones', moreSummary(), () => openMoreOptions(refresh))),
  );
  const api = openSheet({
    title: 'Nueva partida', body: body(),
    primary: { label: mode === 'sala' ? 'Crear sala' : 'Empezar', onClick: () => start() },
  });
  function refresh() { const top = api.body.scrollTop; api.setBody(body()); api.body.scrollTop = top; api.setPrimary(mode === 'sala' ? 'Crear sala' : 'Empezar'); }

  let creating = false;
  async function start() {
    const pool = poolSize(c, state.myWords);
    if (pool < 10) { toast('Activa más categorías: hay muy pocas palabras'); return; }
    if (mode === 'sala') {
      const name = nameIn.value.trim();
      if (!name) { toast('Escribe tu nombre'); nameIn.focus(); return; }
      if (creating) return;
      creating = true; api.setPrimary('Creando sala…', false);
      save('sala:name', name);
      try { await createRoom(name, home); api.close(); }
      catch { toast('No se ha podido crear la sala. Revisa la conexión.'); api.setPrimary('Crear sala', true); }
      creating = false;
      return;
    }
    if (state.game && state.game.status !== 'done') {
      const ok = await openAlert({
        tone: 'danger', icon: 'door', title: '¿Empezar una partida nueva?',
        body: 'Se perderán el marcador y el historial de la partida en curso. No se puede deshacer.',
        buttons: [{ label: 'Empezar de nuevo', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }],
      });
      if (!ok) return;
    }
    state.game = newGame(c, state.teams);
    saveGame();
    api.close();
    startTurn();
  }
}

// ---------- Más opciones ----------
export function openMoreOptions(onChange) {
  const c = state.config;
  const body = () => h('div', { class: 'form' },
    field('Dificultad', seg(LEVELS, c.level, v => { c.level = v; saveSetup(); onChange?.(); }, true)),
    field('Pases por turno', seg([[0, 'Sin límite'], [1, '1'], [2, '2'], [3, '3']], c.passLimit, v => { c.passLimit = v; saveSetup(); onChange?.(); }, true)),
    h('div', { class: 'grp' }, navRow('Categorías', activeCats() === totalCats() ? 'Todas' : `${activeCats()} de ${totalCats()}`, () => openCategories(refresh))),
  );
  const api = openSheet({ title: 'Más opciones', back: true, body: body(), primary: { label: 'Listo', onClick: a => a.close() } });
  function refresh() { api.setBody(body()); onChange?.(); }
}

// ---------- Editar / crear equipo ----------
export function openTeamEditor(team, onChange) {
  const isNew = !team;
  const draft = JSON.parse(JSON.stringify(team || newTeam(state.teams)));
  const others = state.teams.filter(t => t.id !== draft.id);

  const nameInput = h('input', { class: 'input', id: 'team-name', value: draft.name, maxlength: '24', placeholder: 'Nombre del equipo', autocomplete: 'off' });
  nameInput.addEventListener('input', () => { draft.name = nameInput.value; });

  const colors = h('div', { class: 'colors', role: 'radiogroup', 'aria-label': 'Color' });
  function renderColors() {
    colors.replaceChildren(...TEAM_COLORS.map(col => {
      const taken = others.some(t => t.color === col);
      const b = h('button', { class: col === draft.color ? 'on' : '', style: { background: col, opacity: taken ? '.2' : '1' }, 'aria-label': 'Color', disabled: taken ? true : null });
      b.addEventListener('click', () => { draft.color = col; sfx.tap(); renderColors(); });
      return b;
    }));
  }
  renderColors();

  const playersBox = h('div');
  function renderPlayers() {
    const rows = draft.players.map((p, i) => {
      const inp = h('input', { class: 'input', style: 'border:0;background:transparent;padding:12px 0', value: p.name, placeholder: `Jugador ${i + 1}`, maxlength: '20', autocomplete: 'off', 'aria-label': `Jugador ${i + 1}` });
      inp.addEventListener('input', () => { p.name = inp.value; });
      const del = draft.players.length > MIN_PLAYERS
        ? h('button', { class: 'icon-btn ghost', style: 'width:44px;height:44px;color:#b5b5b5', 'aria-label': 'Quitar jugador', onClick: () => { draft.players.splice(i, 1); renderPlayers(); } }, icon('trash'))
        : null;
      return h('div', { class: 'rw', style: 'padding:0' }, inp, del);
    });
    if (draft.players.length < MAX_PLAYERS) {
      rows.push(h('div', { class: 'rw tap', role: 'button', tabindex: '0', onClick: () => {
        draft.players.push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '' });
        renderPlayers(); playersBox.querySelectorAll('input')[draft.players.length - 1]?.focus();
      } }, h('span', { class: 'link' }, icon('plus'), 'Añadir jugador')));
    }
    playersBox.replaceChildren(h('div', { class: 'grp' }, rows));
  }
  renderPlayers();

  const api = openSheet({
    title: isNew ? 'Nuevo equipo' : 'Editar equipo', back: true,
    body: [
      nameInput, colors, playersBox,
    ],
    primary: { label: isNew ? 'Añadir equipo' : 'Guardar equipo', onClick: save },
    secondary: !isNew && state.teams.length > MIN_TEAMS ? { label: 'Eliminar equipo', danger: true, onClick: del } : null,
  });

  function save() {
    draft.name = draft.name.trim() || 'Equipo';
    draft.players.forEach(p => { p.name = p.name.trim(); });
    if (isNew) state.teams.push(draft);
    else state.teams[state.teams.findIndex(t => t.id === draft.id)] = draft;
    saveSetup(); sfx.ok(); api.close(); onChange?.();
  }
  async function del() {
    const ok = await openAlert({
      tone: 'danger', icon: 'trash', title: `¿Eliminar ${team.name}?`,
      body: `Se quitarán el equipo y sus ${team.players.length} jugadores.`,
      buttons: [{ label: 'Eliminar equipo', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }],
    });
    if (!ok) return;
    state.teams = state.teams.filter(t => t.id !== team.id);
    saveSetup(); api.close(); onChange?.();
  }
}

// ---------- Categorías ----------
export function openCategories(onChange) {
  const draft = new Set(state.config.cats);
  const all = CATEGORIES.map(c => c.id).concat('mis');
  const body = () => {
    return [
      h('div', { class: 'cat-grid' },
        CATEGORIES.map(c => tile(c.id, c.icon, c.name, c.easy.length + c.hard.length)),
        tile('mis', 'heart', 'Mis palabras', state.myWords.length, true)),
    ];
  };
  function tile(id, ic, name, n, wide) {
    const on = draft.has(id) && (id !== 'mis' || state.myWords.length > 0);
    return h('button', { class: 'cat-tile' + (on ? ' on' : '') + (wide ? ' wide' : ''), 'aria-pressed': String(on), onClick: () => {
      if (id === 'mis' && !state.myWords.length) { toast('Todavía no has añadido palabras propias'); return; }
      draft.has(id) ? draft.delete(id) : draft.add(id); sfx.tap(); refresh();
    } }, icon(ic), h('span', null, name), wide ? h('span', { class: 'c' }, String(n)) : null);
  }
  const api = openSheet({
    title: 'Categorías', back: true, body: body(),
    action: { label: 'Todas', onClick: () => { const allOn = all.every(id => draft.has(id)); all.forEach(id => allOn ? draft.delete(id) : draft.add(id)); refresh(); } },
    primary: { label: 'Guardar', onClick: save },
  });
  function refresh() {
    api.setBody(body());
    const usable = [...draft].filter(id => id !== 'mis' || state.myWords.length).length;
    api.setPrimary(usable ? 'Guardar' : 'Elige al menos una', usable > 0);
    api.panel.querySelector('.act').textContent = all.every(id => draft.has(id)) ? 'Ninguna' : 'Todas';
  }
  function save() { state.config.cats = all.filter(id => draft.has(id)); saveSetup(); api.close(); onChange?.(); }
  refresh();
}
