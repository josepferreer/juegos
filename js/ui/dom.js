// Utilidades mínimas para construir el DOM sin framework.
import { ICONS } from './icons.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'ref') v(el);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, kids);
  return el;
}

function append(el, kids) {
  for (const c of kids) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function icon(name, cls) {
  const def = ICONS[name];
  const span = document.createElement('span');
  span.className = 'ic-' + name + (cls ? ' ' + cls : '');
  span.style.display = 'inline-grid';
  span.setAttribute('aria-hidden', 'true');
  if (!def) return span;
  const fill = def.fill ? `fill="currentColor" stroke="none"` : `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  span.innerHTML = `<svg viewBox="0 0 24 24" width="1em" height="1em" ${fill}>${def.d.map(p => `<path d="${p}"/>`).join('')}</svg>`;
  return span;
}

export const dot = color => h('span', { class: 'dot', style: { background: color } });

export function clear(el) { while (el.firstChild) el.firstChild.remove(); }

export const wait = ms => new Promise(r => setTimeout(r, ms));

export function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Como el.append, pero ignora null/false (para piezas opcionales). */
export function put(el, ...kids) { append(el, kids); return el; }
