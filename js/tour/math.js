/**
 * math.js — geometría pura del recorrido 360 (sin DOM ni Three: se prueba con `node --test`).
 *
 * Convención: yaw 0 = centro de la imagen panorámica; yaw positivo gira a la
 * derecha; pitch positivo mira hacia arriba. Ángulos en grados.
 */
const RAD = Math.PI / 180;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Dirección unitaria en el sistema de Three.js (la cámara mira a -Z con yaw 0). */
export function direction(yaw, pitch) {
  const cp = Math.cos(pitch * RAD);
  return [Math.sin(yaw * RAD) * cp, Math.sin(pitch * RAD), -Math.cos(yaw * RAD) * cp];
}

/** Punto de la imagen equirectangular (u,v desde la esquina superior izquierda). */
export function panoPoint(yaw, pitch) {
  const u = (((0.5 + yaw / 360) % 1) + 1) % 1;
  return [u, clamp(0.5 - pitch / 180, 0, 1)];
}

/** Diferencia de yaw por el camino corto, en (-180, 180]. */
export function turn(from, to) {
  const d = (((to - from) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
}

/**
 * Distancia (m) de un píxel a partir del gris de profundidad `g` (1 = cerca).
 * Interpola en 1/distancia y aplasta suelo y techo a planos: así caminar no
 * hace ondular el piso aunque el mapa de profundidad tenga ruido.
 */
export function radius(g, dirY, { near, far, floor, ceiling }) {
  let r = 1 / (1 / far + clamp(g, 0, 1) * (1 / near - 1 / far));
  if (dirY < -0.05) r = Math.min(r, floor / -dirY);
  if (dirY > 0.05) r = Math.min(r, ceiling / dirY);
  return r;
}

/** Mantiene el desplazamiento de la cabeza dentro de un círculo de radio `max`. */
export function limitStep(x, z, max) {
  const len = Math.hypot(x, z);
  return len <= max || len === 0 ? [x, z] : [(x / len) * max, (z / len) * max];
}

/**
 * Los dos triángulos de un cuadro de la malla (`a` = su primer vértice), partido por la diagonal que une
 * las distancias más parecidas. Con una diagonal fija, los bordes de profundidad salen dentados al acercarse.
 */
export function splitQuad(dist, a, cols) {
  const b = a + cols + 1;
  return Math.abs(dist[a] - dist[b + 1]) < Math.abs(dist[a + 1] - dist[b])
    ? [a, b, b + 1, a, b + 1, a + 1]
    : [a, b, a + 1, a + 1, b, b + 1];
}
