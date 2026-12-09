// Cliente del modo sala: lo usa cada móvil (también el del anfitrión, conectado en local).
// Recibe el estado de la sala y decide qué pantalla toca según la fase y el papel de cada uno.
import { load, save, remove } from '../core/store.js';
import { sfx, vibrate } from '../core/sound.js';
import { toast, openAlert, closeAllOverlays } from '../ui/overlay.js';
import { joinRoom, usingLocalNet, sessionKey } from '../net/transport.js';
import { Host } from './host.js';

export function deviceId() {
  // En la red simulada cada pestaña hace de un móvil distinto, así que el id va por pestaña.
  if (usingLocalNet()) return sessionKey('dev').slice(4);
  let id = load('deviceId', null);
  if (!id) { id = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); save('deviceId', id); }
  return id;
}

let current = null;
export const activeClient = () => current;

export class Client {
  constructor({ code, name, host = null }) {
    this.code = code;
    this.name = name;
    this.id = deviceId();
    this.host = host;
    this.isHost = !!host;
    this.snap = null;
    this.role = null;            // Impostor: el papel de este móvil en la palabra actual
    this.online = false;
    this.inTurn = false;         // este móvil está jugando su turno (sus pantallas mandan)
    this.annulHandler = null;
    this.netHandlers = [];
    this.lastMsg = 0;
    this.left = false;
    this.render = () => {};      // lo asigna screens.js
    current = this;
  }

  // ---------- Conexión ----------
  async connect() {
    if (this.isHost) {
      this.host.localClient = this;
      this.online = true;
      this.send({ t: 'hello', deviceId: this.id, name: this.name, fresh: !this.inTurn });
      return;
    }
    const conn = await joinRoom(this.code);
    this.attach(conn);
  }

  attach(conn) {
    this.conn = conn;
    this.online = true;
    this.lastMsg = Date.now();
    this.netHandlers.forEach(f => f(true));
    conn.on('message', m => this.receive(m));
    conn.on('close', () => { if (this.conn === conn) this.lost(); });
    this.send({ t: 'hello', deviceId: this.id, name: this.name, fresh: !this.inTurn });
    clearInterval(this.watch);
    this.watch = setInterval(() => { if (this.online && Date.now() - this.lastMsg > 4000) this.lost(); }, 1000);
    save(sessionKey('sala:guest'), { code: this.code, name: this.name, at: Date.now() });
  }

  lost() {
    if (!this.online || this.left) return;
    this.online = false;
    try { this.conn?.close(); } catch { /* nada */ }
    this.conn = null;
    this.netHandlers.forEach(f => f(false));
    this.render();
    this.retry();
  }

  async retry() {
    while (!this.online && !this.left) {
      await new Promise(r => setTimeout(r, 2000));
      if (this.online || this.left) return;
      try { const conn = await joinRoom(this.code); if (this.left) { conn.close(); return; } this.attach(conn); } catch { /* seguimos probando */ }
    }
  }

  send(m) {
    if (this.isHost) { this.host.fromLocal(m); return; }
    this.conn?.send(m);
  }

  leave() {
    this.left = true;
    clearInterval(this.watch);
    if (!this.isHost) { this.send({ t: 'leave' }); setTimeout(() => { try { this.conn?.close(); } catch { /* nada */ } }, 200); }
    remove(sessionKey('sala:guest'));
    if (current === this) current = null;
  }

  // ---------- Mensajes ----------
  receive(m) {
    this.lastMsg = Date.now();
    switch (m.t) {
      case 'ping': this.send({ t: 'pong' }); return;
      case 'welcome': return;
      case 'snap': {
        const prev = this.snap;
        this.snap = m.snap;
        this.soundFor(prev, m.snap);
        this.render();
        return;
      }
      case 'hand': this.onHand?.(m); return;
      case 'role': this.role = m; this.render(); return;
      case 'annul': this.annulHandler?.(m.by); return;
      case 'fx':
        if (m.fx === 'ok') { sfx.ok(); vibrate(20); } else if (m.fx === 'pass') sfx.pass(); else if (m.fx === 'time') { sfx.buzz(); vibrate([150, 60, 150]); }
        return;
      case 'notice': toast(m.text); return;
      case 'reject':
        this.leave();
        openAlert({ tone: 'warn', icon: 'alert', title: m.reason === 'full' ? 'La sala está llena' : 'La partida ya ha empezado', buttons: [{ label: 'Vale', value: 1, kind: 'primary' }] });
        this.onExit?.();
        return;
      case 'closed':
        this.leave();
        closeAllOverlays();
        openAlert({ tone: 'info', icon: 'door', title: 'La sala se ha cerrado', buttons: [{ label: 'Vale', value: 1, kind: 'primary' }] });
        this.onExit?.();
        return;
      default:
    }
  }

  soundFor(prev, snap) {
    if (!prev || this.inTurn) return;
    if (prev.phase !== 'play' && snap.phase === 'play') { sfx.go(); vibrate(40); }
    if (prev.phase !== snap.phase && (snap.phase === 'done')) sfx.win();
    // Tics de los últimos segundos: solo el equipo de quien actúa
    if (snap.phase === 'play' && snap.live && !snap.live.paused && this.myTeam() === snap.actor?.teamId) {
      const s = Math.ceil(snap.live.remaining / 1000);
      if (s <= 5 && s > 0 && s !== this.lastTick) { sfx.tick(); this.lastTick = s; }
    }
  }

  // ---------- Ayudas para las pantallas ----------
  me() { return this.snap?.players.find(p => p.id === this.id) || null; }
  myTeam() { return this.me()?.teamId || null; }
  team(id) { return this.snap?.teams.find(t => t.id === id) || null; }
  isActor() { return this.snap?.actor?.playerId === this.id; }
}

/** Sesión guardada para volver a una sala tras cerrar la app. */
export function savedSession() {
  const host = load(sessionKey('sala:host'), null);
  if (host) return { kind: 'host', code: host.code };
  const guest = load(sessionKey('sala:guest'), null);
  if (guest && Date.now() - guest.at < 6 * 3600e3) return { kind: 'guest', code: guest.code, name: guest.name };
  return null;
}

export async function startHost({ name, restore = false, kind = 'mimica' }) {
  const host = restore ? Host.restore() : Host.create({ deviceId: deviceId(), name, kind });
  await host.open();
  const client = new Client({ code: host.code, name: host.player(host.hostId)?.name || name, host });
  await client.connect();
  return client;
}
