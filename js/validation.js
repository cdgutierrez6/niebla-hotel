/**
 * validation.js — validación PURA del formulario de reserva (sin DOM ni efectos).
 * Se extrae de main.js para poder probarla de forma aislada: la regla "salida
 * posterior a la entrada + correo válido" es un invariante y merece un test,
 * no un comentario (REGLA #9). Ver tests/validation.test.mjs.
 */

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * @param {{checkin?:string, checkout?:string, email?:string}} data
 * @returns {{ok:boolean, field?:string, message:string}}
 *   field = nombre del campo a marcar/enfocar cuando ok=false.
 */
export function validateBooking({ checkin, checkout, email } = {}) {
  if (!checkin || !checkout) {
    return { ok: false, field: 'checkin', message: 'Elige fechas de entrada y salida.' };
  }
  if (new Date(checkout) <= new Date(checkin)) {
    return { ok: false, field: 'checkout', message: 'La salida debe ser posterior a la entrada.' };
  }
  if (!EMAIL_RE.test((email || '').trim())) {
    return { ok: false, field: 'email', message: 'Escribe un correo válido.' };
  }
  return { ok: true, message: '¡Gracias! Revisaremos disponibilidad y te escribiremos en menos de 24 h.' };
}
