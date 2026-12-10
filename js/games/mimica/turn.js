// El turno: «Le toca a», tu mano, cuenta atrás, jugando y revisión.
import { h, icon, wait, reducedMotion, put } from '../../ui/dom.js';
import { go, isCurrent } from '../../core/router.js';
import { openAlert, toast } from '../../ui/overlay.js';
import { sfx, vibrate, unlockAudio, keepAwake } from '../../core/sound.js';
import { settings } from '../../core/store.js';
import { state, saveGame, draw } from './state.js';
import { currentSlot, getTeam, playerLabel, PREP_SECONDS, TOKENS_PER_TEAM } from './engine.js';
import { finishTurn, exitToHome, endGame } from './flow.js';
import { historyScreen } from './results.js';

const INK = '#170b07';
const pts = c => (c.h ? 2 : 1);
const ptsLabel = n => (n === 1 ? '1 punto' : `${n} puntos`);

/**
 * Las pantallas del turno (mano, cuenta atrás, juego y revisión) no saben de qué modo vienen:
 * reciben un «adaptador» T con lo que necesitan. Este es el del modo un móvil; el modo sala tiene el suyo.
 */
export function singleAdapter() {
  const { g, team, name } = slotInfo();
  return {
    mode: 'single', team, name, config: g.config,
    tokens: () => team.tokens,
    drawHand: n => draw(n),
    drawOne: () => draw(1)[0] || null,
    spendToken() { const [nc] = draw(1); if (!nc) return null; team.tokens--; g.turnSpent = (g.turnSpent || 0) + 1; saveGame(); return nc; },
    undoToken() { team.tokens++; g.turnSpent = Math.max(0, (g.turnSpent || 0) - 1); saveGame(); },
    emit() {},
    onAnnul() {}, onNet() {},
    confirm: cards => finishTurn(cards),
    exit: () => exitToHome(),
    canExit: true,
  };
}

function slotInfo() {
  const g = state.game;
  const slot = currentSlot(g);
  const team = getTeam(g, slot.teamId);
  const name = playerLabel(g, slot.teamId, slot.playerId);
  const named = !!team.players.find(p => p.id === slot.playerId)?.name?.trim();
  return { g, slot, team, name, named };
}

export async function gameMenu(onResume) {
  const v = await openAlert({
    tone: 'info', icon: 'dots', title: 'Partida en curso', menu: true,
    buttons: [
      { label: 'Seguir jugando', value: 'go', cancel: true },
      { label: 'Ver historial', value: 'hist', kind: 'ghost' },
      { label: 'Salir a la portada', value: 'home', kind: 'ghost' },
      { label: 'Terminar partida', value: 'end', kind: 'ghost-danger' },
    ],
  });
  if (v === 'hist') go(historyScreen, { back: () => go(turnIntro) });
  else if (v === 'home') exitToHome();
  else if (v === 'end') confirmEnd(onResume);
  else onResume?.();
}

export async function confirmEnd(onCancel) {
  const ok = await openAlert({
    tone: 'danger', icon: 'door', title: '¿Terminar la partida?',
    body: 'Se perderán el marcador y el historial. No se puede deshacer.',
    buttons: [{ label: 'Terminar partida', value: true, kind: 'danger' }, { label: 'Seguir jugando', value: false, kind: 'ghost' }],
  });
  if (ok) endGame(); else onCancel?.();
}

// ---------- Le toca a ----------
export function turnIntro(el) {
  const { g, team, name } = slotInfo();
  // Si el turno anterior se abandonó a medias, se devuelven las fichas que se gastaron en él.
  if (g.turnSpent) { team.tokens = Math.min(TOKENS_PER_TEAM, team.tokens + g.turnSpent); g.turnSpent = 0; saveGame(); }
  el.classList.add('has-fab', 'stagger');
  put(el,
    h('div', { class: 'topbar' },
      h('span', { class: 'screen-meta' }, shortRound(g)),
      h('button', { class: 'icon-btn', 'aria-label': 'Menú de la partida', onClick: () => gameMenu() }, icon('dots'))),
    h('div', { class: 'team-card', style: { background: team.color, color: INK, flex: '1 0 auto' } },
      h('div', { class: 'd fit', style: 'font-size:clamp(52px,16vw,72px)' }, team.name),
      h('div', { style: 'font-size:20px;font-weight:600;margin-top:8px' }, name)),
    h('div', { class: 'fab-wrap' },
      h('button', { class: 'fab text', onClick: () => { unlockAudio(); sfx.pop(); startTurnScreens(singleAdapter()); } }, 'Empezar')),
  );
}

export function startTurnScreens(T) {
  if (T.config.cards) go(handScreen, T);
  else go(countdown, { T, hand: null });
}

export const shortRound = g => g.extraNo > 0 ? `Ronda extra${g.extraNo > 1 ? ' ' + g.extraNo : ''}` : `Ronda ${Math.min(g.roundNo, g.config.rounds)} · ${g.config.rounds}`;

const tokensEl = n => h('span', { class: 'tokens', 'aria-label': `${n} fichas` }, Array.from({ length: TOKENS_PER_TEAM }, (_, i) => h('i', { class: i < n ? '' : 'off' })));

// ---------- Tu mano ----------
export function handScreen(el, T) {
  let hand = T.drawHand(T.config.cards);
  let left = PREP_SECONDS;
  el.classList.add('has-fab');

  const ringNum = h('span', null, String(left));
  const ring = h('div', { class: 'ring', 'aria-label': 'Tiempo para preparar' });
  ring.innerHTML = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="#1a1a1a" stroke-width="3.5"/><circle class="fg" cx="20" cy="20" r="17" fill="none" stroke="#C8A8F0" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="106.8" stroke-dashoffset="0"/></svg>';
  ring.append(ringNum);
  const list = h('div', { class: 'hand' });
  const tokBox = h('div', { style: 'display:flex;justify-content:center;margin-top:6px' });

  put(el,
    h('div', { class: 'topbar' }, h('div', { class: 'd', style: 'font-size:40px' }, 'Tu mano'), ring),
    list,
    tokBox,
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: begin }, 'Empezar')),
  );

  function render() {
    const tk = T.tokens();
    tokBox.replaceChildren(tokensEl(tk));
    list.replaceChildren(...hand.map((c, i) => {
      const under = h('div', { class: 'hand-under' + (tk ? '' : ' empty') }, icon(tk ? 'refresh' : 'x'), tk ? 'Cambiar · 1 ficha' : 'Sin fichas');
      const card = h('div', { class: 'hand-card' },
        h('div', { class: 'wd' }, h('div', { class: 'd' }, c.w)),
        h('span', { class: 'hard-dot' + (c.h ? ' on' : ''), 'aria-label': c.h ? 'Difícil' : null }),
        h('span', { class: 'grip' }, icon('grip')));
      bindCard(card, under, i);
      return h('div', { class: 'hand-slot' }, under, card);
    }));
  }

  function bindCard(card, under, i) {
    card.addEventListener('pointerdown', e => {
      const sx = e.clientX, sy = e.clientY;
      let axis = null, dx = 0, dy = 0, target = i;
      card.setPointerCapture(e.pointerId);
      const cards = [...list.querySelectorAll('.hand-card')];
      const step = card.parentElement.offsetHeight + 9;
      const move = ev => {
        dx = ev.clientX - sx; dy = ev.clientY - sy;
        if (!axis && Math.hypot(dx, dy) > 8) {
          axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
          if (axis === 'y') { card.classList.add('lift'); cards.forEach(c => { if (c !== card) c.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; }); }
        }
        if (axis === 'y') {
          card.style.transform = `translateY(${dy}px) scale(1.03)`;
          const nt = Math.max(0, Math.min(hand.length - 1, i + Math.round(dy / step)));
          if (nt !== target) { target = nt; sfx.tap(); vibrate(8); }
          cards.forEach((c, k) => {
            if (c === card) return;
            let o = 0;
            if (i < target && k > i && k <= target) o = -step;
            if (i > target && k < i && k >= target) o = step;
            c.style.transform = `translateY(${o}px)`;
          });
        } else if (axis === 'x') {
          const x = Math.min(0, dx) * (T.tokens() ? 1 : 0.35);
          card.style.transform = `translateX(${x}px)`;
          under.style.opacity = Math.min(1, -dx / 80);
        }
      };
      const up = () => {
        card.removeEventListener('pointermove', move); card.removeEventListener('pointerup', up); card.removeEventListener('pointercancel', up);
        if (axis === 'y') {
          const [c] = hand.splice(i, 1); hand.splice(target, 0, c);
          card.style.transition = 'transform .18s'; card.style.transform = `translateY(${(target - i) * step}px)`;
          setTimeout(render, 180);
        } else if (axis === 'x' && dx < -90 && T.tokens()) {
          swap(i, card);
        } else {
          if (axis === 'x' && dx < -90) { sfx.nope(); card.classList.add('shake'); setTimeout(() => card.classList.remove('shake'), 400); toast('No os quedan fichas de cambio'); }
          card.style.transition = 'transform .4s cubic-bezier(.34,1.56,.64,1)'; card.style.transform = '';
          under.style.transition = 'opacity .3s'; under.style.opacity = 0;
        }
      };
      card.addEventListener('pointermove', move); card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
    });
  }

  function swap(i, card) {
    const nc = T.spendToken();
    if (!nc) { toast('No quedan más palabras'); render(); return; }
    const old = hand[i];
    sfx.swap(); vibrate(15);
    card.style.transition = 'transform .25s ease-in, opacity .25s'; card.style.transform = 'translateX(-120%) rotate(-8deg)'; card.style.opacity = 0;
    setTimeout(() => {
      hand[i] = nc; render();
      const n = list.children[i]?.querySelector('.hand-card');
      n?.animate([{ transform: 'translateX(110%) rotate(6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.34,1.4,.64,1)' });
      toast(`«${old.w}» cambiada por «${nc.w}»`, { label: 'Deshacer', onClick: () => { hand[i] = old; T.undoToken(); render(); } });
    }, 250);
  }


  const fg = () => ring.querySelector('.fg');
  const timer = setInterval(() => {
    left--;
    ringNum.textContent = String(Math.max(0, left));
    fg().style.strokeDashoffset = String(106.8 * (1 - left / PREP_SECONDS));
    if (left <= 5) fg().style.stroke = '#FF6B5B';
    if (left <= 3 && left > 0) sfx.tick();
    if (left <= 0) begin();
  }, 1000);

  let started = false;
  function begin() {
    if (started) return; started = true;
    clearInterval(timer); unlockAudio();
    T.emit({ phase: 'countdown' });
    go(countdown, { T, hand });
  }
  render();
  T.emit({ phase: 'prep' });
  return () => clearInterval(timer);
}

// ---------- Cuenta atrás ----------
export function countdown(el, { T, hand }) {
  keepAwake(true);
  el.style.justifyContent = 'center'; el.style.alignItems = 'center'; el.style.textAlign = 'center';
  const num = h('div', { class: 'big-count' }, '3');
  put(el, num);
  const timers = [];
  const show = (txt, small) => {
    num.textContent = txt; num.style.fontSize = small ? 'min(30vw, 120px)' : '';
    if (!reducedMotion()) num.animate([{ transform: 'scale(2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.35 }, { transform: 'scale(.9)', opacity: 1 }], { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  [3, 2, 1].forEach((n, i) => timers.push(setTimeout(() => { show(String(n)); sfx.beep(); vibrate(20); }, i * 850)));
  timers.push(setTimeout(() => { show('¡Ya!', true); sfx.go(); vibrate(60); }, 3 * 850));
  timers.push(setTimeout(() => go(playScreen, { T, hand }), 3 * 850 + 520));
  return () => timers.forEach(clearTimeout);
}

// ---------- Jugando ----------
export function playScreen(el, { T, hand }) {
  const cfg = T.config;
  const limited = cfg.cards > 0;
  const queue = limited ? hand.slice() : [];
  const done = [];
  let current = null, passes = 0, running = false, busy = false, finished = false;
  const total = cfg.time * 1000;
  let remaining = total, endAt = 0, raf = 0, lastSec = null;

  const clock = h('span', { class: 'clock' }, fmtClock(total));
  const barFill = h('i');
  const progress = limited ? h('div', { class: 'progress-bars' }) : null;
  const hintUp = h('div', { class: 'hint' }, icon('arrow-up'), 'Acertada');
  const hintDown = h('div', { class: 'hint' });
  const zone = h('div', { class: 'play-zone' }, h('div', { class: 'word-card back', 'aria-hidden': 'true' }));
  const fabText = h('span');
  const flash = h('div', { class: 'flash' });
  const floatPts = h('div', { class: 'float-pts', 'aria-hidden': 'true' });
  const buttons = settings.buttons ? h('div', { style: 'display:grid;grid-template-columns:1fr 1.4fr;gap:10px' },
    h('button', { class: 'btn-c', onClick: () => resolve(false) }, 'Pasar'),
    h('button', { class: 'btn-l', onClick: () => resolve(true) }, 'Acertada')) : null;

  put(el,
    h('div', { class: 'topbar' },
      h('span', { style: 'width:44px' }),
      clock,
      h('button', { class: 'icon-btn', 'aria-label': 'Pausa', onClick: () => pause() }, icon('pause'))),
    progress, zone, buttons,
    flash, floatPts,
  );

  function fmtClock(ms) { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  const passesLeft = () => (cfg.passLimit ? cfg.passLimit - passes : Infinity);

  function updateInfo() {
    const ok = done.filter(c => c.ok).length;
    const p = done.reduce((a, c) => a + (c.ok ? pts(c) : 0), 0);
    fabText.replaceChildren(`${ok} ${ok === 1 ? 'acierto' : 'aciertos'}`, h('span', { style: 'color:#444;margin:0 10px' }, '|'), h('span', { class: 'accent' }, `+${ptsLabel(p)}`));
    const pl = passesLeft();
    hintDown.replaceChildren(icon('arrow-down'), pl === Infinity ? 'Pasar' : pl > 0 ? `Pasar · ${pl === 1 ? 'queda 1' : `quedan ${pl}`}` : 'Sin pases');
    hintDown.classList.toggle('off', pl <= 0);
    if (progress) {
      progress.replaceChildren(...hand.map(c => {
        const r = done.find(d => d === c);
        return h('i', { class: r ? (r.ok ? 'ok' : 'no') : c === current ? 'now' : '' });
      }));
    }
  }

  function nextCard() {
    current = limited ? (queue.shift() || null) : T.drawOne();
    if (!current) { finish('hand'); return; }
    sendLive();
    const card = h('div', { class: 'word-card', role: 'group', 'aria-label': `Palabra: ${current.w}` },
      h('span', { class: 'd w fit' }, current.w));
    zone.append(card);
    if (!reducedMotion()) card.animate([{ transform: 'scale(.93) translateY(16px)', opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    bindDrag(card);
    updateInfo();
  }

  function bindDrag(card) {
    card.addEventListener('pointerdown', e => {
      if (!running || busy) return;
      const sx = e.clientX, sy = e.clientY; let dx = 0, dy = 0;
      card.setPointerCapture(e.pointerId); card.style.transition = 'none';
      const move = ev => {
        dx = ev.clientX - sx; dy = ev.clientY - sy;
        card.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx * 0.06}deg)`;
        hintUp.classList.toggle('on', dy < -60 || dx > 60);
        hintDown.classList.toggle('on', dy > 60 || dx < -60);
      };
      const up = () => {
        card.removeEventListener('pointermove', move); card.removeEventListener('pointerup', up); card.removeEventListener('pointercancel', up);
        hintUp.classList.remove('on'); hintDown.classList.remove('on');
        const isOk = dy < -70 || dx > 70, isPass = dy > 70 || dx < -70;
        if (isOk || isPass) { if (resolve(isOk, card)) return; }
        card.style.transition = 'transform .45s cubic-bezier(.34,1.56,.64,1)'; card.style.transform = '';
      };
      card.addEventListener('pointermove', move); card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
    });
  }

  function resolve(ok, cardEl, forced) {
    if (!running || busy || !current) return false;
    const card = cardEl || zone.querySelector('.word-card:not(.back)');
    if (!ok && !forced && passesLeft() <= 0) {
      sfx.nope(); vibrate([10, 30, 10]);
      card?.classList.add('shake'); setTimeout(() => card?.classList.remove('shake'), 400);
      toast('Ya no podéis pasar más cartas en este turno');
      return false;
    }
    busy = true;
    if (!ok) passes++;
    current.ok = ok; done.push(current);
    T.emit({ fx: ok ? 'ok' : 'pass', w: current.w });
    if (ok) {
      sfx.ok(); vibrate(30);
      floatPts.textContent = `+${pts(current)}`;
      floatPts.animate([{ opacity: 0, transform: 'translate(-50%, 10px) scale(.6)' }, { opacity: 1, transform: 'translate(-50%, -14px) scale(1.15)', offset: 0.3 }, { opacity: 0, transform: 'translate(-50%, -60px) scale(1)' }], { duration: 850, easing: 'ease-out' });
    } else { sfx.pass(); vibrate([15, 40, 15]); }
    flash.style.background = ok ? '#C8A8F0' : '#FF6B5B';
    flash.animate([{ opacity: 0.22 }, { opacity: 0 }], { duration: 380 });
    if (card) {
      card.style.transition = 'transform .32s cubic-bezier(.5,0,.75,0), opacity .32s';
      card.style.transform = ok ? 'translate(90px, -120vh) rotate(18deg)' : 'translate(-90px, 120vh) rotate(-18deg)';
      card.style.opacity = '0';
      setTimeout(() => card.remove(), 340);
    }
    updateInfo();
    setTimeout(() => { busy = false; if (running) nextCard(); }, 300);
    return true;
  }

  function loop() {
    if (!running) return;
    remaining = Math.max(0, endAt - performance.now());
    clock.textContent = fmtClock(remaining);
    barFill.style.transform = `scaleX(${remaining / total})`;
    const s = Math.ceil(remaining / 1000);
    const low = s <= 10;
    clock.classList.toggle('low', low);
    barFill.style.background = low ? '#FF6B5B' : '';
    if (s !== lastSec) { if (s <= 5 && s > 0) { sfx.tick(); vibrate(10); } lastSec = s; sendLive(); }
    if (remaining <= 0) { finish('time'); return; }
    raf = setTimeout(loop, 100); // temporizador simple: no depende de que la pestaña pinte fotogramas
  }
  function startClock() { endAt = performance.now() + remaining; running = true; loop(); sendLive(); }
  function sendLive() {
    const rem = running ? Math.max(0, endAt - performance.now()) : remaining;
    T.emit({ phase: 'play', live: { remaining: Math.round(rem), paused: !running && !finished, word: current?.w || null,
      progress: limited ? hand.map(c => { const r = done.find(d => d === c); return r ? (r.ok ? 'ok' : 'no') : c === current ? 'now' : ''; }) : null } });
  }
  // «Ha hablado»: un rival anula la carta actual; cuenta como pasada aunque no queden pases.
  T.onAnnul(by => {
    if (!running || busy || !current || finished) return;
    const card = zone.querySelector('.word-card:not(.back)');
    passes--; // no gasta pase
    toast(`${by} ha anulado «${current.w}»`);
    resolve(false, card, true);
  });
  T.onNet(online => { if (!online && running) pause('net'); });

  async function pause(reason) {
    if (!running || finished) return;
    running = false; clearTimeout(raf);
    remaining = Math.max(0, endAt - performance.now());
    zone.style.visibility = 'hidden';
    sendLive();
    const v = await openAlert({
      tone: 'info', icon: 'pause', title: reason === 'net' ? 'Sin conexión' : 'Pausa', dismissable: false, menu: true,
      buttons: [
        { label: 'Seguir', value: 'go', cancel: true },
        { label: 'Terminar turno', value: 'end', kind: 'ghost' },
        T.canExit ? { label: 'Salir', value: 'exit', kind: 'ghost-danger' } : null,
      ].filter(Boolean),
    });
    if (!isCurrent(el)) return;
    if (v === 'end') { zone.style.visibility = ''; finish('manual'); return; }
    if (v === 'exit') {
      const out = await openAlert({
        tone: 'warn', icon: 'door', title: '¿Salir de la partida?',
        body: 'La partida queda guardada. Este turno se repetirá.',
        buttons: [{ label: 'Salir a la portada', value: true, kind: 'primary' }, { label: 'Seguir jugando', value: false, kind: 'ghost' }],
      });
      if (out) { finished = true; T.exit(); return; }
    }
    zone.style.visibility = '';
    startClock();
  }

  function onVisibility() { if (document.hidden) pause(); }
  document.addEventListener('visibilitychange', onVisibility);

  async function finish(reason) {
    if (finished) return; finished = true;
    running = false; clearTimeout(raf);
    const cards = done.slice();
    if (current && !done.includes(current)) cards.push({ ...current, ok: null });
    queue.forEach(c => cards.push({ ...c, ok: null }));
    T.emit({ phase: 'review', fx: reason === 'time' ? 'time' : null, live: null });
    if (reason === 'time') {
      sfx.buzz(); vibrate([200, 80, 200]);
      el.classList.add('shake');
      zone.replaceChildren(h('div', { class: 'word-card', style: 'cursor:default' }, h('span', { class: 'd w' }, '¡Tiempo!')));
      await wait(1100);
    } else if (reason === 'hand') {
      await wait(250);
    }
    if (isCurrent(el)) go(reviewScreen, { T, cards, reason });
  }

  updateInfo();
  nextCard();
  startClock();
  return () => { running = false; clearTimeout(raf); document.removeEventListener('visibilitychange', onVisibility); };
}

// ---------- Revisión ----------
export function reviewScreen(el, { T, cards, reason }) {
  const team = T.team;
  keepAwake(false);
  el.classList.add('has-fab');
  const ptsEl = h('div', { class: 'd', style: 'font-size:28px' });
  const title = { time: '¡Tiempo!', hand: '¡Hecho!', manual: 'Fin del turno' }[reason] || 'Fin del turno';
  const list = h('div', { class: 'stack', style: 'gap:9px' });
  put(el,
    h('div', { class: 'team-card', style: { background: team.color, color: INK, minHeight: '150px' } },
      h('div', { class: 'd', style: 'font-size:clamp(44px,13vw,56px)' }, title), ptsEl),
    list,
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab text', onClick: () => { sfx.pop(); T.confirm(cards); } }, 'Confirmar')),
  );

  function render() {
    const p = cards.reduce((a, c) => a + (c.ok ? pts(c) : 0), 0);
    ptsEl.textContent = `+${p}`;
    list.replaceChildren(...cards.map(c => {
      const yes = h('button', { class: 'ok' + (c.ok === true ? ' on' : ''), 'aria-label': `${c.w}: acertada`, 'aria-pressed': String(c.ok === true) }, icon('check'));
      const no = h('button', { class: 'no' + (c.ok === false ? ' on' : ''), 'aria-label': `${c.w}: no acertada`, 'aria-pressed': String(c.ok === false) }, icon('x'));
      yes.addEventListener('click', () => { c.ok = true; sfx.tap(); render(); });
      no.addEventListener('click', () => { c.ok = false; sfx.tap(); render(); });
      return h('div', { class: 'row-card' },
        h('div', { style: `flex:1;min-width:0;font-weight:600;font-size:15px;${c.ok ? '' : 'color:#8a8a8a'}` }, c.w),
        c.h ? h('span', { class: 'hard-dot on', 'aria-label': 'Difícil, vale 2' }) : null,
        h('div', { class: 'yn' }, yes, no));
    }));
  }
  render();
}
