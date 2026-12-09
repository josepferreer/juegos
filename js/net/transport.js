// Conexión entre móviles. Dos implementaciones con la misma forma:
//  - PeerJS (real): conexión directa entre navegadores; el servidor público solo hace de «presentador».
//  - Local (pruebas): pestañas del mismo navegador a través de BroadcastChannel, con retardos,
//    pérdidas y cortes simulados desde window.__net. Se activa con ?net=local en la URL.
// PeerJS 1.5.4 guardado en el repo (js/vendor): la sala no depende de que responda un CDN.
// Ruta relativa a este archivo para que funcione también en la subcarpeta de GitHub Pages.
const PEER_SRC = new URL('../vendor/peerjs.min.js', import.meta.url).href;
const PREFIX = 'jaleo-sala-';

export const usingLocalNet = () => new URLSearchParams(location.search).get('net') === 'local';

/** En la red simulada todas las pestañas comparten almacenamiento; cada una guarda su sesión aparte. */
export function sessionKey(key) {
  if (!usingLocalNet()) return key;
  let t = sessionStorage.getItem('jaleo:tabDevice');
  if (!t) { t = 'tab' + Math.random().toString(36).slice(2, 9); sessionStorage.setItem('jaleo:tabDevice', t); }
  return `${key}:${t}`;
}

class Emitter {
  on(type, fn) { ((this._h ??= {})[type] ??= []).push(fn); return this; }
  emit(type, ...args) { (this._h?.[type] || []).slice().forEach(fn => { try { fn(...args); } catch (e) { console.error(e); } }); }
}

export class NetError extends Error {
  constructor(type, message) { super(message || type); this.type = type; }
}

// ---------------- PeerJS ----------------
let peerLoading = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  peerLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PEER_SRC; s.async = true;
    s.onload = () => resolve(window.Peer);
    s.onerror = () => { peerLoading = null; reject(new NetError('offline', 'No se ha podido cargar la conexión')); };
    document.head.append(s);
  });
  return peerLoading;
}

function wrapPeerConn(conn, onClose) {
  const c = new Emitter();
  c.send = msg => { try { if (conn.open) conn.send(msg); } catch { /* conexión caída */ } };
  c.close = () => { try { conn.close(); } catch { /* nada */ } onClose?.(); };
  conn.on('data', d => c.emit('message', d));
  conn.on('close', () => c.emit('close'));
  conn.on('error', () => c.emit('close'));
  return c;
}

async function peerHost(code) {
  const Peer = await loadPeer();
  return new Promise((resolve, reject) => {
    const peer = new Peer(PREFIX + code.toLowerCase(), { debug: 0 });
    const server = new Emitter();
    let ready = false;
    server.close = () => { try { peer.destroy(); } catch { /* nada */ } };
    peer.on('open', () => { ready = true; resolve(server); });
    peer.on('connection', conn => conn.on('open', () => server.emit('connection', wrapPeerConn(conn))));
    peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* nada */ } });
    peer.on('error', err => {
      if (ready) { server.emit('error', err); return; }
      try { peer.destroy(); } catch { /* nada */ }
      reject(new NetError(err.type === 'unavailable-id' ? 'taken' : 'offline', err.message));
    });
  });
}

async function peerJoin(code) {
  const Peer = await loadPeer();
  return new Promise((resolve, reject) => {
    const peer = new Peer({ debug: 0 });
    let settled = false;
    const fail = e => { if (settled) return; settled = true; clearTimeout(timer); try { peer.destroy(); } catch { /* nada */ } reject(e); };
    const timer = setTimeout(() => fail(new NetError('timeout', 'La sala no responde')), 12000);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code.toLowerCase(), { reliable: true });
      conn.on('open', () => {
        if (settled) return; settled = true; clearTimeout(timer);
        resolve(wrapPeerConn(conn, () => { try { peer.destroy(); } catch { /* nada */ } }));
      });
    });
    peer.on('error', err => fail(new NetError(err.type === 'peer-unavailable' ? 'not-found' : 'offline', err.message)));
  });
}

// ---------------- Red local simulada ----------------
// Sin retardo por defecto: los temporizadores se congelan en pestañas ocultas y falsearían la prueba.
const sim = (window.__net ??= { delay: 0, jitter: 0, drop: 0, offline: false });
let bc = null;
const tabId = 't' + Math.random().toString(36).slice(2, 9);
const localHosts = new Map();   // code -> server
const localEnds = new Map();    // cid -> conn end in this tab
const pending = new Map();      // cid -> resolve

function channel() {
  if (bc) return bc;
  bc = new BroadcastChannel('jaleo-net');
  bc.onmessage = e => {
    if (sim.offline) return;
    const m = e.data;
    if (m.to && m.to !== tabId) return;
    if (m.k === 'connect') {
      const server = localHosts.get(m.code);
      if (!server) return;
      const end = localEnd(m.cid, m.from);
      post({ k: 'accept', cid: m.cid, to: m.from, from: tabId });
      server.emit('connection', end);
    } else if (m.k === 'accept') {
      pending.get(m.cid)?.(m.from); pending.delete(m.cid);
    } else if (m.k === 'data') {
      localEnds.get(m.cid)?.emit('message', m.d);
    } else if (m.k === 'close') {
      const end = localEnds.get(m.cid);
      if (end) { localEnds.delete(m.cid); end.emit('close'); }
    }
  };
  window.addEventListener('pagehide', () => { for (const [cid, end] of localEnds) bc.postMessage({ k: 'close', cid, to: end.peer }); });
  return bc;
}

function post(msg) {
  if (sim.offline) return;
  if (msg.k === 'data' && Math.random() < sim.drop) return;
  const ms = sim.delay + Math.random() * sim.jitter;
  if (ms > 0) setTimeout(() => channel().postMessage(msg), ms);
  else channel().postMessage(msg);
}

function localEnd(cid, peerTab) {
  const c = new Emitter();
  c.peer = peerTab;
  c.send = d => post({ k: 'data', cid, to: peerTab, d });
  c.close = () => { localEnds.delete(cid); post({ k: 'close', cid, to: peerTab }); };
  localEnds.set(cid, c);
  return c;
}

async function localHost(code) {
  channel();
  if (sim.offline) throw new NetError('offline');
  const server = new Emitter();
  server.close = () => localHosts.delete(code);
  localHosts.set(code, server);
  return server;
}

async function localJoin(code) {
  channel();
  if (sim.offline) throw new NetError('offline');
  const cid = 'c' + Math.random().toString(36).slice(2, 10);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(cid); reject(new NetError('not-found')); }, 2500);
    pending.set(cid, hostTab => { clearTimeout(timer); resolve(localEnd(cid, hostTab)); });
    post({ k: 'connect', cid, code, from: tabId });
  });
}

// ---------------- API común ----------------
export const hostRoom = code => (usingLocalNet() ? localHost(code) : peerHost(code));
export const joinRoom = code => (usingLocalNet() ? localJoin(code) : peerJoin(code));
