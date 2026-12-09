import { describe, expect, it } from 'vitest'

import { EASE_IN_OUT, EASE_OUT, EASE_SNAP, bezierEase } from '../app/motion'
import { HAND_RIFFLE, HAND_SHUFFLE_MS, riffleSteps, type RiffleStep } from '../app/shuffle-fx'

// Gastón: «la mano del oponente se ve mal al ser barajada: las cartas se juntan en vez de realmente barajarse». Antes la mano se apilaba y los paquetes se abrían ±0,42 de carta,
// casi sin cruzarse. Ahora dos paquetes bien abiertos se cruzan, se intercalan y la mano vuelve a su lugar exacto, sin correrse de su centro.

const CURVES = { out: bezierEase(EASE_OUT), inOut: bezierEase(EASE_IN_OUT), snap: bezierEase(EASE_SNAP) }

/** Un abanico de `count` cartas de `width` px (el lugar de cada una, como lo lee `shuffle`) y los pasos de cada carta, con la pila en su centro. */
function fan(count: number, width: number, rise: 1 | -1 = 1) {
  const step = width * 0.6
  const places = Array.from({ length: count }, (_, index) => ({ x: index * step, y: Math.abs(index - (count - 1) / 2) ** 2 * -1.28, angle: (index - (count - 1) / 2) * -2.2 }))
  const center = { x: places.reduce((sum, place) => sum + place.x, 0) / count, y: places.reduce((sum, place) => sum + place.y, 0) / count + rise * 12 }
  const steps = places.map((place, index) =>
    riffleSteps('hand', { index, count, width, height: (width * 614) / 421, rise, gather: { dx: center.x - place.x, dy: center.y - place.y, straight: -place.angle } }),
  )

  return { places, center, steps }
}

/** Dónde está una carta en `ms`, como la dibuja el navegador: tramo a tramo, con la curva del paso donde empieza el tramo. */
function at(steps: readonly RiffleStep[], ms: number) {
  for (let index = 1; index < steps.length; index += 1) {
    const from = steps[index - 1]!
    const to = steps[index]!

    if (ms < to.at) {
      const progress = to.at === from.at ? 1 : (ms - from.at) / (to.at - from.at)
      const eased = from.ease ? CURVES[from.ease](progress) : progress
      const mix = (key: 'x' | 'y' | 'r') => from[key] + (to[key] - from[key]) * eased

      return { x: mix('x'), y: mix('y'), r: mix('r') }
    }
  }
  return steps.at(-1)!
}

const SIZES = [
  [68, 'la carta del rival en escritorio'],
  [62, 'la del rival en el celular'],
  [100, 'la tuya'],
] as const

describe('el barajado de una mano (`riffleSteps`)', () => {
  it.each(SIZES)('termina idéntica, en su lugar, con cartas de %i px (%s) y de 1 a 12 cartas', (width) => {
    for (let count = 1; count <= 12; count += 1) {
      for (const steps of fan(count, width).steps) {
        expect(steps[0]).toMatchObject({ at: 0, x: 0, y: 0, r: 0 })
        expect(steps.at(-1)).toMatchObject({ at: HAND_SHUFFLE_MS, x: 0, y: 0, r: 0 })
        // Los pasos nunca vuelven atrás en el tiempo (los cuadros de una Web Animation tienen que ir en orden).
        for (let index = 1; index < steps.length; index += 1) expect(steps[index]!.at).toBeGreaterThanOrEqual(steps[index - 1]!.at)
      }
    }
  })

  it.each(SIZES)('los dos paquetes se abren bien (más de 0,6 de carta) y se cruzan, cada uno en su carril, con cartas de %i px', (width) => {
    for (const rise of [1, -1] as const) {
      const { steps, center, places } = fan(5, width, rise)
      // Relativo al centro de la mano: dónde está cada carta en el paquete (antes de cruzar) y después del cruce.
      const before = steps.map((card, index) => places[index]!.x + card[2]!.x - center.x)
      const after = steps.map((card, index) => places[index]!.x + card[4]!.x - center.x)
      const even = [0, 2, 4]
      const odd = [1, 3]

      for (const index of even) {
        expect(before[index]).toBeLessThan(-0.6 * width)
        expect(after[index]).toBeGreaterThan(0.6 * width)
      }
      for (const index of odd) {
        expect(before[index]).toBeGreaterThan(0.6 * width)
        expect(after[index]).toBeLessThan(-0.6 * width)
      }
      // A mitad del cruce las pares van por un carril y las impares por el otro, separados por más de un cuarto de carta: un paquete pasa por encima del otro.
      const height = (width * 614) / 421
      const middle = (index: number) => {
        const card = steps[index]!
        const time = (card[3]!.at + card[4]!.at) / 2
        return { x: places[index]!.x + at(card, time).x - center.x, y: places[index]!.y + at(card, time).y - center.y }
      }
      const gap = Math.min(...even.map((index) => rise * middle(index).y)) - Math.max(...odd.map((index) => rise * middle(index).y))
      expect(gap).toBeGreaterThan(0.2 * height)
    }
  })

  it.each(SIZES)('el centro de la mano no se corre (cartas de %i px): los paquetes, antes y después del cruce, y la pila quedan en el medio del abanico', (width) => {
    for (let count = 1; count <= 12; count += 1) {
      const { steps, center, places } = fan(count, width)
      // El medio de lo que ocupan las cartas en `ms`, relativo al centro del abanico.
      const drift = (ms: number) => {
        const xs = places.map((place, index) => place.x + at(steps[index]!, ms).x)
        return (Math.min(...xs) + Math.max(...xs)) / 2 - center.x
      }

      // Los dos paquetes armados (antes del cruce), ya cruzados (antes del riffle) y la pila golpeada contra la mesa.
      for (const ms of [HAND_RIFFLE.cross - 1, HAND_RIFFLE.dropFrom - 1, HAND_RIFFLE.knock + 5]) expect(Math.abs(drift(ms)), `${count} cartas, ${ms} ms`).toBeLessThan(0.01)
    }
  })

  it('las cartas caen al centro de a una, alternando lado, en el orden de la mano (la de arriba se dibuja encima: se intercalan sin z-index)', () => {
    const { steps } = fan(6, 68)
    const drops = steps.map((card) => card[5]!.at)

    expect(drops).toEqual([...drops].sort((a, b) => a - b))
    expect(new Set(drops).size).toBe(6)
  })
})
