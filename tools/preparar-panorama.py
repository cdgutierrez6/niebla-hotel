"""Prepara una panorámica de Gemini para el recorrido 360.

  python tools/preparar-panorama.py <descargada.jpg> assets/recorrido/<nombre>
  python tools/preparar-panorama.py <profundidad.jpg> assets/recorrido/<nombre>-prof --profundidad

Empareja el borde izquierdo con el derecho (para que la costura no se note) y
guarda dos tamaños: el normal y `-m` para celular. Requiere Pillow y numpy."""
import sys

import numpy as np
from PIL import Image

BLEND = 40   # columnas a cada lado donde se reparte el salto de la costura


def match_edges(pixels):
    step = (pixels[:, :1] - pixels[:, -1:]) / 2
    weight = np.linspace(1, 0, BLEND)[None, :, None]
    pixels[:, :BLEND] -= step * weight
    pixels[:, -BLEND:] += step * weight[:, ::-1]
    return np.clip(pixels, 0, 255).astype(np.uint8)


def main(source, target, depth):
    image = Image.open(source).convert("RGB")
    pixels = match_edges(np.asarray(image, dtype=np.float32).copy())
    image = Image.fromarray(pixels)
    if depth:
        image = image.convert("L").resize((1024, 512), Image.LANCZOS)
        image.save(f"{target}.jpg", quality=90, optimize=True)
        return
    width, height = image.size
    image.save(f"{target}.jpg", quality=84, optimize=True, progressive=True)
    image.resize((2048, round(2048 * height / width)), Image.LANCZOS).save(
        f"{target}-m.jpg", quality=82, optimize=True, progressive=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], "--profundidad" in sys.argv)
