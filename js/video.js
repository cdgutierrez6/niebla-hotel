/**
 * video.js — CONTRATO DE VIDEO (el puente para los clips de Veo).
 * ---------------------------------------------------------------------------
 * Hoy la landing muestra posters SVG. En cuanto dejes los .mp4 en
 * assets/video/, este módulo los detecta y los activa SIN tocar el HTML/CSS:
 *
 *   - data-video="hero"   → <video> en loop, autoplay muted (fondo del hero).
 *   - data-video="suite-N"→ <video> en loop que reemplaza el poster de la card.
 *   - data-video="scrub"  → <video> SCRUBEADO POR SCROLL: el progreso de scroll
 *                           controla currentTime. No reproduce solo; lo mueve
 *                           el scroll (efecto cine que pediste).
 *
 * Robustez: cada slot declara data-src y data-poster. Si el .mp4 no existe
 * (404) o el navegador no puede decodificarlo, el <video> se descarta y queda
 * el poster/gradiente. Nunca se rompe la UI por un asset ausente.
 * ---------------------------------------------------------------------------
 */
import { prefersReducedMotion } from './utils.js';

export function initVideos() {
  document.querySelectorAll('[data-video]').forEach((slot) => {
    const type = slot.dataset.video;
    const src = slot.dataset.src;
    if (!src) return; // slot sin fuente declarada => se queda con el poster
    if (type === 'scrub') setupScrubVideo(slot, src);
    else if (type.startsWith('suite')) setupHoverVideo(slot, src);
    else setupLoopVideo(slot, src);
  });
}

/**
 * Video que reproduce SOLO al pasar el mouse por la tarjeta (sin loop infinito
 * de fondo, que "no sale bien"). En reposo se ve el póster. En táctil no se crea
 * video: queda el póster (evita gasto de datos/batería y no hay hover real).
 */
function setupHoverVideo(slot, src) {
  if (prefersReducedMotion()) return;                 // póster estático
  if (window.matchMedia('(hover: none)').matches) return; // táctil: solo póster

  const video = createVideo(src, slot.dataset.poster, { loop: true });
  const card = slot.closest('.suite-card') || slot;

  video.addEventListener('error', () => video.remove(), { once: true });

  card.addEventListener('pointerenter', () => {
    slot.classList.add('has-video');
    const p = video.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  });
  card.addEventListener('pointerleave', () => {
    slot.classList.remove('has-video');
    video.pause();
    try { video.currentTime = 0; } catch (_) { /* algunos navegadores restringen el seek */ }
  });

  slot.prepend(video);
}

/** Crea un <video> base con los atributos correctos para autoplay silencioso. */
function createVideo(src, poster, { loop }) {
  const video = document.createElement('video');
  video.muted = true;            // requisito para autoplay en navegadores
  video.defaultMuted = true;
  video.playsInline = true;
  video.loop = loop;
  video.preload = 'auto';
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  // Loops: autoplay nativo (el navegador lo reanuda al hacerse visible la
  // pestaña). El IntersectionObserver lo pausa fuera de pantalla. El scrub NO
  // autoplay: su reproducción la controla el scroll.
  if (loop) { video.autoplay = true; video.setAttribute('autoplay', ''); }
  if (poster) video.poster = poster;

  const source = document.createElement('source');
  source.src = src;
  source.type = 'video/mp4';
  video.appendChild(source);
  return video;
}

/** Video de fondo en loop (hero y cards de suite). */
function setupLoopVideo(slot, src) {
  // reduced-motion ⇒ cero video en movimiento automático: se queda el poster.
  if (prefersReducedMotion()) return;

  const video = createVideo(src, slot.dataset.poster, { loop: true });

  const tryPlay = () => {
    const p = video.play();
    if (p && typeof p.catch === 'function') p.catch(() => {}); // autoplay puede rechazar
  };

  video.addEventListener('canplay', () => {
    video.classList.add('is-ready');
    slot.classList.add('has-video');

    // Reproducir SOLO cuando el slot está a la vista. Evita que 5 videos
    // decodifiquen fuera de pantalla (CPU/batería/datos, sobre todo en móvil).
    if (!('IntersectionObserver' in window)) { tryPlay(); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? tryPlay() : video.pause()));
    }, { threshold: 0.15 });
    io.observe(slot);
  }, { once: true });

  video.addEventListener('error', () => video.remove(), { once: true });
  slot.prepend(video);
}

/**
 * Video controlado por scroll. GSAP tween de currentTime → duración total,
 * scrubeado sobre la sección contenedora. Si no hay GSAP, cae a loop normal.
 */
function setupScrubVideo(slot, src) {
  // reduced-motion ⇒ nada de movimiento automático: se queda el poster estático.
  // (Antes, esta rama caía a loop+play, DÁNDOLE MÁS movimiento a quien pidió menos.)
  if (prefersReducedMotion()) return;

  const video = createVideo(src, slot.dataset.poster, { loop: false });
  const section = slot.closest('[data-anim="scrub-video"]') || slot.closest('section');
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  video.addEventListener('loadedmetadata', () => {
    video.classList.add('is-ready');
    slot.classList.add('has-video');

    if (!gsap || !ScrollTrigger || !section) {
      // Sin motor de scroll (pero SÍ con motion permitido): loop suave en vez de
      // un frame congelado.
      video.loop = true;
      const p = video.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return;
    }

    video.pause();
    const duration = video.duration || 1;
    gsap.to(video, {
      currentTime: duration,
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
      },
    });
  }, { once: true });

  video.addEventListener('error', () => video.remove(), { once: true });
  slot.prepend(video);
}
