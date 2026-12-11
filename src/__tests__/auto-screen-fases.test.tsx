// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { describe, expect, it, vi } from 'vitest'

import { LOCATION as L, type CoreAsk } from '../app/auto/protocol'
import { setAutoPref } from '../app/auto-prefs'
import type { MatAction, MatPhase } from '../app/practice-mat'
import { STEP_MS } from '../components/auto/AutoSoloScreen'
import { PHASE_BAND_MS, TURN_BAND_MS } from '../components/duel/PhaseBand'
import { fakeSession, loc, pos, type FakeSession } from './support/auto-session-fake'
import { core, dispatches, hand, handCard, lane, phaseButton, renderAuto } from './support/auto-screen-harness'
import { tap } from './support/practice-mat-harness'

// Las fases de «Jugar solo automático»: tu DP y tu SP pasan solas hasta la Main Phase 1 (la mesa frena sólo si el núcleo pregunta) y desde ahí las cambiás vos con el botón de
// fases. Si tenés algo para activar en tu DP o tu SP (una Rápida), la ventana se juega como en la manual: brilla y el botón de fases pasa.

const IDLE: CoreAsk = { type: 'select_idlecmd', player: 0, summons: [loc(100, L.HAND, 0)], special_summons: [], pos_changes: [], monster_sets: [], spell_sets: [], activates: [], to_bp: false, to_ep: true, shuffle: false }
/** La ventana de una fase tuya con Called by the Grave (900, en la mano) para activar: sin nada que «responda de verdad» (`spe_count` 0), como la abre el núcleo. */
const windowAt = (hint_timing: number): CoreAsk => ({ type: 'select_chain', player: 0, spe_count: 0, forced: false, hint_timing, hint_timing_other: 0, selects: [{ ...pos(900, L.HAND, 1, 10), description: '0', client_mode: 0 }] })
const PASS = { type: 'select_chain', index: null }
const to = (phase: MatPhase, skipDraw?: true): MatAction => ({ type: 'phase', phase, ...(skipDraw ? { skipDraw } : {}) })
/** Lo que el núcleo cuenta al empezar tu turno 1: la DP, la SP y la M1 de una (el turno 1 no roba). */
const START = [to('standby'), to('main1')]

/** La sesión con la mesa del arranque como la arma el núcleo: el turno 1 en la Draw Phase (la sesión de mentira arranca en la M1). */
function drawPhaseSession(actions: MatAction[] = []): FakeSession {
  const fake = fakeSession()
  const { initial } = fake.getSnapshot()

  fake.set({ initial: { mine: { ...initial.mine, phase: 'draw' }, theirs: initial.theirs }, mineActions: actions })
  return fake
}
/** La mesa rearmada (un duelo nuevo, un deshacer, un reinicio): la misma del arranque, con esas jugadas y, después, la pregunta. */
function rearm(fake: FakeSession, actions: MatAction[], ask: CoreAsk | null) {
  core(() => fake.set({ initial: { ...fake.getSnapshot().initial }, mineActions: actions, status: 'ready', replaying: false }))
  if (ask) core(() => fake.ask(ask))
}
const phaseIs = (name: string) => expect(phaseButton()).toHaveAccessibleName(`Fases: ${name}`)
const goTo = (name: string) => {
  fireEvent.click(phaseButton())
  fireEvent.click(screen.getByRole('menuitem', { name: `Ir a ${name}` }))
}
const step = () => act(() => vi.advanceTimersByTime(STEP_MS + 5))
/** Hasta que se va el cartel de la fase (y el de «Cambio de turno», si lo hay): mientras tanto no se juega (TI-275). */
const bandOver = () => {
  for (let ms = 0; ms < TURN_BAND_MS + PHASE_BAND_MS; ms += 50) act(() => vi.advanceTimersByTime(50))
}

describe('auto-screen · tu DP y tu SP pasan solas; desde la Main Phase 1, las fases son tuyas', () => {
  it('un duelo nuevo (vas primero, sin robo) entra directo a la Main Phase 1: el botón ofrece sólo lo que el núcleo deja', () => {
    const fake = renderAuto(drawPhaseSession())

    rearm(fake, START, IDLE)
    phaseIs('Main Phase 1')
    expect(phaseButton()).toBeEnabled()
    fireEvent.click(phaseButton())
    // Las seis, como en el manual: ni vuelta atrás ni una Battle Phase que el núcleo no da (el turno 1 no ataca) se ofrecen (apagadas); sólo terminar el turno.
    expect(screen.getAllByRole('menuitem').map((item) => item.getAttribute('aria-label'))).toEqual(['Draw Phase · Todavía no', 'Standby Phase · Todavía no', 'Fase actual: Main Phase 1', 'Battle Phase · Todavía no', 'Main Phase 2 · Todavía no', 'Ir a End Phase'])
    fireEvent.keyDown(window, { key: 'Escape' })
    tap(handCard('Ash Blossom'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Invocación Normal' }))
    expect(fake.answers).toEqual([{ type: 'select_idlecmd', action: 0, index: 0 }])
    expect(dispatches).toBe(0)
  })

  it('el turno que llega se cuenta a su ritmo: tu End Phase, tu robo, la DP, la SP y la M1, solas y sin contestar nada', () => {
    const fake = renderAuto()

    // Terminaste tu turno; el núcleo cuenta tu End Phase, el turno del rival, tu robo y tu DP, SP y M1 de una.
    core(() => fake.events([to('end'), to('draw', true), { type: 'draw', count: 1, ids: ['card-101-1'] }, ...START]))
    core(() => fake.ask(IDLE))
    expect(phaseButton()).toBeDisabled()
    step()
    phaseIs('End Phase')
    step()
    phaseIs('Draw Phase')
    step()
    expect(handCard('Droll')).toBeInTheDocument()
    expect(phaseButton()).toBeDisabled()
    step()
    phaseIs('Standby Phase')
    expect(phaseButton()).toBeDisabled()
    step()
    phaseIs('Main Phase 1')
    // Con su cartel a la vista, todavía no se juega.
    expect(phaseButton()).toBeDisabled()
    bandOver()
    expect(phaseButton()).toBeEnabled()
    expect(fake.answers).toEqual([])
  })

  it('el cartel manda, no el aviso: con «Cambio de turno» y su fase todavía a la vista cuando el aviso de tu pase ya se fue de la mesa, no se juega (TI-275)', () => {
    const fake = renderAuto()

    core(() => fake.events([to('end'), to('draw', true)]))
    core(() => fake.ask(IDLE))
    step()
    step()
    expect(band()).toHaveAttribute('data-turn')
    // «Cambio de turno» (1250 ms) y detrás su Draw Phase (850): casi al final, la mesa ya no tiene el aviso de la fase y la banda sigue.
    for (let ms = 0; ms < TURN_BAND_MS + PHASE_BAND_MS - 150; ms += 50) act(() => vi.advanceTimersByTime(50))
    expect(band()).not.toBeNull()
    tap(handCard('Ash Blossom'))
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
    expect(phaseButton()).toBeDisabled()
    bandOver()
    expect(band()).toBeNull()
    expect(phaseButton()).toBeEnabled()
  })

  it('con «Cambio de turno» o el cartel de una fase a la vista, tocar una carta de tu mano no abre su menú ni juega (ni se guarda el toque); cuando se va, sí (TI-275)', () => {
    const fake = renderAuto()

    core(() => fake.events([to('end'), to('draw', true), { type: 'draw', count: 1, ids: ['card-101-1'] }, ...START]))
    core(() => fake.ask(IDLE))
    step()
    step()
    // Tu pase: «Cambio de turno» cruza el campo.
    expect(band()).toHaveAttribute('data-turn')
    tap(handCard('Ash Blossom'))
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
    step()
    step()
    step()
    phaseIs('Main Phase 1')
    expect(band()).not.toBeNull()
    tap(handCard('Ash Blossom'))
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
    expect(phaseButton()).toBeDisabled()
    bandOver()
    expect(band()).toBeNull()
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
    expect(fake.answers).toEqual([])
    tap(handCard('Ash Blossom'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Invocación Normal' }))
    expect(fake.answers).toEqual([{ type: 'select_idlecmd', action: 0, index: 0 }])
    expect(dispatches).toBe(0)
  })

  it('una pregunta que llega con el cartel de la fase a la vista se abre cuando el cartel termina (TI-275)', () => {
    const fake = renderAuto(drawPhaseSession())

    rearm(fake, [], null)
    core(() => fake.events([to('standby')]))
    core(() => fake.ask(windowAt(0x2)))
    step()
    phaseIs('Standby Phase')
    expect(band()).not.toBeNull()
    expect(handCard('Called by the Grave')).not.toHaveAttribute('data-glow-kind', 'ready')
    bandOver()
    expect(handCard('Called by the Grave')).toHaveAttribute('data-glow-kind', 'ready')
    expect(fake.answers).toEqual([])
  })

  it('tocar la mesa salta hasta la Main Phase 1; rearmar (deshacer, reiniciar, recargar) también va al final', () => {
    const fake = renderAuto()

    core(() => fake.events([to('end'), to('draw', true), { type: 'draw', count: 1, ids: ['card-101-1'] }, ...START]))
    core(() => fake.ask(IDLE))
    fireEvent.pointerDown(hand(), { button: 0, pointerId: 1 })
    phaseIs('Main Phase 1')
    expect(handCard('Droll')).toBeInTheDocument()
    expect(phaseButton()).toBeEnabled()

    cleanup()
    const again = renderAuto(drawPhaseSession())
    const midTurn = [...START, { type: 'move', id: 'card-200-1', to: 'gy' } as MatAction]

    rearm(again, midTurn, IDLE)
    phaseIs('Main Phase 1')
    core(() => again.undo())
    rearm(again, START, IDLE)
    phaseIs('Main Phase 1')
    core(() => again.restart())
    rearm(again, START, IDLE)
    phaseIs('Main Phase 1')
    // El invitado que recarga con el turno recién empezado.
    const session = drawPhaseSession(START)

    session.ask(IDLE)
    cleanup()
    renderAuto(session)
    phaseIs('Main Phase 1')
  })

  it('una Standby Phase que un efecto salta no se muestra, y una Battle Phase saltada no se ofrece', () => {
    const fake = renderAuto()
    const seen: string[] = []

    core(() => fake.events([to('end'), to('draw', true), { type: 'draw', count: 1, ids: ['card-101-1'] }, to('main1')]))
    core(() => fake.ask(IDLE))
    for (let n = 0; n < 4; n += 1) {
      step()
      seen.push(phaseButton().getAttribute('aria-label') ?? '')
    }
    expect(seen).toEqual(['End Phase', 'Draw Phase', 'Draw Phase', 'Main Phase 1'].map((name) => `Fases: ${name}`))
    bandOver()
    fireEvent.click(phaseButton())
    expect(screen.getByRole('menuitem', { name: /^Battle Phase/ })).toHaveAttribute('aria-disabled', 'true')
  })

  it('la ventana de tu DP con una Rápida en la mano: brilla sin cartel, se activa con su menú y «Standby Phase» pasa; la de la SP, igual', () => {
    const fake = renderAuto(drawPhaseSession())

    rearm(fake, [], windowAt(0x1))
    phaseIs('Draw Phase')
    expect(handCard('Called by the Grave')).toHaveAttribute('data-glow-kind', 'ready')
    expect(lane()).toBeNull()
    tap(handCard('Called by the Grave'))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Activar'])
    fireEvent.keyDown(window, { key: 'Escape' })
    goTo('Standby Phase')
    expect(fake.answers).toEqual([PASS])
    // El núcleo pasa a tu SP y vuelve a abrir la ventana: la mesa la cuenta y la muestra.
    core(() => fake.events([to('standby')]))
    core(() => fake.ask(windowAt(0x2)))
    step()
    phaseIs('Standby Phase')
    bandOver()
    tap(handCard('Called by the Grave'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Activar' }))
    expect(fake.answers).toEqual([PASS, { type: 'select_chain', index: 0 }])
    expect(dispatches).toBe(0)
    // Resuelta la cadena, el turno sigue solo hasta la Main Phase 1.
    core(() => fake.events([to('main1')]))
    core(() => fake.ask(IDLE))
    step()
    phaseIs('Main Phase 1')
    bandOver()
    expect(phaseButton()).toBeEnabled()
  })

  it('en el celular, elegir «End Phase» en el menú de fases contesta al núcleo una sola vez y no pregunta si terminás el turno (TI-295)', () => {
    const fake = renderAuto(drawPhaseSession())

    rearm(fake, START, IDLE)
    goTo('End Phase')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(fake.answers).toEqual([{ type: 'select_idlecmd', action: 7, index: null }])
    // El núcleo abre la ventana de la End Phase y el botón no abre un cartel: la mesa no se queda esperando.
    core(() => fake.events([to('end')]))
    core(() => fake.ask(windowAt(0x20)))
    step()
    phaseIs('End Phase')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('«Main Phase 1» en la ventana de la DP pasa y la ventana de la SP se pasa sola, sin mostrarse', () => {
    const fake = renderAuto(drawPhaseSession())

    rearm(fake, [], windowAt(0x1))
    goTo('Main Phase 1')
    core(() => fake.events([to('standby')]))
    core(() => fake.ask(windowAt(0x2)))
    expect(fake.answers).toEqual([PASS, PASS])
    step()
    expect(handCard('Called by the Grave')).not.toHaveAttribute('data-glow-kind', 'ready')
    core(() => fake.events([to('main1')]))
    core(() => fake.ask(IDLE))
    step()
    phaseIs('Main Phase 1')
    bandOver()
    expect(phaseButton()).toBeEnabled()
  })

  it('deshacer hasta la ventana de una fase que ya habías dejado la vuelve a mostrar: lo pedido antes no la pasa sola (el duelo no adelanta)', () => {
    const fake = renderAuto(drawPhaseSession())

    rearm(fake, [], windowAt(0x1))
    goTo('Main Phase 1')
    expect(fake.answers).toEqual([PASS])
    // Deshacer re-simula hasta esa misma ventana de la DP (una mesa rearmada): se muestra otra vez, con la Rápida brillando, y nadie la contesta.
    core(() => fake.undo())
    rearm(fake, [], windowAt(0x1))
    phaseIs('Draw Phase')
    expect(fake.answers).toEqual([PASS])
    expect(handCard('Called by the Grave')).toHaveAttribute('data-glow-kind', 'ready')
  })

  it('la ventana de la End Phase: «Terminar turno» la pasa; con «Respuestas: Nunca» las ventanas no se muestran', () => {
    const fake = renderAuto(drawPhaseSession())

    rearm(fake, [...START, to('end')], windowAt(0x20))
    phaseIs('End Phase')
    expect(handCard('Called by the Grave')).toHaveAttribute('data-glow-kind', 'ready')
    // En el celular, el botón de la End Phase termina el turno directo, sin el cartel de la mesa manual: es la respuesta que el núcleo espera (TI-295). Una sola vez.
    fireEvent.click(phaseButton())
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(fake.answers).toEqual([PASS])
    fireEvent.click(phaseButton())
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(fake.answers).toEqual([PASS])
    fireEvent.keyDown(window, { key: 'Escape' })

    act(() => setAutoPref('chain', 'never'))
    core(() => fake.ask(windowAt(0x1)))
    expect(fake.answers).toEqual([PASS, PASS])
    expect(handCard('Called by the Grave')).not.toHaveAttribute('data-glow-kind', 'ready')
  })

  it('en el turno del rival, la mesa y la barra muestran su fase y el botón de fases queda apagado', () => {
    const fake = renderAuto()
    const { overlay, theirs } = fake.getSnapshot()

    core(() => fake.set({ overlay: { ...overlay, turn: 2, turnPlayer: 1 }, theirs: { ...theirs, phase: 'battle' } }))
    phaseIs('Battle Phase')
    expect(phaseButton()).toBeDisabled()
    // El botón dice la fase del rival con su sigla (no la tuya: la sesión de mentira te deja en la Main Phase 1); el nombre, en su aria-label. Nada más la repite.
    expect(phaseButton()).toHaveTextContent(/^BP$/)
    expect(screen.queryAllByText(/Battle Phase|Main Phase 1/)).toHaveLength(0)
  })

  // En un duelo la fase cruza el campo en una banda del color de quien juega (sólo el nombre de la fase) y el lector de pantalla la oye en un `role="status"` oculto a la vista, junto al botón.
  const said = () => phaseButton().parentElement!.querySelector('[role="status"]')?.textContent ?? ''
  const band = () => document.querySelector('[data-fx="banner"]')
  const rivalBanner = () => (/^(Rival|Tu turno)/.test(said()) ? said() : null)
  /**
   * Terminás tu turno y, en la misma tanda, el rival juega el suyo entero y te lo devuelve, como lo cuenta el núcleo de verdad (el rival pasivo y el de handtraps, yendo primero o
   * segundo: `auto-fases-rival.slow.test.ts`): su robo, su SP, su M1, su End Phase (a veces con su descarte) y el pase; después, tu robo del turno nuevo.
   */
  const rivalTurn = (fake: FakeSession) => {
    const { overlay } = fake.getSnapshot()
    const theirs = [{ type: 'draw', count: 1 } as MatAction, to('standby'), to('main1'), to('end'), to('draw', true)].map((action) => ({ action, reveal: {} }))

    core(() => fake.set({ overlay: { ...overlay, turn: 3, turnPlayer: 0 }, mineActions: [to('end'), to('draw', true), { type: 'draw', count: 1 }], theirsActs: theirs, order: ['mine', 'mine', 'theirs', 'theirs', 'theirs', 'theirs', 'theirs', 'mine'] }))
    core(() => fake.ask(IDLE))
  }

  it('el turno del rival, que el núcleo juega de una, se ve fase por fase (la banda lima y el lector oye cada una) después de tu End Phase y «Turno de Rival», con su End Phase antes de «Tu turno»; tu turno espera', () => {
    const fake = renderAuto()
    const cards = () => within(hand()).getAllByRole('listitem').length
    const before = cards()

    rivalTurn(fake)
    // Ninguno antes de que tu mesa llegue: primero tu End Phase y «Turno de Rival».
    expect(rivalBanner()).toBeNull()
    step()
    step()
    expect(said()).toBe('Turno de Rival')
    // Tu pase abre su turno: «Cambio de turno» (y después la banda de su fase), lima, sin el aro del botón (no son dos avisos).
    expect(band()).toHaveTextContent(/^Cambio de turno$/)
    expect(band()).toHaveAttribute('data-turn')
    expect(band()).toHaveAttribute('data-side', 'theirs')
    expect(document.querySelector('[data-fx="phase-pulse"]')).toBeNull()
    // Su turno sin jugadas pasa ligero: cada cambio del lector y de la banda, en orden, con cuántas cartas tenés y si el botón de fases está apagado.
    const seen: string[] = []
    const bands: string[] = []
    const mine: { band: string; cards: number; off: boolean }[] = []
    for (let ms = 0; ms < 6_000; ms += 50) {
      act(() => vi.advanceTimersByTime(50))
      const now = `${band()?.getAttribute('data-side')} ${band()?.textContent}`

      if (rivalBanner() && rivalBanner() !== seen.at(-1)) seen.push(rivalBanner()!)
      if (band() && now !== bands.at(-1)) bands.push(now)
      mine.push({ band: bands.at(-1) ?? '', cards: cards(), off: phaseButton().hasAttribute('disabled') })
    }
    expect(seen).toEqual(['Rival · Standby Phase', 'Rival · Main Phase 1', 'Rival · End Phase', 'Tu turno'])
    // Las suyas en lima, desde su Draw Phase (detrás de «Cambio de turno»), y «Tu turno» vuelve a cambiar el turno, en violeta, con tu Draw Phase detrás.
    expect(bands).toEqual(['theirs Cambio de turno', 'theirs Draw Phase', 'theirs Standby Phase', 'theirs Main Phase 1', 'theirs End Phase', 'mine Cambio de turno', 'mine Draw Phase'])
    // Tu turno (tu robo, el botón de fases) no empieza debajo de los carteles del rival, y tu robo llega con tu Draw Phase a la vista, no antes.
    const yours = mine.findIndex((item) => item.band === 'mine Draw Phase')

    expect(mine.slice(0, yours).every((item) => item.cards === before && item.off)).toBe(true)
    expect(mine.at(-1)!.cards).toBe(before + 1)
    act(() => vi.advanceTimersByTime(TURN_BAND_MS + 3 * 500))
    expect(rivalBanner()).toBeNull()
  })

  it('tocar la mesa con un cartel de fase o de turno a la vista no salta nada ni abre nada: los carteles siguen en orden y tu turno empieza cuando terminan (TI-275)', () => {
    const fake = renderAuto()

    rivalTurn(fake)
    step()
    step()
    // Detrás de «Cambio de turno», su robo y su Standby Phase (de a poco: cada paso de la mesa es un `act`).
    for (let ms = 0; ms < TURN_BAND_MS + 500 + 50; ms += 50) act(() => vi.advanceTimersByTime(50))
    expect(rivalBanner()).toBe('Rival · Standby Phase')
    fireEvent.pointerDown(hand())
    tap(handCard('Ash Blossom'))
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
    const seen: string[] = []
    for (let ms = 0; ms < 6_000; ms += 50) {
      act(() => vi.advanceTimersByTime(50))
      if (rivalBanner() && rivalBanner() !== seen.at(-1)) seen.push(rivalBanner()!)
    }
    expect(seen).toEqual(['Rival · Standby Phase', 'Rival · Main Phase 1', 'Rival · End Phase', 'Tu turno'])
    expect(phaseButton()).toBeEnabled()
    expect(fake.answers).toEqual([])
  })
})
