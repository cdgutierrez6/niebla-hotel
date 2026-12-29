/**
 * main.js — punto de entrada. Orquesta la inicialización en orden seguro y
 * mantiene la lógica de cada dominio en su propio módulo (scroll, video,
 * escenas, interacciones, validación). Aquí solo se coordina.
 */
import { initSmoothScroll } from './smooth-scroll.js';
import { initInteractions } from './interactions.js';
import { initVideos } from './video.js';
import { initScenes } from './scenes.js';
import { initJourney } from './journey.js';
import { initPreloader } from './preloader.js';
import { validateBooking } from './validation.js';
import { initTour } from './tour/index.js';

function onReady(fn) {
  if (document.readyState !== 'loading') fn();
  else document.addEventListener('DOMContentLoaded', fn);
}

onReady(() => {
  const lenis = initSmoothScroll();
  initInteractions();
  initVideos();
  initScenes();
  initJourney();
  initMobileMenu();
  initAnchorScroll(lenis);
  initDeadAnchors();
  initDateConstraints();
  initBookingForm();
  initTour(lenis);

  // La cortina sale y, con las medidas ya estables, recalculamos triggers.
  initPreloader().then(() => {
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  });
});

/** Menú móvil (hamburguesa): abre/cierra el panel a pantalla completa. */
function initMobileMenu() {
  const toggle = document.getElementById('nav-toggle');
  const menu = document.getElementById('mobile-menu');
  if (!toggle || !menu) return;

  const setOpen = (open) => {
    document.body.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    menu.setAttribute('aria-hidden', String(!open));
  };

  toggle.addEventListener('click', () => setOpen(!document.body.classList.contains('menu-open')));
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
}

/** Anclas con desplazamiento suave vía Lenis (si está activo). */
function initAnchorScroll(lenis) {
  if (!lenis) return; // sin Lenis, el navegador hace el salto nativo (con scroll-margin)
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    const id = a.getAttribute('href');
    if (!id || id.length < 2) return; // los '#' pelados los maneja initDeadAnchors
    a.addEventListener('click', (e) => {
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -80, duration: 1.4 }); // -80 ≈ alto del nav fijo
    });
  });
}

/** Enlaces placeholder href="#": evita el salto al top hasta tener URL real. */
function initDeadAnchors() {
  document.querySelectorAll('a[href="#"]').forEach((a) => {
    a.addEventListener('click', (e) => e.preventDefault());
  });
}

/** Impide elegir fechas pasadas (refuerzo de UX; NO sustituye validación server). */
function initDateConstraints() {
  const checkin = document.getElementById('in');
  const checkout = document.getElementById('out');
  if (!checkin || !checkout) return;
  const today = new Date().toISOString().split('T')[0];
  checkin.min = today;
  checkout.min = today;
  checkin.addEventListener('change', () => { if (checkin.value) checkout.min = checkin.value; });
}

/**
 * Formulario de reserva: delega la validación al módulo puro validateBooking,
 * marca el campo inválido (aria-invalid + foco) y muestra el mensaje. Es una
 * demo sin backend — no envía datos. El POST real va en el punto marcado.
 */
function initBookingForm() {
  const form = document.getElementById('booking-form');
  const note = document.getElementById('booking-note');
  if (!form || !note) return;

  const fields = ['checkin', 'checkout', 'email'];

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    fields.forEach((n) => form[n] && form[n].removeAttribute('aria-invalid'));

    const result = validateBooking({
      checkin: form.checkin.value,
      checkout: form.checkout.value,
      email: form.email.value,
    });

    if (!result.ok) {
      const field = form[result.field];
      if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
      return setNote(note, result.message, false);
    }

    // --- Punto de integración: aquí iría el POST al backend de reservas.
    //     Ese endpoint necesita validación server-side, rate limiting y manejo
    //     de PII (Ley 1581 / Habeas Data CO). La validación de arriba es UX. ---
    setNote(note, result.message, true);
    form.reset();
  });
}

function setNote(note, message, ok) {
  note.textContent = message;
  note.style.color = ok ? 'var(--gold)' : '#e6a08a';
}
