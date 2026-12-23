// @vitest-environment jsdom
import { configureStore } from '@reduxjs/toolkit'
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it } from 'vitest'

import { PracticeHand, type HandCardData } from '../components/probability/PracticeHand'

afterEach(cleanup)

const store = configureStore({ reducer: { settings: (state = { handSize: 5, deckFormat: 'unlimited' as const }) => state } })

const cards = (count: number): HandCardData[] => Array.from({ length: count }, (_, index) => ({ id: `c${index}`, name: `Carta ${index}`, apiCard: null }))

function Hand({ count, vertical }: { count: number; vertical?: number }) {
  return (
    <Provider store={store}>
      <PracticeHand
        cards={cards(count)}
        sizeSlots={5}
        maxCardWidth={110}
        fanDegrees={2.2}
        glowOf={() => null}
        dimUnlit={false}
        muted={false}
        flash={null}
        targeted={new Set()}
        selectedId={null}
        getDeckRect={() => null}
        dealsFromDeck={() => false}
        getField={() => null}
        onReorder={() => undefined}
        onTap={() => undefined}
        onDragOver={() => undefined}
        onDrop={() => undefined}
        vertical={vertical}
      />
    </Provider>
  )
}

/** Dónde empieza (x) cada carta de la mano, de izquierda a derecha. */
const lefts = () =>
  screen.getAllByRole('listitem').map((item) => {
    const match = /translate3d\((-?[\d.]+)px/.exec(item.style.transform)

    return Number(match?.[1])
  })

describe('la mano en abanico', () => {
  it('al salir cartas, las que quedan se vuelven a centrar (la mano nunca queda corrida hacia un lado)', () => {
    // jsdom no mide: el ancho es el de reserva (340 px) y las cartas miden lo que da la mano inicial (5).
    const { rerender } = render(<Hand count={5} />)

    // El centro de la mano (entre el borde izquierdo de la primera y el derecho de la última) es el del contenedor, con 5, 4, 3, 2 y 1 cartas.
    const containerWidth = 340
    const widthOfCard = Math.min(110, containerWidth / (1 + 4 * 0.55))

    for (const count of [5, 4, 3, 2, 1]) {
      rerender(<Hand count={count} />)
      const xs = lefts()

      expect(xs).toHaveLength(count)
      expect((xs[0]! + xs[count - 1]! + widthOfCard) / 2).toBeCloseTo(containerWidth / 2, 1)
    }
  })
})

describe('la mano en abanico vertical (el celular acostado)', () => {
  /** Dónde empieza (y) cada carta, de arriba abajo, y si está derecha. */
  const tops = () =>
    screen.getAllByRole('listitem').map((item) => {
      const match = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px, 0(?:px)?\) rotate\((-?[\d.]+)deg\)/.exec(item.style.transform)

      return { x: Number(match?.[1]), y: Number(match?.[2]), angle: Number(match?.[3]) }
    })

  it('las cartas van de arriba abajo, derechas, centradas a lo alto de la columna y sin salirse', () => {
    // A 568 × 320: la columna tiene 224 px de alto y la carta 60 de ancho (88 de alto).
    for (const count of [7, 5, 2, 1]) {
      cleanup()
      render(<Hand count={count} vertical={224} />)
      const placed = tops()
      const cardHeight = 110 * 1.4612

      expect(placed.every((card) => card.angle === 0)).toBe(true)
      expect(placed.every((card, index) => index === 0 || card.y > placed[index - 1]!.y)).toBe(true)
      expect(placed[0]!.y).toBeGreaterThanOrEqual(0)
      if (count > 1) expect(placed.at(-1)!.y + cardHeight).toBeCloseTo(224, 0)
      else expect(placed[0]!.y).toBeCloseTo((224 - cardHeight) / 2, 0)
    }
    expect(screen.getByRole('list')).toHaveStyle({ height: '224px' })
    expect(screen.getByRole('list')).toHaveAttribute('data-axis', 'vertical')
  })
})
