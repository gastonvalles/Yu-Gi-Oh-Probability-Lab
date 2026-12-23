// TEMPORAL (card #5): sirve `dist` y `/auto-data` (la función de Vercel, `api/auto-data.ts`, sobre `.auto-data`) para las capturas. Se borra antes de la PR.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

const { GET } = await import('../../api/auto-data.ts')
const root = join(process.cwd(), 'dist')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.avif': 'image/avif', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.pdf': 'application/pdf' }

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  if (url.pathname.startsWith('/auto-data/')) {
    const query = new URLSearchParams(url.search)
    query.set('path', url.pathname.slice('/auto-data/'.length))
    const answer = await GET(new Request(`http://127.0.0.1/api/auto-data?${query}`))
    res.writeHead(answer.status, Object.fromEntries(answer.headers))
    res.end(Buffer.from(await answer.arrayBuffer()))
    return
  }
  let file = join(root, normalize(url.pathname))
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' })
  res.end(readFileSync(file))
}).listen(4173, '127.0.0.1', () => console.log('sirviendo en 4173'))
