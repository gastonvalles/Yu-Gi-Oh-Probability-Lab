import { animate } from 'motion/mini'

import { bezier } from './motion'

/**
 * Cuadros ya armados (`Keyframe[]`, con `offset` y la curva de cada tramo en `easing`, como los pedía `element.animate`) corridos con `animate` de `motion/mini`
 * (2026-12-11, Motion 3/5): el barajado, el reparto de la mano y los vuelos de las filas del tier list. `motion` pide una animación por propiedad, con sus cuadros, sus
 * momentos (`times`) y una curva por tramo (`ease`); sin curva, el tramo va de corrido (`linear`), como en la Web Animations API.
 */

export type Playing = ReturnType<typeof animate>

/** Los `offset` de los cuadros como los completa la Web Animations API: el último en 1, el primero en 0 (si hay uno solo, va al final, desde lo que se ve) y los que faltan, repartidos parejo entre sus vecinos. */
export function offsetsOf(frames: readonly Keyframe[]): number[] {
  const last = frames.length - 1
  const offsets = frames.map((frame, index) => frame.offset ?? (index === last ? 1 : index === 0 ? 0 : NaN))
  let known = 0

  for (let index = 1; index <= last; index++) {
    if (Number.isNaN(offsets[index])) continue
    for (let gap = known + 1; gap < index; gap++) offsets[gap] = offsets[known]! + ((offsets[index]! - offsets[known]!) * (gap - known)) / (index - known)
    known = index
  }

  return offsets
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

/** Una curva de la Web Animations API (`linear` o una de Bézier) como la pide `motion`. Otra (`steps(…)`, `ease-out`) no tiene equivalente exacto: se arma con cuadros. */
const easeOf = (easing = 'linear') => (easing.startsWith('cubic-bezier') ? bezier(easing) : 'linear')

/**
 * Lo que `element.animate` pedía aparte de la duración: la espera (`delay`, ms), la curva de toda la animación (`easing`), las vueltas (`iterations`) y si en la espera ya
 * muestra el primer cuadro (`fill: 'backwards'`; si no, se ve lo de antes, como sin `fill`).
 */
export interface FrameTiming {
  delay?: number
  easing?: string
  iterations?: number
  fill?: 'backwards'
  /** Ida y vuelta (`alternate`). */
  alternate?: boolean
  /** La curva va en cada tramo, como `animation-timing-function` de CSS (el tramo sin curva propia lleva `easing`), y no en toda la vuelta. */
  perSegment?: boolean
  /** `::before` o `::after`: anima esa capa (no tiene `style`: no se escribe nada; sin `back` que la deje, al terminar se corta y vuelve a su CSS). */
  pseudoElement?: string
}

export interface PlayOptions extends FrameTiming {
  /** A qué vuelve cada propiedad al terminar (`before`: lo que tenía en su `style` al arrancar; `null`: queda el último cuadro). */
  back?: (property: string, before: string) => string | null
  /** Al terminar, después de volver. */
  done?: () => void
}

/**
 * Corre `frames` en `element` durante `ms` (cada vuelta). Al terminar, `motion` deja el último cuadro escrito en el `style` del elemento; acá se vuelve a lo que tenía antes
 * (`back`: otra cosa, o `null` para dejar el último cuadro), así una carta que React ubica con su `style` queda donde React la puso, como con la Web Animations API sin
 * `fill`. Cortada (`cancel`), no escribe nada. Durante la espera (`delay`) se ve lo de antes, como sin `fill` (`motion` rellena para los dos lados: se le saca el de atrás),
 * salvo con `fill: 'backwards'`. `done`, al terminar. Ojo: otra animación de `motion` de la misma propiedad en el mismo elemento corta esta (la deja donde iba, sin `done`).
 */
export function playFrames(element: Element, frames: readonly Keyframe[], ms: number, { back, done, delay = 0, easing, iterations = 1, fill, alternate, perSegment, pseudoElement }: PlayOptions = {}): Playing {
  const style = pseudoElement ? undefined : (element as Partial<HTMLElement>).style
  const properties = [...new Set(frames.flatMap(Object.keys))].filter((key) => key !== 'offset' && key !== 'easing' && key !== 'composite')
  const before = properties.map((property) => style?.getPropertyValue(kebab(property)) ?? '')
  const offsets = offsetsOf(frames)
  // Con curva por tramo, la de toda la animación no puede ir además: `motion` pone una u otra.
  const segments = perSegment || frames.some((frame) => frame.easing)
  const segmentEase = (own?: string) => easeOf(own ?? (perSegment ? easing : undefined))
  // `motion` avisa una vez por propiedad: se vuelve atrás cuando terminaron todas (cada una escribe su último cuadro al terminar).
  let left = properties.length
  const onComplete = () => {
    if (--left > 0) return
    let keep = false

    properties.forEach((property, index) => {
      const value = back ? back(property, before[index]!) : before[index]!

      if (value === null) keep = true
      else style?.setProperty(kebab(property), value)
    })
    // Una capa `::before`/`::after` queda en su último cuadro hasta que se corta la animación.
    if (pseudoElement && !keep) playing.cancel()
    done?.()
  }
  const values: Record<string, (string | number | null)[]> = {}
  const timing: Record<string, object> = {}

  // Cada propiedad, con sus cuadros: uno que no la nombra no la toca (se interpola entre los que sí, como en la Web Animations API). Sin cuadro al principio, sale de lo
  // que se ve (`null`: `motion` lo lee); sin cuadro al final, vuelve a eso.
  for (const property of properties) {
    const own = frames.flatMap((frame, index) => (frame[property] === undefined ? [] : [{ value: frame[property] as string | number, at: offsets[index]!, easing: frame.easing }]))

    // Sin cuadro al principio, `motion` lee lo que se ve; en una capa `::before`/`::after` no puede (lee el elemento): se lee acá.
    if (own[0]!.at > 0) own.unshift({ value: pseudoElement ? getComputedStyle(element, pseudoElement).getPropertyValue(kebab(property)) : (null as unknown as string), at: 0, easing: undefined })
    if (own.at(-1)!.at < 1) own.push({ value: getComputedStyle(element, pseudoElement).getPropertyValue(kebab(property)), at: 1, easing: undefined })
    values[property] = own.map(({ value }) => value)
    timing[property] = {
      duration: ms / 1000,
      delay: delay / 1000,
      repeat: iterations - 1,
      ...(alternate && { repeatType: 'reverse' }),
      ...(pseudoElement && { pseudoElement }),
      times: own.map(({ at }) => at),
      ease: segments ? own.map((frame) => segmentEase(frame.easing)) : easeOf(easing),
      onComplete,
    }
  }

  const playing = animate(element, values, timing)

  if (delay > 0 && fill !== 'backwards') for (const each of nativeOf(playing)) each.effect?.updateTiming?.({ fill: 'forwards' })

  return playing
}

/** Las animaciones de la Web Animations API que corre `motion` (una por propiedad). */
export function nativeOf(playing: Playing): Animation[] {
  const group = playing as unknown as { animations?: Array<{ animation?: Animation }> }

  return (group.animations ?? []).flatMap(({ animation }) => (animation ? [animation] : []))
}
