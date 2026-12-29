# NIEBLA — Cinematic Eco-Luxury Hotel Landing

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)](https://developer.mozilla.org/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)](https://developer.mozilla.org/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript_ESM-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![GSAP](https://img.shields.io/badge/GSAP_3.12-88CE02?style=flat-square&logo=greensock&logoColor=white)](https://gsap.com)
[![Lenis](https://img.shields.io/badge/Lenis-000000?style=flat-square&logo=data:image/svg+xml;base64,&logoColor=white)](https://lenis.darkroom.engineering)
[![Node.js](https://img.shields.io/badge/Node.js-5FA04E?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://niebla-hotel.vercel.app)
[![License](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)](LICENSE)

---

<details open>
<summary><h2>🇺🇸 English</h2></summary>

Cinematic landing for an eco-luxury hotel set in a Colombian cloud forest. The centerpiece is a **scroll-driven video journey**: a fixed full-page `<canvas>` **scrubs a frame sequence** so, as you scroll, the camera travels through the property (aerial flight → sea of clouds → terrace → suite → spa) and ends at the footer. Content floats over the landscape as **glassmorphism** panels and emerges with a scroll-linked **zoom**. Fully **static** — no framework, no build, no runtime dependencies; **GSAP + ScrollTrigger + Lenis** are self-hosted (no external CDN). Live at **[niebla-hotel.vercel.app](https://niebla-hotel.vercel.app)**.

---

### System Architecture

```mermaid
graph TB
    V(["🧭 Visitor / Browser"]) -->|scroll| LENIS

    subgraph PAGE["index.html · static ES modules"]
        LENIS["Lenis\nsmooth scroll · inertia"]
        ST["GSAP ScrollTrigger\nscrub · pin · triggers"]
        JOURNEY["journey.js\nfixed canvas · frame-sequence scrub"]
        SCENES["scenes.js\nzoom reveals · parallax"]
        VIDEO["video.js\nhover / scrub video slots"]
        INTER["interactions.js\ncursor · magnetic · tilt"]
    end

    LENIS --> ST
    ST --> JOURNEY
    ST --> SCENES
    ST --> VIDEO
    LENIS --> INTER

    JOURNEY --> ASSETS
    VIDEO --> ASSETS
    SCENES --> ASSETS

    subgraph ASSETS["assets/ — same-origin"]
        FR[("frames/journey\ndesktop 121 · mobile 91")]
        MP4[("video/*.mp4\nhero · 3 suites · cinema")]
        VEND[("vendor/\nGSAP · ScrollTrigger · Lenis")]
    end

    FONTS(["Google Fonts\nFraunces · Inter"]) -.-> PAGE

    subgraph HOST["Hosting"]
        GH["GitHub\ncdgutierrez6/niebla-hotel"]
        CI["GitHub Actions\nnode --check · npm test"]
        VC["Vercel\nstatic CDN"]
    end

    GH -->|push| CI --> VC
    VC -->|serves| PAGE
```

---

### Features

- **Scroll-driven video journey** — GSAP ScrollTrigger scrubs a `<canvas>` frame sequence over the whole page (buttery on mobile, no `<video>`-seek jank).
- **Full-page fixed video background** — content floats over the landscape; suites and booking are **glassmorphism** panels.
- **Zoom reveals** tied to the scroll — content grows from small to full size, always opaque and readable.
- **Self-hosted libraries** — GSAP + ScrollTrigger + Lenis in `assets/vendor/` (no CDN, CSP-friendly).
- **Responsive frame sets** — 121 desktop / 91 mobile frames, progressive loading (interactive from the first frame).
- **Single source of truth** for placeholder art in `tools/generate-placeholders.mjs`.
- **SEO / AEO** — `Resort` JSON-LD, Open Graph, `prefers-reduced-motion`, responsive, WCAG-minded.

---

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Markup / Styles | Semantic HTML5 · CSS design tokens · glassmorphism · JSON-LD |
| Scripting | Vanilla ES modules — no framework, no build |
| Smooth scroll | Lenis (inertia, integrated with GSAP ticker) |
| Animation | GSAP 3.12 + ScrollTrigger (scrub · pin · reveals) |
| Video journey | `<canvas>` frame-sequence scrub (desktop 121 / mobile 91) |
| Fonts | Google Fonts — Fraunces (serif) · Inter (sans) |
| Preview server | Node — zero-dependency static server with Range requests |
| Tests | `node:test` — booking form validation |
| CI/CD | GitHub Actions (`node --check` · `npm test`) · Vercel (static) |

---

### Quick Start

```bash
git clone https://github.com/cdgutierrez6/niebla-hotel.git
cd niebla-hotel

npm start   # zero-dependency preview server
npm test    # form-validation unit tests (node:test)
```

| Surface | URL |
|---------|-----|
| Local | http://localhost:4331 |
| Live | https://niebla-hotel.vercel.app |

---

### Project Structure

```
niebla-hotel/
├── index.html                       # markup · SEO · JSON-LD · CSP
├── css/style.css                    # design tokens + all sections
├── js/
│   ├── main.js                      # entry — orchestrates init
│   ├── journey.js                   # fixed canvas · frame-sequence scrub
│   ├── scenes.js                    # zoom reveals · parallax · nav state
│   ├── video.js                     # video slots (hero loop · hover · scrub)
│   ├── interactions.js              # cursor · magnetic · tilt · mouse parallax
│   ├── smooth-scroll.js             # Lenis + ScrollTrigger integration
│   ├── preloader.js · validation.js · utils.js · config.js
├── assets/
│   ├── frames/journey/{,-m}/        # journey frame sequence (desktop / mobile)
│   ├── video/                       # .mp4 clips (hero · suites · cinema)
│   ├── vendor/                      # GSAP · ScrollTrigger · Lenis (self-hosted)
│   └── img/                         # SVG placeholders + posters
├── tools/generate-placeholders.mjs  # SVG placeholder generator (single source of art)
├── tools/vistas_puertas.py          # what each door of the 360° tour shows (python: numpy + Pillow)
├── tests/                           # node:test unit tests (zero deps)
├── server.js                        # local static server (Range requests for video)
├── vercel.json                      # static deploy config
└── .github/workflows/ci.yml         # CI: node --check · npm test · generator
```

---

### Status

| Phase | Description | Status |
|-------|-------------|--------|
| P0 | Concept & art direction — eco-luxury cloud forest, palette, editorial type | ✅ Done |
| P1 | Build — GSAP + ScrollTrigger + Lenis, sections, booking form, tests | ✅ Done |
| P2 | Review — tech-lead + security + qa → llm-judge (8/10, fixes applied) | ✅ Done |
| P3 | Veo assets — 5 cinematic clips (hero · cinema · 3 suites) | ✅ Done |
| P4 | Scroll-scrub journey — full-page fixed video + glassmorphism + zoom reveals | ✅ Done |
| P5 | Deploy — public GitHub + Vercel, CI green, auto-deploy on push | ✅ Done |
| P6 | Pending — real domain, asset optimization (~26 MB), booking backend | ⏳ |

---

[LinkedIn](https://www.linkedin.com/in/cristian-daniel-guti%C3%A9rrez-segura) · [Portfolio](https://portafolio-frontend-wheat.vercel.app) · [cdgutierrez6@gmail.com](mailto:cdgutierrez6@gmail.com)

</details>

---

<details>
<summary><h2>🇨🇴 Español</h2></summary>

Landing cinematográfica para un hotel de eco-lujo en un bosque de niebla colombiano. La pieza central es un **recorrido de video controlado por scroll**: un `<canvas>` fijo a pantalla completa **"scrubéa" una secuencia de frames**, así que al bajar la cámara viaja por la propiedad (vuelo aéreo → mar de nubes → terraza → suite → spa) y termina en el pie de página. El contenido flota sobre el paisaje como paneles **glassmorphism** y emerge con un **zoom** atado al scroll. 100% **estático** — sin framework, sin build, sin dependencias de runtime; **GSAP + ScrollTrigger + Lenis** auto-hospedados (sin CDN externo). En vivo en **[niebla-hotel.vercel.app](https://niebla-hotel.vercel.app)**.

---

### Arquitectura del Sistema

```mermaid
graph TB
    V(["🧭 Visitante / Navegador"]) -->|scroll| LENIS

    subgraph PAGE["index.html · ES modules estáticos"]
        LENIS["Lenis\nsmooth scroll · inercia"]
        ST["GSAP ScrollTrigger\nscrub · pin · triggers"]
        JOURNEY["journey.js\ncanvas fijo · scrub de frames"]
        SCENES["scenes.js\nreveals con zoom · parallax"]
        VIDEO["video.js\nvideo hover / scrub"]
        INTER["interactions.js\ncursor · magnético · tilt"]
    end

    LENIS --> ST
    ST --> JOURNEY
    ST --> SCENES
    ST --> VIDEO
    LENIS --> INTER

    JOURNEY --> ASSETS
    VIDEO --> ASSETS
    SCENES --> ASSETS

    subgraph ASSETS["assets/ — mismo origen"]
        FR[("frames/journey\ndesktop 121 · móvil 91")]
        MP4[("video/*.mp4\nhero · 3 suites · cinema")]
        VEND[("vendor/\nGSAP · ScrollTrigger · Lenis")]
    end

    FONTS(["Google Fonts\nFraunces · Inter"]) -.-> PAGE

    subgraph HOST["Hosting"]
        GH["GitHub\ncdgutierrez6/niebla-hotel"]
        CI["GitHub Actions\nnode --check · npm test"]
        VC["Vercel\nCDN estático"]
    end

    GH -->|push| CI --> VC
    VC -->|sirve| PAGE
```

---

### Características

- **Video controlado por scroll** — GSAP ScrollTrigger "scrubéa" una secuencia de frames en `<canvas>` sobre toda la página (suave en móvil, sin jank de seek de `<video>`).
- **Video de fondo fijo a toda la página** — el contenido flota sobre el paisaje; suites y reserva son paneles **glassmorphism**.
- **Reveals con zoom** atados al scroll — el contenido crece de pequeño a tamaño real, siempre opaco y legible.
- **Librerías auto-hospedadas** — GSAP + ScrollTrigger + Lenis en `assets/vendor/` (sin CDN, compatible con CSP).
- **Sets de frames responsivos** — 121 desktop / 91 móvil, carga progresiva (interactivo desde el primer frame).
- **Fuente única de verdad** del arte placeholder en `tools/generate-placeholders.mjs`.
- **SEO / AEO** — JSON-LD `Resort`, Open Graph, `prefers-reduced-motion`, responsive, con criterio WCAG.

---

### Stack Tecnológico

| Capa | Tecnología |
|------|-----------|
| Marcado / Estilos | HTML5 semántico · tokens de diseño CSS · glassmorphism · JSON-LD |
| Scripting | ES modules vanilla — sin framework, sin build |
| Smooth scroll | Lenis (inercia, integrado con el ticker de GSAP) |
| Animación | GSAP 3.12 + ScrollTrigger (scrub · pin · reveals) |
| Recorrido de video | `<canvas>` scrub de secuencia de frames (desktop 121 / móvil 91) |
| Fuentes | Google Fonts — Fraunces (serif) · Inter (sans) |
| Server de preview | Node — server estático de cero deps con Range requests |
| Tests | `node:test` — validación del formulario de reserva |
| CI/CD | GitHub Actions (`node --check` · `npm test`) · Vercel (estático) |

---

### Inicio Rápido

```bash
git clone https://github.com/cdgutierrez6/niebla-hotel.git
cd niebla-hotel

npm start   # server de preview de cero dependencias
npm test    # tests de validación del formulario (node:test)
```

| Superficie | URL |
|-----------|-----|
| Local | http://localhost:4331 |
| En vivo | https://niebla-hotel.vercel.app |

---

### Estructura del Proyecto

```
niebla-hotel/
├── index.html                       # marcado · SEO · JSON-LD · CSP
├── css/style.css                    # tokens de diseño + todas las secciones
├── js/
│   ├── main.js                      # entrada — orquesta la init
│   ├── journey.js                   # canvas fijo · scrub de secuencia de frames
│   ├── scenes.js                    # reveals con zoom · parallax · estado del nav
│   ├── video.js                     # video slots (hero loop · hover · scrub)
│   ├── interactions.js              # cursor · magnético · tilt · parallax de mouse
│   ├── smooth-scroll.js             # integración Lenis + ScrollTrigger
│   ├── preloader.js · validation.js · utils.js · config.js
├── assets/
│   ├── frames/journey/{,-m}/        # secuencia de frames del recorrido (desktop / móvil)
│   ├── video/                       # clips .mp4 (hero · suites · cinema)
│   ├── vendor/                      # GSAP · ScrollTrigger · Lenis (auto-hospedados)
│   └── img/                         # placeholders SVG + posters
├── tools/generate-placeholders.mjs  # generador de placeholders SVG (fuente única del arte)
├── tools/vistas_puertas.py          # lo que se ve por cada puerta del recorrido 360° (python: numpy + Pillow)
├── tests/                           # tests unitarios node:test (cero deps)
├── server.js                        # server estático local (Range requests para el video)
├── vercel.json                      # config de deploy estático
└── .github/workflows/ci.yml         # CI: node --check · npm test · generador
```

---

### Estado

| Fase | Descripción | Estado |
|------|-------------|--------|
| P0 | Concepto y dirección de arte — eco-lujo bosque de niebla, paleta, tipografía editorial | ✅ Completo |
| P1 | Build — GSAP + ScrollTrigger + Lenis, secciones, formulario de reserva, tests | ✅ Completo |
| P2 | Review — tech-lead + security + qa → llm-judge (8/10, fixes aplicados) | ✅ Completo |
| P3 | Assets Veo — 5 clips cinematográficos (hero · cinema · 3 suites) | ✅ Completo |
| P4 | Recorrido scroll-scrub — video fijo full-page + glassmorphism + reveals con zoom | ✅ Completo |
| P5 | Deploy — GitHub público + Vercel, CI verde, auto-deploy en push | ✅ Completo |
| P6 | Pendiente — dominio real, optimización de assets (~26 MB), backend de reservas | ⏳ |

---

[LinkedIn](https://www.linkedin.com/in/cristian-daniel-guti%C3%A9rrez-segura) · [Portfolio](https://portafolio-frontend-wheat.vercel.app) · [cdgutierrez6@gmail.com](mailto:cdgutierrez6@gmail.com)

</details>

---

## License

MIT — Cristian Gutierrez © 2026
