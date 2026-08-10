/**
 * utils.js — helpers puros y detección de capacidades.
 * Sin efectos secundarios salvo splitWords, que sí muta el DOM (documentado).
 */

/** ¿El usuario pidió menos movimiento? Gate de accesibilidad transversal. */
export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** ¿Dispositivo sin hover real (táctil)? Desactiva cursor/tilt/parallax de mouse. */
export const isTouch = () =>
  window.matchMedia('(hover: none)').matches;

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/**
 * Parte el texto de un elemento en <span class="word">, conservando los
 * espacios para que el wrap siga siendo natural. Devuelve los spans para
 * que el llamador los anime. Efecto secundario: reemplaza el contenido.
 */
export function splitWords(el) {
  const words = el.textContent.trim().split(/\s+/);
  el.textContent = '';
  const spans = [];
  words.forEach((w, i) => {
    const span = document.createElement('span');
    span.className = 'word';
    span.textContent = w;
    el.appendChild(span);
    // Espacio real entre palabras (nodo de texto, no margen) => wrap correcto.
    if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    spans.push(span);
  });
  return spans;
}
