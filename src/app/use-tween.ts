import { animate } from 'motion/mini'
import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react'

import { bezier, prefersReducedMotion } from './motion'

type Values = Record<string, string>

/** Cómo va: duración y espera (ms), curva (`EASE_*`) y, al montarse, de dónde sale (a partir de cómo queda); sin `from`, al montarse no se anima. */
export interface Tween {
  ms: number
  ease: string
  delay?: number
  from?: (to: Values) => Values
}

/** Si el elemento ya tiene su `ref` (lo usa para otra cosa), se le pasa: el `ref` que devuelve es ése. */
export interface TweenTarget<T> {
  target?: RefObject<T | null>
}

/**
 * Una transición hecha con `motion` en vez de CSS (2026-12-16; Gastón: nada de CSS pelado): cuando cambia `at` (lo que dicen las clases del elemento), las propiedades `props` van
 * de como estaban a como las dejan ahora sus clases; si llega otro cambio a mitad de camino, salen de donde iban (lo que se ve mientras anima). `motion` deja el último cuadro en
 * el `style`: se borra al terminar, así mandan las clases. Con movimiento reducido sólo cambia la opacidad; sin la Web Animations API (jsdom), salta. Devuelve el `ref`.
 */
export function useTween<T extends HTMLElement | SVGElement>(at: unknown, props: readonly string[], { ms, ease, delay = 0, from, target }: Tween & TweenTarget<T>) {
  const own = useRef<T>(null)
  const ref = target ?? own
  const last = useRef<Values | null>(null)
  const running = useRef<ReturnType<typeof animate> | null>(null)
  const go = useEffectEvent(() => {
    const element = ref.current

    if (!element) return
    const read = () => {
      const style = getComputedStyle(element)

      return Object.fromEntries(props.map((name) => [name, style.getPropertyValue(name)]))
    }
    const was = running.current ? read() : last.current

    running.current?.cancel()
    running.current = null
    for (const name of props) element.style.removeProperty(name)
    const to = read()
    const start = was ?? from?.(to)

    last.current = to
    if (!start || typeof element.animate !== 'function') return
    const moving = props.filter((name) => start[name] !== undefined && start[name] !== to[name] && (name === 'opacity' || !prefersReducedMotion()))

    if (!moving.length) return
    const run = animate(element, Object.fromEntries(moving.map((name) => [name, [start[name]!, to[name]!]])), { duration: ms / 1000, delay: delay / 1000, ease: bezier(ease) })

    running.current = run
    // Cortada a mitad de camino (otro cambio la reemplazó), `finished` se rechaza: la que sigue se encarga del estilo.
    run.finished.then(
      () => {
        if (running.current !== run) return
        running.current = null
        for (const name of moving) element.style.removeProperty(name)
      },
      () => {},
    )
  })

  useLayoutEffect(() => go(), [at])
  return ref
}
