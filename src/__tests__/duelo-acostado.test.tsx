// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import type { DuelConnect } from '../app/use-duel'
import { PHONE_LANDSCAPE_MEDIA_QUERY } from '../app/use-media-query'
import { COMPACT_FIELD_MEDIA_QUERY, landscapeDuelLayout } from '../components/probability/compact-field'
import { createMemoryRoom, type MemoryRoom } from './support/memory-room'
import { asSocket, createDuelHarness, phaseChip } from './support/duel-screen-harness'
import { css } from './support/css-value'

/**
 * El duelo con el celular acostado (card #5, diseño B: Gastón, 2026-12-23, «dale, tomá tus propias recomendaciones»): el campo a todo el alto al centro, la mano del rival en abanico vertical en la
 * columna de la izquierda (con la barra arriba y lo de pocas veces abajo) y la tuya en la de la derecha (con tu chapa, deshacer y los pasos abajo). Todo en lugares fijos: un aviso no corre nada.
 */
vi.setConfig({ testTimeout: 20_000 })

vi.mock('../ygoprodeck', () => ({ fetchCardsByIds: vi.fn(async () => []), fetchCardArts: vi.fn(async () => []) }))
vi.mock('../components/deck-mode/lazy-steps', async (importOriginal) => ({ ...(await importOriginal<typeof import('../components/deck-mode/lazy-steps')>()), LazyLifeCalculatorScreen: (await import('../components/life/LifeCalculatorScreen')).LifeCalculatorScreen }))

let memory: MemoryRoom
let connect: DuelConnect

const { flush, openTable, startDuel } = createDuelHarness(() => ({ memory, connect }))
const lying = (query: string) => ({ matches: query === COMPACT_FIELD_MEDIA_QUERY || query === PHONE_LANDSCAPE_MEDIA_QUERY || query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false })

beforeEach(() => {
  memory = createMemoryRoom()
  connect = () => asSocket(memory.join())
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '#duel')
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.scrollIntoView = () => {}
  window.matchMedia = lying as unknown as typeof window.matchMedia
  const size = { width: window.innerWidth, height: window.innerHeight }
  Object.assign(window, { innerWidth: 844, innerHeight: 390 })
  onTestFinished(() => {
    Object.assign(window, { innerWidth: size.width, innerHeight: size.height })
  })
})

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe('el duelo con el celular acostado', () => {
  it('el campo, las dos manos y las puntas de botones van en sus lugares fijos de `landscapeDuelLayout`, y un aviso (sobre el borde de arriba del campo) no corre nada', () => {
    const { host, guest } = startDuel()
    openTable(host, guest)
    const layout = landscapeDuelLayout(844, 390, { tilted: true })
    const [mover] = phaseChip(host).hasAttribute('disabled') ? [guest, host] : [host, guest]
    const table = within(mover.container)
    const field = () => table.getByLabelText('Campo')
    const hand = () => mover.container.querySelector<HTMLElement>('[data-drop="hand"][data-axis="vertical"]')!
    const theirs = () => mover.container.querySelector<HTMLElement>('[data-rival-drop="hand"][data-axis="vertical"]')!
    const geometry = () => ({ field: [field().style.left, field().style.top, field().style.width, field().style.height], hand: hand().parentElement!.getAttribute('style'), theirs: theirs().parentElement!.getAttribute('style') })
    const before = geometry()

    // El campo: absoluto, centrado y a todo el alto (en 3D, su caja sube lo que baja la perspectiva).
    expect(field().style.position).toBe('absolute')
    expect(css(field().style.left)).toBe(css(`${layout.fieldLeft}px`))
    expect(css(field().style.top)).toBe(css(`${layout.fieldBoxTop}px`))
    expect(css(field().style.width)).toBe(css(`${layout.fieldWidth}px`))
    // Tu mano: en abanico vertical, en la columna de la derecha, de arriba hasta tu chapa.
    const mine = hand().parentElement!
    expect(mine.style.position).toBe('absolute')
    expect(css(mine.style.left)).toBe(css(`${layout.mineLeft}px`))
    expect(css(mine.style.height)).toBe(css(`${layout.mineFanHeight}px`))
    // La del rival: en abanico vertical en la de la izquierda, entre las dos puntas de botones.
    expect(css(theirs().style.height)).toBe(css(`${layout.rivalFanHeight}px`))
    // La barra, en la columna de la izquierda: arriba ≡ y el reloj, y la chapa del rival; abajo salir y el chat.
    const bar = mover.container.querySelector<HTMLElement>('[data-bar-side]')!
    expect(bar).not.toBeNull()
    expect(css(bar.parentElement!.style.width)).toBe(css(`${layout.column}px`))
    expect(within(bar).getByRole('button', { name: /^Salir del duelo/ })).toBeInTheDocument()
    // Abajo a la derecha, tu chapa con deshacer; nada de eso en la columna de la izquierda.
    const seat = mover.container.querySelector<HTMLElement>('[data-mat-seat]')!
    expect(within(seat).getByRole('button', { name: 'Deshacer' })).toBeInTheDocument()
    expect(within(bar).queryByRole('button', { name: 'Deshacer' })).toBeNull()

    // Un aviso va sobre el borde de arriba del campo, sin mover nada.
    fireEvent.click(phaseChip(mover))
    fireEvent.click(screen.getByRole('menuitem', { name: /Battle Phase/ }))
    flush()
    const top = mover.container.querySelector<HTMLElement>('[data-mat-line]')!
    expect(top.querySelector('[data-lane="passAsking"]')).not.toBeNull()
    expect(css(top.style.top)).toBe(css(`${layout.fieldTop}px`))
    expect(geometry()).toEqual(before)
  })
})
