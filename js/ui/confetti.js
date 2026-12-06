// Confeti de celebración con los colores de los equipos.
import { reducedMotion } from './dom.js';

export function confetti(colors = ['#C8A8F0', '#FF6B5B', '#4FD1C5', '#FFD15C', '#ffffff']) {
  if (reducedMotion()) return;
  const cv = document.createElement('canvas');
  cv.className = 'confetti';
  document.body.append(cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
  const x = cv.getContext('2d');
  const P = Array.from({ length: 160 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.2, y: H * 0.42,
    vx: (Math.random() - 0.5) * 22 * dpr, vy: (-Math.random() * 22 - 8) * dpr,
    w: (5 + Math.random() * 6) * dpr, h: (8 + Math.random() * 8) * dpr,
    a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: colors[Math.floor(Math.random() * colors.length)],
  }));
  let f = 0;
  (function loop() {
    x.clearRect(0, 0, W, H);
    for (const p of P) {
      p.vy += 0.55 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c;
      x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.a * 1.7)));
      x.restore();
    }
    if (++f < 200) requestAnimationFrame(loop); else cv.remove();
  })();
}
