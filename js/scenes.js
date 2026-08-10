/**
 * scenes.js — todas las escenas dirigidas por scroll (ScrollTrigger).
 * Reveals, texto partido, parallax multicapa del hero, la imagen que se
 * EXPANDE con el scroll, parallax de secciones y galería, y el scale del cine.
 *
 * Degradación: si GSAP/ScrollTrigger no cargan o hay reduced-motion, se hace
 * visible todo el contenido y se sale. La página nunca queda en blanco.
 */
import { prefersReducedMotion } from './utils.js';
import { CONFIG } from './config.js';

export function initScenes() {
  initNavState(); // scroll listener liviano; no depende de GSAP

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (!gsap || !ScrollTrigger || prefersReducedMotion()) {
    revealEverything();
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  reveals(gsap);
  heroParallax(gsap);
  expandOnScroll(gsap);
  sectionParallax(gsap);
  gastroParallax(gsap);
  galleryParallax(gsap);
  cinemaScale(gsap);
  scrollProgress(gsap);
}

/** Fallback: quita los estados ocultos iniciales. */
function revealEverything() {
  document.querySelectorAll('[data-reveal], [data-split], [data-split-lines]').forEach((el) => {
    el.style.opacity = '1';
    el.style.transform = 'none';
    el.style.filter = 'none';
  });
}

/** Barra de navegación: fondo sólido tras bajar un poco. */
function initNavState() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 60);
  onScroll();
  addEventListener('scroll', onScroll, { passive: true });
}

/**
 * Reveal de ACERCAMIENTO ATADO AL SCROLL (cine): el elemento nace MUY lejos
 * (escala 0.4 + desenfocado) y se acerca de forma continua conforme scrolleas
 * —la escala/enfoque/opacidad van pegados al scroll— hasta enfocar al llegar a
 * ~40% de la pantalla. Emerge desde la profundidad del video. Aplica a texto,
 * cabeceras, imágenes, formulario y footer.
 */
function reveals(gsap) {
  gsap.utils.toArray('[data-reveal], [data-split], [data-split-lines]').forEach((el) => {
    // Emerge desde el FONDO (eje Z, en el centro — NO desde abajo/arriba): al
    // entrar está muy atrás (perspectiva 900 + z:-2100 → escala ~0.3, tenue),
    // AVANZA hacia la cámara al scrollear y se mantiene al frente por el centro;
    // al salir (cuando aparece la siguiente) se ALEJA de nuevo al fondo y se
    // desvanece poco a poco. Easing sine = transición sutil y profesional.
    // ZOOM simple: entra CHIQUITO y se AGRANDA a tamaño real conforme scrolleas
    // — como algo que viene por el mismo camino hacia ti. SIN transparencia:
    // siempre opaco y visible, solo cambia el TAMAÑO. Atado al scroll (scrub).
    gsap.fromTo(el,
      { scale: 0.15, opacity: 1, transformOrigin: 'center center' },
      {
        scale: 1, opacity: 1, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'top 42%', scrub: 0.6 },
      });
  });
}

/** Capas del hero a distinta velocidad + salida del contenido. */
function heroParallax(gsap) {
  const st = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
  gsap.utils.toArray('.hero .layer[data-depth]').forEach((layer) => {
    const depth = parseFloat(layer.dataset.depth) || 0;
    gsap.to(layer, { yPercent: depth * CONFIG.heroScrollYPercent, ease: 'none', scrollTrigger: st });
  });
  gsap.to('.hero__content', { yPercent: 24, opacity: 0, ease: 'none', scrollTrigger: st });
}

/**
 * La imagen del manifiesto nace recortada/pequeña y se abre a pantalla
 * completa conforme avanza el scroll. clip-path + scale, scrubeado sobre el
 * contenedor alto (.expand). El sticky interno hace de "pin" natural.
 */
function expandOnScroll(gsap) {
  document.querySelectorAll('[data-anim="expand"]').forEach((container) => {
    const img = container.querySelector('.expand__media img');
    if (!img) return;
    gsap.fromTo(img,
      { clipPath: 'inset(20% 30% 20% 30% round 28px)', scale: 1.25 },
      {
        clipPath: 'inset(0% 0% 0% 0% round 0px)', scale: 1, ease: 'none',
        scrollTrigger: { trigger: container, start: 'top top', end: 'bottom bottom', scrub: true },
      });
  });
}

/** Parallax del fondo/niebla de la sección Experiencias. */
function sectionParallax(gsap) {
  const section = document.querySelector('.experiences');
  if (!section) return;
  const st = { trigger: section, start: 'top bottom', end: 'bottom top', scrub: true };
  const bg = section.querySelector('.experiences__bg');
  const fog = section.querySelector('.experiences__fog');
  if (bg) gsap.fromTo(bg, { yPercent: -12 }, { yPercent: 12, ease: 'none', scrollTrigger: st });
  if (fog) gsap.fromTo(fog, { yPercent: -22 }, { yPercent: 22, ease: 'none', scrollTrigger: st });
}

/** La foto de gastronomía se desliza y desescala levemente. */
function gastroParallax(gsap) {
  const img = document.querySelector('.gastro__media img');
  if (!img) return;
  gsap.fromTo(img,
    { yPercent: -8, scale: 1.18 },
    {
      yPercent: 8, scale: 1, ease: 'none',
      scrollTrigger: { trigger: '.gastro', start: 'top bottom', end: 'bottom top', scrub: true },
    });
}

/** Cada imagen de la galería se mueve a su propia velocidad. */
function galleryParallax(gsap) {
  gsap.utils.toArray('.gallery__item[data-parallax]').forEach((fig) => {
    const img = fig.querySelector('img');
    if (!img) return;
    const depth = parseFloat(fig.dataset.depth) || 0.1;
    const range = 8 + depth * 30; // % de recorrido, acotado por el 130% de alto
    gsap.fromTo(img,
      { yPercent: -range / 2 },
      {
        yPercent: range / 2, ease: 'none',
        scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true },
      });
  });
}

/** Barra de progreso de lectura: scaleX 0→1 a lo largo de todo el scroll. */
function scrollProgress(gsap) {
  const bar = document.getElementById('scroll-progress');
  if (!bar) return;
  gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
}

/** El plano del cine se acerca lentamente mientras la sección está pineada. */
function cinemaScale(gsap) {
  const media = document.querySelector('.cinema__media');
  if (!media) return;
  gsap.fromTo(media,
    { scale: 1.15 },
    {
      scale: 1, ease: 'none',
      scrollTrigger: { trigger: '.cinema', start: 'top top', end: 'bottom bottom', scrub: true },
    });
}
