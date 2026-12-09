// Piezas de formulario que comparten las hojas de preparación de todos los juegos.
import { h, icon } from './dom.js';
import { sfx } from '../core/sound.js';

/** Selector segmentado. `full` lo estira a todo el ancho (formularios de preparación). */
export function seg(options, value, onPick, full = false) {
  const wrap = h('div', { class: full ? 'seg full' : 'seg', role: 'radiogroup' });
  options.forEach(([v, label]) => {
    const b = h('button', { class: v === value ? 'on' : '', role: 'radio', 'aria-checked': String(v === value) }, label);
    b.addEventListener('click', () => {
      [...wrap.children].forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
      b.classList.add('on'); b.setAttribute('aria-checked', 'true'); sfx.tap(); onPick(v);
    });
    wrap.append(b);
  });
  return wrap;
}

export function stepper(value, min, max, onChange) {
  const val = h('span', { class: 'tnum', style: 'min-width:14px;text-align:center' }, String(value));
  const minus = h('button', { 'aria-label': 'Menos' }, icon('minus'));
  const plus = h('button', { 'aria-label': 'Más' }, icon('plus'));
  const sync = () => { val.textContent = value; minus.disabled = value <= min; plus.disabled = value >= max; };
  minus.addEventListener('click', () => { if (value > min) { value--; sync(); sfx.tap(); onChange(value); } });
  plus.addEventListener('click', () => { if (value < max) { value++; sync(); sfx.tap(); onChange(value); } });
  sync();
  return h('div', { class: 'stepper' }, minus, val, plus);
}

export const navRow = (label, value, onClick) => h('div', { class: 'rw tap', role: 'button', tabindex: '0', onClick },
  h('span', { class: 'lbl' }, label), h('span', { class: 'end' }, h('span', { class: 'v' }, value), icon('chev-right')));

export const field = (label, control) => h('div', { class: 'field' }, h('div', { class: 'f-label' }, label), control);
