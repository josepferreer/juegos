// Piezas comunes de las pantallas de sala, para todos los juegos.
import { h, icon, put } from '../ui/dom.js';
import { toast } from '../ui/overlay.js';

// qrcode-generator 1.4.4 guardado en el repo (js/vendor), relativo a este archivo.
const QR_SRC = new URL('../vendor/qrcode.js', import.meta.url).href;
export const inviteLink = code => `${location.origin}${location.pathname}#sala-${code}`;

export const topbar = (left, right) => h('div', { class: 'topbar' }, left || h('span'), right || h('span'));
export const meta = text => h('span', { class: 'screen-meta' }, text);
export const iconBtn = (name, label, onClick) => h('button', { class: 'icon-btn', 'aria-label': label, onClick }, icon(name));
export const fab = (label, onClick) => h('div', { class: 'fab-wrap' }, onClick ? h('button', { class: 'fab text', onClick }, label) : h('div', { class: 'fab info text' }, label));
export const teamCard = (t, kids, extra = {}) => h('div', { class: 'team-card', style: { background: t.color, color: '#170b07', ...extra } }, kids);

export function rebuildOn(el, build) {
  const draw = () => { el.replaceChildren(); el.classList.remove('has-fab'); put(el, build()); };
  draw();
  return { update: draw };
}

let qrLoading = null;
export function loadQR() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  qrLoading ??= new Promise((res, rej) => { const s = document.createElement('script'); s.src = QR_SRC; s.onload = () => res(window.qrcode); s.onerror = () => { qrLoading = null; rej(); }; document.head.append(s); });
  return qrLoading;
}

export async function share(code) {
  const url = inviteLink(code);
  try {
    if (navigator.share) { await navigator.share({ title: 'Jaleo', text: `Únete a mi sala de Jaleo: ${code}`, url }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); } catch { toast(url); }
}


/** QR de invitación que se rellena al cargar la librería (si no carga, desaparece). */
export function inviteQR(code) {
  const qr = h('div', { class: 'qr', 'aria-label': 'Código QR de la sala' });
  loadQR().then(qrcode => { const q = qrcode(0, 'M'); q.addData(inviteLink(code)); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 3, margin: 2, scalable: true }); }).catch(() => qr.remove());
  return qr;
}
