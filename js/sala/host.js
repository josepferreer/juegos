// Anfitrión del modo sala: guarda la partida, aplica las reglas y reparte el estado a todos los móviles.
// El móvil del anfitrión también juega: su propia interfaz se conecta al anfitrión «en local».
import {
  newGame, currentSlot, getTeam, playerLabel, recordTurn, advance, startExtraRound, acceptTie,
  ranking, standings, drawCards, settle, TOKENS_PER_TEAM,
} from '../games/mimica/engine.js';
import { state as mimica, saveUsed } from '../games/mimica/state.js';
import { load, save, remove, settings } from '../core/store.js';
import { hostRoom, sessionKey } from '../net/transport.js';
import { state as impostor } from '../games/impostor/state.js';
import { impStart, impHandle, impOnHello, impOnOffline, impSnapshot } from '../games/impostor/room.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
export const MAX_DEVICES = 12;
const TURN_PHASES = ['prep', 'countdown', 'play', 'review'];
const wait = ms => new Promise(r => setTimeout(r, ms));

export class Host {
  constructor(data) {
    Object.assign(this, data);
    this.conns = new Map();       // deviceId -> { conn, lastSeen }
    this.localClient = null;      // interfaz del propio anfitrión
    this.server = null;
    this.closed = false;
  }

  /** kind: 'mimica' (equipos y turnos) o 'impostor' (cada uno con su móvil, sin equipos). */
  static create({ deviceId, name, kind = 'mimica' }) {
    if (kind === 'impostor') {
      return new Host({
        kind, code: newCode(), hostId: deviceId,
        players: [{ id: deviceId, name, teamId: null }], teams: [],
        config: { ...impostor.config, temas: [...impostor.config.temas] }, game: null, phase: 'lobby', live: null,
      });
    }
    return new Host({
      kind,
      code: newCode(), hostId: deviceId,
      players: [{ id: deviceId, name, teamId: null }],
      teams: mimica.teams.map(({ id, name: n, color }) => ({ id, name: n, color })),
      config: { ...mimica.config }, game: null, phase: 'lobby', live: null,
    });
  }

  static restore() {
    const d = load(sessionKey('sala:host'), null);
    return d ? new Host(d) : null;
  }

  persist() {
    const { kind, code, hostId, players, teams, config, game, phase } = this;
    save(sessionKey('sala:host'), { kind, code, hostId, players, teams, config, game, phase });
  }

  // ---------- Red ----------
  async open() {
    for (let i = 0; ; i++) {
      try { this.server = await hostRoom(this.code); break; } catch (e) {
        if (e.type === 'taken' && !this.game && this.phase === 'lobby' && i < 3) { this.code = newCode(); continue; }
        if (e.type === 'taken' && i < 25) { await wait(2000); continue; }  // el código anterior aún no se ha liberado
        throw e;
      }
    }
    this.server.on('connection', c => this.attach(c));
    this.hb = setInterval(() => this.heartbeat(), 1000);
    this.persist();
    this.broadcast();
  }

  attach(conn) {
    let id = null;
    conn.on('message', m => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        id = m.deviceId;
        const prev = this.conns.get(id);
        if (prev && prev.conn !== conn) { try { prev.conn.close(); } catch { /* nada */ } }
        this.conns.set(id, { conn, lastSeen: Date.now() });
        this.onHello(m);
        return;
      }
      if (!id) return;
      const entry = this.conns.get(id);
      if (entry) entry.lastSeen = Date.now();
      this.handle(id, m);
    });
    conn.on('close', () => {
      if (id && this.conns.get(id)?.conn === conn) { this.conns.delete(id); this.onOffline(id); }
    });
  }

  heartbeat() {
    const now = Date.now();
    for (const [id, e] of this.conns) {
      if (now - e.lastSeen > 4500) { this.conns.delete(id); try { e.conn.close(); } catch { /* nada */ } this.onOffline(id); }
      else e.conn.send({ t: 'ping' });
    }
  }

  close() {
    this.closed = true;
    this.sendAll({ t: 'closed' }, this.hostId); // el propio anfitrión ya sabe que la cierra
    clearInterval(this.hb);
    setTimeout(() => { try { this.server?.close(); } catch { /* nada */ } }, 300);
    remove(sessionKey('sala:host'));
  }

  // Mensajes desde la interfaz del propio anfitrión
  fromLocal(m) {
    if (m.t === 'hello') { this.onHello({ ...m, deviceId: this.hostId }); return; }
    this.handle(this.hostId, m);
  }

  sendTo(id, msg) {
    if (id === this.hostId) { this.localClient?.receive(msg); return; }
    this.conns.get(id)?.conn.send(msg);
  }
  sendAll(msg, except) {
    for (const [id, e] of this.conns) if (id !== except) e.conn.send(msg);
    if (except !== this.hostId) this.localClient?.receive(msg);
  }

  // ---------- Jugadores ----------
  online(id) { return id === this.hostId || this.conns.has(id); }
  player(id) { return this.players.find(p => p.id === id); }
  get isImpostor() { return this.kind === 'impostor'; }
  actorId() { if (this.isImpostor) return null; const s = this.game?.status === 'playing' ? currentSlot(this.game) : null; return s?.playerId || null; }
  isActor(id) { return !!id && this.actorId() === id; }
  teamOf(id) {
    if (this.isImpostor) return null;
    if (!this.game) return this.player(id)?.teamId || null;
    return this.game.teams.find(t => t.players.some(p => p.id === id))?.id || null;
  }

  onHello({ deviceId, name, fresh }) {
    let p = this.player(deviceId);
    if (!p) {
      if (this.game) { this.sendTo(deviceId, { t: 'reject', reason: 'started' }); return; }
      if (this.players.length >= MAX_DEVICES) { this.sendTo(deviceId, { t: 'reject', reason: 'full' }); return; }
      p = { id: deviceId, name: (name || 'Jugador').slice(0, 20), teamId: null };
      this.players.push(p);
    } else if (name && !this.game) p.name = name.slice(0, 20);
    this.sendTo(deviceId, { t: 'welcome' });
    if (this.isImpostor) { impOnHello(this, deviceId); this.changed(); return; }
    if (this.live) this.live.offline = false;
    // Quien actuaba vuelve sin su turno en marcha (recargó la app): el turno se repite y recupera sus fichas.
    if (fresh && this.isActor(deviceId) && TURN_PHASES.includes(this.phase)) this.resetTurn();
    this.changed();
  }

  onOffline(id) {
    if (this.isImpostor) { impOnOffline(this); this.changed(); return; }
    if (this.isActor(id) && TURN_PHASES.includes(this.phase) && this.phase !== 'review') {
      this.live = { ...(this.live || {}), offline: true, paused: true };
    }
    this.changed();
  }

  // ---------- Acciones ----------
  handle(id, m) {
    if (this.isImpostor) { impHandle(this, id, m); return; }
    switch (m.t) {
      case 'pong': return;
      case 'team':
        if (this.phase === 'lobby' && this.teams.some(t => t.id === m.teamId)) { this.player(id).teamId = m.teamId; this.changed(); }
        return;
      case 'start':
        if (this.isActor(id) && (this.phase === 'intro' || this.phase === 'score')) this.startTurn(id);
        return;
      case 'live':
        if (!this.isActor(id) || !TURN_PHASES.includes(this.phase)) return;
        if (m.phase && TURN_PHASES.includes(m.phase)) this.phase = m.phase;
        if ('live' in m) this.live = m.live ? { ...m.live, offline: false } : null;
        if (m.fx) this.sendAll({ t: 'fx', fx: m.fx }, id);
        this.changed(false);
        return;
      case 'token': {
        if (!this.isActor(id)) return;
        const t = getTeam(this.game, this.teamOf(id));
        if (t.tokens > 0) { t.tokens--; this.game.turnSpent = (this.game.turnSpent || 0) + 1; this.changed(); }
        return;
      }
      case 'untoken': {
        if (!this.isActor(id) || !this.game.turnSpent) return;
        const t = getTeam(this.game, this.teamOf(id));
        t.tokens = Math.min(TOKENS_PER_TEAM, t.tokens + 1); this.game.turnSpent--; this.changed();
        return;
      }
      case 'confirm':
        if (this.isActor(id) && this.phase === 'review' && Array.isArray(m.cards)) this.finishTurn(m.cards);
        return;
      case 'annul': {
        if (this.phase !== 'play' || !this.live?.word) return;
        const actor = this.actorId();
        if (!actor || this.teamOf(id) === this.teamOf(actor)) return;
        const by = this.player(id)?.name || 'Alguien';
        this.sendTo(actor, { t: 'annul', by });
        this.sendAll({ t: 'notice', text: `${by} ha anulado «${this.live.word}»` }, actor);
        return;
      }
      case 'leave':
        if (this.phase === 'lobby') { this.players = this.players.filter(p => p.id !== id); this.conns.delete(id); this.changed(); }
        return;
      default:
    }
  }

  movePlayer(pid, teamId) { const p = this.player(pid); if (p && this.phase === 'lobby') { p.teamId = teamId; this.changed(); } }

  shuffleTeams() {
    if (this.phase !== 'lobby') return;
    const n = Math.max(2, Math.min(this.teams.length, Math.floor(this.players.length / 2)));
    const ps = this.players.slice().sort(() => Math.random() - 0.5);
    ps.forEach((p, i) => { p.teamId = this.teams[i % n].id; });
    this.changed();
  }

  /** Devuelve un texto de error o null si la partida ha empezado. */
  startGame() {
    if (this.isImpostor) return impStart(this);
    if (this.players.some(p => !p.teamId)) return 'Falta gente por elegir equipo';
    const teams = this.teams
      .map(t => ({ ...t, players: this.players.filter(p => p.teamId === t.id).map(p => ({ id: p.id, name: p.name })) }))
      .filter(t => t.players.length);
    if (teams.length < 2) return 'Hacen falta al menos dos equipos';
    if (teams.some(t => t.players.length < 2)) return 'Cada equipo necesita al menos dos jugadores';
    this.game = newGame(this.config, teams);
    this.phase = 'intro'; this.live = null;
    this.changed();
    return null;
  }

  startTurn(actor) {
    const n = this.config.cards;
    const { cards, released } = drawCards(this.game, n ? n + TOKENS_PER_TEAM : 40, {
      myWords: mimica.myWords, globalUsed: mimica.globalUsed, noRepeat: settings.noRepeat,
    });
    released.forEach(w => mimica.globalUsed.delete(w));
    cards.forEach(c => mimica.globalUsed.add(c.w));
    saveUsed();
    this.phase = n ? 'prep' : 'countdown';
    this.live = null;
    this.game.turnSpent = 0;
    this.sendTo(actor, { t: 'hand', hand: cards.slice(0, n || 0), spare: cards.slice(n || 0) });
    this.changed();
  }

  resetTurn() {
    const g = this.game;
    const team = getTeam(g, currentSlot(g).teamId);
    if (g.turnSpent) team.tokens = Math.min(TOKENS_PER_TEAM, team.tokens + g.turnSpent);
    g.turnSpent = 0;
    this.phase = 'intro'; this.live = null;
  }

  finishTurn(cards) {
    const g = this.game;
    const clean = cards.map(c => ({ w: String(c.w), c: String(c.c || ''), h: !!c.h, ok: c.ok === true ? true : c.ok === false ? false : null }));
    g.turnSpent = 0;
    recordTurn(g, currentSlot(g), clean);
    const out = advance(g);
    this.phase = out === 'tie' ? 'tie' : out === 'done' ? 'done' : 'score';
    this.lastOutcome = out;
    this.live = null;
    this.changed();
  }

  /** Quien tenía el turno se ha ido (o se le apagó el móvil): el turno cuenta como hecho, sin puntos. */
  skipTurn() {
    const a = this.actorId();
    if (!a || this.online(a)) return;
    if (!['intro', 'score', ...TURN_PHASES].includes(this.phase)) return;
    if (TURN_PHASES.includes(this.phase)) this.resetTurn();
    this.finishTurn([]);
  }

  extraRound() { startExtraRound(this.game); this.phase = 'intro'; this.changed(); }
  keepTie() { acceptTie(this.game); this.phase = 'done'; this.changed(); }
  rematch() {
    const teams = this.game.teams.map(({ tokens, ...t }) => t);
    this.game = newGame(this.config, teams);
    this.phase = 'intro'; this.live = null; this.changed();
  }

  /** Tras una corrección del historial: recalcula el resultado y la fase. */
  afterCorrection() {
    const g = this.game;
    if (g.status === 'done' || g.status === 'tie') { g.status = 'done'; settle(g); this.phase = g.status === 'tie' ? 'tie' : 'done'; }
    this.changed();
  }

  // ---------- Estado público ----------
  snapshot() {
    if (this.isImpostor) return impSnapshot(this);
    const g = this.game;
    const teams = (g ? g.teams : this.teams).map(t => ({ id: t.id, name: t.name, color: t.color, tokens: t.tokens ?? TOKENS_PER_TEAM }));
    const cur = g && g.status === 'playing' ? currentSlot(g) : null;
    const nextTurn = cur ? { teamId: cur.teamId, playerId: cur.playerId, name: playerLabel(g, cur.teamId, cur.playerId) } : null;
    const res = g ? standings(g) : null;
    return {
      code: this.code, hostId: this.hostId, hostName: this.player(this.hostId)?.name || 'el anfitrión',
      phase: this.phase,
      players: this.players.map(p => ({ id: p.id, name: p.name, teamId: g ? this.teamOf(p.id) : p.teamId, online: this.online(p.id) })),
      teams, config: this.config,
      round: g ? { roundNo: g.roundNo, extraNo: g.extraNo, rounds: g.config.rounds } : null,
      ranking: g ? ranking(g).map(r => ({ teamId: r.team.id, points: r.points })) : [],
      actor: nextTurn,
      live: this.live,
      status: g?.status || null,
      outcome: this.lastOutcome || null,
      winners: g && g.status === 'done' ? res.winners : null,
      tied: g && g.status === 'tie' ? (g.tied || res.winners) : null,
      tieScores: g && g.status === 'tie' ? (res.steps.at(-1)?.scores || res.base) : null,
    };
  }

  changed(persist = true) {
    if (this.closed) return;
    if (persist) this.persist();
    this.broadcast();
  }

  broadcast() {
    const snap = this.snapshot();
    for (const [, e] of this.conns) e.conn.send({ t: 'snap', snap });
    this.localClient?.receive({ t: 'snap', snap });
  }
}
