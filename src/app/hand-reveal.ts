import { useEffect, useState } from 'react'

import { prefersReducedMotion } from './motion'

/**
 * Revelar cartas de la mano del rival (Gastón: «debería revelarse en la mano del oponente dando vuelta la carta»): la carta gira en su lugar de dorso a cara, sin
 * carta grande ni visor; varias, una tras otra. Se queda boca arriba `HAND_REVEAL_MS` y vuelve a dorso (en el automático, lo que sigue siendo público se queda boca
 * arriba con su aro: `publicInHand`). El giro lo dibuja `TheirHand` (`turn`); con movimiento reducido, un fundido corto. Lo que no entra en esto (el deck, el Extra, lo
 * colocado, o una mano de más de `HAND_TURN_MAX`, que no se dibuja entera) sigue como antes: la carta grande o el visor.
 */

/** El giro de una carta: el mismo tiempo que dar vuelta una carta en la mesa (`FLIP_MS` de la mesa), con una sola curva de punta a punta. */
export const HAND_TURN_MS = 380
/** Entre el giro de una carta y el de la siguiente. */
export const HAND_TURN_STAGGER_MS = 80
/** Con movimiento reducido: un fundido, todas juntas. */
export const HAND_TURN_FADE_MS = 150
/** Cuánto se queda boca arriba, contado desde que empieza a girar: lo que se deja para leer lo que muestra el rival (`RIVAL_READ_MS` del duelo). */
export const HAND_REVEAL_MS = 3000
/** Las cartas que dibuja la mano del rival (`TheirHand`): con más, la que se revela podría no verse. */
export const HAND_TURN_MAX = 12

/** Lo que se revela de una mano: `key` es nuevo con cada revelación (la misma carta revelada dos veces vuelve a girar). */
export interface HandReveal {
  key: number
  ids: readonly string[]
}

/** Lo que gira ahora: hacia la cara (`up`) al revelarse o hacia el dorso (`down`) al terminar. */
export interface HandTurn extends HandReveal {
  to: 'up' | 'down'
}

/** Si lo revelado se da vuelta en la mano: todo está en ella y la mano se dibuja entera. Si no, va como antes (la carta grande o el visor). */
export function turnsInHand(hand: readonly string[], ids: readonly string[]): boolean {
  return ids.length > 0 && hand.length <= HAND_TURN_MAX && ids.every((id) => hand.includes(id))
}

/** Cuánto tarda en girar todo lo revelado (el escalonado incluido). Con movimiento reducido, el fundido de todas juntas. */
export function turnSpanMs(count: number, reduced: boolean): number {
  return reduced ? HAND_TURN_FADE_MS : HAND_TURN_MS + HAND_TURN_STAGGER_MS * Math.max(0, count - 1)
}

/** El lugar en el abanico de cada carta que gira, de izquierda a derecha (el orden del escalonado). Lo que ya no está en la mano no gira. */
export function turnIndices(hand: readonly string[], ids: readonly string[]): number[] {
  return hand.flatMap((id, index) => (ids.includes(id) ? [index] : []))
}

/**
 * El ciclo de una revelación: gira hacia la cara al llegar (una `key` nueva), se queda `HAND_REVEAL_MS` y gira hacia el dorso; terminado el giro, `null`. Lo que ya
 * estaba al montarse no gira (volver a la mesa no repite lo visto).
 */
export function useHandReveal(reveal: HandReveal | null): HandTurn | null {
  const [turn, setTurn] = useState<HandTurn | null>(null)
  const [heard, setHeard] = useState(reveal?.key)

  if (reveal?.key !== heard) {
    setHeard(reveal?.key)
    if (reveal && reveal.ids.length > 0) setTurn({ key: reveal.key, ids: reveal.ids, to: 'up' })
  }
  useEffect(() => {
    if (!turn) return
    const wait = turn.to === 'up' ? HAND_REVEAL_MS : turnSpanMs(turn.ids.length, prefersReducedMotion())
    const timer = window.setTimeout(() => setTurn((current) => (current !== turn ? current : turn.to === 'up' ? { ...turn, to: 'down' } : null)), wait)

    return () => window.clearTimeout(timer)
  }, [turn])

  return turn
}
