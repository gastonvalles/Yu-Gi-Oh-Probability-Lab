// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { describe, expect, it, vi } from 'vitest'

import type { SessionAnswer } from '../app/auto/auto-session'
import { LOCATION as L, type CoreAsk } from '../app/auto/protocol'
import { STEP_MS } from '../components/auto/AutoSoloScreen'
import { pos } from './support/auto-session-fake'
import { core, handCard, inHand, renderAuto } from './support/auto-screen-harness'

// Deshacer de «Jugar solo automático» (Gastón, 2026-12-10: «adelanta el duelo y a veces se bloquea, quitándome la posibilidad de justamente volver varias jugadas»): tocarlo no
// adelanta lo que la mesa todavía cuenta (ni abre encima la pregunta que sigue) y se puede tocar varias veces seguidas, también mientras el núcleo re-simula el deshacer anterior.

const IDLE: CoreAsk = { type: 'select_idlecmd', player: 0, summons: [], special_summons: [], pos_changes: [], monster_sets: [], spell_sets: [], activates: [], to_bp: false, to_ep: true, shuffle: false }
/** Una respuesta con Ash Blossom de la mano (como la que te ofrece el bot en su turno): con lo que la mesa contó al día, abre «¿Activás…?» encima de la botonera. */
const RESPOND: CoreAsk = { type: 'select_chain', player: 0, spe_count: 1, forced: false, hint_timing: 0, hint_timing_other: 0, selects: [{ ...pos(100, L.HAND, 0, 10), description: '0', client_mode: 0 }] }
/** Tus jugadas hechas (lo que la sesión guarda): `n` respuestas a las que Deshacer vuelve. */
const plays = (n: number): SessionAnswer[] => Array.from({ length: n }, () => ({ seat: 0, answer: { type: 'select_idlecmd', action: 7, index: null } }))
const undoButton = () => screen.getByRole('button', { name: 'Deshacer' })

describe('auto-screen · Deshacer', () => {
  it('tocar Deshacer mientras la mesa cuenta una tanda no la salta al final ni abre la pregunta que sigue: deshace', () => {
    vi.useFakeTimers()
    const fake = renderAuto()

    core(() => fake.set({ answers: plays(1) }))
    // Lo que el bot jugó (dos robos) y, al final, una pregunta tuya: la mesa va por el primero.
    core(() => fake.events([{ type: 'draw', count: 1, ids: ['card-101-1'] }, { type: 'draw', count: 1, ids: ['card-102-1'] }]))
    core(() => fake.ask(RESPOND))
    act(() => vi.advanceTimersByTime(STEP_MS + 5))
    expect(handCard('Droll')).toBeInTheDocument()
    expect(inHand('Imperm')).toBeNull()

    // El dedo baja sobre Deshacer: antes esto contaba como «tocar la mesa», saltaba al final y la pregunta tapaba el botón (el toque se perdía y el duelo adelantaba).
    fireEvent.pointerDown(undoButton(), { button: 0, pointerId: 1 })
    expect(inHand('Imperm')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pasar' })).toBeNull()
    fireEvent.click(undoButton())
    expect(fake.undos).toBe(1)
    expect(fake.answers).toEqual([])
  })

  it('deshacer N jugadas seguidas vuelve N veces: el botón sigue a mano mientras se re-simula, y se apaga recién en la primera', () => {
    vi.useFakeTimers()
    const fake = renderAuto()

    core(() => fake.set({ answers: plays(3) }))
    core(() => fake.ask(IDLE))
    expect(undoButton()).toBeEnabled()

    // Cada toque: la sesión recorta sus respuestas y re-simula (`replaying`); si tarda, «pensando». Ni una cosa ni la otra apagan Deshacer.
    for (const left of [2, 1, 0]) {
      fireEvent.click(undoButton())
      core(() => fake.set({ answers: plays(left) }))
      if (left === 1) core(() => fake.set({ status: 'thinking' }))
      if (left > 0) expect(undoButton()).toBeEnabled()
    }
    expect(fake.undos).toBe(3)
    // La re-simulación termina en el arranque: no queda nada que deshacer y el botón se apaga (no adelanta nada).
    core(() => fake.rearm([], IDLE))
    expect(undoButton()).toBeDisabled()
    fireEvent.click(undoButton())
    expect(fake.undos).toBe(3)
    expect(fake.answers).toEqual([])
  })

  it('con el núcleo pensando una jugada tuya (no un deshacer), Deshacer espera', () => {
    const fake = renderAuto()

    core(() => fake.set({ answers: plays(1) }))
    core(() => fake.thinking())
    expect(undoButton()).toBeDisabled()
  })
})
