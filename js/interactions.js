/**
 * interactions.js — micro-interacciones reactivas al MOUSE.
 * Cursor con inercia, botones magnéticos, tilt 3D de tarjetas y parallax de
 * mouse en las capas del hero. Todo se apaga en táctil / reduced-motion.
 *
 * Nota de composición GSAP: el scroll-parallax de las capas del hero usa
 * `yPercent`; aquí el mouse usa `x` e `y` (px). Son componentes de transform
 * distintos, así que GSAP los combina sin pisarse. No cambiar a la ligera.
 */
import { isTouch, prefersReducedMotion } from './utils.js';
import { CONFIG } from './config.js';

export function initInteractions() {
  if (prefersReducedMotion() || isTouch()) return;
  initCursor();
  if (window.gsap) {
    initMagnetic();
    initTilt();
    initHeroMouseParallax();
  }
}

/** Cursor personalizado con seguimiento suavizado (lerp en rAF, sin GSAP). */
function initCursor() {
  const cursor = document.getElementById('cursor');
  if (!cursor) return;

  let tx = innerWidth / 2, ty = innerHeight / 2;
  let cx = tx, cy = ty;

  addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });

  document.querySelectorAll('a, button, [data-magnetic], [data-tilt], input, select')
    .forEach((el) => {
      el.addEventListener('pointerenter', () => cursor.classList.add('is-active'));
      el.addEventListener('pointerleave', () => cursor.classList.remove('is-active'));
    });

  (function loop() {
    cx += (tx - cx) * 0.18;
    cy += (ty - cy) * 0.18;
    cursor.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
    requestAnimationFrame(loop);
  })();
}

/** Botones que "persiguen" el cursor dentro de su área. */
function initMagnetic() {
  const gsap = window.gsap;
  document.querySelectorAll('[data-magnetic]').forEach((el) => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.4);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.4);
    });
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });
}

/** Tilt 3D de tarjetas + micro-desplazamiento del contenido del hero. */
function initTilt() {
  const gsap = window.gsap;

  document.querySelectorAll('[data-tilt]').forEach((el) => {
    el.style.transformStyle = 'preserve-3d';
    const rx = gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power3' });
    const ry = gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      ry(px * 8);
      rx(-py * 8);
    });
    el.addEventListener('pointerleave', () => { rx(0); ry(0); });
  });

  const hero = document.querySelector('[data-mouse-tilt]');
  if (hero) {
    const xTo = gsap.quickTo(hero, 'x', { duration: 0.8, ease: 'power3' });
    const yTo = gsap.quickTo(hero, 'y', { duration: 0.8, ease: 'power3' });
    addEventListener('pointermove', (e) => {
      xTo(-(e.clientX / innerWidth - 0.5) * 30);
      yTo(-(e.clientY / innerHeight - 0.5) * 20);
    }, { passive: true });
  }
}

/** Capas del hero que se separan al mover el mouse (profundidad). */
function initHeroMouseParallax() {
  const gsap = window.gsap;
  const layers = [...document.querySelectorAll('.hero .layer[data-depth]')].map((l) => ({
    setX: gsap.quickTo(l, 'x', { duration: 0.7, ease: 'power3' }),
    setY: gsap.quickTo(l, 'y', { duration: 0.7, ease: 'power3' }),
    depth: parseFloat(l.dataset.depth) || 0,
  }));

  addEventListener('pointermove', (e) => {
    const nx = (e.clientX / innerWidth - 0.5) * 2;
    const ny = (e.clientY / innerHeight - 0.5) * 2;
    layers.forEach((o) => {
      o.setX(-nx * o.depth * CONFIG.heroMouse.x);
      o.setY(-ny * o.depth * CONFIG.heroMouse.y);
    });
  }, { passive: true });
}
