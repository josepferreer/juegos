// Efectos de sonido sintetizados con WebAudio: sin archivos y funcionan sin conexión.
import { settings } from './store.js';

let ctx;
function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Desbloquea el audio con el primer toque (requisito de los navegadores móviles).
export function unlockAudio() { try { ac(); } catch { /* sin audio */ } }

function tone(freq, dur, { type = 'sine', vol = 0.16, when = 0, slide } = {}) {
  if (!settings.sound) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.03);
}

export const sfx = {
  tap: () => tone(1400, 0.035, { vol: 0.05 }),
  pop: () => tone(520, 0.09, { type: 'triangle', vol: 0.07, slide: 760 }),
  ok: () => { tone(660, 0.12, { type: 'triangle', vol: 0.2 }); tone(990, 0.18, { type: 'triangle', vol: 0.2, when: 0.08 }); tone(1320, 0.26, { vol: 0.12, when: 0.16 }); },
  pass: () => tone(420, 0.24, { vol: 0.15, slide: 170 }),
  nope: () => tone(160, 0.18, { type: 'square', vol: 0.07 }),
  swap: () => { tone(300, 0.12, { vol: 0.12, slide: 900 }); tone(900, 0.12, { type: 'triangle', vol: 0.1, when: 0.1 }); },
  beep: () => tone(520, 0.16, { type: 'triangle', vol: 0.2 }),
  go: () => tone(1040, 0.38, { type: 'triangle', vol: 0.22 }),
  tick: () => tone(1000, 0.05, { type: 'square', vol: 0.06 }),
  buzz: () => { tone(140, 0.65, { type: 'sawtooth', vol: 0.18 }); tone(147, 0.65, { type: 'sawtooth', vol: 0.12 }); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, { type: 'triangle', vol: 0.18, when: i * 0.12 })); tone(1319, 0.7, { vol: 0.12, when: 0.5 }); },
  tie: () => { tone(440, 0.2, { type: 'triangle', vol: 0.16 }); tone(440, 0.3, { type: 'triangle', vol: 0.16, when: 0.22 }); },
};

export function vibrate(pattern) {
  if (!settings.vibration) return;
  try { navigator.vibrate?.(pattern); } catch { /* sin vibración */ }
}

let wakeLock = null;
export async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release(); wakeLock = null;
    }
  } catch { wakeLock = null; }
}
