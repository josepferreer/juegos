// Ajustes generales y «Mis palabras». Se guardan al momento, sin botón al pie.
import { h, icon } from '../ui/dom.js';
import { openSheet, openAlert, toast } from '../ui/overlay.js';
import { settings, saveSettings } from '../core/store.js';
import { sfx } from '../core/sound.js';
import { state, saveMyWords, resetUsedWords } from '../games/mimica/state.js';

export function switchRow(label, key, onChange) {
  const sw = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!settings[key]), 'aria-label': label });
  sw.addEventListener('click', () => {
    settings[key] = !settings[key];
    sw.setAttribute('aria-checked', String(settings[key]));
    saveSettings(); sfx.tap(); onChange?.();
  });
  return h('div', { class: 'rw tap', onClick: e => { if (e.target !== sw) sw.click(); } }, h('span', null, label), sw);
}

export function openSettings() {
  const body = () => [
    h('div', { class: 's-label' }, 'Durante el juego'),
    h('div', { class: 'grp' },
      switchRow('Sonidos', 'sound'),
      switchRow('Vibración', 'vibration'),
      switchRow('Botones además del gesto', 'buttons')),
    h('div', { class: 's-label' }, 'Palabras'),
    h('div', { class: 'grp' },
      h('div', { class: 'rw tap', onClick: () => openMyWords(() => api.setBody(body())) },
        h('span', null, 'Mis palabras'), h('span', { class: 'end' }, String(state.myWords.length), icon('chev-right'))),
      switchRow('No repetir entre partidas', 'noRepeat'),
      h('div', { class: 'rw tap', onClick: resetUsed }, h('span', { class: 'danger' }, 'Reiniciar palabras usadas'),
        h('span', { class: 'end' }, String(state.globalUsed.size)))),
    h('div', { class: 's-note' }, 'Con «No repetir entre partidas», las palabras que ya han salido no vuelven hasta que se agota el banco.'),
  ];
  const api = openSheet({ title: 'Ajustes', body: body() });

  async function resetUsed() {
    const n = state.globalUsed.size;
    if (!n) { toast('Aún no ha salido ninguna palabra'); return; }
    const ok = await openAlert({
      tone: 'danger', icon: 'refresh', title: '¿Reiniciar las palabras usadas?',
      body: `Las ${n} palabras que ya han salido podrán volver a aparecer en las próximas partidas.`,
      buttons: [{ label: 'Reiniciar', value: true, kind: 'danger' }, { label: 'Cancelar', value: false, kind: 'ghost' }],
    });
    if (ok) { resetUsedWords(); api.setBody(body()); toast('Palabras reiniciadas'); }
  }
}

export function openMyWords(onChange) {
  let level = false; // false = fácil, true = difícil
  const input = h('input', { class: 'input', id: 'my-word', placeholder: 'Escribe una palabra o frase', maxlength: '40', autocomplete: 'off', enterkeyhint: 'done' });
  const segBtns = [h('button', { class: 'on' }, 'Fácil · 1'), h('button', null, 'Difícil · 2')];
  segBtns.forEach((b, i) => b.addEventListener('click', () => { level = i === 1; segBtns.forEach((x, j) => x.classList.toggle('on', j === i)); sfx.tap(); }));
  const addBtn = h('button', { class: 'icon-btn', 'aria-label': 'Añadir palabra', style: 'background:#111;color:var(--accent);margin-left:auto' }, icon('plus'));
  const list = h('div');
  const count = h('div', { class: 's-label' });

  function add() {
    const w = input.value.trim().replace(/\s+/g, ' ');
    if (!w) { input.focus(); return; }
    if (state.myWords.some(x => x.w.toLowerCase() === w.toLowerCase())) { toast('Esa palabra ya está en tu lista'); return; }
    state.myWords.unshift({ w, h: level });
    saveMyWords(); input.value = ''; sfx.ok(); render(); onChange?.();
  }
  input.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  addBtn.addEventListener('click', add);

  function render() {
    count.textContent = state.myWords.length === 1 ? '1 palabra' : `${state.myWords.length} palabras`;
    list.replaceChildren(state.myWords.length
      ? h('div', { class: 'grp' }, state.myWords.map((x, i) => h('div', { class: 'rw' },
        h('span', { style: 'min-width:0;overflow-wrap:anywhere' }, x.w),
        h('span', { class: 'end' },
          h('span', { class: 'lvl' + (x.h ? ' h' : '') }, x.h ? '2 pts' : '1 pt'),
          h('button', { class: 'icon-btn ghost', style: 'width:34px;height:34px;color:#b5b5b5', 'aria-label': `Borrar ${x.w}`, onClick: () => removeWord(i) }, icon('trash'))))))
      : h('div', { class: 's-note' }, 'Añade bromas de vuestro grupo, gente que conocéis o lo que se os ocurra. Saldrán en la categoría «Mis palabras».'));
  }
  function removeWord(i) {
    const [x] = state.myWords.splice(i, 1);
    saveMyWords(); render(); onChange?.();
    toast(`«${x.w}» borrada`, { label: 'Deshacer', onClick: () => { state.myWords.splice(i, 0, x); saveMyWords(); render(); onChange?.(); } });
  }
  render();

  openSheet({
    title: 'Mis palabras', back: true,
    body: [
      h('div', { class: 's-label' }, 'Nueva palabra'),
      h('div', { class: 'grp', style: 'padding:12px;display:flex;flex-direction:column;gap:10px' },
        input, h('div', { style: 'display:flex;align-items:center;gap:10px' }, h('div', { class: 'seg', style: 'margin-left:0' }, segBtns), addBtn)),
      count, list,
    ],
  });
}
