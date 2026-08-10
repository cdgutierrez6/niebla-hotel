/**
 * journey.js — RECORRIDO CINEMÁTICO CONTROLADO POR SCROLL (la pieza central).
 * ---------------------------------------------------------------------------
 * En vez de un video en loop (que "no sale bien"), el scroll CONTROLA el avance:
 * al bajar, la cámara viaja por la propiedad (vuelo sobre el bosque → mar de
 * nubes → terraza → suite → spa). Técnica pro: secuencia de frames dibujada en
 * <canvas> — buttery y robusta en móvil (sin el jank del seek de <video> en iOS).
 *
 * Carga PROGRESIVA: dibuja el frame cargado más cercano al objetivo, así es
 * interactivo desde el primer frame y no bloquea esperando los ~120.
 *
 * Degradación: sin GSAP o con reduced-motion, muestra un frame estático y apila
 * los textos (sin pin ni scrub). Sin canvas, la sección simplemente no aparece.
 * ---------------------------------------------------------------------------
 */
import { prefersReducedMotion } from './utils.js';

// Dos sets: el móvil es más liviano (menos frames, menor resolución).
const DESKTOP = { dir: 'assets/frames/journey', count: 121 };
const MOBILE = { dir: 'assets/frames/journey-m', count: 91 };

// El video es fondo fijo de TODA la página; el único texto-parada es el hero
// (NIEBLA), visible al inicio. El resto de "paradas" las dan los títulos de las
// secciones que flotan sobre el video conforme éste viaja por la casa.
const BEAT_RANGES = [
  [0.0, 0.06],
];

export function initJourney() {
  const section = document.querySelector('.journey'); // id="hero" (ancla); clase = motor
  const canvas = document.getElementById('journey-canvas');
  const stage = section && section.querySelector('.journey__stage');
  if (!section || !canvas || !stage) return;

  const ctx = canvas.getContext('2d', { alpha: false });
  const set = window.matchMedia('(max-width: 767px)').matches ? MOBILE : DESKTOP;
  const N = set.count;
  const frameURL = (i) => `${set.dir}/f_${String(i + 1).padStart(3, '0')}.jpg`;

  const images = new Array(N);
  const loaded = new Array(N).fill(false);
  let firstReady = false;
  let currentDrawn = -1;
  let targetIndex = 0;

  // --- Dibujo ---
  function fillBg() {
    ctx.fillStyle = '#0b130e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function drawCover(img) {
    const cw = canvas.width, ch = canvas.height;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih) return;
    const scale = Math.max(cw / iw, ch / ih); // "cover"
    const w = iw * scale, h = ih * scale;
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
  }

  // Frame cargado más cercano al objetivo (para no esperar a que carguen todos).
  function nearestLoaded(target) {
    if (loaded[target]) return target;
    for (let d = 1; d < N; d++) {
      if (target - d >= 0 && loaded[target - d]) return target - d;
      if (target + d < N && loaded[target + d]) return target + d;
    }
    return -1;
  }

  function draw(target, force) {
    const idx = nearestLoaded(target);
    if (idx < 0) return;
    if (idx === currentDrawn && !force) return;
    drawCover(images[idx]);
    currentDrawn = idx;
  }

  // --- Tamaño del canvas (viewport * dpr, dpr acotado a 2 por rendimiento).
  //     El canvas es fixed a pantalla completa, así que medimos el viewport. ---
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
    fillBg();
    draw(currentDrawn < 0 ? 0 : currentDrawn, true);
  }

  // --- Carga progresiva ---
  function preload() {
    const loaderEl = document.getElementById('journey-loader');
    const bar = section.querySelector('.journey__loader-bar i');
    const pct = section.querySelector('.journey__loader-pct');
    let done = 0;
    const tick = () => {
      done++;
      if (bar) bar.style.transform = `scaleX(${done / N})`;
      if (pct) pct.textContent = `${Math.round((done / N) * 100)}%`;
      if (done >= N && loaderEl) loaderEl.classList.add('is-done');
    };
    for (let i = 0; i < N; i++) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        loaded[i] = true;
        if (!firstReady) { firstReady = true; section.classList.add('is-ready'); draw(0, true); }
        draw(targetIndex, false); // por si llegó un frame más cercano al objetivo
        tick();
      };
      img.onerror = tick; // un frame faltante no rompe: se usa el vecino
      img.src = frameURL(i);
      images[i] = img;
    }
  }

  // --- Textos-parada ---
  const beats = [...section.querySelectorAll('.beat')];
  function beatOpacity(p, [a, b]) {
    const fade = 0.05;
    if (p <= a - fade || p >= b + fade) return 0;
    if (p < a) return (p - (a - fade)) / fade;
    if (p > b) return 1 - (p - b) / fade;
    return 1;
  }
  function updateBeats(p) {
    beats.forEach((el, i) => {
      const o = BEAT_RANGES[i] ? beatOpacity(p, BEAT_RANGES[i]) : 0;
      el.style.opacity = o;
      el.style.transform = `translateY(${(1 - o) * 22}px)`;
      el.style.pointerEvents = o > 0.6 ? 'auto' : 'none';
    });
  }

  // --- Scrub por scroll ---
  function setupScrub() {
    const gsap = window.gsap, ST = window.ScrollTrigger;
    if (!gsap || !ST || prefersReducedMotion()) {
      // Fallback: frame estático + textos apilados (CSS .is-static).
      section.classList.add('is-static');
      draw(0, true);
      updateBeats(0);
      return;
    }
    gsap.registerPlugin(ST);
    // Scrub sobre TODO el scroll de la página (0 → máximo): el video avanza
    // desde el tope hasta el pie. start:0/end:'max' es más robusto que un
    // trigger de elemento (no depende de medir el alto del body).
    ST.create({
      start: 0,
      end: 'max',
      scrub: 0.5, // suaviza el enlace scroll↔frame
      onUpdate: (self) => {
        targetIndex = Math.min(N - 1, Math.round(self.progress * (N - 1)));
        draw(targetIndex, false);
        updateBeats(self.progress);
      },
    });
    updateBeats(0);
  }

  window.addEventListener('resize', resize, { passive: true });
  resize();
  preload();
  setupScrub();
}
