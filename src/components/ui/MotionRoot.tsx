import { LazyMotion, MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'

/** Las funciones de animación bajan aparte, después del primer pintado (`motion-features.ts`). */
const loadFeatures = () => import('../../app/motion-features').then((features) => features.default)

/**
 * La raíz de `motion` (`docs/movimiento.md`): se anima con `m.*`, nunca con `motion.*` (`strict` lo frena; `motion.*` baja sus funciones por su cuenta y suma peso).
 * Con movimiento reducido (`reducedMotion="user"`), `motion` deja quieto lo que se traslada o escala y anima sólo la opacidad.
 */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  )
}
