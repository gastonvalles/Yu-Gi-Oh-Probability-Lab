#!/usr/bin/env node
// Sirve el build (`dist/`) como lo sirve Vercel, para correr la QA de producción contra una rama antes de mergearla (`e2e-celular.yml`, «Probar el build de la rama»):
// - los archivos de `dist/` y, para cualquier otra ruta, `index.html` (la app se mueve con el hash y con `/playground`);
// - `/auto-data/*` con la misma función que en Vercel (`api/auto-data.ts`, sobre `.auto-data/` del build con `AUTO_DATA_BUILD=1`);
// - `/api/card-image` pasa al sitio publicado (las imágenes no cambian con la rama).
// Uso: `node --experimental-strip-types scripts/servir-dist.mjs [puerto]` (por defecto 4173). Sólo para pruebas: nada de caché, ni CSP.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, isAbsolute, join, normalize, relative } from 'node:path'

import { autoDataHandler } from '../api/auto-data.ts'

const PORT = Number(process.argv[2] ?? 4173)
const ROOT = join(process.cwd(), 'dist')
const PUBLISHED = 'https://yu-gi-oh-probability-lab.vercel.app'
const autoData = autoDataHandler(join(process.cwd(), '.auto-data'))
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
}

/** Una respuesta de `fetch` (la función de los datos o el sitio publicado) escrita en la de Node. */
async function send(res, response) {
  res.writeHead(response.status, Object.fromEntries([...response.headers].filter(([name]) => !['content-encoding', 'content-length', 'transfer-encoding'].includes(name))))
  res.end(Buffer.from(await response.arrayBuffer()))
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`)

    if (url.pathname.startsWith('/auto-data/')) return await send(res, await autoData(new Request(url)))
    if (url.pathname.startsWith('/api/card-image')) return await send(res, await fetch(`${PUBLISHED}${url.pathname}${url.search}`))

    // Sólo adentro de `dist/`: una ruta con `..` (también codificada, `%2f`) no sale de ahí, ni a una carpeta vecina que empiece igual (`dist-otra`).
    const path = normalize(join(ROOT, decodeURIComponent(url.pathname)))
    const inside = relative(ROOT, path)
    const safe = inside !== '' && !inside.startsWith('..') && !isAbsolute(inside)
    const file = safe && existsSync(path) && statSync(path).isFile() ? path : join(ROOT, 'index.html')

    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
    createReadStream(file).pipe(res)
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain' })
    res.end(String(error))
  }
}).listen(PORT, '127.0.0.1', () => console.log(`dist en http://127.0.0.1:${PORT}`))
