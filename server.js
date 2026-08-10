/**
 * server.js — servidor estático de cero dependencias para previsualizar NIEBLA.
 * Sirve archivos del directorio del proyecto con MIME correcto y soporte de
 * Range requests (necesario para que el <video> scrubeado busque bien).
 *
 * Uso:  node server.js   (puerto por defecto 4321, override con env PORT)
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const ROOT = dirname(fileURLToPath(import.meta.url));
// Puerto: env PORT > argumento CLI > 4321 por defecto.
const PORT = process.env.PORT || process.argv[2] || 4321;

// Cabeceras de seguridad (defensa en profundidad). frame-ancestors/clickjacking
// solo se pueden imponer por header, no por <meta>.
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

const server = createServer(async (req, res) => {
  try {
    // Evita path traversal: normaliza y ancla al ROOT.
    let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath === '/') urlPath = '/index.html';
    const filePath = normalize(join(ROOT, urlPath));
    // Contención con separador de frontera: startsWith(ROOT) a secas dejaría
    // escapar a una carpeta hermana con prefijo compartido (ROOT-backup/...).
    if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    const info = await stat(filePath);
    const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';

    // Range requests (video): permite seek/scrub sin descargar todo.
    // Regex estricta: sólo formas válidas (N-, N-M, -N). Un Range malformado
    // NO entra aquí → cae al 200 completo, que es lo que exige el RFC.
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] !== '' || m[2] !== '')) {
      let start, end;
      if (m[1] === '') {
        // Rango sufijo: últimos N bytes.
        start = Math.max(0, info.size - parseInt(m[2], 10));
        end = info.size - 1;
      } else {
        start = parseInt(m[1], 10);
        end = m[2] === '' ? info.size - 1 : parseInt(m[2], 10);
      }
      end = Math.min(end, info.size - 1);
      // Rango insatisfacible → 416 (evita Content-Length negativo / start>EOF).
      if (start >= info.size || end < start) {
        res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
        return;
      }
      res.writeHead(206, {
        ...SECURITY_HEADERS,
        'Content-Type': type,
        'Content-Range': `bytes ${start}-${end}/${info.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
      });
      // Handler de error del stream: sin él, un fallo de I/O tras el 206 sería
      // un 'error' no capturado que TUMBA el proceso entero.
      const stream = createReadStream(filePath, { start, end });
      stream.on('error', () => res.destroy());
      stream.pipe(res);
      return;
    }

    const body = await readFile(filePath);
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 — no encontrado');
  }
});

// Red de seguridad global: un error asíncrono suelto no debe tumbar el server.
process.on('uncaughtException', (err) => console.error('[niebla] uncaught:', err.message));

// Bind a loopback: es un server de preview local, no debe exponerse a la red.
server.listen(PORT, '127.0.0.1', () => console.log(`NIEBLA en http://localhost:${PORT}`));
