import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'

import { EASE_SNAP, UI_ANIMATION_MS, animationsOf, asTransition, flying, prefersReducedMotion } from './motion'
import { nativeOf, playFrames, type Playing } from './play-frames'
import { useTween } from './use-tween'

const LIFT_PROPS = ['translate', 'scale'] as const
const turnOf = (sideways: boolean) => (sideways ? 'rotate(90deg)' : 'rotate(0deg)')

/**
 * Una carta de la mesa (la práctica y el duelo) con `motion` en vez de transiciones de CSS (2026-12-18; Gastón: nada de CSS pelado). Con el mouse encima se eleva (`data-lift`, que
 * pone `CARD_HOVER`; no con el dedo, ni arrastrada, ni con el movimiento reducido) y al elevarse o bajar, y al levantarse con el menú (`selected`), `translate` y `scale` van con
 * `motion`. En defensa o boca abajo se acuesta: al cambiar (`sideways`) gira con `motion` desde donde estaba, y para quien la anima encima (el giro al darla vuelta, un vuelo)
 * cuenta como su transición (`asTransition`). Si ya vuela, aterriza acostada o parada: no gira aparte. Devuelve si se eleva y lo que va en la carta para saber si el mouse está encima.
 */
export function useTableCard(ref: RefObject<HTMLElement | null>, { sideways, selected = false, dragging = false }: { sideways: boolean; selected?: boolean; dragging?: boolean }) {
  const [hovered, setHovered] = useState(false)
  const lift = hovered && !selected && !dragging && !prefersReducedMotion()
  const posed = useRef(sideways)
  const turning = useRef<Playing | null>(null)

  useTween(`${lift}:${selected}`, LIFT_PROPS, { ms: UI_ANIMATION_MS, ease: EASE_SNAP, target: ref })

  useLayoutEffect(() => {
    if (posed.current === sideways) return
    posed.current = sideways
    const element = ref.current

    if (!element || typeof element.animate !== 'function' || prefersReducedMotion()) return
    const ours = turning.current ? nativeOf(turning.current) : []
    const animations = animationsOf(element).filter((running) => !ours.includes(running))

    if (flying(element, animations)) return
    const start = ours.some((running) => running.playState === 'running') ? getComputedStyle(element).transform : turnOf(!sideways)

    turning.current?.cancel()
    const run = playFrames(element, [{ transform: start }, { transform: turnOf(sideways) }], UI_ANIMATION_MS, {
      easing: EASE_SNAP,
      done: () => {
        if (turning.current === run) turning.current = null
      },
    })

    for (const animation of nativeOf(run)) asTransition(animation)
    turning.current = run
  }, [sideways])

  return {
    lift,
    hover: {
      onPointerEnter: (event: PointerEvent) => setHovered(event.pointerType !== 'touch'),
      onPointerLeave: () => setHovered(false),
    },
  }
}
