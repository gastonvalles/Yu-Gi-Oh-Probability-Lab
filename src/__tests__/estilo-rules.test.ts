import fs from 'node:fs'
import path from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * Tres reglas del sistema de diseño que antes sólo vivían en la memoria de quien escribe (`docs/design-system.md`, `docs/ux-ui-guidelines.md` F):
 *  - `<button>` crudo (fuera de `components/ui/`, donde nacen `Button` e `IconButton`): va `Button` o `IconButton`. La excepción es la ficha de una carta (`rounded-none`, regla 8).
 *  - `text-[12px]`, `text-[0.7rem]`…: va un token (`text-micro` … `text-display`, y aparte `text-tag`, `text-hit`, `text-score`).
 *  - `bg-white/N`: va `bg-tint/N` (`bg-black/N` sólo sobre una foto, y no se cuenta).
 * Es un **ratchet**: `estilo-baseline.json` guarda cuántos hay hoy por archivo (deuda heredada, no una licencia). Un archivo no puede sumar ninguno y, cuando se arregla uno,
 * el número baja (`ESTILO_BASELINE=bajar npx vitest run src/__tests__/estilo-rules.test.ts`): sólo baja. Subirlo, o sumar un archivo, lo decide el Jefe y se ve en el diff.
 * Se cuentan los textos de los literales (comentarios y tests no) y los `<button>` del JSX, en `src/` menos `__tests__`, `components/playground`, `data`, `i18n`, `assets` y `fonts`.
 */
const SRC = path.resolve(__dirname, '..')
const BASELINE = path.join(__dirname, 'estilo-baseline.json')
const SKIPPED = ['__tests__', 'components/playground', 'data', 'i18n', 'assets', 'fonts']

const KINDS = ['button', 'textSize', 'bgWhite'] as const
type Kind = (typeof KINDS)[number]
type Counts = Record<Kind, number>

const TEXT_SIZE = /(?<![\w-])text-\[-?[\d.]+(?:px|rem|em|vw|vh|%)\]/g
const BG_WHITE = /(?<![\w-])bg-white\//g

const FIX: Record<Kind, string> = {
  button: '`<button>` a mano: usá `Button` o `IconButton` (`components/ui/`); la ficha de una carta es la única excepción (`rounded-none`)',
  textSize: '`text-[…]` con un tamaño: usá un token (`text-micro`, `text-body`, `text-lead`, `text-title`, `text-stat`, `text-display`)',
  bgWhite: '`bg-white/N`: usá `bg-tint/N` (el velo violeta de la paleta)',
}

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name)
    const rel = path.relative(SRC, file).split(path.sep).join('/')

    if (SKIPPED.some((skip) => rel === skip || rel.startsWith(`${skip}/`))) return []
    if (entry.isDirectory()) return sources(file)

    return /\.tsx?$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name) ? [rel] : []
  })
}

function count(rel: string): Counts {
  const text = fs.readFileSync(path.join(SRC, rel), 'utf8')
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const counts: Counts = { button: 0, textSize: 0, bgWhite: 0 }
  const inUi = rel.startsWith('components/ui/')

  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(sf) === 'button' && !inUi) counts.button += 1

    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      counts.textSize += node.text.match(TEXT_SIZE)?.length ?? 0
      counts.bgWhite += node.text.match(BG_WHITE)?.length ?? 0
    }

    ts.forEachChild(node, visit)
  }

  visit(sf)

  return counts
}

const actual = Object.fromEntries(sources(SRC).map((rel) => [rel, count(rel)] as const).filter(([, counts]) => KINDS.some((kind) => counts[kind] > 0)))

interface Baseline {
  _nota: string
  archivos: Record<string, Partial<Counts>>
}

const NOTA = 'Deuda heredada de `<button>`, `text-[…]` y `bg-white/` por archivo (src/__tests__/estilo-rules.test.ts). Sólo baja: no se sube sin decisión del Jefe.'

/** `bajar`: baja lo arreglado, nunca sube ni suma. `crear`: la primera vez, o un reinicio deliberado (se ve en el diff). */
function rewrite(mode: string, previous: Baseline): void {
  const archivos: Baseline['archivos'] = {}

  for (const [rel, counts] of Object.entries(actual)) {
    const before = previous.archivos[rel]
    if (mode === 'bajar' && !before) continue

    const kept = Object.fromEntries(KINDS.map((kind) => [kind, mode === 'bajar' ? Math.min(counts[kind], before?.[kind] ?? 0) : counts[kind]] as const).filter(([, n]) => n > 0))
    if (Object.keys(kept).length) archivos[rel] = kept
  }

  fs.writeFileSync(BASELINE, `${JSON.stringify({ _nota: NOTA, archivos: Object.fromEntries(Object.entries(archivos).sort(([a], [b]) => a.localeCompare(b))) }, null, 2)}\n`)
}

const mode = process.env.ESTILO_BASELINE ?? ''
const previous: Baseline = fs.existsSync(BASELINE) ? (JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as Baseline) : { _nota: NOTA, archivos: {} }

if (mode === 'bajar' || mode === 'crear') rewrite(mode, previous)

const baseline: Baseline = fs.existsSync(BASELINE) ? (JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as Baseline) : previous
const allowed = (rel: string, kind: Kind) => baseline.archivos[rel]?.[kind] ?? 0

describe('estilo: <button> crudos, text-[…] y bg-white/ (ratchet)', () => {
  it.each(KINDS)('ningún archivo suma %s', (kind) => {
    const worse = Object.entries(actual)
      .filter(([rel, counts]) => counts[kind] > allowed(rel, kind))
      .map(([rel, counts]) => `${rel}: ${counts[kind]} (tope ${allowed(rel, kind)})`)

    expect(worse, `Sobran en estos archivos: ${FIX[kind]}.`).toEqual([])
  })

  it('el baseline sólo baja: lo que se arregló se descuenta (ESTILO_BASELINE=bajar)', () => {
    const stale = Object.entries(baseline.archivos).flatMap(([rel, counts]) =>
      KINDS.filter((kind) => (counts[kind] ?? 0) > (actual[rel]?.[kind] ?? 0)).map((kind) => `${rel}: ${kind} ${counts[kind]} → ${actual[rel]?.[kind] ?? 0}`),
    )

    expect(stale, 'Se arregló algo: bajá el número con `ESTILO_BASELINE=bajar npx vitest run src/__tests__/estilo-rules.test.ts` y subí el cambio.').toEqual([])
  })
})
