# NIEBLA · Reserva & Lodge 🌫️

Landing cinematográfica de un hotel de **eco-lujo en el bosque de niebla** colombiano. La
pieza central es un **recorrido de video controlado por scroll**: al bajar, la cámara viaja
por la propiedad (vuelo aéreo → mar de nubes → terraza → suite → spa) y termina en el pie de
página. Contenido de vidrio (glassmorphism) que emerge con un **zoom** atado al scroll.

Sitio **100% estático** — sin framework, sin dependencias de runtime. Animación con **GSAP +
ScrollTrigger + Lenis** (auto-hospedados en `assets/vendor/`, no CDN externo).

<details>
<summary>🇺🇸 English</summary>

Cinematic landing for an **eco-luxury cloud-forest hotel**. Its centerpiece is a
**scroll-driven video journey**: as you scroll, the camera travels through the property
(aerial flight → sea of clouds → terrace → suite → spa) and ends at the footer. Glassmorphism
content that emerges with a scroll-linked **zoom**.

Fully **static** site — no framework, no runtime dependencies. Motion via **GSAP +
ScrollTrigger + Lenis** (self-hosted in `assets/vendor/`, no external CDN).
</details>

## Local

```bash
npm start   # sirve en http://localhost:4331 (server Node de cero dependencias)
npm test    # pruebas de la validación del formulario (node:test)
```

## Estructura

```
index.html            # marcado + SEO + JSON-LD
css/style.css         # tokens de diseño + secciones
js/                   # ES modules: journey (canvas scrub), scenes, video, interactions…
assets/
  frames/journey/     # secuencia de frames del recorrido (desktop / móvil)
  video/              # clips .mp4 (hero, suites, cinema)
  vendor/             # GSAP + ScrollTrigger + Lenis auto-hospedados
tools/generate-placeholders.mjs   # generador de placeholders SVG (fuente única del arte)
tests/                # pruebas unitarias (node:test, cero deps)
server.js             # server estático local (Range requests para el video)
```

## Stack

HTML/CSS/ES modules · GSAP 3.12 + ScrollTrigger + Lenis · Node (preview + tests) · Vercel (estático).

---

Contenido y video generados para demostración. © 2026 NIEBLA Reserva & Lodge.
