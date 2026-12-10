// @vitest-environment jsdom
import { act, cleanup, render, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FIRST_DEAL_MS, NEXT_DEAL_MS } from '../app/deal-flight'
import { dealStep, useRivalDeal } from '../app/rival-deal'
import { TheirHand } from '../components/duel/DuelTable'
import { THEIR_HAND_CARDS } from '../components/duel/their-hand'

// Gastón, 2026-12-10: «cuando un duelo inicia veo 5 cartas en la mano de mi rival y las que salen desde el mazo hacen la animación y terminan superponiéndose a esas 5». Antes de
// repartir no hay nada en las manos: cada carta aparece al llegar del mazo, de a una (medido en la app: 0 dorsos al empezar y de 1 en 1 hasta 5, sin fantasmas encima).

const motion = (reduced: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }))

beforeEach(() => {
  vi.useFakeTimers()
  motion(false)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('el reparto de la primera mano del rival', () => {
  it('el paso que sigue: la primera después de que se baraja el deck, las demás con el ritmo de la mesa; repartida (o con movimiento reducido), se ven todas', () => {
    expect(dealStep(0, 5, false)).toEqual({ next: 1, wait: FIRST_DEAL_MS })
    expect(dealStep(1, 5, false)).toEqual({ next: 2, wait: NEXT_DEAL_MS })
    expect(dealStep(5, 5, false)).toEqual({ next: Infinity, wait: 0 })
    expect(dealStep(0, 5, true)).toEqual({ next: Infinity, wait: 0 })
    // La mano todavía vacía (el núcleo no la repartió) espera; ya repartida, no hace nada más.
    expect(dealStep(0, 0, false)).toBeNull()
    expect(dealStep(Infinity, 6, false)).toBeNull()
  })

  it('empieza sin cartas y suma una por vez hasta la mano entera; el deck se baraja una sola vez, al empezar', () => {
    const onStart = vi.fn()
    const { result, rerender } = renderHook(({ count, restart }) => useRivalDeal(count, restart, onStart), { initialProps: { count: 0, restart: true } })

    expect(result.current).toBe(0)
    rerender({ count: 5, restart: false })
    expect(result.current).toBe(0)
    expect(onStart).toHaveBeenCalledTimes(1)
    act(() => void vi.advanceTimersByTime(FIRST_DEAL_MS))
    expect(result.current).toBe(1)
    // Lo que se ve: hasta las que hay (la mesa dibuja `min(repartidas, mano)`).
    const seen = [Math.min(result.current, 5)]

    for (let index = 0; index < 4; index++) {
      act(() => void vi.advanceTimersByTime(NEXT_DEAL_MS))
      seen.push(Math.min(result.current, 5))
    }
    expect(seen).toEqual([1, 2, 3, 4, 5])
    // Entera, el reparto se termina: los robos de después son jugadas, con sus vuelos.
    expect(result.current).toBe(Infinity)
    expect(onStart).toHaveBeenCalledTimes(1)
    // Un duelo que empieza de nuevo vuelve a repartir desde cero.
    rerender({ count: 0, restart: true })
    expect(result.current).toBe(0)
  })

  it('con movimiento reducido la mano aparece entera, sin reparto', () => {
    motion(true)
    const { result } = renderHook(() => useRivalDeal(5, false))

    expect(result.current).toBe(Infinity)
  })

  it('la mano que se reparte se marca (`data-dealing`) para que los vuelos de la mesa no manden otra carta encima, y sin repartir no se marca', () => {
    const { rerender } = render(<TheirHand count={0} dealFrom={() => null} />)

    expect(document.querySelector('[data-rival-drop="hand"]')?.getAttribute('data-dealing')).toBe('')
    expect(document.querySelectorAll(THEIR_HAND_CARDS)).toHaveLength(0)
    rerender(<TheirHand count={5} />)
    expect('dealing' in document.querySelector<HTMLElement>('[data-rival-drop="hand"]')!.dataset).toBe(false)
    expect(document.querySelectorAll(THEIR_HAND_CARDS)).toHaveLength(5)
  })
})
