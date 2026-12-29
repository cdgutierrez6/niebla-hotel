/**
 * index.js — abre el recorrido 360 solo cuando el visitante lo pide: Three.js y
 * las panorámicas no pesan en la carga de la página.
 *
 * Cualquier elemento con data-tour="<estación>" abre el recorrido ahí; también
 * se puede enlazar directo con la dirección #recorrido.
 */
export function initTour(lenis) {
  let viewer = null;
  const paused = [];

  /** Con el recorrido abierto, la página de atrás se queda quieta. */
  function onToggle(open) {
    if (open) {
      lenis?.stop();
      document.querySelectorAll('video').forEach((video) => {
        if (!video.paused) {
          video.pause();
          paused.push(video);
        }
      });
    } else {
      lenis?.start();
      paused.splice(0).forEach((video) => video.play().catch(() => {}));
      if (location.hash === '#recorrido') history.replaceState(null, '', location.pathname + location.search);
    }
    document.documentElement.classList.toggle('tour-open', open);
  }

  async function open(station, trigger) {
    if (trigger) trigger.dataset.label ??= trigger.textContent;
    trigger?.setAttribute('aria-busy', 'true');
    try {
      viewer ??= import('./viewer.js').then((module) => module.createViewer({ onToggle }));
      await (await viewer).open(station);
      // Solo tras un fallo anterior: así no se toca el contenido del botón sin necesidad.
      if (trigger && trigger.textContent !== trigger.dataset.label) trigger.textContent = trigger.dataset.label;
    } catch (error) {
      viewer = null;    // permite reintentar (p. ej. sin conexión o sin WebGL)
      console.error('[recorrido]', error);
      const noWebGL = /webgl/i.test(error?.message);
      if (trigger) trigger.textContent = noWebGL ? 'Tu navegador no pudo abrir el 3D' : 'No cargó. Recarga la página';
    } finally {
      trigger?.removeAttribute('aria-busy');
    }
  }

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-tour]');
    if (!trigger) return;
    event.preventDefault();
    open(trigger.dataset.tour, trigger);
  });
  if (location.hash === '#recorrido') open();
}
