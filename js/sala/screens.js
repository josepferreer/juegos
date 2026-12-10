// Pantallas del modo sala. Cada móvil ve la que toca según la fase de la partida y su papel.
import { h, icon, dot, put } from '../ui/dom.js';
import { go } from '../core/router.js';
import { openAlert, toast } from '../ui/overlay.js';
import { sfx, vibrate, unlockAudio } from '../core/sound.js';
import { load, save } from '../core/store.js';
import { confetti } from '../ui/confetti.js';
import { Client, startHost } from './client.js';
import { startTurnScreens } from '../games/mimica/turn.js';
import { historyScreen } from '../games/mimica/results.js';
import { impRoute, IMP_SCREENS } from '../games/impostor/sala.js';
import { topbar, meta, iconBtn, fab, teamCard, rebuildOn, share, inviteQR, inviteLink, setRoom } from './ui.js';

export { inviteLink };

const INK = '#170b07';

const roundMeta = s => !s.round ? `Sala ${s.code}`
  : s.round.extraNo > 0 ? `Ronda extra${s.round.extraNo > 1 ? ' ' + s.round.extraNo : ''}`
    : `Ronda ${Math.min(s.round.roundNo, s.round.rounds)} · ${s.round.rounds}`;

// ---------- Enrutado ----------
export function bindClient(client, home) {
  let key = null, update = null;
  setRoom(client);
  client.render = () => {
    const k = routeKey(client);
    if (k === 'actor-turn') { key = k; update = null; return; }
    if (k === key && update) { update(client.snap); return; }
    key = k; update = null;
    const screen = SCREENS[k] || IMP_SCREENS[k] || SCREENS.connecting;
    go(el => {
      const r = screen(el, client);
      if (r?.update) { update = r.update; return r.cleanup; }
      return r;
    });
  };
  client.reroute = () => { key = null; client.render(); };
  client.onHand = msg => startActorTurn(client, msg);
  client.onExit = () => { key = null; setRoom(null); go(home); };
  client.goHome = () => { key = null; setRoom(null); go(home); };
}

function routeKey(c) {
  const s = c.snap;
  if (c.inTurn) return 'actor-turn';
  if (!c.online && !c.isHost) return 'host-wait';
  if (!s) return 'connecting';
  if (s.kind === 'impostor') return impRoute(c);
  const mine = c.myTeam() === s.actor?.teamId;
  switch (s.phase) {
    case 'lobby': return c.isHost ? 'lobby-host' : 'lobby-guest';
    case 'intro': return c.isActor() ? 'intro-actor' : 'wait-turn';
    case 'prep': case 'countdown': return 'wait-turn';
    case 'play': return c.isActor() ? 'wait-turn' : mine ? 'team-view' : 'rival-view';
    case 'review': return 'review-wait';
    case 'score': case 'tie': return 'score';
    case 'done': return 'done';
    default: return 'connecting';
  }
}

function startActorTurn(client, msg) {
  const s = client.snap;
  const team = client.team(s.actor.teamId);
  let tokens = team.tokens;
  const spare = msg.spare.slice();
  client.inTurn = true;
  client.render();
  const T = {
    mode: 'sala', team, name: client.me()?.name || '', config: s.config,
    tokens: () => tokens,
    drawHand: () => msg.hand.slice(),
    drawOne: () => spare.shift() || null,
    spendToken() { if (!tokens || !spare.length) return null; tokens--; client.send({ t: 'token' }); return spare.shift(); },
    undoToken() { tokens++; client.send({ t: 'untoken' }); },
    emit: evt => client.send({ t: 'live', ...evt }),
    onAnnul: cb => { client.annulHandler = cb; },
    onNet: cb => { client.netHandlers = [cb]; },
    confirm(cards) {
      client.send({ t: 'confirm', cards });
      client.inTurn = false; client.annulHandler = null; client.netHandlers = [];
      client.reroute();
    },
    exit() {}, canExit: false,
  };
  startTurnScreens(T);
}

// ---------- Unirse ----------
export function joinScreen(el, { code = '', home }) {
  const codeIn = h('input', { class: 'code-input d', id: 'join-code', value: code, maxlength: '4', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código de la sala', placeholder: '····' });
  const nameIn = h('input', { class: 'input dark', id: 'join-name', value: load('sala:name', ''), maxlength: '20', placeholder: 'Tu nombre', autocomplete: 'given-name', 'aria-label': 'Tu nombre' });
  const btn = h('button', { class: 'btn-l' }, 'Entrar');
  codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); if (codeIn.value.length === 4 && !nameIn.value) nameIn.focus(); });
  let busy = false;
  btn.addEventListener('click', async () => {
    if (busy) return;
    const c = codeIn.value.trim(), n = nameIn.value.trim();
    if (c.length !== 4) { toast('El código tiene 4 letras'); codeIn.focus(); return; }
    if (!n) { toast('Escribe tu nombre'); nameIn.focus(); return; }
    unlockAudio();
    save('sala:name', n);
    busy = true; btn.textContent = 'Conectando…';
    const client = new Client({ code: c, name: n });
    bindClient(client, home);
    try { await client.connect(); } catch (e) {
      client.leave(); busy = false; btn.textContent = 'Entrar';
      toast(e.type === 'not-found' || e.type === 'timeout' ? 'No hay ninguna sala con ese código' : 'No se ha podido conectar. Revisa la conexión.');
    }
  });
  put(el,
    topbar(iconBtn('arrow-left', 'Volver', () => go(home))),
    h('div', { class: 'd', style: 'font-size:44px;padding:0 2px' }, 'Unirse'),
    codeIn, nameIn,
    h('div', { style: 'flex:1' }),
    btn,
  );
  setTimeout(() => (code ? nameIn : codeIn).focus(), 300);
}

// ---------- Sala: anfitrión ----------
function lobbyHost(el, c) {
  const host = c.host;
  const qr = inviteQR(c.snap.code);

  async function moveMenu(p) {
    const v = await openAlert({
      tone: 'info', icon: 'users', title: p.name, menu: true,
      buttons: c.snap.teams.map(t => ({ label: t.name, value: t.id, kind: p.teamId === t.id ? 'primary' : 'ghost' })).concat({ label: 'Cancelar', value: null, kind: 'ghost' }),
    });
    if (v) host.movePlayer(p.id, v);
  }
  async function closeRoom() {
    const ok = await openAlert({ tone: 'danger', icon: 'door', title: '¿Cerrar la sala?', buttons: [{ label: 'Cerrar sala', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }] });
    if (ok) { host.close(); c.leave(); c.goHome(); }
  }
  function build() {
    const s = c.snap;
    const free = s.players.filter(p => !p.teamId);
    const chip = p => h('button', { class: 'p-chip' + (p.online ? '' : ' off'), onClick: e => { e.stopPropagation(); moveMenu(p); } }, p.name);
    return [
      topbar(iconBtn('x', 'Cerrar sala', closeRoom), iconBtn('share', 'Compartir', () => share(s.code))),
      h('div', { style: 'display:flex;align-items:center;gap:14px;padding:0 2px' }, h('div', { class: 'd room-code' }, s.code), qr),
      s.teams.map(t => teamCard(t, [
        h('div', { class: 'd', style: 'font-size:22px' }, t.name),
        h('div', { class: 'chips' }, s.players.filter(p => p.teamId === t.id).map(chip)),
      ], { minHeight: '0', padding: '14px 18px', cursor: 'pointer' })).map((card, i) => { card.addEventListener('click', () => host.movePlayer(c.id, s.teams[i].id)); return card; }),
      free.length ? h('div', { class: 'row-card', style: 'flex-direction:column;align-items:flex-start;gap:8px' },
        h('span', { class: 'muted' }, 'Sin equipo'), h('div', { class: 'chips' }, free.map(chip))) : null,
      h('button', { class: 'text-btn', onClick: () => { host.shuffleTeams(); sfx.swap(); } }, 'Repartir al azar'),
      h('div', { style: 'height:70px' }),
      fab('Empezar', () => { const err = host.startGame(); if (err) toast(err); else sfx.go(); }),
    ];
  }
  return rebuildOn(el, build);
}

// ---------- Sala: invitado ----------
function lobbyGuest(el, c) {
  const leave = async () => {
    const ok = await openAlert({ tone: 'warn', icon: 'door', title: '¿Salir de la sala?', buttons: [{ label: 'Salir', value: true, kind: 'primary' }, { label: 'Cancelar', value: false, kind: 'ghost' }] });
    if (ok) { c.leave(); c.goHome(); }
  };
  function build() {
    const s = c.snap, mine = c.myTeam();
    return [
      topbar(iconBtn('x', 'Salir', leave), meta(`Sala ${s.code}`)),
      h('div', { class: 'd', style: 'font-size:38px;padding:0 2px' }, 'Tu equipo'),
      s.teams.map(t => {
        const card = teamCard(t, [
          h('div', { class: 'd', style: 'font-size:24px' }, t.name),
          h('div', { style: 'font-size:15px;font-weight:600;margin-top:4px;min-height:20px' }, s.players.filter(p => p.teamId === t.id).map(p => p.name).join(' · ')),
        ], { minHeight: '0', padding: '16px 18px', cursor: 'pointer', opacity: mine && mine !== t.id ? '.5' : '1', boxShadow: mine === t.id ? '0 0 0 3px #000, 0 0 0 5px #fff' : 'none' });
        card.setAttribute('role', 'button');
        card.setAttribute('aria-pressed', String(mine === t.id));
        card.tabIndex = 0;
        card.addEventListener('click', () => { c.send({ t: 'team', teamId: t.id }); sfx.tap(); vibrate(10); });
        return card;
      }),
      h('div', { class: 'muted', style: 'text-align:center;margin-top:6px' }, `Esperando a ${s.hostName}`),
    ];
  }
  return rebuildOn(el, build);
}

// ---------- El turno, para quien no actúa ----------
function introActor(el, c) {
  const s = c.snap, t = c.team(s.actor.teamId);
  let sent = false;
  put(el,
    topbar(meta(roundMeta(s))),
    teamCard(t, h('div', { class: 'd fit', style: 'font-size:clamp(48px,15vw,66px)' }, 'Te toca,', h('br'), c.me()?.name || ''), { flex: '1 0 auto' }),
    fab('Empezar', () => { if (sent) return; sent = true; unlockAudio(); sfx.pop(); c.send({ t: 'start' }); }),
  );
  el.classList.add('has-fab', 'stagger');
}

// El anfitrión puede saltar el turno de quien ya no está conectado (se fue de la sala o se le apagó el móvil).
const actorGone = c => { const s = c.snap; return !!s.actor && s.players.some(p => p.id === s.actor.playerId && !p.online); };
async function skipTurn(c) {
  const name = c.snap.actor?.name || 'Jugador';
  const ok = await openAlert({ tone: 'warn', icon: 'door', title: `¿Saltar el turno de ${name}?`, body: `No hay conexión con ${name}. Su equipo no suma en este turno.`,
    buttons: [{ label: 'Saltar turno', value: true, kind: 'primary' }, { label: 'Cancelar', value: false, kind: 'ghost' }] });
  if (ok) c.host.skipTurn();
}
const skipBtn = c => c.isHost && actorGone(c) ? h('button', { class: 'text-btn', onClick: () => skipTurn(c) }, `Saltar el turno de ${c.snap.actor.name}`) : null;

/** Igual, para las pantallas que se actualizan con el reloj: se muestra u oculta sola. */
const liveSkip = c => { if (!c.isHost) return null; const b = h('button', { class: 'text-btn', onClick: () => skipTurn(c) }, 'Saltar el turno'); b.hidden = true; return b; };

function waitTurn(el, c) {
  return rebuildOn(el, () => {
    const s = c.snap, t = c.team(s.actor?.teamId);
    if (!t) return [topbar(meta(roundMeta(s)))];
    return [
      topbar(meta(roundMeta(s))),
      teamCard(t, [h('div', { class: 'd fit', style: 'font-size:clamp(46px,14vw,62px)' }, t.name), h('div', { style: 'font-size:20px;font-weight:600;margin-top:8px' }, s.actor.name)], { flex: '1 0 auto' }),
      skipBtn(c),
    ];
  });
}

function liveClock(c, onTick) {
  let base = c.snap.live, at = Date.now();
  const iv = setInterval(() => {
    const l = base;
    const rem = !l ? 0 : l.paused || l.offline ? l.remaining : Math.max(0, l.remaining - (Date.now() - at));
    onTick(rem, l);
  }, 200);
  return { set(l) { base = l; at = Date.now(); }, stop: () => clearInterval(iv) };
}

const pausedText = (s) => s.live?.offline ? `${s.actor.name} se ha desconectado` : s.live?.paused ? 'Pausa' : '';

function teamView(el, c) {
  const s = c.snap, t = c.team(s.actor.teamId);
  const secs = h('div', { class: 'd', style: 'font-size:min(34vw,150px);line-height:1' });
  const bars = h('div', { class: 'progress-bars on-color' });
  const note = h('div', { style: 'font-size:16px;font-weight:600;min-height:22px' });
  const skip = liveSkip(c);
  put(el,
    topbar(meta(`${s.actor.name} actúa`)),
    teamCard(t, [note, secs, bars], { flex: '1', alignItems: 'center', justifyContent: 'center', gap: '18px', textAlign: 'center' }),
    skip,
  );
  const clock = liveClock(c, (rem, l) => {
    secs.textContent = String(Math.ceil(rem / 1000));
    note.textContent = pausedText(c.snap);
    if (skip) skip.hidden = !actorGone(c);
    bars.replaceChildren(...(l?.progress || []).map(p => h('i', { class: p })));
  });
  return { update: snap => clock.set(snap.live), cleanup: clock.stop };
}

function rivalView(el, c) {
  const s = c.snap, t = c.team(s.actor.teamId);
  const time = h('span', { class: 'd tnum', style: 'font-size:26px;flex:none;white-space:nowrap' });
  const word = h('div', { class: 'd fit', style: 'font-size:clamp(40px,12vw,58px);text-align:center' });
  const note = h('div', { class: 'muted', style: 'min-height:20px;text-align:center' });
  let cool = 0;
  const annul = h('button', { class: 'btn-red', onClick: () => {
    if (Date.now() < cool || !c.snap.live?.word) return;
    cool = Date.now() + 2500; c.send({ t: 'annul' }); vibrate(30); sfx.nope();
  } }, 'Ha hablado');
  const skip = liveSkip(c);
  put(el,
    topbar(meta(`${t.name} · ${s.actor.name}`), time),
    h('div', { class: 'card', style: 'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;border-radius:28px' }, note, word),
    annul,
    skip,
  );
  const clock = liveClock(c, (rem, l) => {
    const sec = Math.ceil(rem / 1000);
    time.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    word.textContent = l?.paused || l?.offline ? '· · ·' : (l?.word || '');
    note.textContent = pausedText(c.snap);
    if (skip) skip.hidden = !actorGone(c);
  });
  return { update: snap => clock.set(snap.live), cleanup: clock.stop };
}

function reviewWait(el, c) {
  const s = c.snap, t = c.team(s.actor.teamId);
  put(el, topbar(meta(roundMeta(s))),
    teamCard(t, h('div', { class: 'd fit', style: 'font-size:clamp(40px,12vw,54px)' }, `${s.actor.name}`, h('br'), 'está revisando'), { flex: '1 0 auto' }));
}

// ---------- Marcador y final ----------
function hostCtx(c) {
  return { get game() { return c.host.game; }, save: () => c.host.afterCorrection() };
}
const historyBtn = c => c.isHost ? iconBtn('history', 'Historial', () => go(historyScreen, { back: () => c.reroute(), ctx: hostCtx(c) })) : null;

function score(el, c) {
  let tieShown = false;
  const r = rebuildOn(el, () => {
    const s = c.snap;
    const top = s.phase === 'tie' ? 'Empate' : s.outcome === 'next-round' && s.round ? `Fin de la ronda ${s.round.roundNo - 1}` : roundMeta(s);
    let action = null;
    if (s.phase === 'tie') action = c.isHost ? fab('Desempatar', () => tieAlert(c)) : fab(`Decide ${s.hostName}`);
    else if (c.isActor()) action = fab(`Te toca, ${c.me()?.name || ''}`, () => { unlockAudio(); sfx.pop(); c.send({ t: 'start' }); });
    else if (s.actor) action = fab(`Turno de ${s.actor.name}`);
    return [
      topbar(meta(top), historyBtn(c)),
      s.ranking.map(rk => { const t = c.team(rk.teamId); return h('div', { class: 'team-card row', style: { background: t.color, color: INK } }, h('span', { class: 'd fit', style: 'font-size:28px;min-width:0;flex:1' }, t.name), h('span', { class: 'd tnum', style: 'font-size:44px' }, String(rk.points))); }),
      s.phase !== 'tie' ? skipBtn(c) : null,
      action,
    ];
  });
  el.classList.add('has-fab');
  const maybeTie = () => { if (c.isHost && c.snap.phase === 'tie' && !tieShown) { tieShown = true; setTimeout(() => tieAlert(c), 600); } };
  maybeTie();
  return { update: snap => { r.update(snap); el.classList.add('has-fab'); maybeTie(); } };
}

async function tieAlert(c) {
  const s = c.snap;
  if (s.phase !== 'tie') return;
  sfx.tie();
  const v = await openAlert({
    tone: 'info', icon: 'scale', title: '¡Empate!',
    data: s.tied.map(id => { const t = c.team(id); return h('div', { class: 'r' }, h('span', null, dot(t.color), t.name), h('b', null, String(s.tieScores?.[id] ?? ''))); }),
    buttons: [{ label: 'Ronda extra', value: 'extra', kind: 'primary' }, { label: 'Dejarlo así', value: 'tie', kind: 'ghost' }],
  });
  if (v === 'extra') c.host.extraRound(); else if (v === 'tie') c.host.keepTie();
}

function done(el, c) {
  const leave = () => { if (c.isHost) c.host.close(); c.leave(); c.goHome(); };
  const build = () => {
    const s = c.snap;
    const winners = (s.winners || []).map(id => c.team(id)).filter(Boolean);
    if (!winners.length) return [topbar(h('span'), historyBtn(c))];
    const pts = Object.fromEntries(s.ranking.map(r => [r.teamId, r.points]));
    const hero = winners.length > 1
      ? h('div', { class: 'team-card', style: { background: 'var(--card)', flex: '1 0 auto' } }, h('div', { class: 'd fit', style: 'font-size:clamp(40px,12vw,54px)' }, winners.map(t => t.name).join(' y ')), h('div', { class: 'd', style: 'font-size:26px;margin-top:6px' }, `Empate · ${pts[winners[0].id]}`))
      : teamCard(winners[0], [h('div', { style: 'font-size:16px;font-weight:600;opacity:.7;margin-bottom:4px' }, 'Ganan'), h('div', { class: 'd fit', style: 'font-size:clamp(52px,16vw,72px)' }, winners[0].name), h('div', { class: 'd', style: 'font-size:28px;margin-top:6px' }, String(pts[winners[0].id]))], { flex: '1 0 auto' });
    return [
      topbar(h('span'), historyBtn(c)),
      hero,
      s.ranking.filter(r => !s.winners.includes(r.teamId)).map(r => h('div', { class: 'muted', style: 'display:flex;justify-content:space-between;padding:0 6px;font-size:15px' }, h('span', null, c.team(r.teamId).name), h('span', null, String(r.points)))),
      h('div', { class: 'stack' },
        c.isHost ? h('button', { class: 'btn-l', onClick: () => c.host.rematch() }, 'Revancha') : null,
        h('button', { class: 'btn-c', onClick: leave }, c.isHost ? 'Cerrar sala' : 'Salir')),
    ];
  };
  let last = JSON.stringify(c.snap.winners);
  const r = rebuildOn(el, build);
  const colors = (c.snap.winners || []).map(id => c.team(id)?.color).filter(Boolean);
  setTimeout(() => { sfx.win(); confetti(colors.concat('#C8A8F0', '#fff')); }, 250);
  return { update: snap => { const w = JSON.stringify(snap.winners); if (w !== last) { last = w; r.update(); } } };
}

// ---------- Conexión ----------
function connecting(el) {
  put(el, h('div', { class: 'center-msg' }, h('div', { class: 'd', style: 'font-size:40px' }, 'Conectando'), h('div', { class: 'dots' }, h('i'), h('i'), h('i'))));
}

function hostWait(el, c) {
  put(el,
    h('div', { class: 'center-msg' },
      h('div', { class: 'd fit', style: 'font-size:40px' }, 'Esperando', h('br'), `a ${c.snap?.hostName || 'la sala'}`),
      h('div', { class: 'dots' }, h('i'), h('i'), h('i'))),
    h('button', { class: 'btn-c', onClick: () => { c.leave(); c.goHome(); } }, 'Salir'),
  );
}

const SCREENS = {
  connecting, 'host-wait': hostWait,
  'lobby-host': lobbyHost, 'lobby-guest': lobbyGuest,
  'intro-actor': introActor, 'wait-turn': waitTurn,
  'team-view': teamView, 'rival-view': rivalView, 'review-wait': reviewWait,
  score, done,
};

// ---------- Entrar como anfitrión ----------
/** kind: el juego de la sala, 'mimica' o 'impostor'. */
export async function createRoom(name, home, kind = 'mimica') {
  const client = await startHost({ name, kind });
  bindClient(client, home);
  client.render();
  return client;
}

export async function resumeRoom(session, home) {
  if (session.kind === 'host') {
    const client = await startHost({ restore: true });
    bindClient(client, home);
    client.render();
    return;
  }
  const client = new Client({ code: session.code, name: session.name });
  bindClient(client, home);
  client.render();
  try { await client.connect(); } catch { client.online = false; client.render(); client.retry(); }
}
