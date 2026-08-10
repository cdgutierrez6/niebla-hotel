/**
 * validation.test.mjs — pruebas de la validación de reserva (node:test, cero deps).
 * Correr:  npm test   (o  node --test)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBooking, EMAIL_RE } from '../js/validation.js';

test('rechaza fechas faltantes y apunta a checkin', () => {
  const r = validateBooking({ checkin: '', checkout: '', email: 'a@b.co' });
  assert.equal(r.ok, false);
  assert.equal(r.field, 'checkin');
});

test('rechaza salida igual o anterior a la entrada', () => {
  assert.equal(validateBooking({ checkin: '2026-08-10', checkout: '2026-08-10', email: 'a@b.co' }).field, 'checkout');
  assert.equal(validateBooking({ checkin: '2026-08-12', checkout: '2026-08-10', email: 'a@b.co' }).ok, false);
});

test('rechaza email inválido', () => {
  const r = validateBooking({ checkin: '2026-08-10', checkout: '2026-08-12', email: 'sin-arroba' });
  assert.equal(r.ok, false);
  assert.equal(r.field, 'email');
});

test('acepta una reserva válida', () => {
  const r = validateBooking({ checkin: '2026-08-10', checkout: '2026-08-12', email: 'ana@correo.com' });
  assert.equal(r.ok, true);
  assert.match(r.message, /24 h/);
});

test('EMAIL_RE: casos frontera', () => {
  assert.ok(EMAIL_RE.test('a@b.co'));
  assert.ok(!EMAIL_RE.test('a@b'));        // sin TLD
  assert.ok(!EMAIL_RE.test('a b@c.co'));   // espacio
  assert.ok(!EMAIL_RE.test('@c.co'));      // sin local
});
