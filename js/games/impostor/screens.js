// Pantallas de la partida del Impostor con un solo móvil:
// pasar el móvil → papel → pistas → votación → resultado → marcador → ganador.
import { h, icon, put } from '../../ui/dom.js';
import { go } from '../../core/router.js';
import { openAlert, toast } from '../../ui/overlay.js';
import { sfx, keepAwake } from '../../core/sound.js';
import { confetti } from '../../ui/confetti.js';
import { state, saveGame, clearGame, nextWord } from './state.js';
import {
  getPlayer, isImpostor, markSeen, nextLap, reveal, answerGuess, finishRound, ranking, winners, newGame, POINTS,
} from './engine.js';
import { home } from '../../screens/home.js';
import { historyScreen } from './history.js';

const BAD = 'var(--bad-dark)';
const wordMeta = g => `Palabra ${g.wordNo} de ${g.config.words}`;
const names = (g, ids) => {
  const n = ids.map(id => getPlayer(g, id).name);
  return n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1] : n[0];
};

/** Abre la pantalla que toca según la fase de la partida guardada. */
export function startWord() { keepAwake(true); route(); }
export function resumeGame() { keepAwake(true); route(); }

function route() {
  const g = state.game;
  if (!g) return go(home);
  if (g.status === 'done') return go(winnerScreen);
  if (!g.round) return go(scoreboard);
  ({ reveal: () => go(passScreen), clues: () => go(cluesScreen), vote: () => go(voteScreen), result: () => go(resultScreen) })[g.round.phase]();
}

const historyBtn = back => h('button', { class: 'icon-btn', 'aria-label': 'Historial', onClick: () => {
  const g = state.game;
  go(historyScreen, { log: g.log, nameOf: id => getPlayer(g, id)?.name || 'Jugador', back: () => go(back) });
} }, icon('history'));

const menuBtn = () => h('button', { class: 'icon-btn', 'aria-label': 'Menú de la partida', onClick: () => gameMenu() }, icon('dots'));

async function gameMenu() {
  const v = await openAlert({
    tone: 'info', icon: 'dots', title: 'Partida en curso', menu: true,
    buttons: [
      { label: 'Seguir jugando', value: 'go', cancel: true },
      { label: 'Salir a la portada', value: 'home', kind: 'ghost' },
      { label: 'Terminar partida', value: 'end', kind: 'ghost-danger' },
    ],
  });
  if (v === 'home') { keepAwake(false); go(home); }
  else if (v === 'end') {
    const ok = await openAlert({
      tone: 'danger', icon: 'door', title: '¿Terminar la partida?',
      body: 'Se perderá el marcador. No se puede deshacer.',
      buttons: [{ label: 'Terminar partida', value: true, kind: 'danger' }, { label: 'Seguir jugando', value: false, kind: 'ghost' }],
    });
    if (ok) { clearGame(); keepAwake(false); go(home); }
  }
}

// ---------- Pasar el móvil ----------
export function passScreen(el) {
  const g = state.game;
  const r = g.round;
  const p = g.players[r.seen];
  el.classList.add('has-fab', 'stagger');
  put(el,
    h('div', { class: 'topbar' }, h('span', { class: 'screen-meta' }, wordMeta(g)), menuBtn()),
    h('div', { class: 'imp-center' },
      h('span', { class: 'imp-ic accent' }, icon('phone')),
      h('div', { class: 'muted', style: 'font-size:17px' }, 'Pásale el móvil a'),
      h('div', { class: 'd fit', style: 'font-size:clamp(52px,16vw,72px)' }, p.name),
      h('div', { class: 'muted', style: 'font-size:15px' }, 'Que nadie más mire la pantalla')),
    r.seen ? h('div', { class: 'muted', style: 'text-align:center;font-size:15px' }, `${r.seen} de ${g.players.length} ya lo han visto`) : null,
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: () => { sfx.pop(); go(roleScreen); } }, 'Ver mi papel')),
  );
}

// ---------- Tu papel ----------
export function roleScreen(el) {
  const g = state.game;
  const r = g.round;
  const p = g.players[r.seen];
  const imp = isImpostor(g, p.id);
  const last = r.seen === g.players.length - 1;
  el.classList.add('has-fab');
  const hintBox = r.hint ? h('div', { class: 'imp-hint' },
    h('div', { class: 'muted', style: 'font-size:15px' }, g.config.hint === 'tema' ? 'El tema es' : 'Tu pista'),
    h('div', { class: 'd fit', style: 'font-size:clamp(34px,10vw,44px)' }, r.hint)) : null;
  put(el,
    h('div', { class: 'topbar' }, h('span', { class: 'title-pill' }, p.name), h('span')),
    imp
      ? h('div', { class: 'imp-center' },
        h('span', { class: 'imp-ic', style: { color: BAD } }, icon('spy')),
        h('div', { class: 'd', style: { fontSize: 'clamp(44px,13vw,60px)', color: BAD } }, 'Eres el impostor'),
        hintBox,
        h('div', { class: 'muted', style: 'font-size:15px' }, 'No sabes la palabra. Disimula.'))
      : h('div', { class: 'imp-center' },
        h('div', { class: 'muted', style: 'font-size:17px' }, 'Tu palabra'),
        h('div', { class: 'd fit', style: 'font-size:clamp(52px,16vw,76px)' }, r.word)),
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: () => {
      sfx.tap();
      const done = markSeen(g); saveGame();
      go(done ? cluesScreen : passScreen);
    } }, last ? 'Ocultar y empezar' : 'Ocultar y pasar')),
  );
}

// ---------- Pistas ----------
export function cluesScreen(el) {
  const g = state.game;
  const r = g.round;
  const lastLap = r.lap >= g.config.laps;
  el.classList.add('has-fab', 'stagger');
  put(el,
    h('div', { class: 'topbar' }, h('span', { class: 'screen-meta' }, g.config.laps > 1 ? `Vuelta ${r.lap} de ${g.config.laps}` : wordMeta(g)), menuBtn()),
    h('div', { class: 'd', style: 'font-size:40px' }, 'Una palabra cada uno'),
    h('div', { class: 'muted', style: 'font-size:15px;margin-top:-6px' }, 'En voz alta y en este orden'),
    h('div', { class: 'stack', style: 'gap:8px' }, r.order.map((id, i) => h('div', { class: 'row-card' + (i === 0 ? ' on' : '') },
      h('span', { class: 'num' }, String(i + 1)), h('span', { style: 'font-size:17px' }, getPlayer(g, id).name),
      i === 0 ? h('span', { class: 'end accent', style: 'font-size:15px' }, 'Empieza') : null))),
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: () => {
      sfx.pop();
      const toVote = nextLap(g); saveGame();
      go(toVote ? voteScreen : cluesScreen);
    } }, lastLap ? 'A votar' : 'Siguiente vuelta')),
  );
}

// ---------- Votación ----------
export function voteScreen(el) {
  const g = state.game;
  let pick; // id, 'tie' o undefined
  const list = h('div', { class: 'stack', style: 'gap:8px' });
  const render = () => list.replaceChildren(
    ...g.players.map(p => row(p.id, p.name)),
    row('tie', 'Empate', 'El impostor se libra'),
  );
  const row = (v, label, sub) => h('button', { class: 'row-card pick' + (pick === v ? ' on' : ''), 'aria-pressed': String(pick === v), onClick: () => { pick = v; sfx.tap(); render(); } },
    h('span', { style: 'display:flex;flex-direction:column;gap:2px' }, h('span', { style: 'font-size:17px' }, label), sub ? h('span', { class: 'muted', style: 'font-size:13px' }, sub) : null),
    pick === v ? h('span', { class: 'end accent' }, icon('check')) : null);
  render();
  el.classList.add('has-fab', 'stagger');
  put(el,
    h('div', { class: 'topbar' }, h('span', { class: 'screen-meta' }, 'Votación'), menuBtn()),
    h('div', { class: 'd', style: 'font-size:40px' }, '¿Quién es el impostor?'),
    h('div', { class: 'muted', style: 'font-size:15px;margin-top:-6px' }, 'Debatid, votad y marcad al más votado'),
    list,
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: () => {
      if (pick === undefined) { toast('Marca a quién habéis votado'); return; }
      reveal(g, pick === 'tie' ? null : pick); saveGame();
      go(resultScreen);
    } }, 'Desvelar')),
  );
}

// ---------- Resultado ----------
export function resultScreen(el) {
  const g = state.game;
  const r = g.round;
  const impNames = names(g, r.impostors);
  const two = r.impostors.length > 1;
  const civilians = g.players.filter(p => !r.impostors.includes(p.id));

  let headline, sub;
  if (r.caught) { headline = getPlayer(g, r.accused).name; sub = two ? 'Habéis pillado a un impostor' : '¡Pillado! Era el impostor'; }
  else if (r.accused) { headline = impNames; sub = `${getPlayer(g, r.accused).name} no era. ${two ? 'Los impostores eran' : 'El impostor era'}`; }
  else { headline = impNames; sub = `Empate: se libra${two ? 'n' : ''}. ${two ? 'Los impostores eran' : 'El impostor era'}`; }

  const pointsLine = () => {
    if (!r.scored) return null;
    let text;
    if (!r.caught) text = `+${POINTS.escape} para ${impNames}`;
    else if (r.guessed) text = `Ha acertado la palabra: +${POINTS.guess} para ${impNames}`;
    else text = `+${POINTS.catch} para ${civilians.length > 3 ? (two ? 'todos menos los impostores' : 'todos los demás') : names(g, civilians.map(p => p.id))}`;
    return h('div', { class: 'imp-points' }, text);
  };

  const last = g.wordNo >= g.config.words;
  const foot = h('div');
  const renderFoot = () => {
    if (!r.scored) {
      foot.replaceChildren(h('div', { class: 'stack' },
        h('div', { style: 'text-align:center;font-size:17px;font-weight:600' }, 'Última oportunidad: ¿ha acertado la palabra?'),
        h('button', { class: 'btn-l', onClick: () => { answerGuess(g, false); saveGame(); sfx.ok(); renderFoot(); } }, 'No, no la ha acertado'),
        h('button', { class: 'btn-c', onClick: () => { answerGuess(g, true); saveGame(); sfx.pop(); renderFoot(); } }, 'Sí, la ha acertado')));
      return;
    }
    foot.replaceChildren(pointsLine());
    // El botón va suelto en la pantalla: dentro de «foot» (que se anima con transform) dejaría de
    // ir fijo abajo y su degradado taparía la línea de puntos.
    el.append(h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: () => {
      sfx.pop(); finishRound(g); saveGame(); go(g.status === 'done' ? winnerScreen : scoreboard);
    } }, last ? 'Ver ganador' : 'Ver marcador')));
    el.classList.add('has-fab');
  };

  el.classList.add('stagger');
  put(el,
    h('div', { class: 'topbar' }, h('span', { class: 'screen-meta' }, wordMeta(g)), menuBtn()),
    h('div', { class: 'imp-center' },
      h('div', { class: 'muted', style: 'font-size:17px' }, sub),
      h('div', { class: 'd fit', style: { fontSize: 'clamp(46px,14vw,64px)', color: BAD } }, headline),
      two && r.caught ? h('div', { class: 'muted', style: 'font-size:17px' }, `El otro era ${getPlayer(g, r.impostors.find(id => id !== r.accused)).name}`) : null,
      h('div', { class: 'imp-hint' },
        h('div', { class: 'muted', style: 'font-size:15px' }, 'La palabra era'),
        h('div', { class: 'd fit', style: 'font-size:clamp(34px,10vw,44px)' }, r.word),
        r.hint ? h('div', { class: 'muted', style: 'font-size:15px' }, `${g.config.hint === 'tema' ? 'Tema' : 'Pista del impostor'}: ${r.hint}`) : null)),
    foot,
  );
  renderFoot();
  r.caught ? sfx.ok() : sfx.tie();
}

// ---------- Marcador ----------
export function scoreboard(el) {
  const g = state.game;
  if (!g) return go(home);
  el.classList.add('has-fab', 'stagger');
  const top = Math.max(...g.players.map(p => p.points));
  put(el,
    h('div', { class: 'topbar' }, h('span', { class: 'screen-meta' }, `Marcador · ${g.wordNo} de ${g.config.words}`),
      h('div', { style: 'display:flex;gap:8px' }, historyBtn(scoreboard), menuBtn())),
    h('div', { class: 'stack', style: 'gap:8px' }, ranking(g).map(p => h('div', { class: 'row-card' + (p.points === top && top > 0 ? ' on' : '') },
      h('span', { style: 'font-size:17px' }, p.name),
      h('span', { class: 'end d tnum', style: 'font-size:30px' }, String(p.points))))),
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: () => { sfx.pop(); nextWord(); go(passScreen); } }, 'Siguiente palabra')),
  );
}

// ---------- Ganador ----------
export function winnerScreen(el) {
  const g = state.game;
  if (!g) return go(home);
  keepAwake(false);
  const win = winners(g);
  const others = ranking(g).filter(p => !win.includes(p));
  el.classList.add('stagger');
  put(el,
    h('div', { class: 'topbar' }, h('span', { class: 'screen-meta' }, 'Final'), historyBtn(winnerScreen)),
    h('div', { class: 'team-card', style: { background: 'var(--accent)', color: 'var(--accent-ink)', flex: '1 0 auto' } },
      h('div', { style: 'font-size:17px;font-weight:600;opacity:.7;margin-bottom:4px' }, win.length > 1 ? 'Empate' : 'Gana'),
      h('div', { class: 'd fit', style: 'font-size:clamp(48px,15vw,68px)' }, win.map(p => p.name).join(' y ')),
      h('div', { class: 'd', style: 'font-size:28px;margin-top:6px' }, `${win[0].points} ${win[0].points === 1 ? 'punto' : 'puntos'}`)),
    others.map(p => h('div', { class: 'muted', style: 'display:flex;justify-content:space-between;padding:0 6px;font-size:17px' }, h('span', null, p.name), h('span', { class: 'tnum' }, String(p.points)))),
    h('div', { class: 'stack' },
      h('button', { class: 'btn-l', onClick: () => { state.game = newGame(g.config, g.players.map(({ id, name }) => ({ id, name }))); nextWord(); startWord(); } }, 'Revancha'),
      h('button', { class: 'btn-c', onClick: () => { clearGame(); go(home); } }, 'Salir')),
  );
  if (!g.celebrated) {
    g.celebrated = true; saveGame();
    setTimeout(() => { sfx.win(); confetti(['#C8A8F0', '#FFD15C', '#fff', '#ff8a7d']); }, 250);
  }
}
