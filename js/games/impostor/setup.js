// Hojas de preparación del Impostor: nueva partida, más opciones y temas.
import { h, icon } from '../../ui/dom.js';
import { openSheet, openAlert, toast } from '../../ui/overlay.js';
import { sfx } from '../../core/sound.js';
import { seg, navRow, field } from '../../ui/form.js';
import { state, saveSetup, poolSize, nextWord } from './state.js';
import { TEMAS } from './words.js';
import { newGame, newPlayer, impostorCount, MIN_PLAYERS, MAX_PLAYERS, MIN_FOR_TWO, WORDS_OPTIONS } from './engine.js';
import { startWord } from './screens.js';

export const TEMA_ICON = {
  animales: 'paw', comida: 'cutlery', casa: 'home', objetos: 'umbrella', lugares: 'pin', transporte: 'car',
  profesiones: 'briefcase', deportes: 'ball', fiestas: 'confetti', arte: 'music', naturaleza: 'leaf',
  ropa: 'shirt', cuerpo: 'heart', tecnologia: 'phone', personajes: 'mask',
};

const HINTS = [['none', 'Ninguna'], ['tema', 'Tema'], ['rel', 'Relacionada']];

const temasSummary = () => state.config.temas.length === TEMAS.length ? 'Todos los temas' : `${state.config.temas.length} de ${TEMAS.length} temas`;
function moreSummary() {
  const c = state.config;
  const imp = impostorCount(c, state.players.length);
  return `${imp} ${imp === 1 ? 'impostor' : 'impostores'} · ${c.laps} ${c.laps === 1 ? 'vuelta' : 'vueltas'}`;
}

// ---------- Nueva partida ----------
export function openNewGame() {
  const c = state.config;
  const playersBox = h('div');
  let more;

  function renderPlayers() {
    const rows = state.players.map((p, i) => {
      const inp = h('input', { class: 'input', style: 'border:0;background:transparent;padding:12px 0', value: p.name, placeholder: `Jugador ${i + 1}`, maxlength: '20', autocomplete: 'off', 'aria-label': `Jugador ${i + 1}` });
      inp.addEventListener('input', () => { p.name = inp.value; saveSetup(); });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') playersBox.querySelectorAll('input')[i + 1]?.focus(); });
      const del = state.players.length > MIN_PLAYERS
        ? h('button', { class: 'icon-btn ghost', style: 'width:44px;height:44px;color:#b5b5b5', 'aria-label': 'Quitar jugador', onClick: () => { state.players.splice(i, 1); saveSetup(); renderPlayers(); } }, icon('trash'))
        : null;
      return h('div', { class: 'rw', style: 'padding:0' }, inp, del);
    });
    if (state.players.length < MAX_PLAYERS) {
      rows.push(h('div', { class: 'rw tap', role: 'button', tabindex: '0', onClick: () => {
        state.players.push(newPlayer()); saveSetup(); renderPlayers();
        playersBox.querySelectorAll('input')[state.players.length - 1]?.focus();
      } }, h('span', { class: 'link' }, icon('plus'), 'Añadir jugador')));
    }
    playersBox.replaceChildren(field(`Jugadores · ${state.players.length}`, h('div', { class: 'grp' }, rows)));
    if (more) more.querySelector('.v').textContent = moreSummary();
  }
  renderPlayers();

  const body = () => {
    more = navRow('Más opciones', moreSummary(), () => openMoreOptions(refresh));
    return h('div', { class: 'form' },
      playersBox,
      field('Pista del impostor', seg(HINTS, c.hint, v => { c.hint = v; saveSetup(); }, true)),
      field('Palabras por partida', seg(WORDS_OPTIONS.map(n => [n, String(n)]), c.words, v => { c.words = v; saveSetup(); }, true)),
      h('div', { class: 'grp' }, more),
    );
  };
  const api = openSheet({ title: 'Nueva partida', body: body(), primary: { label: 'Empezar', onClick: () => start() } });
  function refresh() { const top = api.body.scrollTop; api.setBody(body()); api.body.scrollTop = top; }

  async function start() {
    state.players.forEach(p => { p.name = p.name.trim(); });
    const names = state.players.map(p => p.name.toLowerCase()).filter(Boolean);
    if (new Set(names).size !== names.length) { toast('Hay dos jugadores con el mismo nombre'); return; }
    if (poolSize(c.temas) < c.words) { toast('Activa más temas: hay muy pocas palabras'); return; }
    if (state.game && state.game.status !== 'done') {
      const ok = await openAlert({
        tone: 'danger', icon: 'door', title: '¿Empezar una partida nueva?',
        body: 'Se perderá el marcador de la partida de Impostor en curso. No se puede deshacer.',
        buttons: [{ label: 'Empezar de nuevo', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }],
      });
      if (!ok) return;
    }
    saveSetup();
    state.game = newGame(c, state.players);
    nextWord();
    api.close();
    startWord();
  }
}

// ---------- Más opciones ----------
function openMoreOptions(onChange) {
  const c = state.config;
  const body = () => h('div', { class: 'form' },
    field('Impostores', seg([[1, '1'], [2, '2']], c.impostors, v => {
      c.impostors = v; saveSetup(); onChange?.();
      if (v === 2 && state.players.length < MIN_FOR_TWO) toast(`Con 2 impostores hacen falta ${MIN_FOR_TWO} jugadores o más`);
    }, true)),
    field('Vueltas de pistas', seg([[1, '1'], [2, '2'], [3, '3']], c.laps, v => { c.laps = v; saveSetup(); onChange?.(); }, true)),
    h('div', { class: 'grp' }, navRow('Temas', temasSummary(), () => openTemas(refresh))),
  );
  const api = openSheet({ title: 'Más opciones', back: true, body: body(), primary: { label: 'Listo', onClick: a => a.close() } });
  function refresh() { api.setBody(body()); onChange?.(); }
}

// ---------- Temas ----------
function openTemas(onChange) {
  const draft = new Set(state.config.temas);
  const all = TEMAS.map(t => t.id);
  const tile = t => {
    const on = draft.has(t.id);
    return h('button', { class: 'cat-tile' + (on ? ' on' : ''), 'aria-pressed': String(on), onClick: () => {
      on ? draft.delete(t.id) : draft.add(t.id); sfx.tap(); refresh();
    } }, icon(TEMA_ICON[t.id] || 'star'), h('span', null, t.name));
  };
  const api = openSheet({
    title: 'Temas', back: true, body: h('div', { class: 'cat-grid' }),
    action: { label: 'Todos', onClick: () => { const allOn = all.every(id => draft.has(id)); all.forEach(id => allOn ? draft.delete(id) : draft.add(id)); refresh(); } },
    primary: { label: 'Guardar', onClick: save },
  });
  function refresh() {
    api.setBody(h('div', { class: 'cat-grid' }, TEMAS.map(tile)));
    api.setPrimary(draft.size ? 'Guardar' : 'Elige al menos uno', draft.size > 0);
    api.panel.querySelector('.act').textContent = all.every(id => draft.has(id)) ? 'Ninguno' : 'Todos';
  }
  function save() { state.config.temas = all.filter(id => draft.has(id)); saveSetup(); api.close(); onChange?.(); }
  refresh();
}

