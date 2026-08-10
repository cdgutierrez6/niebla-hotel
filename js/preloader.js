/**
 * preloader.js — cortina de entrada temática. Se disipa como niebla.
 * Devuelve una Promise que resuelve cuando la cortina terminó de salir, para
 * que main.js refresque ScrollTrigger recién entonces (medidas ya estables).
 */
import { prefersReducedMotion } from './utils.js';

export function initPreloader() {
  return new Promise((resolve) => {
    const pre = document.getElementById('preloader');
    if (!pre) return resolve();

    let settled = false;
    let failsafe;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(failsafe);      // centralizado: sirve a todas las ramas
      pre.style.display = 'none';
      resolve();
    };

    // Failsafe: pase lo que pase (GSAP lento, rAF pausado, timeline roto), la
    // cortina no puede atrapar la página.
    failsafe = setTimeout(finish, 4500);

    const gsap = window.gsap;

    // Sin GSAP o con reduced-motion: fundido corto, sin la coreografía de ~2.5s.
    if (!gsap || prefersReducedMotion()) {
      setTimeout(() => {
        pre.style.transition = 'opacity 0.5s ease';
        pre.style.opacity = '0';
        setTimeout(finish, 500);
      }, 200);
      return;
    }

    gsap.timeline({ onComplete: finish })
      .to('#preloader .preloader__word span',
        { y: '0%', opacity: 1, stagger: 0.06, duration: 0.7, ease: 'power3.out' })
      .to('#preloader .preloader__bar i',
        { scaleX: 1, duration: 0.9, ease: 'power2.inOut' }, '-=0.4')
      .to('#preloader',
        { yPercent: -100, duration: 0.9, ease: 'power3.inOut' }, '+=0.15');
  });
}
