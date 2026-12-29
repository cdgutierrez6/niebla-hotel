// Invariantes del recorrido 360: lo que, si se rompe, deja una puerta que no lleva a ningún lado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { direction, panoPoint, turn, radius, limitStep } from '../js/tour/math.js';

const folder = new URL('../assets/recorrido/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('recorrido.json', folder), 'utf8'));
const stations = Object.entries(data.stations);
const inRange = (spec) => Math.abs(spec.yaw) <= 180 && Math.abs(spec.pitch) <= 90;

test('cada estación tiene su panorámica, versión celular y profundidad', () => {
  for (const [id, info] of stations) {
    const photos = [info.day, info.night].filter(Boolean);
    const files = [...photos, ...photos.map((name) => name.replace('.jpg', '-m.jpg')), info.depth];
    for (const file of files) assert.ok(existsSync(new URL(file, folder)), `${id}: falta ${file}`);
  }
});

test('todas las puertas llevan a una estación y todas se alcanzan desde el inicio', () => {
  const seen = new Set([data.start]);
  const queue = [data.start];
  while (queue.length) {
    for (const link of data.stations[queue.shift()].links) {
      assert.ok(data.stations[link.to], `puerta rota: ${link.to}`);
      assert.ok(inRange(link), `puerta fuera de rango hacia ${link.to}`);
      if (!seen.has(link.to)) {
        seen.add(link.to);
        queue.push(link.to);
      }
    }
  }
  assert.equal(seen.size, stations.length, 'hay estaciones a las que no se llega');
});

test('el recorrido guiado solo usa puertas que existen', () => {
  let here = data.start;
  for (const stop of data.guide) {
    if (stop.to) {
      assert.ok(data.stations[here].links.some((l) => l.to === stop.to), `no hay puerta de ${here} a ${stop.to}`);
      here = stop.to;
    } else {
      assert.ok(inRange(stop) && stop.text, 'parada sin vista o sin texto');
    }
  }
});

test('cada botón de acción enciende al menos un efecto', () => {
  for (const [id, info] of stations) {
    for (const action of info.actions ?? []) {
      assert.ok(info.fx.some((fx) => fx.action === action.id), `${id}: la acción ${action.id} no hace nada`);
    }
  }
});

test('cada botón de la página abre una estación que existe', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const targets = [...html.matchAll(/data-tour="([^"]*)"/g)].map((match) => match[1]);
  assert.ok(targets.length > 0, 'la página no tiene entradas al recorrido');
  for (const id of targets) assert.ok(data.stations[id], `data-tour="${id}" no existe`);
});

test('la pantalla completa no se pide sobre el diálogo (el navegador la rechaza)', () => {
  const viewer = readFileSync(new URL('../js/tour/viewer.js', import.meta.url), 'utf8');
  assert.doesNotMatch(viewer, /dialog\.requestFullscreen/);
});

test('yaw 0 mira al frente y al centro de la imagen', () => {
  const [x, y, z] = direction(0, 0);
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9 && z === -1);
  assert.ok(direction(90, 0)[0] > 0.999, 'yaw positivo gira a la derecha');
  assert.deepEqual(panoPoint(0, 0), [0.5, 0.5]);
  assert.equal(panoPoint(180, 90)[1], 0);
});

test('girar toma siempre el camino corto', () => {
  assert.equal(turn(170, -170), 20);
  assert.equal(turn(-170, 170), -20);
  assert.equal(turn(0, 540), 180);
});

test('la profundidad acerca lo claro, aleja lo oscuro y aplana suelo y techo', () => {
  const shell = { near: 1.4, far: 18, floor: 1.5, ceiling: 1.6 };
  assert.equal(radius(1, 0, shell).toFixed(2), '1.40');
  assert.equal(radius(0, 0, shell).toFixed(2), '18.00');
  assert.equal(radius(0, -1, shell), 1.5);
  assert.equal(radius(0, 1, shell), 1.6);
});

test('la cabeza no se sale del radio de paso', () => {
  assert.deepEqual(limitStep(0.1, 0.1, 0.34), [0.1, 0.1]);
  assert.ok(Math.abs(Math.hypot(...limitStep(3, 4, 0.34)) - 0.34) < 1e-9);
});
