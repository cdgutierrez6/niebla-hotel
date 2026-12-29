/**
 * fx.js — la vida encima de las fotos: polvo en la luz, vapor, agua, velas,
 * aves y luciérnagas. Todo es procedural (sin imágenes extra).
 *
 * Cada efecto es { object, update(t, dt, night), set(on) }.
 */
import * as THREE from '../../assets/vendor/three/three.module.min.js';

function dotTexture(stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([at, color]) => gradient.addColorStop(at, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/** Ruido suave que se repite sin costura: la niebla lo lee en vez de calcularlo en cada píxel. */
export function mistNoise(size = 256, cells = 32) {
  const hash = (x, y, o) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + o * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const value = (x, y, period, o) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => hash((x0 + i) % period, (y0 + j) % period, o);
    return (at(0, 0) * (1 - sx) + at(1, 0) * sx) * (1 - sy) + (at(0, 1) * (1 - sx) + at(1, 1) * sx) * sy;
  };
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let sum = 0;
      for (let o = 0, f = 1; o < 4; o++, f *= 2) {
        sum += (0.5 / f) * value((i / size) * cells * f, (j / size) * cells * f, cells * f, o);
      }
      data.fill(Math.round(sum * 255), (j * size + i) * 4, (j * size + i) * 4 + 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

let softDot;
const soft = () => (softDot ??= dotTexture([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]));

const additive = (extra) => ({ map: soft(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });
const random = (spread) => (Math.random() - 0.5) * spread;

/** Motas suspendidas en la luz, alrededor de quien mira. */
export function dust(count = 280) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) positions.set([random(5), random(2.2), random(5)], i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial(additive({ size: 0.022, color: 0xffe2b0, opacity: 0.55 }));
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return {
    object,
    update(t, dt, night) {
      const p = geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        let y = p.getY(i) + Math.sin(t * 0.4 + i) * 0.0006 + dt * 0.012;
        if (y > 1.2) y = -1.1;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.cos(t * 0.23 + i * 1.7) * 0.0005);
      }
      p.needsUpdate = true;
      material.opacity = 0.55 * (1 - night * 0.7);
    },
    set(on) { object.visible = on; },
  };
}

/** Columna de vapor que sube desde `origin`. `idle` es cuánto humea con su acción apagada. */
export function steam(origin, { count = 24, spread = 0.3, rise = 0.8, size = 0.34, strength = 0.11, idle = 1 } = {}) {
  const object = new THREE.Group();
  const puffs = Array.from({ length: count }, (_, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), transparent: true, depthWrite: false, color: 0xfff4e6 }));
    sprite.userData = { phase: i / count, x: random(spread), z: random(spread), speed: 0.09 + Math.random() * 0.05 };
    object.add(sprite);
    return sprite;
  });
  let level = idle;
  let target = idle;
  return {
    object,
    update(t, dt) {
      level += (target - level) * Math.min(1, dt * 1.5);
      puffs.forEach((sprite) => {
        const { phase, x, z, speed } = sprite.userData;
        const life = (t * speed + phase) % 1;
        sprite.position.set(origin.x + x + Math.sin(t * 0.7 + phase * 9) * 0.06 * life, origin.y + life * rise, origin.z + z);
        sprite.scale.setScalar(size * (0.45 + life));
        sprite.material.opacity = Math.sin(life * Math.PI) * strength * level;
      });
    },
    set(on) { target = on ? 1.8 : idle; },
  };
}

/** Gotas que caen desde `head` hasta la altura `floorY` (ducha o grifo). */
export function water(head, floorY, { count = 240, radius = 0.17, speed = 3, length = 0.07 } = {}) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 6);
  const colors = new Float32Array(count * 6);
  // Cada gota es una estela: transparente arriba (negro en mezcla aditiva) y brillante en la punta.
  for (let i = 0; i < count; i++) colors.set([0, 0, 0, 0.82, 0.9, 1], i * 6);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const drops = Array.from({ length: count }, () => {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * radius;
    return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, phase: Math.random() };
  });
  const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
  const object = new THREE.LineSegments(geometry, material);
  object.frustumCulled = false;
  object.visible = false;
  const fall = Math.max(0.2, head.y - floorY);
  return {
    object,
    update(t) {
      if (!object.visible) return;
      drops.forEach((drop, i) => {
        const progress = ((t * speed) / fall + drop.phase) % 1;
        const y = head.y - progress * fall;
        const open = 1 + progress * 0.35;   // el chorro se abre al caer
        const x = head.x + drop.x * open;
        const z = head.z + drop.z * open;
        positions.set([x, y + length, z, x, y, z], i * 6);
      });
      geometry.attributes.position.needsUpdate = true;
    },
    set(on) { object.visible = on; },
  };
}

/** Resplandor que titila: velas y lámparas (más fuerte de noche). */
export function glow(position, { size = 0.22, color = 0xffa640, day = 0.25, night = 0.95, steady = false } = {}) {
  const object = new THREE.Sprite(new THREE.SpriteMaterial(additive({ color })));
  object.position.copy(position);
  const seed = Math.random() * 10;
  return {
    object,
    update(t, dt, nightAmount) {
      const flicker = steady ? 1 : 1 + 0.09 * Math.sin(t * 13 + seed) + 0.06 * Math.sin(t * 7.3 + seed * 2);
      object.scale.setScalar(size * flicker * (1 + nightAmount * 0.6));
      object.material.opacity = (day + (night - day) * nightAmount) * flicker;
    },
    set(on) { object.visible = on; },
  };
}

/** Bandada que cruza el paisaje: se esconde sola tras paredes y muebles. */
export function birds(center, { count = 7, span = 3.2, depth = 12 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#22261f';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, 10);
  ctx.quadraticCurveTo(18, 4, 32, 20);
  ctx.quadraticCurveTo(46, 4, 60, 10);
  ctx.stroke();
  const map = new THREE.CanvasTexture(canvas);
  const object = new THREE.Group();
  const forward = center.clone().normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const flock = Array.from({ length: count }, (_, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
    sprite.userData = { offset: i * 0.045 + Math.random() * 0.02, lift: random(1.2), wing: Math.random() * 6 };
    object.add(sprite);
    return sprite;
  });
  return {
    object,
    update(t, dt, night) {
      object.visible = night < 0.5;
      flock.forEach((sprite) => {
        const { offset, lift, wing } = sprite.userData;
        const along = (((t * 0.035 + offset) % 1) - 0.5) * span * 2.4;
        sprite.position.copy(forward).multiplyScalar(depth).addScaledVector(right, along);
        sprite.position.y += center.y + lift + Math.sin(t * 0.8 + wing) * 0.12;
        const flap = 0.55 + 0.45 * Math.abs(Math.sin(t * 6 + wing));
        sprite.scale.set(0.34, 0.17 * flap, 1);
      });
    },
    set(on) { object.visible = on; },
  };
}

/** Luciérnagas en el bosque: solo de noche. */
export function fireflies(center, { count = 70, spread = 6 } = {}) {
  const positions = new Float32Array(count * 3);
  const base = Array.from({ length: count }, () => [center.x + random(spread), center.y + random(spread * 0.4), center.z + random(spread * 0.6)]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial(additive({ size: 0.13, color: 0xd9ff8a, opacity: 0 }));
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return {
    object,
    update(t, dt, night) {
      material.opacity = night * (0.75 + 0.25 * Math.sin(t * 3));
      object.visible = night > 0.02;
      if (!object.visible) return;
      base.forEach(([x, y, z], i) => positions.set([x + Math.sin(t * 0.6 + i) * 0.25, y + Math.sin(t * 0.9 + i * 2.1) * 0.18, z], i * 3));
      geometry.attributes.position.needsUpdate = true;
    },
    set(on) { object.visible = on; },
  };
}
