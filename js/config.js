/**
 * config.js — parámetros de sensación (una sola fuente de verdad del "feel").
 * Ajustar aquí cambia toda la landing sin tocar la lógica de animación.
 */
export const CONFIG = {
  // Suavizado del scroll (Lenis). lerp menor = más "pesado"/cinemático.
  lenis: { lerp: 0.09, wheelMultiplier: 1 },

  // Parallax del hero: cuánto se desplazan las capas (px) por unidad de "depth".
  heroMouse: { x: 30, y: 18 },   // reactivo al mouse
  heroScrollYPercent: 22,        // reactivo al scroll

  // Reveals de entrada.
  reveal: { y: 28, duration: 1.0, stagger: 0.08, start: 'top 85%' },

  // Reveal de texto partido palabra por palabra.
  split: { duration: 0.9, stagger: 0.05, start: 'top 82%' },
};
