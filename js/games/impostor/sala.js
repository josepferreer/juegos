// Pantallas del Impostor en modo sala. Cada móvil ve su papel en su propia pantalla;
// el anfitrión es quien avanza la partida (vueltas, desvelar, puntos, siguiente palabra).
import { h, icon } from '../../ui/dom.js';
import { openAlert, toast } from '../../ui/overlay.js';
import { sfx, unlockAudio, vibrate } from '../../core/sound.js';
import { confetti } from '../../ui/confetti.js';
import { topbar, meta, iconBtn, fab, rebuildOn, share, inviteQR } from '../../sala/ui.js';
import { impActions } from './room.js';
import { go } from '../../core/router.js';
import { historyScreen } from './history.js';

// Historial para todos los móviles de la sala; al volver, la sala vuelve a su pantalla.
const historyBtn = c => iconBtn('history', 'Historial', () => go(historyScreen, {
  log: c.snap.log || [], nameOf: id => c.snap.players.find(p => p.id === id)?.name || 'Jugador', back: () => c.reroute(),
}));

const BAD = 'var(--bad-dark)';
const nameOf = (s, id) => s.players.find(p => p.id === id)?.name || '?';
const join = names => (names.length > 1 ? names.slice(0, -1).join(', ') + ' y ' + names.at(-1) : names[0] || '');
const wordMeta = s => `Palabra ${s.wordNo} de ${s.words}`;
const myRole = c => (c.role && c.role.wordNo === c.snap.wordNo ? c.role : null);
const act = (c, name, ...args) => c.isHost && impActions[name](c.host, ...args);

/** Qué pantalla toca en este móvil. */
export function impRoute(c) {
  const s = c.snap;
  switch (s.phase) {
    case 'lobby': return c.isHost ? 'imp-lobby-host' : 'imp-lobby-guest';
    case 'reveal': return 'imp-reveal';
    case 'clues': return 'imp-clues';
    case 'vote': return 'imp-vote';
    case 'result': return 'imp-result';
    case 'score': return 'imp-score';
    case 'done': return 'imp-done';
    default: return 'connecting';
  }
}

// ---------- Piezas ----------
function peekRole(c) {
  const r = myRole(c);
  if (!r) { toast('Aún no ha llegado tu papel'); return; }
  openAlert({
    title: r.impostor ? 'Eres el impostor' : `Tu palabra: ${r.word}`,
    body: r.impostor ? (r.hint ? `${r.hintKind === 'tema' ? 'El tema es' : 'Tu pista'}: ${r.hint}` : 'No tienes pista. Disimula.') : null,
    buttons: [{ label: 'Ocultar', value: 1, kind: 'primary' }],
  });
}
const peekBtn = c => h('button', { class: 'text-btn', style: 'padding:0 4px', onClick: () => peekRole(c) }, 'Ver mi papel');

async function leaveRoom(c) {
  const ok = await openAlert(c.isHost
    ? { title: '¿Cerrar la sala?', body: 'La partida terminará en todos los móviles.', buttons: [{ label: 'Cerrar sala', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }] }
    : { title: '¿Salir de la sala?', buttons: [{ label: 'Salir', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }] });
  if (!ok) return;
  if (c.isHost) c.host.close();
  c.leave(); c.goHome();
}

const playerRow = (c, p, extra) => h('div', { class: 'row-card' + (p.online ? '' : ' off') },
  h('span', { style: 'font-size:17px' }, p.name, p.id === c.id ? h('span', { class: 'muted' }, ' · tú') : null),
  extra ? h('span', { class: 'end' }, extra) : !p.online ? h('span', { class: 'end muted', style: 'font-size:15px' }, 'Desconectado') : null);

// ---------- Sala ----------
function lobbyHost(el, c) {
  const qr = inviteQR(c.snap.code);
  return rebuildOn(el, () => {
    const s = c.snap;
    return [
      topbar(iconBtn('x', 'Cerrar sala', () => leaveRoom(c)), iconBtn('share', 'Compartir', () => share(s.code))),
      h('div', { style: 'display:flex;align-items:center;gap:14px;padding:0 2px' }, h('div', { class: 'd room-code' }, s.code), qr),
      h('div', { class: 'muted', style: 'font-size:15px' }, `Impostor · ${s.players.length} ${s.players.length === 1 ? 'jugador' : 'jugadores'}`),
      h('div', { class: 'stack', style: 'gap:8px' }, s.players.map(p => playerRow(c, p))),
      h('div', { style: 'height:70px' }),
      fab('Empezar', () => { unlockAudio(); const err = c.host.startGame(); if (err) toast(err); else sfx.go(); }),
    ];
  });
}

function lobbyGuest(el, c) {
  return rebuildOn(el, () => {
    const s = c.snap;
    return [
      topbar(iconBtn('x', 'Salir', () => leaveRoom(c)), meta(`Sala ${s.code}`)),
      h('div', { class: 'd', style: 'font-size:40px;padding:0 2px' }, 'Impostor'),
      h('div', { class: 'stack', style: 'gap:8px' }, s.players.map(p => playerRow(c, p))),
      h('div', { class: 'muted', style: 'text-align:center;margin-top:6px;font-size:15px' }, `Esperando a que ${s.hostName} empiece`),
    ];
  });
}

// ---------- Papel ----------
function revealScreen(el, c) {
  let shown = false;
  let lastWord = 0;
  const r = rebuildOn(el, () => {
    const s = c.snap, role = myRole(c);
    if (s.wordNo !== lastWord) { lastWord = s.wordNo; shown = false; }
    const ready = s.round.ready.includes(c.id);
    const nReady = s.round.ready.length, n = s.players.filter(p => p.inGame).length;
    const top = topbar(meta(wordMeta(s)));
    if (!role) return [top, h('div', { class: 'imp-center' }, h('div', { class: 'd', style: 'font-size:40px' }, 'Repartiendo'), h('div', { class: 'dots' }, h('i'), h('i'), h('i')))];

    const card = !shown
      ? h('div', { class: 'imp-center' },
        h('span', { class: 'imp-ic accent' }, icon('eye-off')),
        h('div', { class: 'd', style: 'font-size:clamp(44px,13vw,60px)' }, 'Tu papel'),
        h('div', { class: 'muted', style: 'font-size:15px' }, 'Que nadie más mire tu pantalla'))
      : role.impostor
        ? h('div', { class: 'imp-center' },
          h('span', { class: 'imp-ic', style: { color: BAD } }, icon('spy')),
          h('div', { class: 'd', style: { fontSize: 'clamp(44px,13vw,60px)', color: BAD } }, 'Eres el impostor'),
          role.hint ? h('div', { class: 'imp-hint' },
            h('div', { class: 'muted', style: 'font-size:15px' }, role.hintKind === 'tema' ? 'El tema es' : 'Tu pista'),
            h('div', { class: 'd fit', style: 'font-size:clamp(34px,10vw,44px)' }, role.hint)) : null,
          h('div', { class: 'muted', style: 'font-size:15px' }, 'No sabes la palabra. Disimula.'))
        : h('div', { class: 'imp-center' },
          h('div', { class: 'muted', style: 'font-size:17px' }, 'Tu palabra'),
          h('div', { class: 'd fit', style: 'font-size:clamp(52px,16vw,76px)' }, role.word));

    let action;
    if (!shown) action = fab('Ver mi papel', () => { shown = true; sfx.pop(); r.update(); });
    else if (!ready) action = fab('Ocultar y listo', () => { shown = false; sfx.tap(); c.send({ t: 'ready' }); r.update(); });
    else action = fab(`Esperando · ${nReady} de ${n} listos`);
    return [
      top, card,
      ready && shown ? h('button', { class: 'text-btn', onClick: () => { shown = false; r.update(); } }, 'Ocultar') : null,
      ready && !shown ? h('div', { class: 'muted', style: 'text-align:center;font-size:15px' }, `${nReady} de ${n} listos`) : null,
      c.isHost && nReady < n ? h('button', { class: 'text-btn', onClick: () => act(c, 'skipWait') }, 'Seguir sin esperar') : null,
      action,
    ];
  });
  el.classList.add('has-fab');
  return { update: snap => { r.update(snap); el.classList.add('has-fab'); } };
}

// ---------- Pistas ----------
function cluesScreen(el, c) {
  const r = rebuildOn(el, () => {
    const s = c.snap, rd = s.round;
    const lastLap = rd.lap >= rd.laps;
    return [
      topbar(meta(rd.laps > 1 ? `Vuelta ${rd.lap} de ${rd.laps}` : wordMeta(s)), peekBtn(c)),
      h('div', { class: 'd', style: 'font-size:40px' }, 'Una palabra cada uno'),
      h('div', { class: 'muted', style: 'font-size:15px;margin-top:-6px' }, 'En voz alta y en este orden'),
      h('div', { class: 'stack', style: 'gap:8px' }, rd.order.map((id, i) => h('div', { class: 'row-card' + (i === 0 ? ' on' : '') },
        h('span', { class: 'num' }, String(i + 1)), h('span', { style: 'font-size:17px' }, nameOf(s, id), id === c.id ? h('span', { class: 'muted' }, ' · tú') : null),
        i === 0 ? h('span', { class: 'end accent', style: 'font-size:15px' }, 'Empieza') : null))),
      c.isHost ? fab(lastLap ? 'A votar' : 'Siguiente vuelta', () => { sfx.pop(); act(c, 'nextLap'); }) : fab(`Avanza ${s.hostName}`),
    ];
  });
  el.classList.add('has-fab', 'stagger');
  return { update: snap => { r.update(snap); el.classList.add('has-fab'); } };
}

// ---------- Votación ----------
function voteScreen(el, c) {
  let mine = null;
  const r = rebuildOn(el, () => {
    const s = c.snap, rd = s.round;
    const n = s.players.filter(p => p.inGame).length;
    const others = s.players.filter(p => p.inGame && p.id !== c.id);
    return [
      topbar(meta(`Votación · ${rd.voted.length} de ${n}`), peekBtn(c)),
      h('div', { class: 'd', style: 'font-size:40px' }, '¿Quién es el impostor?'),
      h('div', { class: 'muted', style: 'font-size:15px;margin-top:-6px' }, 'Debatid y votad desde vuestro móvil. Podéis cambiar el voto.'),
      h('div', { class: 'stack', style: 'gap:8px' }, others.map(p => h('button', {
        class: 'row-card pick' + (mine === p.id ? ' on' : ''), 'aria-pressed': String(mine === p.id),
        onClick: () => { mine = p.id; sfx.tap(); vibrate(10); c.send({ t: 'vote', target: p.id }); r.update(); },
      }, h('span', { style: 'font-size:17px' }, p.name), mine === p.id ? h('span', { class: 'end accent' }, icon('check')) : null))),
      c.isHost && rd.voted.length < n ? h('button', { class: 'text-btn', onClick: () => act(c, 'revealNow') }, 'Desvelar ya') : null,
      fab(mine ? `Has votado a ${nameOf(s, mine)}` : 'Toca a quien votas'),
    ];
  });
  el.classList.add('has-fab', 'stagger');
  return { update: snap => { r.update(snap); el.classList.add('has-fab'); } };
}

// ---------- Resultado ----------
function resultScreen(el, c) {
  let sounded = false;
  const r = rebuildOn(el, () => {
    const s = c.snap, res = s.round.result;
    const impNames = join(res.impostors.map(id => nameOf(s, id)));
    const two = res.impostors.length > 1;
    let headline, sub;
    if (res.caught) { headline = nameOf(s, res.accused); sub = two ? 'Habéis pillado a un impostor' : '¡Pillado! Era el impostor'; }
    else if (res.accused) { headline = impNames; sub = `${nameOf(s, res.accused)} no era. ${two ? 'Los impostores eran' : 'El impostor era'}`; }
    else { headline = impNames; sub = `Empate: se libra${two ? 'n' : ''}. ${two ? 'Los impostores eran' : 'El impostor era'}`; }
    if (!sounded) { sounded = true; res.caught ? sfx.ok() : sfx.tie(); }

    const votes = Object.entries(res.count).sort((a, b) => b[1] - a[1]).map(([id, v]) => `${nameOf(s, id)} ${v}`).join(' · ');
    let foot;
    if (!res.scored) {
      foot = c.isHost
        ? h('div', { class: 'stack' },
          h('div', { style: 'text-align:center;font-size:17px;font-weight:600' }, 'Última oportunidad: ¿ha acertado la palabra?'),
          h('button', { class: 'btn-l', onClick: () => { sfx.ok(); act(c, 'guess', false); } }, 'No, no la ha acertado'),
          h('button', { class: 'btn-c', onClick: () => { sfx.pop(); act(c, 'guess', true); } }, 'Sí, la ha acertado'))
        : h('div', { class: 'muted', style: 'text-align:center;font-size:17px' }, `Última oportunidad: que diga la palabra. Decide ${s.hostName}.`);
    } else {
      const civ = s.players.filter(p => p.inGame && !res.impostors.includes(p.id)).map(p => p.name);
      const text = !res.caught ? `+2 para ${impNames}` : res.guessed ? `Ha acertado la palabra: +1 para ${impNames}` : `+1 para ${join(civ)}`;
      const last = s.wordNo >= s.words;
      foot = [h('div', { class: 'imp-points' }, text),
        c.isHost ? fab(last ? 'Ver ganador' : 'Ver marcador', () => { sfx.pop(); act(c, 'toScore'); }) : fab(`Avanza ${s.hostName}`)];
      el.classList.add('has-fab');
    }
    return [
      topbar(meta(wordMeta(s)), h('span')),
      h('div', { class: 'imp-center' },
        h('div', { class: 'muted', style: 'font-size:17px' }, sub),
        h('div', { class: 'd', style: { fontSize: 'clamp(46px,14vw,64px)', color: BAD } }, headline),
        h('div', { class: 'imp-hint' },
          h('div', { class: 'muted', style: 'font-size:15px' }, 'La palabra era'),
          h('div', { class: 'd fit', style: 'font-size:clamp(34px,10vw,44px)' }, res.word),
          res.hint ? h('div', { class: 'muted', style: 'font-size:15px' }, `${s.config.hint === 'tema' ? 'Tema' : 'Pista del impostor'}: ${res.hint}`) : null),
        votes ? h('div', { class: 'muted', style: 'font-size:15px' }, `Votos: ${votes}`) : null),
      foot,
    ];
  });
  return r;
}

// ---------- Marcador ----------
function scoreScreen(el, c) {
  const r = rebuildOn(el, () => {
    const s = c.snap;
    const top = Math.max(...s.ranking.map(p => p.points));
    return [
      topbar(meta(`Marcador · ${s.wordNo} de ${s.words}`), historyBtn(c)),
      h('div', { class: 'stack', style: 'gap:8px' }, s.ranking.map(p => h('div', { class: 'row-card' + (p.points === top && top > 0 ? ' on' : '') },
        h('span', { style: 'font-size:17px' }, p.name, p.id === c.id ? h('span', { class: 'muted' }, ' · tú') : null),
        h('span', { class: 'end d tnum', style: 'font-size:30px' }, String(p.points))))),
      c.isHost ? fab('Siguiente palabra', () => { sfx.pop(); act(c, 'nextWord'); }) : fab(`Avanza ${s.hostName}`),
    ];
  });
  el.classList.add('has-fab', 'stagger');
  return { update: snap => { r.update(snap); el.classList.add('has-fab'); } };
}

// ---------- Ganador ----------
function doneScreen(el, c) {
  const leave = () => { if (c.isHost) c.host.close(); c.leave(); c.goHome(); };
  const r = rebuildOn(el, () => {
    const s = c.snap;
    const win = s.ranking.filter(p => s.winners?.includes(p.id));
    if (!win.length) return [topbar()];
    return [
      topbar(meta('Final'), historyBtn(c)),
      h('div', { class: 'team-card', style: { background: 'var(--accent)', color: 'var(--accent-ink)', flex: '1' } },
        h('div', { style: 'font-size:17px;font-weight:600;opacity:.7;margin-bottom:4px' }, win.length > 1 ? 'Empate' : 'Gana'),
        h('div', { class: 'd fit', style: 'font-size:clamp(48px,15vw,68px)' }, win.map(p => p.name).join(' y ')),
        h('div', { class: 'd', style: 'font-size:28px;margin-top:6px' }, `${win[0].points} ${win[0].points === 1 ? 'punto' : 'puntos'}`)),
      s.ranking.filter(p => !s.winners.includes(p.id)).map(p => h('div', { class: 'muted', style: 'display:flex;justify-content:space-between;padding:0 6px;font-size:17px' }, h('span', null, p.name), h('span', { class: 'tnum' }, String(p.points)))),
      h('div', { class: 'stack' },
        c.isHost ? h('button', { class: 'btn-l', onClick: () => act(c, 'rematch') }, 'Revancha') : null,
        h('button', { class: 'btn-c', onClick: leave }, c.isHost ? 'Cerrar sala' : 'Salir')),
    ];
  });
  setTimeout(() => { sfx.win(); confetti(['#C8A8F0', '#FFD15C', '#fff', '#ff8a7d']); }, 250);
  return r;
}

export const IMP_SCREENS = {
  'imp-lobby-host': lobbyHost, 'imp-lobby-guest': lobbyGuest,
  'imp-reveal': revealScreen, 'imp-clues': cluesScreen, 'imp-vote': voteScreen,
  'imp-result': resultScreen, 'imp-score': scoreScreen, 'imp-done': doneScreen,
};
