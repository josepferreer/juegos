// Simula muchas partidas del Impostor con el motor real (js/games/impostor/engine.js) y comprueba sus reglas.
// Uso: node scripts/sim-impostor.mjs [partidas]   (por defecto 2000)
// Falla si algo no cuadra: impostores, orden, pistas, puntos, fases o final de partida.
import {
  MIN_PLAYERS, MAX_PLAYERS, MIN_FOR_TWO, WORDS_OPTIONS, POINTS, defaultConfig, newPlayer, newGame,
  startRound, markSeen, nextLap, reveal, answerGuess, finishRound, winners, ranking, impostorCount,
} from '../js/games/impostor/engine.js';
import { TEMAS, buildBank } from '../js/games/impostor/words.js';

const GAMES = Number(process.argv[2]) || 2000;
const errors = [];
const fail = (n, msg) => { if (errors.length < 30) errors.push(`partida ${n}: ${msg}`); };
const pick = a => a[Math.floor(Math.random() * a.length)];
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

const fullBank = [...buildBank().values()];
let rounds = 0, caught = 0, ties = 0;

for (let n = 1; n <= GAMES; n++) {
  const config = defaultConfig();
  config.hint = pick(['none', 'tema', 'rel']);
  config.words = pick(WORDS_OPTIONS);
  config.impostors = pick([1, 2]);
  config.laps = int(1, 3);
  if (Math.random() < 0.3) config.temas = TEMAS.filter(() => Math.random() < 0.4).map(t => t.id).slice(0, 3);
  const bank = config.temas.length ? [...buildBank(config.temas).values()] : fullBank;
  if (!bank.length) { fail(n, 'banco vacío con temas ' + config.temas); continue; }

  const players = Array.from({ length: int(MIN_PLAYERS, MAX_PLAYERS) }, newPlayer);
  if (new Set(players.map(p => p.id)).size !== players.length) { fail(n, 'dos jugadores con el mismo id (newPlayer)'); continue; }
  const g = newGame(config, players);
  const expected = Object.fromEntries(g.players.map(p => [p.id, 0]));
  const nImp = impostorCount(config, players.length);
  if (nImp === 2 && players.length < MIN_FOR_TWO) fail(n, 'dos impostores con pocos jugadores');

  for (let guard = 0; g.status === 'playing'; guard++) {
    if (guard > 20) { fail(n, 'la partida no termina'); break; }
    const entry = pick(bank);
    startRound(g, entry);
    rounds++;
    const r = g.round;

    // Papeles y pista
    if (r.impostors.length !== nImp) fail(n, `${r.impostors.length} impostores, tocaban ${nImp}`);
    if (new Set(r.impostors).size !== r.impostors.length) fail(n, 'impostor repetido');
    if (r.impostors.some(id => !g.players.some(p => p.id === id))) fail(n, 'impostor que no juega');
    if (r.order.length !== g.players.length || new Set(r.order).size !== g.players.length) fail(n, 'orden de pistas incompleto');
    if (r.impostors.includes(r.order[0])) fail(n, 'empieza el impostor');
    if (r.word !== entry.w) fail(n, 'palabra distinta de la elegida');
    if (config.hint === 'none' && r.hint !== null) fail(n, 'hay pista con «Ninguna»');
    if (config.hint === 'tema' && r.hint !== entry.tema) fail(n, 'la pista no es el tema');
    if (config.hint === 'rel' && !entry.hints.includes(r.hint)) fail(n, 'pista que no está relacionada');
    if (r.hint && r.hint.toLowerCase() === r.word.toLowerCase()) fail(n, 'la pista es la palabra');

    // Todos ven su papel, luego las vueltas de pistas
    if (r.phase !== 'reveal') fail(n, 'no empieza enseñando los papeles');
    for (let i = 0; i < g.players.length; i++) {
      const last = markSeen(g);
      if (last !== (i === g.players.length - 1)) fail(n, 'pasa a las pistas antes de tiempo');
    }
    if (r.phase !== 'clues') fail(n, 'no pasa a las pistas');
    let laps = 1;
    while (!nextLap(g)) laps++;
    if (laps !== config.laps) fail(n, `${laps} vueltas, tocaban ${config.laps}`);
    if (r.phase !== 'vote') fail(n, 'no pasa a votar');

    // Votación: un acusado al azar o empate
    const accused = Math.random() < 0.2 ? null : pick(g.players).id;
    reveal(g, accused);
    if (r.phase !== 'result') fail(n, 'no desvela');
    if (r.caught !== (!!accused && r.impostors.includes(accused))) fail(n, '«pillado» mal calculado');
    if (!accused) ties++;
    if (r.caught) {
      caught++;
      if (r.scored) fail(n, 'puntúa antes de preguntar si ha acertado');
      const guessed = Math.random() < 0.4;
      answerGuess(g, guessed);
      if (guessed) r.impostors.forEach(id => { expected[id] += POINTS.guess; });
      else g.players.filter(p => !r.impostors.includes(p.id)).forEach(p => { expected[p.id] += POINTS.catch; });
    } else {
      r.impostors.forEach(id => { expected[id] += POINTS.escape; });
    }
    if (!r.scored) fail(n, 'la palabra se queda sin puntuar');
    for (const p of g.players) if (p.points !== expected[p.id]) { fail(n, `puntos de ${p.name}: ${p.points}, tocaban ${expected[p.id]}`); break; }

    const out = finishRound(g);
    if (g.round !== null) fail(n, 'la palabra no se cierra');
    if ((out === 'done') !== (g.wordNo >= config.words)) fail(n, 'termina en la palabra equivocada');
  }

  if (g.wordNo !== config.words) fail(n, `${g.wordNo} palabras, tocaban ${config.words}`);
  if (g.log.length !== config.words) fail(n, 'historial incompleto');
  const top = Math.max(...g.players.map(p => p.points));
  const w = winners(g);
  if (!w.length || w.some(p => p.points !== top)) fail(n, 'ganador mal calculado');
  const rk = ranking(g);
  if (rk.some((p, i) => i && rk[i - 1].points < p.points)) fail(n, 'marcador mal ordenado');
}

console.log(`Impostor: ${GAMES} partidas, ${rounds} palabras (${caught} pillados, ${ties} empates en la votación).`);
if (errors.length) { console.error(`\n${errors.length} fallo(s):\n` + errors.join('\n')); process.exit(1); }
console.log('Todo correcto.');
