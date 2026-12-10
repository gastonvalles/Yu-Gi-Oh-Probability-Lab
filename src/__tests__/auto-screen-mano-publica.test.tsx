// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { describe, expect, it, vi } from 'vitest'

import { LOCATION as L } from '../app/auto/protocol'
import { setMatMenus } from '../app/mat-menus'
import type { WireAct } from '../app/mat-public'
import { replayMat } from '../app/practice-mat'
import { FLIGHT_MS } from '../app/use-card-flights'
import { fakeSession, pos } from './support/auto-session-fake'
import { core, dispatches, renderAuto } from './support/auto-screen-harness'

// La mano del rival, de dorso salvo lo que es de conocimiento público (`Adapter.publicInHand`): se ve boca arriba con un aro que late, se abre al tocarla y se pierde al barajar su mano.

const HAND = ['c2', 'c3', 'c4']
// Una mano de 13: no se dibuja entera, así que lo que se revela de ella va al visor, como antes (`HAND_TURN_MAX`).
const BIG_HAND = [...HAND, ...Array.from({ length: 10 }, (_, index) => `c${20 + index}`)]

describe('auto-screen · la mano del rival', () => {
  it('lo público va boca arriba con su aro y se abre al tocarlo; lo oculto no se ve ni se filtra; al barajar vuelve de dorso', () => {
    const fake = fakeSession()

    renderAuto(fake)
    const setHand = () => core(() => fake.set({ theirs: { ...fake.getSnapshot().theirs, hand: HAND } }))
    const hand = () => screen.getByLabelText(/^Mano del rival:/)

    setHand()
    expect(hand()).toHaveAccessibleName('Mano del rival: 3')
    expect(hand().querySelector('[data-public]')).toBeNull()

    // Se mostró la del lugar 1 (c2 = Ash Blossom): boca arriba y con aro; las otras dos siguen de dorso, sin nombre en ningún lado.
    fake.publicHand.set('c2', 100)
    core(() => fake.set({}))
    expect(hand()).toHaveAccessibleName('Mano del rival: 3, a la vista: Ash Blossom')
    expect(hand().querySelectorAll('[data-public]')).toHaveLength(1)
    expect(within(hand()).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Ash Blossom'])
    expect([...hand().querySelectorAll('[title]')].map((item) => item.getAttribute('title'))).toEqual(['Ash Blossom'])
    expect(hand().textContent).not.toContain('Nibiru')

    // Tocarla abre su detalle.
    fireEvent.click(within(hand()).getByRole('button', { name: 'Ash Blossom' }))
    expect(screen.getByRole('dialog', { name: /^Detalle de / })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })

    // Barajó su mano: ya no es público.
    fake.publicHand.clear()
    core(() => fake.set({}))
    expect(hand()).toHaveAccessibleName('Mano del rival: 3')
    expect(hand().querySelector('[data-public]')).toBeNull()
    expect(within(hand()).queryAllByRole('button')).toHaveLength(0)
    expect(dispatches).toBe(0)
  })

  it('lo que un efecto te mostró de su mano (`seen`) se da vuelta en su abanico, de a una, sin visor; tocarla la muestra; a los 3 s vuelve a dorso lo que ya no es público', () => {
    const fake = fakeSession()
    const shown: WireAct = { action: { type: 'batch', actions: [{ type: 'reveal', id: 'c3' }, { type: 'reveal', id: 'c2' }] }, reveal: {}, seen: { ids: ['c3', 'c2'], codes: [400, 100], by: 700 } }
    const hand = () => screen.getByLabelText(/^Mano del rival:/)
    const turning = (to: string) => [...hand().querySelectorAll('[data-their-card]')].map((card) => card.querySelector(`[data-turn="${to}"]`) !== null)

    renderAuto(fake)
    const start = { ...fake.getSnapshot().theirs, hand: HAND }

    core(() => fake.set({ initial: { ...fake.getSnapshot().initial, theirs: start }, theirs: start }))
    // Mind Haxorz: mira su mano (y la baraja en la misma tanda: su abanico no la sabe, `publicHand` vacío; c2 sí, de antes).
    fake.publicHand.set('c2', 100)
    core(() => fake.set({ theirsActs: [shown], order: ['theirs'], theirs: replayMat(start, [shown.action]) }))
    for (let ms = 0; ms < 2_000 && !hand().querySelector('[data-turn]'); ms += 50) act(() => vi.advanceTimersByTime(50))
    expect(screen.queryByRole('heading', { name: /^Cartas reveladas/ })).toBeNull()
    expect(document.querySelector('[data-prompt="revealed"]')).toBeNull()
    // Las dos giran en su lugar (de izquierda a derecha), boca arriba con su aro, con el código que tenían al mostrarse.
    expect(turning('up')).toEqual([true, true, false])
    expect(hand()).toHaveAccessibleName('Mano del rival: 3, a la vista: Ash Blossom, Nibiru')
    expect(hand().querySelectorAll('[data-public]')).toHaveLength(2)
    fireEvent.click(within(hand()).getByRole('button', { name: 'Nibiru' }))
    expect(screen.getByRole('dialog', { name: /^Detalle de / })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    // A los 3 s, Nibiru (que no es público) gira de vuelta y queda de dorso; Ash Blossom sigue a la vista, sin girar.
    act(() => void vi.advanceTimersByTime(3_000))
    expect(turning('down')).toEqual([false, true, false])
    act(() => void vi.advanceTimersByTime(1_000))
    expect(hand().querySelector('[data-turn]')).toBeNull()
    expect(hand()).toHaveAccessibleName('Mano del rival: 3, a la vista: Ash Blossom')
    expect(screen.queryByRole('heading', { name: /^Cartas reveladas/ })).toBeNull()
    expect(dispatches).toBe(0)
  })

  it('lo que te mostró fuera de su mano (lo colocado, su deck) se abre cara arriba en el visor de su lado, con la carta del efecto; se cierra y no vuelve solo', () => {
    const fake = fakeSession()
    const shown: WireAct = { action: { type: 'reveal', id: 'c1' }, reveal: {}, seen: { ids: ['c1'], codes: [400], by: 700 } }

    renderAuto(fake)
    core(() => fake.set({ theirs: { ...fake.getSnapshot().theirs, hand: HAND } }))
    expect(screen.queryByRole('heading', { name: /^Cartas reveladas/ })).toBeNull()
    core(() => fake.set({ theirsActs: [shown], order: ['theirs'] }))
    act(() => void vi.runOnlyPendingTimers())
    const viewer = screen.getByRole('heading', { name: 'Cartas reveladas · 1' }).closest('section, [role="dialog"], aside') as HTMLElement

    expect(within(viewer).getByText('Blue-Eyes White Dragon')).toBeInTheDocument()
    expect(within(viewer).getAllByRole('button', { name: /Nibiru/ })).toHaveLength(1)
    expect(screen.getByLabelText(/^Mano del rival:/).querySelector('[data-turn]')).toBeNull()
    // Cerrarlo lo cierra; otra tanda sin nada mostrado no lo vuelve a abrir.
    fireEvent.click(within(viewer).getByRole('button', { name: 'Cerrar' }))
    core(() => fake.set({}))
    act(() => void vi.runOnlyPendingTimers())
    expect(screen.queryByRole('heading', { name: /^Cartas reveladas/ })).toBeNull()
    // Confiscation con su mano de 13 (no se dibuja entera): la pregunta que sigue elige entre su mano (la bandeja las muestra): el visor no se abre.
    const big: WireAct = { action: { type: 'reveal', id: 'c3' }, reveal: {}, seen: { ids: ['c3'], codes: [400], by: 700 } }

    core(() => {
      fake.set({ theirs: { ...fake.getSnapshot().theirs, hand: BIG_HAND }, theirsActs: [shown, big], order: ['theirs', 'theirs'] })
      fake.ask({ type: 'select_card', player: 0, can_cancel: false, min: 1, max: 1, selects: [pos(0, L.HAND, 0, 10, 1), pos(0, L.HAND, 1, 10, 1)] })
    })
    act(() => void vi.runOnlyPendingTimers())
    expect(screen.queryByRole('heading', { name: /^Cartas reveladas/ })).toBeNull()
    expect(dispatches).toBe(0)
  })

  // El toque empieza en la hoja (la X; deslizarla empieza igual, en su asa) o en su fondo (tocar afuera, por un portal): sube hasta la pantalla, pero no es «tocar la mesa».
  it.each([
    ['la X', (sheet: HTMLElement) => within(sheet).getByRole('button', { name: 'Cerrar' })],
    ['tocar afuera', (sheet: HTMLElement) => sheet.previousElementSibling as HTMLElement],
  ])('cerrar las cartas reveladas (%s) no adelanta su turno: lo que sigue se ve de a una jugada, a su ritmo (TI-321)', (_, closer) => {
    const fake = fakeSession()
    const shown: WireAct = { action: { type: 'reveal', id: 'c3' }, reveal: {}, seen: { ids: ['c3'], codes: [400], by: 700 } }
    const summon = (id: string, index: number): WireAct => ({ action: { type: 'place', id, zone: 'mz', index, pos: 'atk', how: 'normal' }, reveal: {} })
    // Las que invoca (en la mesa de mentira ya tiene `c1` en su campo).
    const field = () => [...document.querySelectorAll<HTMLElement>('[data-rival-card-id]')].filter((element) => !screen.getByLabelText(/^Mano del rival:/).contains(element)).map((element) => element.dataset.rivalCardId).filter((id) => id !== 'c1')
    const viewer = () => screen.queryByRole('heading', { name: /^Cartas reveladas/ })?.closest<HTMLElement>('[role="dialog"]') ?? null

    renderAuto(fake)
    // Con 13 en la mano lo revelado va al visor (no se dibuja entera).
    const start = { ...fake.getSnapshot().theirs, hand: BIG_HAND }
    const acts = [shown, summon('c2', 1), summon('c4', 2)]

    core(() => fake.set({ initial: { ...fake.getSnapshot().initial, theirs: start }, theirs: start }))
    core(() => fake.set({ theirsActs: acts, order: acts.map(() => 'theirs' as const), theirs: replayMat(start, acts.map((wire) => wire.action)) }))
    for (let ms = 0; ms < 2_000 && !viewer(); ms += 50) act(() => vi.advanceTimersByTime(50))
    expect(viewer()).not.toBeNull()
    expect(field()).toEqual([])
    const close = closer(viewer()!)

    fireEvent.pointerDown(close, { button: 0, pointerId: 1 })
    fireEvent.click(close)
    expect(viewer()).toBeNull()
    expect(field()).toEqual([])
    // Cuándo llega cada una a su casilla, contado desde el cierre: de a una, con su vuelo en el medio.
    const landed = new Map<string, number>()

    for (let ms = 0; ms <= 3_000; ms += 50) {
      for (const id of field()) if (!landed.has(id!)) landed.set(id!, ms)
      act(() => vi.advanceTimersByTime(50))
    }
    expect(landed.get('c2')).toBeGreaterThan(0)
    expect(landed.get('c4')! - landed.get('c2')!).toBeGreaterThanOrEqual(FLIGHT_MS)
    expect(dispatches).toBe(0)
  })

  it('con «Menús flotantes», las cartas reveladas van en la ventana que se mueve y se agranda, con la carta del efecto; la X la cierra sin adelantar su turno (TI-321)', () => {
    setMatMenus('floating')
    try {
      const fake = fakeSession()
      const shown: WireAct = { action: { type: 'reveal', id: 'c3' }, reveal: {}, seen: { ids: ['c3'], codes: [400], by: 700 } }
      const acts = [shown, { action: { type: 'place', id: 'c2', zone: 'mz', index: 1, pos: 'atk', how: 'normal' }, reveal: {} } satisfies WireAct]
      const start = { ...fake.getSnapshot().theirs, hand: BIG_HAND }
      const panel = () => document.querySelector<HTMLElement>('[data-prompt="revealed"]')

      renderAuto(fake)
      core(() => fake.set({ initial: { ...fake.getSnapshot().initial, theirs: start }, theirs: start }))
      core(() => fake.set({ theirsActs: acts, order: ['theirs', 'theirs'], theirs: replayMat(start, acts.map((wire) => wire.action)) }))
      for (let ms = 0; ms < 2_000 && !panel(); ms += 50) act(() => vi.advanceTimersByTime(50))
      // La ventana (no la hoja de abajo): con su barra para llevarla y su esquina para estirarla.
      expect(panel()).toHaveAttribute('data-auto-panel', 'floating')
      expect(panel()!.querySelector('[data-window-bar]')).not.toBeNull()
      expect(panel()!.querySelector('[data-window-corner]')).not.toBeNull()
      expect(document.querySelector('[data-pile-sheet]:not([hidden])')).toBeNull()
      expect(within(panel()!).getByRole('heading', { name: 'Cartas reveladas · 1' })).toBeInTheDocument()
      expect(within(panel()!).getByText('Blue-Eyes White Dragon')).toBeInTheDocument()
      expect(within(panel()!).getByText('Nibiru')).toBeInTheDocument()
      const close = within(panel()!).getByRole('button', { name: 'Cerrar' })

      fireEvent.pointerDown(close, { button: 0, pointerId: 1 })
      fireEvent.click(close)
      act(() => vi.advanceTimersByTime(50))
      expect(panel()).toBeNull()
      expect(document.querySelector('[data-rival-card-id="c2"]')).toBeNull()
      expect(dispatches).toBe(0)
    } finally {
      setMatMenus('docked')
    }
  })
})
