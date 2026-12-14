// @vitest-environment jsdom
import { configureStore } from '@reduxjs/toolkit'
import { cleanup, render } from '@testing-library/react'
import '@testing-library/jest-dom'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEAL_EDGE_AT } from '../app/deal-flight'
import { PracticeHand, type HandCardData } from '../components/probability/PracticeHand'
import { fakeAnimation, framesOf } from './support/motion-calls'

const originalAnimate = Element.prototype.animate

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Element.prototype.animate = originalAnimate
})

const store = configureStore({ reducer: { settings: (state = { handSize: 5, deckFormat: 'unlimited' as const }) => state } })

const card: HandCardData = { id: 'c0', name: 'Carta', apiCard: null }

interface Call {
  element: Element
  keyframes: Keyframe[]
  options: KeyframeAnimationOptions
}

describe('repartir una carta desde el mazo', () => {
  it('el camino y el giro van en una sola animación (sin `composite: add`), la sombra en capas que se funden con `opacity` y el dorso con el mismo reloj', () => {
    const calls: Call[] = []

    Element.prototype.animate = function (this: Element, keyframes, options) {
      // `motion` (Motion 3/5) pide una animación por propiedad, con sus cuadros en listas: se leen como antes.
      calls.push({ element: this, keyframes: Array.isArray(keyframes) ? keyframes : framesOf(keyframes), options: options as KeyframeAnimationOptions })

      return { cancel() {}, finish() {}, addEventListener() {}, onfinish: null, oncancel: null } as unknown as Animation
    }

    const hand = (cards: HandCardData[]) => (
      <Provider store={store}>
        <PracticeHand
          cards={cards}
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
          dealsFromDeck={() => true}
          getField={() => null}
          onReorder={() => undefined}
          onTap={() => undefined}
          onDragOver={() => undefined}
          onDrop={() => undefined}
        />
      </Provider>
    )

    // La mano ya está montada cuando llega la carta (como en la mesa): la carta que se reparte se monta después.
    const { rerender } = render(hand([]))
    rerender(hand([card]))

    const element = document.querySelector('[data-card-id="c0"]')!
    const onCard = calls.filter((call) => call.element === element)
    // El camino y el giro 3D son la misma animación (`transform`, muestreada) y ninguna va en `add`: dos animaciones de `transform` sumadas no se componen en la GPU.
    expect(onCard.some((call) => call.options.composite === 'add')).toBe(false)
    const path = onCard.find((call) => call.keyframes.some((frame) => frame.transform !== undefined))!
    // Nada anima `box-shadow` (corre en el hilo principal): la sombra son capas fijas, hijas de la carta, que sólo animan su opacidad con el reloj del vuelo.
    expect(calls.some((call) => call.keyframes.some((frame) => frame.boxShadow !== undefined))).toBe(false)
    const shadows = calls.filter((call) => call.element.parentElement === element && call.element.hasAttribute('data-deal-shadow'))
    const back = calls.find((call) => call.element !== element && call.element.hasAttribute('data-back'))!

    expect(path.keyframes.every((frame) => String(frame.transform).includes('rotateY'))).toBe(true)
    // De canto, el giro salta de 90 a −90 en el mismo instante: dos cuadros con el mismo offset.
    const edge = path.keyframes.filter((frame) => frame.offset !== undefined && Math.abs(Number(frame.offset) - DEAL_EDGE_AT) < 0.001)

    expect(edge.map((frame) => /rotateY\((-?\d+(?:\.\d+)?)deg\)/.exec(String(frame.transform))![1])).toEqual(['90', '-90'])
    // La de la carta en el aire y la suya, que vuelve al apoyarse.
    expect(shadows).toHaveLength(2)
    for (const shadow of shadows) {
      expect(shadow.keyframes.every((frame) => Object.keys(frame).every((key) => ['offset', 'easing', 'opacity'].includes(key)))).toBe(true)
      expect(shadow.options.duration).toBe(path.options.duration)
    }

    // El dorso se cambia por la cara al quedar de canto, con el mismo reloj que el vuelo, y no queda colgado en la carta (`motion` la corta al terminar y al llegar se esconde).
    expect(back.options).toMatchObject({ duration: path.options.duration })
    expect(back.keyframes.find((frame) => frame.offset === DEAL_EDGE_AT && frame.opacity === 0)).toBeDefined()
  })

  it('la carta buscada que el barajado de la mano corta al aterrizar no queda de dorso: el dorso se esconde al terminar su giro', () => {
    // Lunalight Gold Leo: busca, revela y baraja la mano. El barajado espera a que la carta aterrice y su `transform` corta el vuelo sin `done` (`motion` lo para antes de
    // su `finish`); el dorso, que nadie corta, termina igual. Antes, al terminar, volvía a verse: tu propia carta, de dorso en tu mano.
    const animations: Array<{ element: Element; animation: Animation }> = []

    Element.prototype.animate = function (this: Element) {
      const animation = fakeAnimation()

      animations.push({ element: this, animation })
      return animation
    }

    const hand = (cards: HandCardData[]) => (
      <Provider store={store}>
        <PracticeHand
          cards={cards}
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
          dealsFromDeck={() => true}
          getField={() => null}
          onReorder={() => undefined}
          onTap={() => undefined}
          onDragOver={() => undefined}
          onDrop={() => undefined}
        />
      </Provider>
    )

    const { rerender } = render(hand([]))
    rerender(hand([card]))

    const element = document.querySelector<HTMLElement>('[data-card-id="c0"]')!
    const backElement = element.querySelector<HTMLElement>('[data-back]')!
    const flip = animations.find((item) => item.element === backElement)!.animation

    expect(backElement.style.display).toBe('')
    // Sólo termina el dorso: el vuelo de la carta no avisa nunca.
    flip.onfinish?.call(flip, new Event('finish') as AnimationPlaybackEvent)

    expect(backElement.style.display).toBe('none')
    expect(element.querySelectorAll('[data-deal-shadow]')).toHaveLength(0)
    expect(element.style.overflow).toBe('')
  })
})
