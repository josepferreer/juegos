// Titulares grandes que muestran palabras o nombres variables (clase «fit»): si una palabra no cabe
// entera en su línea, se baja la letra hasta que quepa. Así «Extraterrestre» nunca se parte por la mitad.
// Se reajusta solo cuando cambia la pantalla, el tamaño de la ventana o terminan de cargar las fuentes.
const MIN_PX = 22;

function fitOne(el) {
  if (!el.isConnected) return;
  if (el.dataset.fs == null) el.dataset.fs = el.style.fontSize || '';
  el.style.fontSize = el.dataset.fs; // parte siempre del tamaño de diseño
  if (!el.clientWidth || el.scrollWidth <= el.clientWidth + 1) return;
  let px = parseFloat(getComputedStyle(el).fontSize);
  while (px > MIN_PX && el.scrollWidth > el.clientWidth + 1) {
    px -= 2;
    el.style.fontSize = px + 'px';
  }
}

/** Ajusta ya todos los titulares «fit» de la página. */
export function fitNow() { document.querySelectorAll('.fit').forEach(fitOne); }

let queued = false;
export function fitAll() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; fitNow(); });
}

export function startFitting() {
  new MutationObserver(fitAll).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener('resize', fitAll);
  document.fonts?.ready.then(fitAll);
  fitAll();
}
