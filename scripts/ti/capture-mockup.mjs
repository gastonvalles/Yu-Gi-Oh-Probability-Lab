// npm run mockup -- <card-id> [--states=vacio,cargando,error,lleno] [--sizes=390x844,844x390,1440x900] [--motion]
// Captura el prototipo `#proto-<card-id>` de /playground (src/components/playground/protos/proto-<card-id>.tsx, sólo en dev) en cada estado y tamaño.
// Salida: <checkout principal>/.claude/mockups/<card-id>/<estado>-<ancho>x<alto>.png, **`sheet.png`** (una sola imagen con todos los estados × tamaños y sus etiquetas: es la que se mira para aprobar),
// `index.html` (la misma hoja, para abrir en el navegador) y `meta.json` (tiempos y chequeos). `.claude/*` está en .gitignore: nada de esto llega a main.
// Servidor: usa PROTO_URL si está; si no, levanta Vite en 5191 (PROTO_PORT) y lo cierra al terminar. Navegador: `@playwright/test` pide Chromium 1255; si el caché trae otro, E2E_CHANNEL=msedge
// o PW_CHROMIUM=<ruta al binario>. Sin red: lo que no es del servidor local se corta y las imágenes de cartas (/api/card-image) se contestan con el dorso, así la captura es igual en toda PC.
// Con movimiento reducido salvo `--motion`: la captura queda quieta y repetible. Sale con 1 si un prototipo pasa un tope de rendimiento (ver LIMITS) o si algún estado no dibuja.
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const [cardId] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const flag = (name, fallback) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback

if (!cardId || !/^[a-z0-9-]+$/i.test(cardId)) {
  console.error('Uso: npm run mockup -- <card-id> (letras, números y guiones; ej. t5)')
  process.exit(2)
}

const STATES = flag('states', 'vacio,cargando,error,lleno').split(',')
const SIZES = flag('sizes', '390x844,844x390,1440x900')
  .split(',')
  .map((size) => size.split('x').map(Number))
// Los topes de un prototipo liviano (a calibrar con las primeras tarjetas): el catálogo entero llegó a 29 mil nodos y a ~14 s de layout (roadmap, «Duelo por enlace»).
const LIMITS = { nodes: 3000, readyMs: 8000 }
const PORT = Number(process.env.PROTO_PORT ?? 5191)
const BASE = process.env.PROTO_URL ?? `http://127.0.0.1:${PORT}`

/** El checkout principal (donde vive `.claude/`), también desde un worktree. */
const main = resolve(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim(), '..')
const outDir = join(main, '.claude', 'mockups', cardId)
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

async function startServer() {
  if (process.env.PROTO_URL) return null
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore', detached: process.platform !== 'win32' })
  for (let i = 0; i < 120; i += 1) {
    if (await fetch(BASE).then((res) => res.ok, () => false)) return child
    await new Promise((done) => setTimeout(done, 500))
  }
  stopServer(child)
  throw new Error(`Vite no respondió en ${BASE} (¿el puerto ${PORT} está ocupado?)`)
}

function stopServer(child) {
  if (!child?.pid) return
  if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else process.kill(-child.pid)
}

const dorso = readFileSync(join(ROOT, 'public', 'card-back-sm.webp'))
const server = await startServer()
const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL, executablePath: process.env.PW_CHROMIUM || undefined })
const meta = { cardId, commit: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(), shots: [] }
let failed = false

try {
  // El primer pedido de Vite compila el prototipo y sus dependencias (decenas de segundos en frío): se calienta aparte para que ningún estado cargue con ese tiempo.
  const warm = await browser.newPage()
  await warm.route('**/*', (route) => (new URL(route.request().url()).origin === new URL(BASE).origin ? route.continue() : route.abort()))
  await warm.goto(`${BASE}/playground#proto-${cardId}?state=${STATES[0]}`)
  await warm.waitForSelector('[data-proto-ready]', { timeout: 90_000 }).catch(() => {})
  await warm.close()

  for (const [width, height] of SIZES) {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2,
      isMobile: width < 1101,
      hasTouch: width < 1101,
      locale: 'es-AR',
      reducedMotion: process.argv.includes('--motion') ? 'no-preference' : 'reduce',
    })
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.pathname.startsWith('/api/card-image')) return route.fulfill({ contentType: 'image/webp', body: dorso })
      return url.origin === new URL(BASE).origin ? route.continue() : route.abort()
    })

    for (const state of STATES) {
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
      const started = Date.now()
      await page.goto(`${BASE}/playground#proto-${cardId}?state=${state}`)
      // ProtoHost marca `data-proto-ready` cuando montó el estado, esperó las fuentes y pasó dos cuadros.
      const drew = await page.waitForSelector('[data-proto-ready]', { timeout: LIMITS.readyMs + 4000 }).then(() => true, () => false)
      const readyMs = Date.now() - started
      const check = drew
        ? await page.evaluate(() => ({ nodes: document.querySelectorAll('*').length, overflowX: document.documentElement.scrollWidth > window.innerWidth }))
        : { nodes: 0, overflowX: false }
      const file = `${state}-${width}x${height}.png`
      await page.screenshot({ path: join(outDir, file), fullPage: true })
      await page.close()

      const over = !drew || check.nodes > LIMITS.nodes || readyMs > LIMITS.readyMs || errors.length > 0
      failed ||= over
      meta.shots.push({ file, state, width, height, readyMs, ...check, errors, ok: !over })
    }
    await context.close()
  }
  // La hoja: una fila por estado y una columna por tamaño, cada captura a escala y con su etiqueta (estado, tamaño, tiempo, nodos, avisos). Se dibuja con el mismo Chromium.
  writeFileSync(join(outDir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`)
  const SCALE = 0.55
  const GAP = 24
  const esc = (text) => String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])
  const columns = SIZES.map(([width]) => `${Math.round(width * SCALE)}px`).join(' ')
  const sheetWidth = SIZES.reduce((sum, [width]) => sum + Math.round(width * SCALE), 0) + GAP * (SIZES.length + 1)
  const cells = STATES.flatMap((state) =>
    SIZES.map(([width, height]) => {
      const shot = meta.shots.find((entry) => entry.state === state && entry.width === width && entry.height === height)
      const notes = [`${shot.readyMs} ms`, `${shot.nodes} nodos`, shot.overflowX ? 'SCROLL HORIZONTAL' : '', shot.errors.length ? 'ERROR DE CONSOLA' : '', shot.ok ? '' : 'FUERA DE TOPE'].filter(Boolean)

      return `<figure><figcaption class="${shot.ok ? 'ok' : 'mal'}"><span><b>${esc(state)}</b> · ${width}×${height}</span><small>${esc(notes.join(' · '))}</small></figcaption><img src="${esc(shot.file)}" alt=""></figure>`
    }),
  )
  const css = `body{margin:${GAP}px;background:#fff;font:14px/1.3 system-ui,sans-serif;color:#222}h1{margin:0 0 ${GAP}px;font-size:20px}h1 small{font-weight:400;color:#666;margin-left:12px}` +
    `.grid{display:grid;grid-template-columns:${columns};gap:${GAP}px;align-items:start}figure{margin:0}figcaption{padding:6px 8px;margin-bottom:6px;border-radius:6px;background:#eef;display:grid;gap:2px}` +
    `figcaption small{font-size:11px;color:#555}.mal{background:#fdd}.mal small{color:#a00}img{width:100%;display:block;border:1px solid #ccc}`
  const html = `<!doctype html><meta charset="utf-8"><title>${esc(cardId)}</title><style>${css}</style><h1>${esc(cardId)}<small>commit ${esc(meta.commit)} · ${STATES.length} estados × ${SIZES.length} tamaños</small></h1><div class="grid">${cells.join('')}</div>`
  writeFileSync(join(outDir, 'index.html'), html)

  const sheetPage = await browser.newPage({ viewport: { width: sheetWidth, height: 800 }, deviceScaleFactor: 1.5 })
  await sheetPage.goto(pathToFileURL(join(outDir, 'index.html')).href)
  await sheetPage.waitForFunction(() => [...document.images].every((image) => image.complete))
  await sheetPage.screenshot({ path: join(outDir, 'sheet.png'), fullPage: true })
  await sheetPage.close()
} finally {
  await browser.close()
  stopServer(server)
}

for (const shot of meta.shots) console.log(`${shot.ok ? 'ok ' : 'MAL'} ${shot.file}  ${shot.readyMs} ms  ${shot.nodes} nodos${shot.overflowX ? '  scroll horizontal' : ''}${shot.errors.length ? `  errores: ${shot.errors[0]}` : ''}`)
console.log(`\nhoja: ${join(outDir, 'sheet.png')}`)
process.exit(failed ? 1 : 0)
