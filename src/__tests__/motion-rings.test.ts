import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { NAMED } from '../app/named-frames'
import { RULES } from '../app/named-motion'
import { CARD_TRANSITION, FX_CARD } from '../components/probability/MatFx'

// Los aros de la mesa van en capas (criterio de movimiento: en la mesa sólo se anima `transform` y `opacity`): la sombra queda fija en un pseudoelemento y se anima
// su opacidad o su escala, que lo mueve el compositor. Animar o transicionar `box-shadow` corría en el hilo principal y repintaba el campo en cada cuadro.
const SRC = path.join(process.cwd(), 'src')
const CSS = readFileSync(path.join(SRC, 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const MAT_FX = readFileSync(path.join(SRC, 'components/probability/MatFx.tsx'), 'utf8')

/** El cuerpo de un `@keyframes` (hasta su llave de cierre). */
function keyframes(name: string) {
  const start = CSS.indexOf(`@keyframes ${name} {`)

  if (start < 0) return null
  let depth = 0
  for (let index = CSS.indexOf('{', start); index < CSS.length; index += 1) {
    if (CSS[index] === '{') depth += 1
    if (CSS[index] === '}' && --depth === 0) return CSS.slice(start, index + 1)
  }
  return null
}

/** Las propiedades que anima una animación con nombre (`named-frames.ts`). */
const animated = (name: string) => new Set(NAMED[name]!.frames.flatMap(Object.keys).filter((key) => key !== 'offset' && key !== 'easing'))

describe('los aros de la mesa, en capas', () => {
  it('los latidos y destellos animan sólo opacidad y escala', () => {
    for (const name of ['fx-ring-breathe', 'fx-halo-glow', 'fx-halo-wave', 'fx-point-pulse']) {
      expect(NAMED[name], name).toBeDefined()
      expect([...animated(name)].filter((property) => !['opacity', 'scale'].includes(property)), name).toEqual([])
    }
  })

  it('ya no hay aros que animen box-shadow', () => {
    for (const name of ['fx-halo', 'fx-target-glow', 'fx-pick', 'point-pulse']) expect(keyframes(name) ?? NAMED[name], name).toBeFalsy()
    expect(CSS).not.toMatch(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*box-shadow/)
    for (const [name, { frames }] of Object.entries(NAMED)) expect(frames.some((frame) => 'boxShadow' in frame), name).toBe(false)
  })

  it('cada aro tiene su capa: la sombra fija en el pseudoelemento y la animación ahí', () => {
    const rule = (selector: RegExp) => CSS.match(selector)?.[0] ?? ''

    // La sombra, fija en el pseudoelemento (index.css); la animación, en esa misma capa (`RULES` de `named-motion.ts`, que mueve `motion`).
    const layer = (match: string, slot: string) => RULES.filter((each) => each.match.startsWith(match) && each.slot === slot).map(({ name }) => name)

    expect(rule(/\.fx-ring\[data-targeted='true'\] \{[\s\S]*?&::after \{[^}]*\}/)).toMatch(/box-shadow/)
    expect(layer('.fx-ring[data-targeted="true"]', '::after')).toEqual(['fx-ring-breathe'])
    expect(rule(/\[data-flash-kind='declare'\]\) \{[\s\S]*?&::after \{[^}]*\}/)).toMatch(/box-shadow/)
    expect(rule(/\[data-flash-kind='declare'\]\) \{[\s\S]*?&::before \{[^}]*\}/)).toMatch(/z-index: -1/)
    expect(layer('.fx-ring[data-flash="true"]', '::after')).toEqual(['fx-halo-glow'])
    expect(layer('.fx-ring[data-flash="true"]', '::before')).toEqual(['fx-halo-wave'])
    expect(CSS).toMatch(/:is\(\.fx-ring, \*\)\[data-pointed='true'\]::after \{[^}]*box-shadow/)
    expect(layer('[data-pointed="true"]', '::after')).toEqual(['fx-point-pulse'])
    expect(CSS).toMatch(/:is\(\.fx-ring, \*\)\[data-attack-target='true'\]::after \{[^}]*box-shadow/)
    expect(layer('[data-attack-target="true"]', '::after')).toEqual(['fx-ring-breathe'])
    // Sólo corren con movimiento permitido: `CSS` ya no anima nada de esto.
    expect(CSS).not.toMatch(/animation:[^;]*fx-(ring-breathe|halo-glow|halo-wave|point-pulse)/)
    expect(FX_CARD.split(' ')).toContain('fx-ring')
  })

  it('el aro del que ataca es quieto (sin animación propia) y la estela anima sólo `translate`, en bucle, con su token', () => {
    expect(FX_CARD).toMatch(/data-\[glow-kind=aim\]:\[box-shadow:[^\]]*rgb\(var\(--fx-rgb\)\)/)
    expect(FX_CARD).not.toMatch(/glow-kind=aim\][^ ]*animate/)
    expect([...animated('chevrons')]).toEqual(['translate'])
    expect(NAMED.chevrons).toMatchObject({ easing: 'linear', iterations: Infinity })
  })

  it('las cartas no transicionan la sombra y la mira se recorta sola', () => {
    expect(CARD_TRANSITION).not.toMatch(/box-shadow/)
    expect(FX_CARD).not.toMatch(/animate-fx-(halo|target-glow)/)
    expect(MAT_FX).toMatch(/data-fx="target" className="pointer-events-none absolute inset-0 z-3 overflow-hidden"/)
  })
})
