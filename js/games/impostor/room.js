// El Impostor en modo sala, del lado del anfitrión. Las reglas son las de engine.js;
// aquí se decide qué ve cada móvil. La palabra y quién es el impostor nunca van en el estado
// que se reparte a todos: cada móvil recibe solo su papel en un mensaje aparte («role»).
import { newGame, startRound, reveal, answerGuess, finishRound, ranking, winners, getPlayer, MIN_PLAYERS } from './engine.js';
import { pickEntry } from './state.js';

/** Fases de la sala: lobby → reveal → clues → vote → result → score → (reveal…) → done. */
const inGame = host => !!host.game?.round;

export function impStart(host) {
  if (host.players.length < MIN_PLAYERS) return `Hacen falta al menos ${MIN_PLAYERS} jugadores`;
  host.game = newGame(host.config, host.players.map(p => ({ id: p.id, name: p.name })));
  nextRound(host);
  return null;
}

function nextRound(host) {
  const g = host.game;
  startRound(g, pickEntry(g.config.temas));
  Object.assign(g.round, { ready: [], votes: {} });
  host.phase = 'reveal';
  g.players.forEach(p => sendRole(host, p.id));
  host.changed();
}

export function sendRole(host, id) {
  const g = host.game, r = g?.round;
  if (!r || !getPlayer(g, id)) return;
  const imp = r.impostors.includes(id);
  host.sendTo(id, { t: 'role', wordNo: g.wordNo, impostor: imp, word: imp ? null : r.word, hint: imp ? r.hint : null, hintKind: g.config.hint });
}

const onlineIds = host => host.game.players.map(p => p.id).filter(id => host.online(id));

/** Si ya han terminado todos los que están conectados, pasa a la fase siguiente. */
function maybeAdvance(host) {
  const r = host.game?.round;
  if (!r) return;
  if (host.phase === 'reveal' && onlineIds(host).every(id => r.ready.includes(id))) toClues(host);
  else if (host.phase === 'vote' && onlineIds(host).every(id => id in r.votes)) tally(host);
}

function toClues(host) { host.game.round.phase = 'clues'; host.phase = 'clues'; }

function tally(host) {
  const g = host.game, r = g.round;
  const count = {};
  Object.values(r.votes).forEach(t => { count[t] = (count[t] || 0) + 1; });
  const top = Math.max(0, ...Object.values(count));
  const most = Object.keys(count).filter(id => count[id] === top);
  r.count = count;
  reveal(g, top > 0 && most.length === 1 ? most[0] : null);
  host.phase = 'result';
}

export function impHandle(host, id, m) {
  const r = host.game?.round;
  switch (m.t) {
    case 'pong': return;
    case 'leave':
      if (host.phase === 'lobby') { host.players = host.players.filter(p => p.id !== id); host.conns.delete(id); host.changed(); }
      return;
    case 'ready':
      if (host.phase === 'reveal' && r && !r.ready.includes(id) && getPlayer(host.game, id)) { r.ready.push(id); maybeAdvance(host); host.changed(); }
      return;
    case 'vote':
      if (host.phase === 'vote' && r && m.target !== id && getPlayer(host.game, m.target) && getPlayer(host.game, id)) {
        r.votes[id] = m.target; maybeAdvance(host); host.changed();
      }
      return;
    default:
  }
}

export function impOnHello(host, id) { if (inGame(host)) sendRole(host, id); }
export function impOnOffline(host) { maybeAdvance(host); }

// ---------- Acciones del anfitrión (desde su propia pantalla) ----------
export const impActions = {
  /** En el reparto: seguir sin esperar a quien falte. */
  skipWait(host) { if (host.phase === 'reveal') { toClues(host); host.changed(); } },
  nextLap(host) {
    if (host.phase !== 'clues') return;
    const g = host.game, r = g.round;
    if (r.lap < g.config.laps) r.lap++;
    else { r.phase = 'vote'; host.phase = 'vote'; }
    host.changed();
  },
  /** En la votación: desvelar con los votos que haya. */
  revealNow(host) { if (host.phase === 'vote') { tally(host); host.changed(); } },
  guess(host, yes) {
    const r = host.game?.round;
    if (host.phase === 'result' && r?.caught && !r.scored) { answerGuess(host.game, yes); host.changed(); }
  },
  toScore(host) {
    if (host.phase !== 'result' || !host.game.round.scored) return;
    host.phase = finishRound(host.game) === 'done' ? 'done' : 'score';
    host.changed();
  },
  nextWord(host) { if (host.phase === 'score') nextRound(host); },
  rematch(host) {
    host.game = newGame(host.game.config, host.game.players.map(({ id, name }) => ({ id, name })));
    nextRound(host);
  },
};

// ---------- Estado público ----------
export function impSnapshot(host) {
  const g = host.game, r = g?.round;
  const showResult = host.phase === 'result' && r;
  return {
    kind: 'impostor',
    code: host.code, hostId: host.hostId, hostName: host.player(host.hostId)?.name || 'el anfitrión',
    phase: host.phase,
    players: host.players.map(p => ({ id: p.id, name: p.name, online: host.online(p.id), inGame: !g || !!getPlayer(g, p.id) })),
    config: host.config,
    wordNo: g?.wordNo || 0, words: g?.config.words || host.config.words,
    round: r ? {
      order: r.order, lap: r.lap, laps: g.config.laps, ready: r.ready, voted: Object.keys(r.votes),
      result: showResult ? {
        word: r.word, tema: r.tema, hint: r.hint, impostors: r.impostors, accused: r.accused,
        caught: r.caught, guessed: r.guessed, scored: r.scored, count: r.count || {},
      } : null,
    } : null,
    ranking: g ? ranking(g).map(p => ({ id: p.id, name: p.name, points: p.points })) : [],
    winners: g?.status === 'done' ? winners(g).map(p => p.id) : null,
    // Solo palabras ya terminadas: la que está en juego no entra en el log hasta cerrarse.
    log: g ? g.log : [],
  };
}
