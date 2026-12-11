import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Se anima con `motion` (Gastón, 2026-12-11; `docs/movimiento.md`), liviana: componentes `m.*` adentro de `MotionRoot` (`LazyMotion` con `strict`), y las funciones
 * de animación (`domAnimation`) bajan aparte, por `import()` de `app/motion-features.ts`. `motion.*` o un paquete de funciones importado en otro archivo
 * los vuelve a meter en el arranque (medido: `m.*` y `AnimatePresence` ya suman unos 16 KB con gzip; `domAnimation`, otros 21).
 */
const SRC = path.resolve(__dirname, '..')
const FEATURES = 'app/motion-features.ts'

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name)

    if (statSync(file).isDirectory()) return name === '__tests__' ? [] : sources(file)

    return /\.tsx?$/.test(name) ? [path.relative(SRC, file).split(path.sep).join('/')] : []
  })

/** Los nombres que cada archivo importa de `motion` (`import { a, b as c } from 'motion/react'`), sin los de sólo tipo. */
function motionImports(file: string): { from: string; names: string[] }[] {
  const code = readFileSync(path.join(SRC, file), 'utf8')

  return [...code.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from\s+'((?:motion|framer-motion)[^']*)'/g)].map(([, typeOnly, names, from]) => ({
    from: from!,
    names: typeOnly ? [] : names!.split(',').map((name) => name.trim()).filter((name) => name && !name.startsWith('type ')).map((name) => name.split(/\s+as\s+/)[0]!),
  }))
}

describe('motion, liviana', () => {
  const files = sources(SRC)

  it('se importa de `motion/react`, nunca de `framer-motion` ni del paquete entero', () => {
    const wrong = files.flatMap((file) => motionImports(file).filter((entry) => entry.from !== 'motion/react').map((entry) => `${file}: ${entry.from}`))

    expect(wrong).toEqual([])
  })

  it('se anima con `m.*`: nadie importa `motion` (el componente que baja sus funciones solo)', () => {
    const wrong = files.filter((file) => motionImports(file).some((entry) => entry.names.includes('motion')))

    expect(wrong).toEqual([])
  })

  it(`las funciones de animación (\`domAnimation\`, \`domMax\`, \`domMin\`) se importan sólo en \`${FEATURES}\`, que baja con \`import()\``, () => {
    const wrong = files.filter((file) => file !== FEATURES && motionImports(file).some((entry) => entry.names.some((name) => /^dom(Animation|Max|Min)$/.test(name))))

    expect(wrong).toEqual([])
    expect(readFileSync(path.join(SRC, 'components/ui/MotionRoot.tsx'), 'utf8')).toContain("import('../../app/motion-features')")
  })
})
