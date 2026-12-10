import { useEffect, useRef, useState } from 'react'

import { FIRST_DEAL_MS, NEXT_DEAL_MS } from './deal-flight'
import { prefersReducedMotion } from './motion'

/**
 * El paso que sigue del reparto de la primera mano del rival (duelo automático), con el ritmo de la tuya (`PracticeMat`, `dealt`): su deck se baraja y, `FIRST_DEAL_MS` después, aparece una
 * carta cada `NEXT_DEAL_MS`. `dealt`: cuántas se ven (`Infinity`: repartida, se ven todas). null: nada que hacer (repartida, o la mano todavía vacía: el núcleo no la repartió). Con
 * movimiento reducido, o ya repartidas las `count`, se termina de una. Puro: lo usa `useRivalDeal`.
 */
export function dealStep(dealt: number, count: number, reduced: boolean): { next: number; wait: number } | null {
  if (dealt === Infinity || count === 0) return null
  if (reduced || dealt >= count) return { next: Infinity, wait: 0 }

  return { next: dealt + 1, wait: dealt === 0 ? FIRST_DEAL_MS : NEXT_DEAL_MS }
}

/**
 * Cuántas cartas de la mano del rival se ven mientras se reparte su primera mano (`Infinity` cuando terminó). Gastón (2026-12-10): mientras se reparten las primeras 5 no hay nada en la mano;
 * cada carta aparece al llegar del mazo, de a una (el vuelo lo hace `TheirHand` con `dealFrom`). `restart` (el duelo que empieza de nuevo) vuelve a cero; `onStart`, cuando sale la primera.
 */
export function useRivalDeal(count: number, restart: boolean, onStart?: () => void): number {
  const [dealt, setDealt] = useState(0)
  // Si la mano cambia mientras espera la primera, la espera vuelve a empezar, pero el deck se baraja una sola vez.
  const started = useRef(false)

  if (restart && dealt !== 0) setDealt(0)
  useEffect(() => {
    if (dealt === 0 && restart) started.current = false
    const step = dealStep(dealt, count, prefersReducedMotion())

    if (!step) return
    if (step.wait === 0) {
      setDealt(step.next)
      return
    }
    if (dealt === 0 && !started.current) {
      started.current = true
      onStart?.()
    }
    const timer = window.setTimeout(() => setDealt(step.next), step.wait)

    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onStart` no cambia lo que se reparte
  }, [dealt, count, restart])

  return dealt
}
