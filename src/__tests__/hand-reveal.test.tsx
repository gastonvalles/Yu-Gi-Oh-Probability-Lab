// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { HAND_REVEAL_MS, HAND_TURN_FADE_MS, HAND_TURN_MAX, HAND_TURN_MS, HAND_TURN_STAGGER_MS, turnIndices, turnSpanMs, turnsInHand, useHandReveal, type HandReveal } from '../app/hand-reveal'

// Revelar de la mano: la carta gira en la mano del rival, sin carta grande ni visor; lo demás (el deck, lo colocado, una mano que no se dibuja entera) sigue como antes.

const reduced = (on: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: on && query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('revelar de la mano', () => {
  it('gira en la mano sólo si todo sale de ella y la mano se dibuja entera (hasta 12)', () => {
    const hand = ['c1', 'c2', 'c3']

    expect(turnsInHand(hand, ['c2'])).toBe(true)
    expect(turnsInHand(hand, ['c3', 'c1'])).toBe(true)
    // Algo que no está en su mano (su deck, lo colocado): como antes.
    expect(turnsInHand(hand, ['c2', 'c9'])).toBe(false)
    expect(turnsInHand(hand, [])).toBe(false)
    // 13 cartas: la mano no se dibuja entera.
    const big = Array.from({ length: HAND_TURN_MAX + 1 }, (_, index) => `c${index}`)
    expect(turnsInHand(big.slice(0, HAND_TURN_MAX), ['c0'])).toBe(true)
    expect(turnsInHand(big, ['c0'])).toBe(false)
  })

  it('gira de izquierda a derecha, escalonado; con movimiento reducido, un fundido de todas juntas', () => {
    expect(turnIndices(['c1', 'c2', 'c3', 'c4'], ['c4', 'c2'])).toEqual([1, 3])
    expect(turnIndices(['c1'], ['c9'])).toEqual([])
    expect(turnSpanMs(1, false)).toBe(HAND_TURN_MS)
    expect(turnSpanMs(3, false)).toBe(HAND_TURN_MS + 2 * HAND_TURN_STAGGER_MS)
    expect(turnSpanMs(3, true)).toBe(HAND_TURN_FADE_MS)
    expect(HAND_TURN_FADE_MS).toBe(150)
    expect(HAND_TURN_STAGGER_MS).toBe(80)
  })

  it.each([false, true])('una revelación nueva gira hacia la cara, se queda ~3 s y vuelve al dorso (movimiento reducido: %s)', (lessMotion) => {
    vi.useFakeTimers()
    reduced(lessMotion)
    const { result, rerender } = renderHook(({ reveal }: { reveal: HandReveal | null }) => useHandReveal(reveal), { initialProps: { reveal: null as HandReveal | null } })

    expect(result.current).toBeNull()
    rerender({ reveal: { key: 1, ids: ['c2', 'c3'] } })
    expect(result.current).toEqual({ key: 1, ids: ['c2', 'c3'], to: 'up' })
    // La misma revelación otra vez (llegó su nombre) no la reinicia.
    act(() => void vi.advanceTimersByTime(HAND_REVEAL_MS - 10))
    rerender({ reveal: { key: 1, ids: ['c2', 'c3'] } })
    expect(result.current?.to).toBe('up')
    act(() => void vi.advanceTimersByTime(10))
    expect(result.current).toEqual({ key: 1, ids: ['c2', 'c3'], to: 'down' })
    act(() => void vi.advanceTimersByTime(turnSpanMs(2, lessMotion)))
    expect(result.current).toBeNull()
    // Otra revelación (otra clave) vuelve a girar.
    rerender({ reveal: { key: 2, ids: ['c2'] } })
    expect(result.current).toEqual({ key: 2, ids: ['c2'], to: 'up' })
  })

  it('lo que ya estaba revelado al montarse no gira (volver a la mesa no repite lo visto)', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useHandReveal({ key: 5, ids: ['c1'] }))

    expect(result.current).toBeNull()
  })
})
