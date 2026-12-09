// Comprueba el banco del Impostor (js/games/impostor/words.js).
// Uso: node scripts/check-impostor.mjs
// Falla si: una palabra jugable se repite, tiene menos de MIN_PISTAS pistas, una pista es casi
// la misma palabra (misma raíz o una contiene a la otra) o una pista coincide con el tema.
import { TEMAS, buildBank, MIN_PISTAS } from '../js/games/impostor/words.js';

const norm = w => w.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const root = w => norm(w).replace(/[^a-zñ]/g, '').slice(0, 5);
const tooClose = (a, b) => {
  const x = norm(a), y = norm(b);
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  // Misma palabra suelta dentro de otra («Gafas de sol» / «Sol»), mismo comienzo («Bar» / «Barra»)
  // o una dentro de otra si es larga («Disco» / «Tocadiscos»). «Té» / «Inglaterra» no cuenta.
  if (long.split(/\s+/).includes(short)) return true;
  if (short.length >= 3 && long.startsWith(short)) return true;
  if (short.length >= 5 && long.includes(short)) return true;
  return x.length >= 5 && y.length >= 5 && root(a) === root(b);
};

const errors = [];
const seen = new Map();
for (const t of TEMAS) {
  for (const e of t.words) {
    const k = norm(e.w);
    if (seen.has(k)) errors.push(`«${e.w}» está dos veces (${seen.get(k)} y ${t.name})`);
    seen.set(k, t.name);
    for (const r of e.rel) {
      if (tooClose(e.w, r)) errors.push(`«${e.w}» → «${r}»: la pista es casi la misma palabra`);
      if (norm(r) === norm(t.name)) errors.push(`«${e.w}» → «${r}»: la pista es el tema`);
    }
    const dup = e.rel.map(norm).filter((r, i, a) => a.indexOf(r) !== i);
    if (dup.length) errors.push(`«${e.w}»: pistas repetidas (${dup.join(', ')})`);
  }
}

const bank = buildBank();
for (const e of bank.values()) {
  if (e.hints.length < MIN_PISTAS) errors.push(`«${e.w}» solo tiene ${e.hints.length} pistas`);
}

const linked = [...bank.values()].reduce((n, e) => n + e.hints.length - e.rel.length, 0);
console.log('Tema'.padEnd(22), 'Palabras');
for (const t of TEMAS) console.log(t.name.padEnd(22), String(t.words.length).padStart(8));
console.log('-'.repeat(31));
console.log('Total jugables'.padEnd(22), String(bank.size).padStart(8));
console.log('Pistas ganadas por enlaces a la inversa:', linked);
const avg = [...bank.values()].reduce((n, e) => n + e.hints.length, 0) / bank.size;
console.log('Media de pistas por palabra:', avg.toFixed(1));

if (errors.length) {
  console.log(`\n${errors.length} problemas:`);
  errors.forEach(e => console.log(' - ' + e));
  process.exit(1);
}
console.log('\nTodo correcto.');
