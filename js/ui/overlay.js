// Hojas, alertas y avisos breves. Todas comparten forma en toda la app.
import { h, icon, put } from './dom.js';
import { sfx } from '../core/sound.js';

const layer = () => document.getElementById('layer');
const stack = [];

/**
 * Hoja blanca desde abajo.
 * opts: { title, back, action:{label,onClick}, body:Node|Node[], primary:{label,onClick,danger}, secondary:{label,onClick,danger}, onClose }
 */
export function openSheet(opts) {
  const scrim = h('div', { class: 'scrim' });
  const primaryBtn = opts.primary && h('button', { class: 'btn' + (opts.primary.danger ? ' danger' : ''), onClick: () => opts.primary.onClick?.(api) }, opts.primary.label);
  const secondaryBtn = opts.secondary && h('button', { class: 'btn ghost' + (opts.secondary.danger ? ' danger' : ''), onClick: () => opts.secondary.onClick?.(api) }, opts.secondary.label);
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': opts.back ? 'Volver' : 'Cerrar', onClick: () => api.close() }, icon(opts.back ? 'arrow-left' : 'x'));
  const actionBtn = opts.action ? h('button', { class: 'act', onClick: () => opts.action.onClick(api) }, opts.action.label) : h('span');
  const head = h('div', { class: 'sheet-head' }, closeBtn, h('div', { class: 't' }, opts.title), actionBtn);
  const body = h('div', { class: 'sheet-body' }, opts.body);
  const foot = (primaryBtn || secondaryBtn) ? h('div', { class: 'sheet-foot' }, primaryBtn, secondaryBtn) : null;
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title }, h('div', { class: 'grab' }), head, body, foot);
  layer().append(scrim, panel);
  requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add('in'); panel.classList.add('in'); }));
  scrim.addEventListener('click', () => api.close());
  enableDragToClose(panel, head, () => api.close());

  let closed = false;
  const api = {
    panel, body, primaryBtn, secondaryBtn,
    setTitle(t) { head.querySelector('.t').textContent = t; },
    setBody(nodes) { body.replaceChildren(); put(body, nodes); },
    setPrimary(label, enabled = true) { if (!primaryBtn) return; if (label) primaryBtn.textContent = label; primaryBtn.disabled = !enabled; },
    close(result) {
      if (closed) return; closed = true;
      scrim.classList.remove('in'); panel.classList.remove('in');
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      setTimeout(() => { scrim.remove(); panel.remove(); }, 380);
      opts.onClose?.(result);
    },
  };
  stack.push(api);
  return api;
}

function enableDragToClose(panel, handle, close) {
  let y0 = null, dy = 0;
  const start = e => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; panel.classList.add('dragging'); handle.setPointerCapture?.(e.pointerId); };
  const move = e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; };
  const end = () => { if (y0 == null) return; panel.classList.remove('dragging'); panel.style.transform = ''; if (dy > 110) close(); y0 = null; };
  for (const el of [handle, panel.querySelector('.grab')]) {
    el.addEventListener('pointerdown', start); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
}

/**
 * Alerta centrada. Devuelve una promesa con el `value` del botón pulsado (o null si se descarta).
 * opts: { tone:'info'|'warn'|'danger', icon, title, data:Node, body, buttons:[{label, value, kind:'primary'|'danger'|'ghost'|'ghost-danger'}], dismissable }
 */
export function openAlert(opts) {
  return new Promise(resolve => {
    const scrim = h('div', { class: 'scrim' });
    const finish = value => {
      scrim.classList.remove('in'); box.classList.remove('in');
      setTimeout(() => { scrim.remove(); box.remove(); }, 260);
      resolve(value);
    };
    const btns = opts.buttons.map(b => h('button', {
      class: 'btn' + ({ danger: ' danger', ghost: ' ghost', 'ghost-danger': ' ghost danger' }[b.kind] || ''),
      onClick: () => finish(b.value),
    }, b.label));
    const box = h('div', { class: 'alert', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': opts.title },
      h('span', { class: 'ic ' + (opts.tone || 'info') }, icon(opts.icon || 'alert')),
      h('div', { class: 'h' }, opts.title),
      opts.data ? h('div', { class: 'data' }, opts.data) : null,
      opts.body ? h('div', { class: 'b' }, opts.body) : null,
      h('div', { class: 'btns' }, btns));
    layer().append(scrim, box);
    if (opts.dismissable !== false) scrim.addEventListener('click', () => finish(null));
    requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add('in'); box.classList.add('in'); }));
    sfx.pop();
    setTimeout(() => btns[0]?.focus({ preventScroll: true }), 50);
  });
}

let toastEl, toastTimer;
export function toast(message, action) {
  toastEl?.remove(); clearTimeout(toastTimer);
  const el = h('div', { class: 'toast', role: 'status' }, h('span', null, message),
    action ? h('button', { onClick: () => { action.onClick(); hide(); } }, action.label) : null);
  document.body.append(el); toastEl = el;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  const hide = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); };
  toastTimer = setTimeout(hide, action ? 4000 : 2400);
}

export function closeAllOverlays() { [...stack].forEach(s => s.close()); }
