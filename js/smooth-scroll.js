/**
 * smooth-scroll.js — inercia de scroll (Lenis) integrada con ScrollTrigger.
 *
 * Devuelve la instancia de Lenis (o null si no aplica: reduced-motion o la
 * librería no cargó). El llamador usa la instancia para scrollTo de anclas.
 *
 * Invariante crítico: debe existir UN solo bucle rAF. Cuando GSAP está,
 * delegamos el tick de Lenis al ticker de GSAP para no duplicar el loop ni
 * desincronizar ScrollTrigger. (Si esto se rompe, el parallax "tiembla".)
 */
import { CONFIG } from './config.js';
import { prefersReducedMotion } from './utils.js';

export function initSmoothScroll() {
  if (prefersReducedMotion() || !window.Lenis) return null;

  const lenis = new window.Lenis({
    lerp: CONFIG.lenis.lerp,
    wheelMultiplier: CONFIG.lenis.wheelMultiplier,
    smoothWheel: true,
  });

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (gsap && ScrollTrigger) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000)); // GSAP entrega segundos
    gsap.ticker.lagSmoothing(0);
  } else {
    // Sin GSAP: bucle propio.
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }

  return lenis;
}
