/**
 * viewer.js — recorrido 360 con profundidad de la Suite del Dosel.
 *
 * Las panorámicas y sus mapas de profundidad se generaron con Gemini. Aquí solo
 * se proyectan: cada estación es una esfera deformada por su profundidad (por eso
 * se puede caminar y asomarse) y las puertas llevan de una estación a otra.
 */
import * as THREE from '../../assets/vendor/three/three.module.min.js';
import { clamp, direction, panoPoint, turn, radius, limitStep, splitQuad } from './math.js';
import { dust, steam, glow, birds, fireflies, mistNoise } from './fx.js';
import { shower, bath } from './water.js';
import { createSound } from './sound.js';

const DATA_URL = new URL('../../assets/recorrido/recorrido.json', import.meta.url);
const SHELL = { near: 1.4, far: 18, floor: 1.5, ceiling: 1.6 };
const STEP = 0.34;      // cuánto puede alejarse la cabeza del centro (m): más, estira la imagen
const PIXEL_BUDGET = 1.6e6;   // tope de píxeles por cuadro: en pantallas anchas manda la fluidez
const RAD = Math.PI / 180;

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
uniform sampler2D uDay, uNight, uDepth, uNoise;
uniform float uNightAmount, uHasNight, uOpacity, uTime, uMist;
varying vec2 vUv;
void main() {
  vec3 day = texture2D(uDay, vUv).rgb;
  vec3 night = uHasNight > 0.5 ? texture2D(uNight, vUv).rgb
    : day * vec3(0.2, 0.26, 0.42) + smoothstep(0.8, 1.0, dot(day, vec3(0.299, 0.587, 0.114))) * vec3(0.5, 0.3, 0.1);
  vec3 color = mix(day, night, uNightAmount);
  // Lo más lejano (casi negro en el mapa) es el paisaje: ahí la niebla se mueve.
  float outside = 1.0 - smoothstep(0.03, 0.12, texture2D(uDepth, vUv).r);
  if (outside * uMist > 0.0) {
    vec2 p = vec2(vUv.x * 64.0 - uTime * 0.09, vUv.y * 34.0 + sin(uTime * 0.07 + vUv.x * 12.566));
    float cloud = smoothstep(0.42, 0.82, texture2D(uNoise, p / 32.0).r) * (1.0 - smoothstep(0.40, 0.56, vUv.y));
    color = mix(color, mix(vec3(0.95, 0.92, 0.85), vec3(0.17, 0.21, 0.31), uNightAmount), cloud * outside * uMist * 0.6);
  }
  gl_FragColor = vec4(color, uOpacity);
}`;

const TEMPLATE = `
<div class="tour__stage">
<canvas class="tour__canvas" tabindex="0" aria-label="Vista 360. Arrastra o usa las flechas para mirar y caminar."></canvas>
<div class="tour__spots"></div>
<header class="tour__top">
  <p class="tour__title"><strong>Suite del Dosel</strong><span class="tour__place"></span></p>
  <button type="button" class="tour__close" data-act="close" aria-label="Cerrar el recorrido">✕</button>
</header>
<footer class="tour__bottom">
  <p class="tour__caption" aria-live="polite"></p>
  <nav class="tour__stations" aria-label="Espacios de la suite"></nav>
  <div class="tour__tools">
    <button type="button" data-act="guide" aria-pressed="false">▶ Recorrido guiado</button>
    <span class="tour__actions"></span>
    <button type="button" data-act="night" aria-pressed="false">Noche</button>
    <button type="button" data-act="sound" aria-pressed="false">Sonido</button>
    <button type="button" data-act="gyro" aria-pressed="false" hidden>Mover con el celular</button>
    <button type="button" data-act="full" hidden>Pantalla completa</button>
  </div>
  <p class="tour__hint">Arrastra para mirar · Rueda o pellizco para acercarte · Toca los puntos para caminar</p>
  <p class="tour__credit">Visualización generada con IA</p>
</footer>
<div class="tour__loading" role="status"><span></span></div>
</div>`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function createViewer({ onToggle = () => {} } = {}) {
  const data = await (await fetch(DATA_URL)).json();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = window.matchMedia('(pointer: coarse)').matches;

  const dialog = document.createElement('dialog');
  dialog.className = 'tour';
  dialog.setAttribute('aria-label', 'Recorrido 360 por la Suite del Dosel');
  dialog.innerHTML = TEMPLATE;
  document.body.append(dialog);
  const $ = (selector) => dialog.querySelector(selector);
  const stage = $('.tour__stage');
  const canvas = $('.tour__canvas');
  const spotsLayer = $('.tour__spots');
  const caption = $('.tour__caption');
  const loading = $('.tour__loading');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    dialog.remove();   // sin WebGL no queda un diálogo huérfano por cada intento
    throw error;
  }
  renderer.autoClear = false;
  renderer.setClearColor(0x0b120f);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 80);
  camera.rotation.order = 'YXZ';
  const incomingCamera = camera.clone();
  const loader = new THREE.TextureLoader();
  const noise = mistNoise();
  const sound = createSound();

  const view = { yaw: 0, pitch: 0, zoom: 0 };
  const goal = { yaw: 0, pitch: 0, zoom: 0 };
  const head = { x: 0, z: 0 };
  const headGoal = { x: 0, z: 0 };
  const sway = { x: 0, y: 0 };
  const tweens = [];
  const stations = new Map();
  const activeActions = new Set();
  let current = null;
  let incoming = null;       // estación que entra mientras se camina hacia ella
  let approach = 0;          // 0..1: paso hacia la puerta antes del fundido
  let nightAmount = 0;
  let nightGoal = 0;
  let baseFov = 70;
  let lastInput = 0;
  let guideRun = 0;          // sube para cancelar el recorrido guiado en curso
  let gyro = null;
  let gyroYaw = null;        // hacia dónde apunta el celular
  let gyroOffset = null;     // diferencia entre el celular y lo que se ve
  let trip = 0;              // sube al cerrar: una caminata a medias no debe terminar después
  let quality = 1;           // baja sola si el equipo no da la fluidez
  let slowFrames = 0;
  let safeTop = 0;
  let safeBottom = 0;
  let raf = 0;
  let last = 0;
  let moving = false;

  /* ---------- carga de estaciones ---------- */

  async function texture(name) {
    const map = await loader.loadAsync(new URL(name, DATA_URL).href);
    map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return map;
  }

  function readDepth(image) {
    const width = 1024;
    const height = 512;
    const surface = document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    const ctx = surface.getContext('2d', { willReadFrequently: true });
    ctx.filter = 'blur(1.5px)';   // suaviza el grano del mapa; si el navegador no lo soporta, se ignora
    ctx.drawImage(image, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const gray = (x, y) => pixels[((y * width + ((x + width) % width)) * 4)] / 255;
    return (u, v) => {
      const x = u * width - 0.5;
      const y = clamp(v * height - 0.5, 0, height - 1.001);
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      return (gray(x0, y0) * (1 - fx) + gray(x0 + 1, y0) * fx) * (1 - fy)
        + (gray(x0, y0 + 1) * (1 - fx) + gray(x0 + 1, y0 + 1) * fx) * fy;
    };
  }

  /** Posición en la sala de lo que se ve en (yaw, pitch). `pull` < 1 lo acerca. */
  function pointOn(depth, yaw, pitch, pull = 1) {
    const [u, v] = panoPoint(yaw, pitch);
    const d = direction(yaw, pitch);
    return new THREE.Vector3(...d).multiplyScalar(radius(depth(u, v), d[1], SHELL) * pull);
  }

  function shell(depth) {
    const cols = touch ? 260 : 400;
    const rows = cols / 2;
    const positions = new Float32Array((cols + 1) * (rows + 1) * 3);
    const uvs = new Float32Array((cols + 1) * (rows + 1) * 2);
    const dist = new Float32Array((cols + 1) * (rows + 1));
    const index = new Uint32Array(cols * rows * 6);   // tipado: sin un arreglo de medio millón para el recolector
    for (let j = 0, n = 0; j <= rows; j++) {
      const v = j / rows;
      for (let i = 0; i <= cols; i++, n++) {
        const u = i / cols;
        const d = direction((u - 0.5) * 360, 90 - v * 180);
        const r = radius(depth(u, v), d[1], SHELL);
        dist[n] = r;
        positions.set([d[0] * r, d[1] * r, d[2] * r], n * 3);
        uvs.set([u, 1 - v], n * 2);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        index.set(splitQuad(dist, j * (cols + 1) + i, cols), (j * cols + i) * 6);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    return geometry;
  }

  function effects(info, depth, uniforms) {
    const list = [];
    const at = (spec, pull = 1) => pointOn(depth, spec.yaw, spec.pitch, pull);
    const onPhoto = (yaw, pitch) => pointOn(depth, yaw, pitch);   // el agua va sobre la foto, sin acercarla
    for (const spec of info.fx ?? []) {
      let effect;
      if (spec.type === 'dust' && !reduced) effect = dust();
      else if (spec.type === 'steam' && !reduced) effect = steam(at(spec, 0.96), spec);
      else if (spec.type === 'shower') effect = shower(spec, uniforms, onPhoto);
      else if (spec.type === 'bath') effect = bath(spec, uniforms, onPhoto);
      else if (spec.type === 'glow') effect = glow(at(spec, 0.93), { ...spec, steady: reduced });
      else if (spec.type === 'birds' && !reduced) effect = birds(at(spec, 0.01).normalize(), spec);
      else if (spec.type === 'fireflies' && !reduced) effect = fireflies(at(spec, 0.6), spec);
      if (effect) list.push({ ...effect, action: spec.action });
    }
    return list;
  }

  function station(id) {
    if (!stations.has(id)) {
      const info = data.stations[id];
      // En el celular se baja la versión `-m` de cada panorámica: un tercio del peso y de la memoria.
      const photo = (name) => texture(touch ? name.replace(/\.jpg$/, '-m.jpg') : name);
      const promise = Promise.all([photo(info.day), texture(info.depth), info.night ? photo(info.night) : null])
        .then(([day, depthMap, night]) => {
          const depth = readDepth(depthMap.image);
          const material = new THREE.ShaderMaterial({
            vertexShader: VERTEX,
            fragmentShader: FRAGMENT,
            side: THREE.DoubleSide,
            transparent: true,
            forceSinglePass: true,   // si no, three dibuja cada píxel dos veces
            uniforms: {
              uDay: { value: day }, uNight: { value: night ?? day }, uDepth: { value: depthMap }, uNoise: { value: noise },
              uNightAmount: { value: nightAmount }, uHasNight: { value: night ? 1 : 0 },
              uOpacity: { value: 1 }, uTime: { value: 0 }, uMist: { value: reduced ? 0 : info.mist ?? 1 },
            },
          });
          const scene = new THREE.Scene();
          const mesh = new THREE.Mesh(shell(depth), material);
          mesh.renderOrder = -1;
          scene.add(mesh);
          const fx = effects(info, depth, material.uniforms);
          fx.forEach((effect) => {
            scene.add(effect.object);
            if (effect.action) effect.set(activeActions.has(effect.action));
          });
          return { id, info, scene, material, depth, fx };
        })
        .catch((error) => {
          stations.delete(id);    // permite reintentar
          throw error;
        });
      stations.set(id, promise);
    }
    return stations.get(id);
  }

  /* ---------- puntos en la escena, menú y acciones ---------- */

  function button(className, text, onClick) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.textContent = text;
    el.addEventListener('click', onClick);
    return el;
  }

  function showStation() {
    const { info, depth } = current;
    $('.tour__place').textContent = info.label;
    spotsLayer.replaceChildren();
    current.spots = [
      ...info.links.map((link) => ({ spec: link, el: button('tour__spot tour__spot--door', link.label, () => { stopGuide(); walk(link); }) })),
      ...(info.notes ?? []).map((note) => ({ spec: note, el: button('tour__spot tour__spot--note', note.label, () => { stopGuide(); look(note); }) })),
    ];
    current.spots.forEach((spot) => {
      spot.position = pointOn(depth, spot.spec.yaw, spot.spec.pitch, 0.9);
      spotsLayer.append(spot.el);
    });
    dialog.querySelectorAll('.tour__stations button').forEach((el) => {
      if (el.dataset.station === current.id) el.setAttribute('aria-current', 'location');
      else el.removeAttribute('aria-current');
    });
    $('.tour__actions').replaceChildren(...(info.actions ?? []).map((action) => {
      const el = button('', activeActions.has(action.id) ? action.off : action.on, () => {
        stopGuide();
        const on = !activeActions.has(action.id);
        if (on) activeActions.add(action.id);
        else activeActions.delete(action.id);
        el.textContent = on ? action.off : action.on;
        el.setAttribute('aria-pressed', String(on));
        current.fx.filter((effect) => effect.action === action.id).forEach((effect) => effect.set(on));
        if (sound.playing) sound.water(activeActions.size > 0);
        if (on && action.look) look(action.look);
      });
      el.setAttribute('aria-pressed', String(activeActions.has(action.id)));
      return el;
    }));
    // Precarga las estaciones vecinas para que caminar no tenga espera, después de la entrada
    // para no trabar su animación. Si se camina antes, walk() las pide igual.
    setTimeout(() => info.links.forEach((link) => station(link.to).catch(() => {})), 2500);
  }

  function look(target) {
    goal.yaw = view.yaw + turn(view.yaw, target.yaw);
    goal.pitch = target.pitch;
    goal.zoom = target.zoom ?? -18;
    const lean = STEP * (target.step ?? 0.6);   // negativo: se echa atrás para ver más
    headGoal.x = Math.sin(target.yaw * RAD) * lean;
    headGoal.z = -Math.cos(target.yaw * RAD) * lean;
    caption.textContent = target.text ?? target.label ?? '';
    aimGyro(goal.yaw);
    lastInput = performance.now();
  }

  /** Recalibra el giroscopio para que mirar a un punto no lo deshaga el sensor. */
  function aimGyro(yaw) {
    if (gyro && gyroYaw !== null) gyroOffset = yaw - gyroYaw;
  }

  const tween = (ms, step) => new Promise((resolve) => tweens.push({ start: performance.now(), ms: reduced ? 1 : ms, step, resolve }));

  function arrive(next, yaw, pitch) {
    current = next;
    view.yaw = goal.yaw = yaw;
    view.pitch = goal.pitch = pitch;
    view.zoom = goal.zoom = 0;
    head.x = head.z = headGoal.x = headGoal.z = 0;
    caption.textContent = '';
    aimGyro(yaw);
    showStation();
  }

  /** Camina hacia la puerta y funde a la estación de destino, que llega desde atrás. */
  async function walk(link) {
    if (moving || link.to === current.id) return;
    moving = true;
    const run = trip;
    if (spotsLayer.contains(document.activeElement)) canvas.focus({ preventScroll: true });
    spotsLayer.replaceChildren();
    caption.textContent = '';
    loading.classList.add('is-on');
    try {
      const next = await station(link.to);
      if (run !== trip) return;
      loading.classList.remove('is-on');
      goal.yaw = view.yaw + turn(view.yaw, link.yaw);
      goal.pitch = -4;
      goal.zoom = 0;
      headGoal.x = headGoal.z = 0;
      const yaw = link.arrive ?? next.info.view.yaw;
      await tween(900, (e) => { approach = e; });
      if (run !== trip) return;
      incoming = { station: next, yaw, mix: 0 };
      await tween(900, (e) => { if (incoming) incoming.mix = e; });
      if (run !== trip) return;
      approach = 0;
      incoming = null;
      next.material.uniforms.uOpacity.value = 1;
      arrive(next, yaw, next.info.view.pitch);
    } catch {
      if (run !== trip) return;
      loading.classList.remove('is-on');
      caption.textContent = 'No se pudo cargar ese espacio. Revisa tu conexión e inténtalo de nuevo.';
      showStation();
    }
    moving = false;
  }

  async function guide() {
    if (!current) return;
    const run = ++guideRun;
    const toggle = $('[data-act="guide"]');
    toggle.setAttribute('aria-pressed', 'true');
    toggle.textContent = '■ Detener recorrido';
    // El guion empieza en la estación inicial: desde otro espacio, primero se vuelve a ella.
    for (const stop of [{ to: data.start }, ...data.guide]) {
      if (run !== guideRun) return;
      if (stop.to) {
        if (stop.to === current.id) continue;
        await walk(current.info.links.find((l) => l.to === stop.to) ?? { to: stop.to, yaw: view.yaw });
        if (run !== guideRun) return;
        if (current.id !== stop.to) break;   // no cargó: mejor callar que narrar otro cuarto
      } else {
        look(stop);
        await sleep(stop.wait ?? 4200);
      }
    }
    if (run === guideRun) stopGuide();
  }

  function stopGuide() {
    guideRun++;
    const toggle = $('[data-act="guide"]');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = '▶ Recorrido guiado';
  }

  /* ---------- entrada: arrastre, rueda, pellizco, teclado y giroscopio ---------- */

  function userMoved() {
    lastInput = performance.now();
    caption.textContent = '';
    stopGuide();
  }

  function stepForward(meters) {
    const nextX = headGoal.x + Math.sin(view.yaw * RAD) * meters;
    const nextZ = headGoal.z - Math.cos(view.yaw * RAD) * meters;
    const [x, z] = limitStep(nextX, nextZ, STEP);
    // Al llegar al límite del paso, seguir avanzando acerca la vista (zoom).
    if (x !== nextX || z !== nextZ) goal.zoom = clamp(goal.zoom - meters * 45, -38, 8);
    headGoal.x = x;
    headGoal.z = z;
  }

  function look360(dx, dy) {
    const perPixel = camera.fov / canvas.clientHeight;
    goal.yaw -= dx * perPixel;
    if (gyroOffset !== null) gyroOffset -= dx * perPixel;
    goal.pitch = clamp(goal.pitch + dy * perPixel, -75, 75);
  }

  const pointers = new Map();
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    pinch = 0;
    userMoved();
  });
  canvas.addEventListener('pointermove', (e) => {
    const previous = pointers.get(e.pointerId);
    if (!previous) {
      if (e.pointerType === 'mouse') lastInput = performance.now();   // no girar mientras alguien apunta
      if (e.pointerType === 'mouse' && !reduced) {   // asomarse: paralaje con el ratón
        sway.x = (e.clientX / canvas.clientWidth - 0.5) * 0.16;
        sway.y = (0.5 - e.clientY / canvas.clientHeight) * 0.08;
      }
      return;
    }
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) look360(e.clientX - previous[0], e.clientY - previous[1]);
    else {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) stepForward((distance - pinch) * 0.004);
      pinch = distance;
    }
    lastInput = performance.now();
  });
  const release = (e) => { pointers.delete(e.pointerId); pinch = 0; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  dialog.addEventListener('wheel', (e) => {
    const panel = e.target.closest('.tour__bottom');
    if (panel && panel.scrollHeight > panel.clientHeight) return;   // panel lateral bajo: se desplaza él, no se hace zoom
    e.preventDefault();
    userMoved();
    stepForward(clamp(-e.deltaY * 0.0012, -0.15, 0.15));
  }, { passive: false });
  dialog.addEventListener('keydown', (e) => {
    const keys = {
      ArrowLeft: () => { goal.yaw -= 14; }, ArrowRight: () => { goal.yaw += 14; },
      ArrowUp: () => stepForward(0.12), ArrowDown: () => stepForward(-0.12),
      PageUp: () => { goal.pitch = clamp(goal.pitch + 10, -75, 75); },
      PageDown: () => { goal.pitch = clamp(goal.pitch - 10, -75, 75); },
    };
    if (!keys[e.key]) return;
    e.preventDefault();
    userMoved();
    keys[e.key]();
  });

  async function toggleGyro(toggle) {
    if (gyro) {
      window.removeEventListener('deviceorientation', gyro);
      gyro = null;
      gyroYaw = gyroOffset = null;
      toggle.setAttribute('aria-pressed', 'false');
      return;
    }
    const request = window.DeviceOrientationEvent.requestPermission;   // iOS pide permiso
    if (request && (await request().catch(() => 'denied')) !== 'granted') return;
    const spin = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
    const screenAxis = new THREE.Vector3(0, 0, 1);
    gyro = (e) => {
      if (e.alpha === null) return;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.beta * RAD, e.alpha * RAD, -e.gamma * RAD, 'YXZ'));
      q.multiply(spin).multiply(new THREE.Quaternion().setFromAxisAngle(screenAxis, -(window.screen.orientation?.angle ?? 0) * RAD));
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      const yaw = Math.atan2(forward.x, -forward.z) / RAD;
      gyroYaw = yaw;
      gyroOffset ??= view.yaw - yaw;
      goal.yaw = view.yaw + turn(view.yaw, yaw + gyroOffset);
      goal.pitch = clamp(Math.asin(forward.y) / RAD, -75, 75);
    };
    window.addEventListener('deviceorientation', gyro);
    toggle.setAttribute('aria-pressed', 'true');
  }

  const actions = {
    close: () => dialog.close(),
    guide: () => {
      if ($('[data-act="guide"]').getAttribute('aria-pressed') === 'true') stopGuide();
      else guide();
    },
    night: (el) => {
      nightGoal = nightGoal ? 0 : 1;
      el.setAttribute('aria-pressed', String(Boolean(nightGoal)));
      el.textContent = nightGoal ? 'Día' : 'Noche';
    },
    sound: (el) => {
      if (sound.playing) sound.stop();
      else sound.start(activeActions.size > 0);
      el.setAttribute('aria-pressed', String(sound.playing));
    },
    gyro: toggleGyro,
    full: () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else stage.requestFullscreen().catch(() => { caption.textContent = 'Este navegador no permite pantalla completa.'; });
    },
  };
  dialog.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el) actions[el.dataset.act](el);
  });
  $('[data-act="gyro"]').hidden = !(touch && window.DeviceOrientationEvent);
  $('[data-act="full"]').hidden = !document.fullscreenEnabled;
  $('.tour__stations').append(...Object.entries(data.stations).map(([id, info]) => {
    const el = button('', info.label, () => {
      stopGuide();
      const link = current?.info.links.find((l) => l.to === id) ?? { to: id, yaw: view.yaw };
      if (current) walk(link);
    });
    el.dataset.station = id;
    return el;
  }));

  /* ---------- bucle ---------- */

  function resize() {
    // Del lienzo y no del escenario: en el celular el panel le quita alto (o ancho) a la foto.
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXEL_BUDGET / (width * height)));
    renderer.setPixelRatio(Math.max(0.6, ratio * quality));
    renderer.setSize(width, height, false);
    camera.aspect = incomingCamera.aspect = width / height;
    baseFov = width < height ? 96 : 80;   // vertical: más alto de campo para no quedar encerrado
  }

  function pose(cam, yaw, pitch, zoom, x, y, z) {
    cam.rotation.set(pitch * RAD, -yaw * RAD, 0);
    cam.position.set(x, y, z);
    cam.fov = clamp(baseFov + zoom, 32, 100);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  function render(target, cam, t, dt) {
    const { uniforms } = target.material;
    uniforms.uTime.value = t;
    uniforms.uNightAmount.value = nightAmount;
    target.fx.forEach((effect) => effect.update(t, dt, nightAmount));
    renderer.render(target.scene, cam);
  }

  const projected = new THREE.Vector3();
  function placeSpots() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    // Los puntos se quedan entre el título y la barra de botones, para no taparse con ellos.
    const top = safeTop;
    const bottom = height - safeBottom;
    for (const spot of current.spots ?? []) {
      projected.copy(spot.position).applyMatrix4(camera.matrixWorldInverse);
      const inFront = projected.z < -0.1;
      projected.copy(spot.position).project(camera);
      const visible = inFront && Math.abs(projected.x) < 0.94 && Math.abs(projected.y) < 1.1;
      spot.el.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) continue;
      const x = ((projected.x + 1) / 2) * width;
      const y = clamp(((1 - projected.y) / 2) * height, top, bottom);
      spot.el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const elapsed = (now - last) / 1000 || 0.016;
    const dt = Math.min(elapsed, 0.05);
    last = now;
    const t = now / 1000;
    for (let i = tweens.length - 1; i >= 0; i--) {
      const item = tweens[i];
      const p = clamp((performance.now() - item.start) / item.ms, 0, 1);
      item.step(p * p * (3 - 2 * p));
      if (p === 1) {
        tweens.splice(i, 1);
        item.resolve();
      }
    }
    if (!current) return;
    // Muchos cuadros lentos seguidos: se sacrifica definición antes que movimiento.
    slowFrames = elapsed > 0.025 && elapsed < 1 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 40 && quality > 0.65) {
      quality -= 0.15;
      slowFrames = 0;
      resize();
    }
    const ease = 1 - Math.pow(reduced ? 1e-9 : 0.0015, dt);
    const idle = now - lastInput > 7000 && !spotsLayer.matches(':hover, :focus-within');
    if (!reduced && !gyro && !moving && idle) goal.yaw += dt * 2.2;   // vida en reposo
    view.yaw += (goal.yaw - view.yaw) * ease;
    view.pitch += (goal.pitch - view.pitch) * ease;
    view.zoom += (goal.zoom - view.zoom) * ease;
    head.x += (headGoal.x - head.x) * ease * 0.8;
    head.z += (headGoal.z - head.z) * ease * 0.8;
    nightAmount += (nightGoal - nightAmount) * Math.min(1, dt * 2.5);

    const breath = reduced ? 0 : Math.sin(t * 1.3) * 0.008;
    const right = [Math.cos(view.yaw * RAD), Math.sin(view.yaw * RAD)];
    const stride = approach * 0.55;
    pose(camera, view.yaw, view.pitch, view.zoom - approach * 16,
      head.x + right[0] * sway.x + Math.sin(view.yaw * RAD) * stride,
      sway.y + breath,
      head.z + right[1] * sway.x - Math.cos(view.yaw * RAD) * stride);

    renderer.clear();
    render(current, camera, t, dt);
    if (incoming) {
      const back = (1 - incoming.mix) * 0.55;
      pose(incomingCamera, incoming.yaw, incoming.station.info.view.pitch, (1 - incoming.mix) * 10,
        -Math.sin(incoming.yaw * RAD) * back, breath, Math.cos(incoming.yaw * RAD) * back);
      incoming.station.material.uniforms.uOpacity.value = incoming.mix;
      renderer.clearDepth();
      render(incoming.station, incomingCamera, t, dt);
    }
    if (!moving) placeSpots();
  }

  new ResizeObserver(() => { if (dialog.open) resize(); }).observe(canvas);
  const footer = $('.tour__bottom');
  /** En el celular el CSS encoge la foto con --bar-h; en PC la barra va encima y los puntos la esquivan. */
  function measureBars() {
    dialog.style.setProperty('--bar-h', `${footer.offsetHeight}px`);
    const shot = canvas.getBoundingClientRect();
    const bar = footer.getBoundingClientRect();
    const covered = bar.left < shot.right - 1 ? Math.max(0, shot.bottom - bar.top) : 0;
    safeTop = $('.tour__top').offsetHeight + 6;
    safeBottom = Math.max(covered + 6, 28);   // 28: medio punto, para que no salga cortado en el borde
  }
  // En el siguiente cuadro: cambiar el tamaño del lienzo dentro del propio aviso reabre el ciclo del observador.
  const bars = new ResizeObserver(() => requestAnimationFrame(measureBars));
  bars.observe($('.tour__top'));
  bars.observe(footer);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && dialog.open) raf = requestAnimationFrame(frame);
  });
  dialog.addEventListener('close', () => {
    cancelAnimationFrame(raf);
    stopGuide();
    trip++;
    tweens.splice(0).forEach((item) => item.resolve());
    if (incoming) incoming.station.material.uniforms.uOpacity.value = 1;
    incoming = null;
    approach = 0;
    moving = false;
    loading.classList.remove('is-on');
    sound.stop();
    $('[data-act="sound"]').setAttribute('aria-pressed', 'false');
    if (gyro) toggleGyro($('[data-act="gyro"]'));
    if (document.fullscreenElement) document.exitFullscreen();
    onToggle(false);
  });

  return {
    async open(id) {
      if (dialog.open) return;
      dialog.showModal();
      onToggle(true);
      measureBars();
      resize();
      lastInput = performance.now();
      raf = requestAnimationFrame(frame);
      canvas.focus({ preventScroll: true });
      const target = data.stations[id] ? id : data.start;
      if (current?.id === target) {
        caption.textContent = '';
        showStation();
        return;
      }
      loading.classList.add('is-on');
      try {
        const next = await station(target);
        arrive(next, next.info.view.yaw, next.info.view.pitch);
        if (!reduced) {   // entrada: la vista se abre hacia la habitación
          view.zoom = 22;
          view.yaw -= 40;
        }
      } catch {
        caption.textContent = 'No se pudo cargar el recorrido. Revisa tu conexión e inténtalo de nuevo.';
      }
      loading.classList.remove('is-on');
    },
  };
}
