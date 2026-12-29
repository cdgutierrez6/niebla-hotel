/**
 * water.js — el agua de la ducha y de la tina, dibujada sobre la foto del baño.
 *
 * Todo se ubica con puntos [yaw, pitch] medidos en la panorámica (regadera, pico
 * del grifo, borde interior de la tina, deck) y `at(yaw, pitch)` los pone sobre la
 * MISMA superficie 3D en la que está pintada la foto. No usar distancias propias:
 * al acercarse o caminar, el agua se despegaría de la regadera y del grifo.
 * El agua quieta y el piso mojado vuelven a leer la foto, deformada y teñida;
 * por eso parecen agua y no una mancha encima.
 *
 * Cada efecto es { object, update(t, dt, night), set(on) }, como en fx.js.
 */
import * as THREE from '../../assets/vendor/three/three.module.min.js';
import { soft } from './fx.js';
import { splitQuad } from './math.js';

const NEVER = 1e9;
const RAIN_SECONDS = 0.75;   // lo que tarda una gota de la regadera al piso
const JET_SECONDS = 0.3;     // lo mismo desde el pico del grifo al agua
const FILL_SECONDS = 12;
const DROP_EMPTY = 9;        // grados que se ve el agua por debajo del borde al empezar
const DROP_FULL = 2.2;       // ... y con la tina llena
// Encima de la foto (-1) y debajo del vapor (0).
const LAYER = { surface: -0.6, flow: -0.4, spray: -0.3 };

/** La llave: recuerda cuándo se abrió y se cerró, porque el agua tarda en llegar y en terminar de caer. */
function tap() {
  const uniforms = { uTime: { value: 0 }, uOpenedAt: { value: NEVER }, uClosedAt: { value: NEVER } };
  let open = false;
  let pending = false;
  return {
    uniforms,
    set(on) {
      pending ||= on !== open;
      open = on;
    },
    update(t) {
      uniforms.uTime.value = t;
      if (!pending) return;
      pending = false;
      if (open) uniforms.uOpenedAt.value = t;
      uniforms.uClosedAt.value = open ? NEVER : t;
    },
    /** ¿Hay agua ahora en un punto que tarda `seconds` en alcanzarse? */
    reaches(seconds) {
      const born = uniforms.uTime.value - seconds;
      return born >= uniforms.uOpenedAt.value && born <= uniforms.uClosedAt.value;
    },
    /** ¿Queda agua cayendo en algún punto del recorrido? */
    falling(seconds) {
      const { uTime, uClosedAt, uOpenedAt } = uniforms;
      return uOpenedAt.value !== NEVER && (open || uTime.value - uClosedAt.value < seconds);
    },
  };
}

/** De los uniformes de la estación, los que hacen falta para pintar la foto. Se comparten, no se copian. */
const photoUniforms = ({ uDay, uNight, uNoise, uNightAmount, uHasNight, uOpacity }) =>
  ({ uDay, uNight, uNoise, uNightAmount, uHasNight, uOpacity });

const water = (vertexShader, fragmentShader, uniforms) => new THREE.ShaderMaterial({
  vertexShader, fragmentShader, uniforms,
  transparent: true, depthWrite: false, depthTest: false,   // los contornos ya están trazados sobre la foto
  side: THREE.DoubleSide, forceSinglePass: true,
});

function layered(object, order) {
  object.renderOrder = order;
  object.frustumCulled = false;
  return object;
}

const PHOTO = `
uniform sampler2D uDay, uNight, uNoise;
uniform float uNightAmount, uHasNight, uOpacity, uTime;
vec3 photo(vec2 uv) {
  vec3 day = texture2D(uDay, uv).rgb;
  vec3 night = uHasNight > 0.5 ? texture2D(uNight, uv).rgb : day * vec3(0.2, 0.26, 0.42);
  return mix(day, night, uNightAmount);
}
vec3 lamp() { return mix(vec3(1.0, 0.97, 0.9), vec3(1.0, 0.72, 0.42), uNightAmount); }
`;

/* ---------- superficies: el trozo de la foto que queda dentro de un contorno ---------- */

const SURFACE_VERTEX = `
attribute vec2 aPano;
varying vec2 vPano, vMask;
void main() {
  vPano = aPano;
  vMask = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * Malla sobre la foto que cubre el contorno `outline`. Devuelve también la
 * máscara recortada y el alto en grados de la malla.
 */
function surfacePatch(outline, at) {
  const yaws = outline.map(([yaw]) => yaw);
  const pitches = outline.map(([, pitch]) => pitch);
  const left = Math.min(...yaws) - 1;
  const bottom = Math.min(...pitches) - 1;
  const width = Math.max(...yaws) + 1 - left;
  const height = Math.max(...pitches) + 1 - bottom;

  const [cols, rows] = [64, 40];
  const geometry = new THREE.PlaneGeometry(1, 1, cols, rows);
  const { position, uv } = geometry.attributes;
  const pano = new Float32Array(position.count * 2);
  const dist = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const yaw = left + uv.getX(i) * width;
    const pitch = bottom + uv.getY(i) * height;
    const point = at(yaw, pitch);
    position.setXYZ(i, point.x, point.y, point.z);
    dist[i] = point.length();
    pano.set([0.5 + yaw / 360, 0.5 + pitch / 180], i * 2);
  }
  geometry.setAttribute('aPano', new THREE.BufferAttribute(pano, 2));
  // Misma regla de triángulos que la foto, para que el borde del agua no salga dentado.
  geometry.setIndex(Array.from({ length: cols * rows }, (_, c) => splitQuad(dist, c + Math.floor(c / cols), cols)).flat());

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.filter = 'blur(2px)';   // borde suave; si el navegador no lo soporta, queda nítido
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  outline.forEach(([yaw, pitch], i) => {
    const x = ((yaw - left) / width) * canvas.width;
    const y = ((bottom + height - pitch) / height) * canvas.height;
    ctx[i ? 'lineTo' : 'moveTo'](x, y);
  });
  ctx.fill();
  return { geometry, mask: new THREE.CanvasTexture(canvas), height };
}

const POOL_FRAGMENT = `
${PHOTO}
uniform sampler2D uMask;
uniform float uDrop, uFill, uFlow;
uniform vec2 uImpact;
varying vec2 vPano, vMask;
void main() {
  // El agua está bajo el borde: se ve solo donde este punto y el de "arriba" caen dentro de la tina.
  float inside = texture2D(uMask, vMask).a * texture2D(uMask, vMask + vec2(0.0, uDrop)).a;
  if (inside * uFill < 0.01) discard;
  vec2 d = (vPano - uImpact) * vec2(360.0, 320.0);   // en grados; vertical estirado por la perspectiva
  float r = length(d);
  float rings = sin(r * 2.8 - uTime * 11.0) * exp(-r * 0.2) * uFlow;
  float a = texture2D(uNoise, vPano * vec2(4.0, 7.0) + uTime * vec2(0.013, 0.009)).r;
  float b = texture2D(uNoise, vPano * vec2(7.0, 12.0) - uTime * vec2(0.011, 0.019)).r;
  vec2 ripple = (vec2(a, b) - 0.5) * (0.002 + 0.002 * uFlow) + d / (r + 0.001) * rings * 0.0012;
  // Lo que se ve a través (la piedra) y lo que refleja: en un espejo de agua, el mismo punto con el pitch invertido.
  vec3 bed = photo(vPano + ripple) * vec3(0.5, 0.76, 0.82) + vec3(0.015, 0.085, 0.11) * (1.0 - 0.65 * uNightAmount);
  vec3 mirror = photo(vec2(vPano.x, 1.0 - vPano.y) + ripple * 5.0);
  float glancing = smoothstep(0.27, 0.38, vPano.y);            // al fondo la mirada es más rasante: más espejo
  vec3 color = mix(bed, mirror, 0.1 + 0.22 * glancing) * (1.0 + rings * 0.3);
  // Justo bajo el borde del fondo el agua refleja la pared de la tina: se ve más oscura.
  color *= 0.78 + 0.22 * texture2D(uMask, vMask + vec2(0.0, uDrop * 1.45)).a;
  float window = 1.0 - smoothstep(0.565, 0.635, vPano.x + (a - b) * 0.06);   // la luz del ventanal, a la izquierda
  color += lamp() * (window * 0.2 + smoothstep(0.55, 0.72, (a + b) * 0.5) * 0.13 + max(rings, 0.0) * 0.16);
  color += lamp() * inside * (1.0 - inside);                   // línea de agua contra la piedra
  float foam = (1.0 - smoothstep(0.5, 3.2, r)) * smoothstep(0.42, 0.66, texture2D(uNoise, vPano * 70.0 + uTime * 0.8).r) * uFlow;
  color = mix(color, lamp(), foam * 0.75);
  gl_FragColor = vec4(color, min(1.0, inside * 1.3) * uFill * uOpacity);
}`;

const WET_FRAGMENT = `
${PHOTO}
uniform sampler2D uMask;
uniform float uWet, uFlow;
uniform vec2 uImpact;
varying vec2 vPano, vMask;
void main() {
  float inside = texture2D(uMask, vMask).a * uWet;
  if (inside < 0.01) discard;
  float film = texture2D(uNoise, vPano * vec2(17.0, 31.0) + uTime * vec2(0.0, 0.05)).r;
  vec2 d = (vPano - uImpact) * vec2(360.0, 300.0);
  float near = exp(-dot(d, d) / 90.0);                        // donde golpea la lluvia
  vec3 color = photo(vPano + (film - 0.5) * 0.006 * (0.3 + near * uFlow)) * 0.66;   // la madera mojada se oscurece
  color += lamp() * smoothstep(0.55, 0.72, film) * 0.2;       // brillos de la película de agua
  vec2 grid = vPano * vec2(520.0, 420.0);                     // una onda por cada gota
  float born = fract(sin(dot(floor(grid), vec2(12.9898, 78.233))) * 43758.5453);
  float life = fract(born + uTime * 2.6);
  float ring = (1.0 - smoothstep(0.0, 0.12, abs(length((fract(grid) - 0.5) * vec2(1.0, 1.7)) - life * 0.5))) * (1.0 - life);
  color += lamp() * ring * near * uFlow * 0.8;
  gl_FragColor = vec4(color, inside * 0.94 * uOpacity);
}`;

/* ---------- agua en el aire ---------- */

const RAIN_VERTEX = `
attribute vec3 aDrop;   // boquilla (x, z desde el centro) y fase
uniform vec3 uHead, uLanding;
uniform float uTime, uOpenedAt, uClosedAt;
varying vec2 vQuad;
varying float vAge;
void main() {
  float age = fract(uTime / ${RAIN_SECONDS.toFixed(2)} + aDrop.z);   // 0 en la boquilla, 1 en el piso
  float born = uTime - age * ${RAIN_SECONDS.toFixed(2)};
  float fallen = 0.4 * age + 0.6 * age * age;                       // acelera al caer
  vec3 path = uLanding - uHead;
  float tail = min(0.045 + 0.14 * age, fallen * length(path));      // nunca por encima de la regadera
  float spread = 1.0 + 0.16 * age;
  vec3 center = uHead + path * fallen + vec3(aDrop.x, 0.0, aDrop.y) * spread;
  vec3 side = normalize(cross(path, cameraPosition - center));
  vec3 p = center + side * position.x * 0.006 - normalize(path) * uv.y * tail;
  vQuad = uv;
  vAge = age;
  bool wet = born >= uOpenedAt && born <= uClosedAt;
  gl_Position = wet ? projectionMatrix * modelViewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const RAIN_FRAGMENT = `
uniform float uNightAmount, uOpacity;
varying vec2 vQuad;
varying float vAge;
void main() {
  float across = 1.0 - abs(vQuad.x - 0.5) * 2.0;
  float alpha = across * (1.0 - vQuad.y * 0.75) * mix(0.85, 0.5, vAge);
  vec3 color = mix(vec3(0.96, 0.98, 1.0), vec3(1.0, 0.8, 0.6), uNightAmount);
  gl_FragColor = vec4(color, alpha * uOpacity);
}`;

/** Hilos de la regadera: boquillas en anillos, como una de verdad. */
function rain(radius, uniforms) {
  const rings = [[0, 1], [0.25, 6], [0.5, 12], [0.75, 18], [1, 24]];
  const perNozzle = 18;
  const data = [];
  rings.forEach(([scale, count], ring) => {
    for (let i = 0; i < count; i++) {
      const angle = ((i + ring * 0.37) / count) * Math.PI * 2;
      const offset = Math.random();
      for (let k = 0; k < perNozzle; k++) {
        const phase = (k + Math.random() * 0.5) / perNozzle + offset;
        data.push(Math.cos(angle) * scale * radius, Math.sin(angle) * scale * radius, phase % 1);
      }
    }
  });
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setAttribute('uv', quad.attributes.uv);
  geometry.setAttribute('aDrop', new THREE.InstancedBufferAttribute(new Float32Array(data), 3));
  geometry.instanceCount = data.length / 3;
  return layered(new THREE.Mesh(geometry, water(RAIN_VERTEX, RAIN_FRAGMENT, uniforms)), LAYER.flow);
}

const JET_VERTEX = `
varying vec2 vUv;
varying vec3 vNormal, vEye;
void main() {
  vUv = uv;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalMatrix * normal;
  vEye = -seen.xyz;
  gl_Position = projectionMatrix * seen;
}`;

const JET_FRAGMENT = `
uniform sampler2D uNoise;
uniform float uTime, uOpenedAt, uClosedAt, uNightAmount, uOpacity;
varying vec2 vUv;
varying vec3 vNormal, vEye;
void main() {
  // Al abrir, el chorro baja desde el pico; al cerrar, se corta desde arriba.
  float born = uTime - vUv.x * ${JET_SECONDS.toFixed(2)};
  if (born < uOpenedAt || born > uClosedAt) discard;
  float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vEye))), 1.3);
  float streak = texture2D(uNoise, vec2(vUv.x * 2.5 - uTime * 3.2, vUv.y)).r;
  float alpha = min(0.3 + edge * 0.55 + smoothstep(0.52, 0.72, streak) * 0.45, 0.92);
  vec3 color = mix(vec3(0.93, 0.97, 1.0), vec3(1.0, 0.82, 0.62), uNightAmount);
  gl_FragColor = vec4(color, alpha * uOpacity);
}`;

/** Chorro continuo del grifo: parábola que se adelgaza al acelerar. */
function jet(from, to, uniforms) {
  const points = Array.from({ length: 24 }, (_, i) => {
    const t = i / 23;
    const point = from.clone().lerp(to, t);
    point.y = from.y + (to.y - from.y) * (0.2 * t + 0.8 * t * t);
    return point;
  });
  const curve = new THREE.CatmullRomCurve3(points);
  const segments = 40;
  const sides = 10;
  const geometry = new THREE.TubeGeometry(curve, segments, 0.016, sides, false);
  const { position } = geometry.attributes;
  const vertex = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const center = curve.getPointAt(i / segments);
    for (let j = 0; j <= sides; j++) {
      const n = i * (sides + 1) + j;
      vertex.fromBufferAttribute(position, n).sub(center).multiplyScalar(1 - 0.35 * (i / segments)).add(center);
      position.setXYZ(n, vertex.x, vertex.y, vertex.z);
    }
  }
  return layered(new THREE.Mesh(geometry, water(JET_VERTEX, JET_FRAGMENT, uniforms)), LAYER.flow);
}

/** Salpicadura: gotas diminutas que rebotan donde pega el agua. */
function splash(center, radius, count) {
  const LIFE = 0.18;
  const drops = Array.from({ length: count }, () => ({
    angle: Math.random() * Math.PI * 2,
    start: Math.sqrt(Math.random()) * radius,
    out: 0.15 + Math.random() * 0.4,
    up: 0.25 + Math.random() * 0.65,
    phase: Math.random() * LIFE,
  }));
  const positions = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ map: soft(), size: 0.022, color: 0xf2f8ff, opacity: 0.8, transparent: true, depthWrite: false, depthTest: false });
  const object = layered(new THREE.Points(geometry, material), LAYER.spray);
  return {
    object,
    update(t, night) {
      material.opacity = 0.8 - night * 0.35;
      drops.forEach((drop, i) => {
        const age = (t + drop.phase) % LIFE;
        const reach = drop.start + drop.out * age;
        positions.set([
          center.x + Math.cos(drop.angle) * reach,
          center.y + drop.up * age - 4.9 * age * age,
          center.z + Math.sin(drop.angle) * reach,
        ], i * 3);
      });
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

const toward = (value, target, rate) => value + Math.sign(target - value) * Math.min(Math.abs(target - value), rate);
const panoUv = ([yaw, pitch]) => new THREE.Vector2(0.5 + yaw / 360, 0.5 + pitch / 180);

/* ---------- efectos ---------- */

/**
 * Ducha de lluvia. `head` es el centro de la regadera y `landing` el punto del
 * deck justo debajo; `deck` es el contorno del piso que se moja. `radius`, en m.
 */
export function shower({ head, landing, radius = 0.17, deck }, station, at) {
  const valve = tap();
  const source = at(...head);
  const ground = at(...landing);

  const patch = surfacePatch(deck, at);
  const uniforms = { ...photoUniforms(station), uTime: valve.uniforms.uTime, uMask: { value: patch.mask }, uImpact: { value: panoUv(landing) }, uWet: { value: 0 }, uFlow: { value: 0 } };
  const wet = layered(new THREE.Mesh(patch.geometry, water(SURFACE_VERTEX, WET_FRAGMENT, uniforms)), LAYER.surface);
  const fall = rain(radius, { ...valve.uniforms, uHead: { value: source }, uLanding: { value: ground }, uNightAmount: station.uNightAmount, uOpacity: station.uOpacity });
  const spray = splash(ground.clone().setY(ground.y + 0.01), radius * 1.3, 90);

  const object = new THREE.Group().add(wet, fall, spray.object);
  wet.visible = fall.visible = spray.object.visible = false;
  return {
    object,
    update(t, dt, night) {
      valve.update(t);
      const hitting = valve.reaches(RAIN_SECONDS);
      uniforms.uFlow.value = toward(uniforms.uFlow.value, hitting ? 1 : 0, dt * 2.5);
      // Se moja rápido y se seca despacio, como un piso de verdad.
      uniforms.uWet.value = toward(uniforms.uWet.value, hitting ? 1 : 0, dt * (hitting ? 0.8 : 0.05));
      wet.visible = uniforms.uWet.value > 0;
      fall.visible = valve.falling(RAIN_SECONDS);
      spray.object.visible = hitting;
      if (hitting) spray.update(t, night);
    },
    set: (on) => valve.set(on),
  };
}

/**
 * Tina. El chorro sale del pico del grifo (`spout`), pega en `impact` y el agua
 * sube dentro de `rim`. Al cerrar el grifo la tina queda llena.
 */
export function bath({ spout, impact, rim }, station, at) {
  const valve = tap();
  const hit = at(...impact);
  const patch = surfacePatch(rim, at);
  const uniforms = { ...photoUniforms(station), uTime: valve.uniforms.uTime, uMask: { value: patch.mask }, uImpact: { value: panoUv(impact) }, uDrop: { value: DROP_EMPTY / patch.height }, uFill: { value: 0 }, uFlow: { value: 0 } };
  const pool = layered(new THREE.Mesh(patch.geometry, water(SURFACE_VERTEX, POOL_FRAGMENT, uniforms)), LAYER.surface);
  const stream = jet(at(...spout), hit, { ...valve.uniforms, uNoise: station.uNoise, uNightAmount: station.uNightAmount, uOpacity: station.uOpacity });
  const spray = splash(hit, 0.045, 45);

  const object = new THREE.Group().add(pool, stream, spray.object);
  pool.visible = stream.visible = spray.object.visible = false;
  let risen = 0;   // 0 vacía, 1 llena
  return {
    object,
    update(t, dt, night) {
      valve.update(t);
      const hitting = valve.reaches(JET_SECONDS);
      if (hitting) risen = Math.min(1, risen + dt / FILL_SECONDS);
      uniforms.uFill.value = toward(uniforms.uFill.value, hitting ? 1 : uniforms.uFill.value, dt * 0.9);
      uniforms.uDrop.value = (DROP_EMPTY + (DROP_FULL - DROP_EMPTY) * risen) / patch.height;
      uniforms.uFlow.value = toward(uniforms.uFlow.value, hitting ? 1 : 0.1 * uniforms.uFill.value, dt * 1.5);
      pool.visible = uniforms.uFill.value > 0;
      stream.visible = valve.falling(JET_SECONDS);
      spray.object.visible = hitting;
      if (hitting) spray.update(t, night);
    },
    set: (on) => valve.set(on),
  };
}
