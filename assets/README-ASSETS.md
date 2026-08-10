# Assets de NIEBLA — contrato de video (Veo / Flow)

La página funciona hoy con placeholders SVG. Para activar los videos **no hay
que tocar código**: basta dejar los `.mp4` con estos nombres exactos en
`assets/video/`. `js/video.js` los detecta y los activa; si un archivo falta,
se queda el poster y nada se rompe.

## Archivos que la página busca

| Archivo | Slot | Comportamiento | Duración ideal |
|---|---|---|---|
| `assets/video/hero.mp4` | Hero | Loop autoplay muted, fondo full-bleed con parallax de mouse | 8–12 s, loop **sin costura** |
| `assets/video/cinema.mp4` | Sección "cine" | **Scrubeado por scroll** (el scroll mueve el `currentTime`) | 10–14 s, movimiento **continuo** de cámara |
| `assets/video/suite-1.mp4` | Suite del Dosel | Loop muted en la card | 6–8 s |
| `assets/video/suite-2.mp4` | Cabaña de Bruma | Loop muted en la card | 6–8 s |
| `assets/video/suite-3.mp4` | Mirador de Oro | Loop muted en la card | 6–8 s |

> El clip `cinema.mp4` **no** debe ser un loop: es un plano-secuencia que se
> "rebobina/avanza" con el dedo en el scroll. Piensa en la niebla subiendo por
> el valle de principio a fin.

## Specs técnicas

- Resolución: **1920×1080** (o 1280×720 para peso menor). H.264.
- **Muted** (los backgrounds no llevan audio) y `-movflags +faststart`.
- Comprimir para web. Transcodeo recomendado tras descargar de Flow:

```bash
ffmpeg -i entrada.mp4 -an -vf "scale=1920:-2" -c:v libx264 -crf 24 -preset slow -movflags +faststart assets/video/hero.mp4
```

- Si quieres un **poster** (primer frame) para reemplazar el SVG:

```bash
ffmpeg -i assets/video/hero.mp4 -vframes 1 -q:v 3 assets/img/video-poster.jpg
```

## Prompts de Veo (concepto NIEBLA — eco-lujo bosque de niebla)

Encuadre horizontal 16:9. Estética cinematográfica, luz natural, grano sutil,
sin texto ni logos. Paleta verde bosque / bruma / oro cálido.

- **hero.mp4** — "Slow cinematic aerial drift over a Colombian cloud forest at
  dawn, layers of mist rolling between dark green ridges, warm golden light on
  the horizon, volumetric fog, ultra-detailed, seamless loop, no people."
- **cinema.mp4** — "Continuous slow push-in as thick fog rises from a deep
  valley and reveals distant mountain ridges, sea of clouds, morning light,
  cinematic, meditative, no cuts, designed to be scrubbed."
- **suite-1.mp4** — "Interior of a luxury treetop suite at canopy height,
  floor-to-ceiling windows opening to a misty canyon, warm natural light,
  slow gentle camera move, cozy, eco-luxury."
- **suite-2.mp4** — "Outdoor soaking tub on a wooden deck surrounded by cloud
  forest, mist drifting across the frame, twilight indigo tones, steam rising,
  serene, slow motion."
- **suite-3.mp4** — "Sunrise over a sea of clouds seen from a mountain-view
  suite, golden hour light flooding in, birds in the distance, warm, tranquil,
  slow drift."

Generación por Google Flow (Veo 3.1 Fast) — ver notas de memoria del proyecto.
Gasta créditos: hacerlo con OK explícito.
