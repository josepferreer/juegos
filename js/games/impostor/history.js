// Historial del Impostor: una tarjeta por palabra ya jugada, con la misma estética que el de la mímica.
// Sirve igual con un móvil (la partida guardada) y en sala (el log que reparte el anfitrión,
// que solo lleva palabras terminadas, así que no desvela nada de la que está en juego).
import { h, icon, put } from '../../ui/dom.js';

const BAD = 'var(--bad-dark)';

/** opts: { log, nameOf(id), back() } */
export function historyScreen(el, { log, nameOf, back }) {
  let query = '';
  const list = h('div', { class: 'stack', style: 'gap:9px' });
  const search = h('input', { class: 'input', id: 'imp-hist-search', placeholder: 'Buscar palabra', autocomplete: 'off', style: 'background:var(--card);border-color:var(--card);color:#fff', hidden: true });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); render(); });

  put(el,
    h('div', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Volver', onClick: () => back() }, icon('arrow-left')),
      h('button', { class: 'icon-btn', 'aria-label': 'Buscar', onClick: () => { search.hidden = !search.hidden; if (!search.hidden) search.focus(); else { search.value = ''; query = ''; render(); } } }, icon('search'))),
    h('div', { class: 'd', style: 'font-size:40px;padding:0 2px' }, 'Historial'),
    search, list,
  );

  function render() {
    const match = e => !query || e.word.toLowerCase().includes(query) || (e.hint || '').toLowerCase().includes(query);
    const out = [];
    log.map((e, i) => ({ e, n: i + 1 })).reverse().filter(({ e }) => match(e)).forEach(({ e, n }) => {
      out.push(h('div', { class: 'round-label' }, `Palabra ${n}`));
      out.push(row(e));
    });
    list.replaceChildren(...(out.length ? out : [h('div', { class: 'muted', style: 'text-align:center;padding:30px 0' }, log.length ? 'Sin resultados' : 'Aún no hay palabras')]));
  }

  function row(e) {
    const two = e.impostors.length > 1;
    const names = e.impostors.map(nameOf).join(' y ');
    const outcome = e.caught ? (two ? 'Les pillan' : 'Le pillan') : (two ? 'Se libran' : 'Se libra');
    // Pista: null = se jugó sin pista; undefined = partida de antes de guardarla (no se dice nada).
    const hint = e.hint === undefined ? null : e.hint === null ? 'sin pista' : `${e.hint === e.tema ? 'tema' : 'pista'}: ${e.hint}`;
    const how = e.caught ? (e.guessed ? 'acertó la palabra' : e.guessed === false ? 'no la acertó' : null)
      : e.accused ? `votaron a ${nameOf(e.accused)}` : 'empate en la votación';
    const detail = [hint, how].filter(Boolean).join(' · ');
    return h('div', { class: 'row-card', style: 'flex-direction:column;align-items:stretch;gap:7px' },
      h('div', { style: 'display:flex;align-items:center;gap:8px;min-width:0' },
        h('span', { class: 'dot', style: { background: BAD } }),
        h('b', { style: 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, names),
        h('span', { class: 'muted', style: 'white-space:nowrap' }, two ? '· impostores' : '· impostor'),
        h('span', { class: 'd', style: { marginLeft: 'auto', fontSize: '20px', whiteSpace: 'nowrap', color: e.caught ? '#fff' : BAD } }, outcome)),
      h('div', { class: 'word-line' },
        h('span', { class: 'ok' }, e.word),
        detail ? [h('span', { class: 'sep' }, ' · '), h('span', { class: 'n', style: 'color:var(--muted)' }, detail)] : null));
  }

  render();
}
