/**
 * generate-placeholders.mjs
 * ---------------------------------------------------------------------------
 * Fuente ÚNICA de la dirección de arte de los placeholders de NIEBLA.
 *
 * ¿Por qué un generador y no SVGs sueltos?  Porque el look "capas de montaña
 * + niebla" se repite en cada sección con distinta paleta. Un generador evita
 * duplicar el mismo path 15 veces (una sola fuente de verdad de la forma) y
 * permite reajustar TODA la estética cambiando la tabla `SCENES`.
 *
 * Cada SVG resultante es un asset real y reemplazable: cuando lleguen los
 * frames extraídos de los clips Veo, se sobreescribe el archivo con el mismo
 * nombre y la página no cambia una línea de código.
 *
 * Uso:  node tools/generate-placeholders.mjs
 * ---------------------------------------------------------------------------
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'assets', 'img');
mkdirSync(OUT_DIR, { recursive: true });

// Lienzo base. 16:10 encuadra bien tanto full-bleed como en tarjetas.
const W = 1600;
const H = 1000;

// --- Formas de cresta reutilizables (una sola fuente de verdad de la silueta) ---
// Ondas orgánicas a distintas alturas de base para simular profundidad.
const RIDGE = {
  far:  `M0,540 C260,486 380,576 620,516 C860,456 1040,556 1280,496 C1420,466 1520,516 1600,502 L1600,${H} L0,${H} Z`,
  mid:  `M0,672 C220,612 420,712 640,662 C900,602 1100,712 1320,652 C1460,612 1540,672 1600,662 L1600,${H} L0,${H} Z`,
  near: `M0,812 C240,772 460,872 720,812 C980,752 1180,862 1400,802 C1500,777 1560,812 1600,807 L1600,${H} L0,${H} Z`,
};

/**
 * Paletas por escena. Cada una es un "momento del día" del bosque de niebla,
 * para que la landing tenga recorrido lumínico (amanecer → bosque → mar de
 * nubes → hora dorada → noche) en vez de una sola postal repetida.
 */
const SCENES = {
  'scene-manifesto':    { skyTop: '#1c2a24', skyBot: '#4a5c4e', far: '#26362e', mid: '#1b2822', near: '#0f1712', fog: 0.55 },
  'scene-suite-1':      { skyTop: '#16241f', skyBot: '#3f5a48', far: '#20342a', mid: '#16261d', near: '#0b130e', fog: 0.42 },
  'scene-suite-2':      { skyTop: '#221a2e', skyBot: '#5a4a63', far: '#2c2340', mid: '#1d1730', near: '#100b1c', fog: 0.5  },
  'scene-suite-3':      { skyTop: '#2e2418', skyBot: '#7a5a2e', far: '#3d2f18', mid: '#2a2012', near: '#170f08', fog: 0.4  },
  'scene-experiencias': { skyTop: '#0c1512', skyBot: '#1d2f26', far: '#132019', mid: '#0d1712', near: '#060b08', fog: 0.35 },
  'scene-cloudsea':     { skyTop: '#3a4a52', skyBot: '#cfd8d4', far: '#8fa199', mid: '#6c7f76', near: '#4c5d55', fog: 0.85 },
  'scene-gastronomia':  { skyTop: '#2a1c12', skyBot: '#8a5a2c', far: '#4a3016', mid: '#331f0e', near: '#1c1108', fog: 0.38 },
  'scene-gallery-1':    { skyTop: '#182722', skyBot: '#46614f', far: '#22362b', mid: '#17271e', near: '#0c140f', fog: 0.45 },
  'scene-gallery-2':    { skyTop: '#101d24', skyBot: '#39525e', far: '#1a2c34', mid: '#111f26', near: '#080f13', fog: 0.5  },
  'scene-gallery-3':    { skyTop: '#241d15', skyBot: '#6b5330', far: '#372916', mid: '#241a10', near: '#130d07', fog: 0.42 },
};

// Validación: atrapa hex malformados (p.ej. 8 dígitos por error) antes de escribir.
const HEX = /^#[0-9a-f]{6}$/i;
for (const [name, p] of Object.entries(SCENES)) {
  for (const key of ['skyTop', 'skyBot', 'far', 'mid', 'near']) {
    if (!HEX.test(p[key])) throw new Error(`Color inválido en ${name}.${key}: "${p[key]}" (se espera #RRGGBB)`);
  }
}

// Grano/textura fílmica: turbulencia SVG, muy sutil, para matar el "flat".
const grain = (id) => `
    <filter id="${id}" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.6 0"/>
    </filter>`;

function scene(name, p) {
  // Tres crestas, tres colores propios (far/mid/near). Cambiar cualquiera en
  // SCENES SÍ altera la escena — sin config muerta que haga mentir al comentario.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" role="img">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.skyTop}"/>
      <stop offset="1" stop-color="${p.skyBot}"/>
    </linearGradient>
    <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#eef3f0" stop-opacity="0"/>
      <stop offset="1" stop-color="#eef3f0" stop-opacity="${p.fog}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.32" r="0.6">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    ${grain('grain')}
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <path d="${RIDGE.far}" fill="${p.far}" opacity="0.55"/>
  <rect x="0" y="400" width="${W}" height="280" fill="url(#fog)" opacity="0.6"/>
  <path d="${RIDGE.mid}" fill="${p.mid}" opacity="0.8"/>
  <path d="${RIDGE.near}" fill="${p.near}"/>
  <rect x="0" y="640" width="${W}" height="360" fill="url(#fog)"/>
  <rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.05"/>
</svg>`;
}

// --- Capas independientes del hero (para parallax real: cada capa = 1 archivo) ---
function heroSky() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" role="img">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0e1a15"/>
      <stop offset="0.55" stop-color="#20362b"/>
      <stop offset="1" stop-color="#c9a35e"/>
    </linearGradient>
    <radialGradient id="sun" cx="0.68" cy="0.42" r="0.4">
      <stop offset="0" stop-color="#ffe9c2" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#ffe9c2" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <circle cx="1090" cy="420" r="70" fill="#ffeccb" opacity="0.5"/>
  <rect width="${W}" height="${H}" fill="url(#sun)"/>
</svg>`;
}
function heroRidge(pathKey, color, opacity) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" role="img">
  <path d="${RIDGE[pathKey]}" fill="${color}" opacity="${opacity}"/>
</svg>`;
}
function fogBand() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" role="img">
  <defs>
    <radialGradient id="f" cx="0.5" cy="0.62" r="0.7">
      <stop offset="0" stop-color="#eef3f0" stop-opacity="0.7"/>
      <stop offset="1" stop-color="#eef3f0" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="800" cy="640" rx="1100" ry="240" fill="url(#f)"/>
  <ellipse cx="360" cy="720" rx="600" ry="150" fill="url(#f)" opacity="0.7"/>
  <ellipse cx="1240" cy="700" rx="640" ry="170" fill="url(#f)" opacity="0.6"/>
</svg>`;
}

// Poster estático para el <video> del hero mientras no exista el mp4 real.
function videoPoster() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" role="img">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1510"/><stop offset="0.6" stop-color="#1c3025"/><stop offset="1" stop-color="#b8965a"/>
    </linearGradient>
    <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#eef3f0" stop-opacity="0"/><stop offset="1" stop-color="#eef3f0" stop-opacity="0.7"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <path d="${RIDGE.far}" fill="#1a2c22" opacity="0.6"/>
  <rect x="0" y="420" width="${W}" height="300" fill="url(#fog)" opacity="0.7"/>
  <path d="${RIDGE.mid}" fill="#132018" opacity="0.85"/>
  <path d="${RIDGE.near}" fill="#0a110c"/>
  <rect x="0" y="660" width="${W}" height="340" fill="url(#fog)"/>
</svg>`;
}

// --- Escritura ---
const files = {
  'hero-sky.svg': heroSky(),
  'hero-far.svg': heroRidge('far', '#1c2f24', '0.6'),
  'hero-mid.svg': heroRidge('mid', '#122019', '0.85'),
  'hero-near.svg': heroRidge('near', '#080f0b', '1'),
  'fog-soft.svg': fogBand(),
  'video-poster.svg': videoPoster(),
};
for (const [name, palette] of Object.entries(SCENES)) {
  files[`${name}.svg`] = scene(name, palette);
}

let count = 0;
for (const [name, content] of Object.entries(files)) {
  writeFileSync(join(OUT_DIR, name), content.trim() + '\n', 'utf8');
  count++;
}
console.log(`✓ ${count} placeholders generados en assets/img/`);
