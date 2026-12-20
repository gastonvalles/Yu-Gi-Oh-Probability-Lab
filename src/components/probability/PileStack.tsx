import { memo } from 'react'

import { PILE_LAYER_DIM, PILE_LAYER_PCT, CARD_BACK, pileDepth } from './practice-styles'

/**
 * La carta de arriba de una casilla de pila (el Extra, el GY, los desterrados, el deck del duelo), recortada. Va después de `PileStack` y a la misma altura que sus capas de dorso
 * (`CARD_BACK` es `z-1`), así la tapa: sin el `z-1`, las capas le quedaban encima y un péndulo boca arriba en el Extra se veía de dorso (card #4 del Sprint 1). Vive acá y no en
 * `practice-styles` porque ese archivo también va en el inicio, que está en su tope de peso.
 */
export const PILE_TOP = 'absolute inset-0 z-1 overflow-hidden'

/**
 * El volumen de una pila de cartas (el deck y el Extra): capas de dorso, una por cada seis cartas (hasta 8), cada una un poco más abajo y más oscura que la de arriba, como
 * los cantos de un mazo. Un deck de 40 se ve más grueso que uno de 15 y se va afinando al robar. Asoman debajo de la pila, en perspectiva con el campo (Gastón, 2026-10-19: el deck del rival no estaba en perspectiva): el canto que se ve es el de abajo, el que mira a quien juega, también en las pilas del rival. Va antes que la carta de arriba, que las tapa; sin cartas, no hay nada.
 */
export const PileStack = memo(function PileStack({ count }: { count: number }) {
  const depth = pileDepth(count)

  if (depth === 0) {
    return null
  }

  return (
    // El brillo de la casilla (su `box-shadow`: se puede usar, se activa, la señalan) se pinta debajo de sus hijos, y las capas que asoman le tapaban el borde de abajo: se repite en una caja
    // del alto de la pila entera, debajo de las capas, así rodea la pila completa (heredado: el mismo color y el mismo grosor).
    <span aria-hidden="true" data-pile-edge className="pointer-events-none absolute inset-0 [box-shadow:inherit]">
      <span data-pile-glow className="absolute inset-x-0 top-0 [box-shadow:inherit]" style={{ bottom: `-${depth * PILE_LAYER_PCT}%` }} />
      {Array.from({ length: depth }, (_, index) => {
        // La más lejana primero: cada capa nueva va encima de la anterior.
        const layer = depth - index

        return <span key={layer} className={CARD_BACK} style={{ transform: `translateY(${layer * PILE_LAYER_PCT}%)`, filter: `brightness(${1 - layer * PILE_LAYER_DIM})` }} />
      })}
    </span>
  )
})
