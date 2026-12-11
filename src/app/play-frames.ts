import { animate } from 'motion/mini'

import { bezier } from './motion'

/**
 * Cuadros ya armados (`Keyframe[]`, con `offset` y la curva de cada tramo en `easing`, como los pedía `element.animate`) corridos con `animate` de `motion/mini`
 * (2026-12-11, Motion 3/5): el barajado, el reparto de la mano y los vuelos de las filas del tier list. `motion` pide una animación por propiedad, con sus cuadros, sus
 * momentos (`times`) y una curva por tramo (`ease`); sin curva, el tramo va de corrido (`linear`), como en la Web Animations API.
 */

export type Playing = ReturnType<typeof animate>

/** Los `offset` de los cuadros como los completa la Web Animations API: el primero en 0, el último en 1 y los que faltan, repartidos parejo entre sus vecinos. */
export function offsetsOf(frames: readonly Keyframe[]): number[] {
  const last = frames.length - 1
  const offsets = frames.map((frame, index) => frame.offset ?? (index === 0 ? 0 : index === last ? 1 : NaN))
  let known = 0

  for (let index = 1; index <= last; index++) {
    if (Number.isNaN(offsets[index])) continue
    for (let gap = known + 1; gap < index; gap++) offsets[gap] = offsets[known]! + ((offsets[index]! - offsets[known]!) * (gap - known)) / (index - known)
    known = index
  }

  return offsets
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

/**
 * Corre `frames` en `element` durante `ms`. Al terminar, `motion` deja el último cuadro escrito en el `style` del elemento; acá se vuelve a lo que tenía antes (`back`: otra
 * cosa, o `null` para dejar el último cuadro), así una carta que React ubica con su `style` queda donde React la puso. Cortada (`cancel`), no escribe nada. `done`, al terminar.
 */
export function playFrames(element: Element, frames: readonly Keyframe[], ms: number, { back, done }: { back?: (property: string, before: string) => string | null; done?: () => void } = {}): Playing {
  const style = (element as Partial<HTMLElement>).style
  const properties = [...new Set(frames.flatMap(Object.keys))].filter((key) => key !== 'offset' && key !== 'easing' && key !== 'composite')
  const before = properties.map((property) => style?.getPropertyValue(kebab(property)) ?? '')
  // `motion` avisa una vez por propiedad: se vuelve atrás cuando terminaron todas (cada una escribe su último cuadro al terminar).
  let left = properties.length

  return animate(element, Object.fromEntries(properties.map((property) => [property, frames.map((frame) => frame[property] ?? null)])), {
    duration: ms / 1000,
    times: offsetsOf(frames),
    ease: frames.map(({ easing }) => (easing?.startsWith('cubic-bezier') ? bezier(easing) : 'linear')),
    onComplete: () => {
      if (--left > 0) return
      properties.forEach((property, index) => {
        const value = back ? back(property, before[index]!) : before[index]!

        if (value !== null) style?.setProperty(kebab(property), value)
      })
      done?.()
    },
  })
}
