import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Se anima con `motion` (Gastón, 2026-12-11; `docs/movimiento.md`), por `motion/mini`: su `animate` corre sobre la API de animaciones del navegador (el compositor, fuera
 * del hilo principal) y pesa unos 3 KB con gzip. Medido con `motion` 15: `m.*` y `AnimatePresence` de `motion/react` suman unos 16 KB al arranque y sus funciones
 * (`domAnimation`) otros 21, y animan `x`/`scale` sueltos en el hilo principal; el `animate` de `motion` o de `motion/react`, 29 KB. Usar otra entrada es una decisión
 * que se mide con `check-weight` y se le cuenta a Gastón: se cambia acá y en el doc.
 */
const SRC = path.resolve(__dirname, '..')
const ALLOWED = new Set(['motion/mini'])

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name)

    if (statSync(file).isDirectory()) return name === '__tests__' ? [] : sources(file)

    return /\.tsx?$/.test(name) ? [path.relative(SRC, file).split(path.sep).join('/')] : []
  })

/** De dónde importa cada archivo algo de `motion` (también `framer-motion`, `motion-dom` y `motion-utils`), estático o con `import()`; los `import type` no cuentan. */
function motionSources(file: string): string[] {
  const code = readFileSync(path.join(SRC, file), 'utf8')
  const statics = [...code.matchAll(/(?:^|\n)\s*(import|export)\s+(type\s+)?[^'"]*?from\s+'((?:motion|framer-motion)[^']*)'/g)].filter(([, , typeOnly]) => !typeOnly)
  const dynamics = [...code.matchAll(/import\(\s*'((?:motion|framer-motion)[^']*)'\s*\)/g)]

  return [...statics.map((match) => match[3]!), ...dynamics.map((match) => match[1]!)]
}

describe('motion, liviana', () => {
  it('se importa sólo de `motion/mini`', () => {
    const wrong = sources(SRC).flatMap((file) => motionSources(file).filter((from) => !ALLOWED.has(from)).map((from) => `${file}: ${from}`))

    expect(wrong).toEqual([])
  })
})
