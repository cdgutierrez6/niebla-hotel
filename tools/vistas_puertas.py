"""Hace que lo que se ve por cada puerta o ventanal sea el espacio al que lleva.

Cada panorámica se le pidió a Gemini por separado y no coincidían: por la puerta de la habitación
se veía un baño cerrado y, al entrar, la tina estaba frente al cañón. Aquí no se genera nada nuevo:
dentro de cada hueco se pone la panorámica del OTRO espacio, vista desde más atrás.

Cómo está definido un hueco:
  marco    vista recta (pitch 0) de `hfov` grados (70 si no se dice) mirando a `yaw`, de `ancho` x `alto` píxeles
  huecos   polígonos en píxeles de ese marco (lo que queda dentro se reemplaza)
  mira     yaw de la panorámica destino que corresponde a "seguir de frente" al cruzar
  avance   metros entre la cámara de este espacio y la del otro (para el mapa de profundidad)
  y una de dos formas de proyectar:
  lejos    cuánto se encoge la foto del destino (1 = vista desde el mismo sitio que su cámara);
           con `abre` > 1 los lados de un hueco muy ancho no se emborronan
  caja     (metros que hay desde quien mira hasta la cámara destino, radio de la pared)

Los polígonos se midieron a mano sobre las panorámicas actuales: si Gemini genera otra, hay que
medirlos de nuevo. Se procesa en el orden de HUECOS y cada copia sale de zonas que ya son
definitivas.

La entrada tienen que ser las panorámicas SIN componer: sobre las ya compuestas el efecto se
acumula (bordes mezclados dos veces y marcos más metidos). Las del repositorio ya lo están, así que
para rehacerlas hay que sacar las originales del historial de git y pasarlas con --entrada:
  git archive df4f63e assets/recorrido -o originales.tar

Uso:  python tools/vistas_puertas.py --entrada carpeta [--salida carpeta] [--solo nombre]
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, JpegImagePlugin

CARPETA = Path(__file__).resolve().parent.parent / "assets" / "recorrido"
HFOV = 70
# Deben coincidir con SHELL en js/tour/viewer.js: convierten el gris de profundidad en metros.
CERCA, LEJOS = 1.4, 18.0
PISO, TECHO = 1.5, 1.6
PAISAJE = 0.1          # gris por debajo de esto = paisaje: se conserva para que la niebla se mueva
MUESTRAS = 3           # submuestras por lado y píxel (antialias del borde y de la reducción)
MARGEN = 4             # píxeles de profundidad que el marco se mete en el hueco (≈ una cara de la malla)

# El orden importa: los huecos que miran a la habitación van después de los de la habitación,
# para que copien ya su puerta y su ventanal corregidos.
HUECOS = {
    "habitacion-al-bano": {
        "en": "sala", "se_ve": "bano", "yaw": 180, "marco": (900, 1200),
        "mira": 22, "lejos": 2.2, "avance": 3.6,
        "huecos": [[(229.5, 232), (290, 228.5), (410, 220), (530, 214.5), (650, 212), (711.5, 211.5),
                    (712.5, 640), (713, 900), (715, 1139), (650, 1138), (530, 1135.5), (410, 1129),
                    (290, 1114), (228.5, 1110.5), (228, 900), (227.5, 640)]],
    },
    "habitacion-al-balcon": {
        # Los vidrios del ventanal. El alero que asoma arriba es de la casa: se queda.
        "en": "sala", "se_ve": "balcon", "yaw": 7, "hfov": 110, "marco": (1500, 900),
        "mira": 0, "lejos": 3.4, "abre": 1.38, "avance": 3.9,
        "huecos": [
            [(210, 86), (267, 97), (350, 107), (421, 118), (423, 781), (231, 815), (221, 700), (210, 450)],
            [(466, 124), (510, 131), (522, 134), (600, 137), (677, 143), (693, 151), (750, 150), (850, 157),
             (865, 151), (950, 155), (1000, 155), (1013, 161), (1083, 155), (1121, 157), (1120, 743),
             (850, 744), (660, 757), (463, 781)],
            # La manija en L queda fuera: se rodea por dentro del vidrio.
            [(1171, 135), (1311, 135), (1312, 543), (1171, 543), (1171, 422), (1175.5, 422), (1175.5, 439),
             (1181.5, 439), (1181.5, 408), (1171, 408)],
            [(1159, 586), (1326, 586), (1324, 750), (1159, 744)],
        ],
    },
    "balcon-a-la-habitacion": {
        "en": "balcon", "se_ve": "sala", "yaw": 180, "hfov": 110, "marco": (1500, 1500),
        "mira": 180, "lejos": 2.0, "avance": 3.9,
        "huecos": [[(326, 317), (780, 319), (1241, 307), (1241, 1398), (780, 1390), (326, 1388)]],
    },
    "bano-a-la-habitacion": {
        "en": "bano", "se_ve": "sala", "yaw": 178, "marco": (900, 2000),
        "mira": 0, "caja": (2.5, 3.0), "avance": 3.6, "difumina_abajo": (1820, 1960),
        "huecos": [[(135, 352), (410, 339), (560, 330), (811.5, 320), (811.5, 1960), (135, 1960)]],
    },
}


def dentro(px, py, poligono):
    """Punto en polígono (regla par-impar), vectorizado."""
    res = np.zeros(px.shape, dtype=bool)
    n = len(poligono)
    for i in range(n):
        (x1, y1), (x2, y2) = poligono[i], poligono[(i + 1) % n]
        if y1 == y2:
            continue
        cruza = (y1 > py) != (y2 > py)
        res ^= cruza & (px < (x2 - x1) * (py - y1) / (y2 - y1) + x1)
    return res


def muestrear(img, yaw, pitch):
    """Bilineal sobre una equirectangular, dando la vuelta en horizontal."""
    h, w = img.shape[:2]
    u = ((yaw / 360 + 0.5) % 1) * w - 0.5
    v = np.clip((90 - pitch) / 180 * h - 0.5, 0, h - 1)
    u0, v0 = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - u0, v - v0
    if img.ndim == 3:
        fu, fv = fu[..., None], fv[..., None]
    v1 = np.minimum(v0 + 1, h - 1)
    arriba = img[v0, u0 % w] * (1 - fu) + img[v0, (u0 + 1) % w] * fu
    abajo = img[v1, u0 % w] * (1 - fu) + img[v1, (u0 + 1) % w] * fu
    return arriba * (1 - fv) + abajo * fv


def en_plano(hueco, tx, ty):
    """La foto del destino tal cual, más pequeña. Los muebles conservan su forma.

    `abre` > 1 reparte los lados de un hueco muy ancho en más ángulo, para que no se emborronen.
    """
    abre = hueco.get("abre", 1)
    u = hueco["lejos"] * tx / abre
    return (hueco["mira"] + np.degrees(abre * np.arctan(u)),
            np.degrees(np.arctan2(hueco["lejos"] * ty, np.hypot(u, 1))))


def en_caja(hueco, tx, ty):
    """El destino como piso, techo y pared curva: la perspectiva del piso sale exacta.

    Sirve donde hay piso despejado y muebles bajos; con objetos altos cerca, los aplasta.
    No se usa el mapa de profundidad para esto: el de Gemini es aproximado y rasga la imagen.
    """
    viaje, radio = hueco["caja"]
    m = np.radians(hueco["mira"])
    adelante = np.array([np.sin(m), 0, -np.cos(m)])
    derecha = np.array([np.cos(m), 0, np.sin(m)])
    origen = -viaje * adelante
    rayo = derecha * tx[..., None] + np.array([0, 1, 0]) * ty[..., None] + adelante
    a = rayo[..., 0] ** 2 + rayo[..., 2] ** 2
    b = 2 * (origen[0] * rayo[..., 0] + origen[2] * rayo[..., 2])
    c = origen[0] ** 2 + origen[2] ** 2 - radio ** 2
    t = (-b + np.sqrt(np.maximum(b * b - 4 * a * c, 0))) / (2 * a)
    t = np.where(ty < -1e-6, np.minimum(t, PISO / np.maximum(-ty, 1e-6)), t)
    t = np.where(ty > 1e-6, np.minimum(t, TECHO / np.maximum(ty, 1e-6)), t)
    punto = origen + t[..., None] * rayo
    punto /= np.linalg.norm(punto, axis=-1, keepdims=True)
    return (np.degrees(np.arctan2(punto[..., 0], -punto[..., 2])),
            np.degrees(np.arcsin(punto[..., 1])))


def mapa(hueco, w, h, filas, cols, sx, sy):
    """Para cada píxel de la panorámica (w x h): cuánto cae dentro del hueco y a dónde mira en destino."""
    ancho, alto = hueco["marco"]
    focal = (ancho / 2) / np.tan(np.radians(hueco.get("hfov", HFOV)) / 2)
    i, j = np.meshgrid(cols + sx, filas + sy)
    lon = np.radians(i / w * 360 - 180 - hueco["yaw"])
    lat = np.radians(90 - j / h * 180)
    x, y, z = np.cos(lat) * np.sin(lon), np.sin(lat), np.cos(lat) * np.cos(lon)
    delante = z > 0.2
    z = np.where(delante, z, 1)
    px = ancho / 2 + focal * x / z
    py = alto / 2 - focal * y / z

    alfa = np.zeros(px.shape)
    for poligono in hueco["huecos"]:
        alfa = np.maximum(alfa, dentro(px, py, poligono) & delante)
    if "difumina_abajo" in hueco:
        desde, hasta = hueco["difumina_abajo"]
        alfa = alfa * np.clip((hasta - py) / (hasta - desde), 0, 1)

    xs = [p[0] for pol in hueco["huecos"] for p in pol]
    centro = ((min(xs) + max(xs)) / 2 - ancho / 2) / focal
    tx = x / z - centro
    yaw, pitch = (en_caja if "caja" in hueco else en_plano)(hueco, tx, y / z)
    return alfa, yaw, pitch


def recortar(hueco, w, h):
    """Filas y columnas que toca el hueco, para no calcular la panorámica entera."""
    alfa = mapa(hueco, w // 4, h // 4, np.arange(h // 4), np.arange(w // 4), 0.5, 0.5)[0]
    filas = np.flatnonzero(alfa.any(axis=1))
    cols = np.flatnonzero(alfa.any(axis=0))
    margen = 2
    filas = np.arange(max(filas[0] - margen, 0) * 4, min(filas[-1] + margen + 1, h // 4) * 4)
    cols = np.unique((np.concatenate([cols + d for d in range(-margen, margen + 1)]) % (w // 4)) * 4
                     + np.arange(4)[:, None])
    return filas, cols % w


def componer(hueco, destino, w, h, convertir=None):
    """Devuelve (zona, color, alfa) del hueco sobre una panorámica de w x h."""
    filas, cols = recortar(hueco, w, h)
    zona = np.ix_(filas, cols)
    suma = np.zeros((len(filas), len(cols)) + destino.shape[2:])
    peso = np.zeros((len(filas), len(cols)))
    for a in range(MUESTRAS):
        for b in range(MUESTRAS):
            alfa, yaw, pitch = mapa(hueco, w, h, filas, cols, (a + 0.5) / MUESTRAS, (b + 0.5) / MUESTRAS)
            valor = muestrear(destino, yaw, pitch)
            if convertir:
                valor = convertir(valor)
            suma += valor * (alfa[..., None] if destino.ndim == 3 else alfa)
            peso += alfa
    color = suma / np.maximum(peso, 1e-9)[(...,) + (None,) * (destino.ndim - 2)]
    return zona, color, peso / MUESTRAS ** 2


def mezclar(base, hueco, destino, convertir=None):
    h, w = base.shape[:2]
    zona, color, alfa = componer(hueco, destino, w, h, convertir)
    if base.ndim == 3:
        alfa = alfa[..., None]
    salida = base.astype(float)
    salida[zona] = salida[zona] * (1 - alfa) + color * alfa
    return np.clip(salida + 0.5, 0, 255).astype(np.uint8)


def profundidad_vista(avance):
    """Lo que se ve por el hueco está `avance` metros más lejos que desde la cámara destino."""
    def convertir(gris):
        g = gris / 255
        r = 1 / (1 / LEJOS + g * (1 / CERCA - 1 / LEJOS)) + avance
        lejos = np.clip((1 / r - 1 / LEJOS) / (1 / CERCA - 1 / LEJOS), 0, 1)
        # Lo de adentro nunca puede quedar tan oscuro que el visor lo tome por paisaje y le ponga niebla.
        return np.where(g < PAISAJE, g, np.maximum(lejos, PAISAJE + 0.025)) * 255
    return convertir


def marcos_firmes(prof, huecos):
    """Mete el borde cercano unos píxeles dentro de cada hueco.

    Así el salto de profundidad cae sobre el paisaje y no sobre el marco, que si no se ondula
    al acercarse.
    """
    h, w = prof.shape
    dentro_de_un_hueco = np.zeros(prof.shape, dtype=bool)
    for hueco in huecos:
        dentro_de_un_hueco |= mapa(hueco, w, h, np.arange(h), np.arange(w), 0.5, 0.5)[0] > 0
    ancha = np.pad(prof, ((0, 0), (MARGEN, MARGEN)), mode="wrap")   # la panorámica da la vuelta
    crecida = Image.fromarray(ancha).filter(ImageFilter.MaxFilter(2 * MARGEN + 1))
    return np.where(dentro_de_un_hueco, np.asarray(crecida)[:, MARGEN:-MARGEN], prof)


def guardar(ruta_original, ruta_salida, pixeles):
    """Re-guarda con las mismas tablas del original para no degradar lo que no se tocó."""
    with Image.open(ruta_original) as original:
        tablas = original.quantization
        extra = {"optimize": True, "progressive": bool(original.info.get("progressive"))}
        if original.mode != "L":
            extra["subsampling"] = JpegImagePlugin.get_sampling(original)
    Image.fromarray(pixeles).save(ruta_salida, "JPEG", qtables=tablas, **extra)


def leer(ruta, modo):
    with Image.open(ruta) as img:
        return np.asarray(img.convert(modo))


def archivos(estacion):
    for luz in ("", "-noche"):
        for talla in ("", "-m"):
            yield f"{estacion}{luz}{talla}.jpg", luz


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--entrada", type=Path, required=True, help="panorámicas sin componer")
    args.add_argument("--salida", type=Path, default=CARPETA)
    args.add_argument("--solo", help="nombre de un hueco (para medir: sin los demás, no es publicable)")
    opciones = args.parse_args()
    opciones.salida.mkdir(parents=True, exist_ok=True)
    elegidos = {k: v for k, v in HUECOS.items() if not opciones.solo or k == opciones.solo}

    por_estacion = {}
    for hueco in elegidos.values():
        por_estacion.setdefault(hueco["en"], []).append(hueco)

    hechas = {}

    def destino(nombre, modo):
        """La foto del otro espacio: la ya compuesta en esta corrida, si la hay."""
        return hechas[nombre] if nombre in hechas else leer(opciones.entrada / nombre, modo)

    for estacion, huecos in por_estacion.items():
        for nombre, luz in archivos(estacion):
            pixeles = leer(opciones.entrada / nombre, "RGB")
            for hueco in huecos:
                pixeles = mezclar(pixeles, hueco, destino(f"{hueco['se_ve']}{luz}.jpg", "RGB"))
            guardar(opciones.entrada / nombre, opciones.salida / nombre, pixeles)
            hechas[nombre] = pixeles
            print(nombre, flush=True)
        nombre = f"{estacion}-prof.jpg"
        pixeles = leer(opciones.entrada / nombre, "L")
        for hueco in huecos:
            pixeles = mezclar(pixeles, hueco, destino(f"{hueco['se_ve']}-prof.jpg", "L"),
                              profundidad_vista(hueco["avance"]))
        pixeles = marcos_firmes(pixeles, huecos)
        guardar(opciones.entrada / nombre, opciones.salida / nombre, pixeles)
        hechas[nombre] = pixeles
        print(nombre, flush=True)


if __name__ == "__main__":
    main()
