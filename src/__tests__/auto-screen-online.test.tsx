// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { useSyncExternalStore } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { RoomAutoState } from '../app/auto/online'
import { LOCATION as L, type CoreAsk, type Seat } from '../app/auto/protocol'
import { DEFAULT_SETTINGS } from '../app/duel-protocol'
import { createDuel } from '../app/duel-session'
import type { SocketStatus } from '../app/duel-socket'
import type { ManualGame } from '../app/auto/manual-handover'
import { createMatState, PHASES, replayMat, type MatAction, type MatPhase } from '../app/practice-mat'
import { playSfx } from '../app/sfx'
import { HOLD_MS } from '../app/use-mat-drag'
import { showToastMessage } from '../app/use-toast-message'
import { AutoDuelScreen } from '../components/auto/AutoDuelScreen'
import { STEP_MS } from '../components/auto/use-auto-asks'
import { THINKING_CANCEL_MS } from '../components/duel/DuelBar'
import { TURN_BAND_MS } from '../components/duel/PhaseBand'
import { fakeOnlineLink } from './support/auto-online-fake'
import { core, dispatches, handCard, lane, phaseButton } from './support/auto-screen-harness'
import { CARDS, fakeSession, loc } from './support/auto-session-fake'
import { createMemoryRoom } from './support/memory-room'
import { render, tap } from './support/practice-mat-harness'
import { openOptions } from './support/mat-menu'

vi.mock(import('../app/use-toast-message'), async (importOriginal) => ({ ...(await importOriginal()), showToastMessage: vi.fn() }))
// Lo que suena, para ver que volver a un duelo empezado no baraja ni reparte (suena como siempre).
vi.mock(import('../app/sfx'), async (importOriginal) => {
  const original = await importOriginal()

  return { ...original, playSfx: vi.fn(original.playSfx) }
})

// El duelo automático por enlace, de la sala a la mesa: «Estoy listo» espera al enlace, la mesa es la de solo con la barra del duelo, las vidas del núcleo son las de la sala,
// el fin dice la razón del núcleo, la pausa tapa la mesa sin moverla y la revancha arma otra mesa. Con la sala de verdad (`createDuel` en memoria) y el enlace y la sesión de mentira.

const DECK = { name: 'Test', mainIds: [...CARDS.keys()].filter((id) => id !== 'card-500-1'), extraIds: ['card-500-1'], cardsById: CARDS }
const IDLE: CoreAsk = { type: 'select_idlecmd', player: 0, summons: [loc(100, L.HAND, 0)], special_summons: [], pos_changes: [], monster_sets: [], spell_sets: [], activates: [], to_bp: false, to_ep: true, shuffle: false }

/** La sala de mentira (la de verdad es `DuelRoom`, de la pantalla del duelo): «Estoy listo» y el aviso, con lo que le pasa la mesa automática. */
function Room({ auto }: { auto: RoomAutoState }) {
  return (
    <section aria-label="Sala">
      <button type="button" disabled={!auto.canReady}>
        Estoy listo
      </button>
      {auto.notice ? (
        <p role="note" data-tone={auto.notice.tone}>
          {auto.notice.text}
          {auto.notice.cards?.map((card) => <span key={card.code}>{` · ${card.name}`}</span>)}
        </p>
      ) : null}
    </section>
  )
}

/** Ana (anfitriona) y Beto en una sala automática en memoria; se ve la pantalla de `role`, con el enlace de mentira. */
function setup(role: 'host' | 'guest' = 'host', extra: Partial<typeof DEFAULT_SETTINGS> = {}) {
  const room = createMemoryRoom()
  const ends = { host: room.join(), guest: room.join() }
  const duels = {
    host: createDuel(ends.host, { role: 'host', name: 'Ana', settings: { ...DEFAULT_SETTINGS, ...extra, auto: true }, sid: 'host-1', random: () => 0.1 }),
    guest: createDuel(ends.guest, { role: 'guest', name: 'Beto', sid: 'guest-1', random: () => 0.9 }),
  }

  room.flush()
  const link = fakeOnlineLink()
  const calls = { leave: 0, abandon: 0, rematch: 0, manual: [] as ManualGame[] }
  const me = duels[role]
  const connect = () => link
  // La conexión propia con el relay (el `status` de la pantalla): la prueba la corta y la vuelve a abrir.
  const socket = { status: 'open' as SocketStatus, listeners: new Set<() => void>() }
  const subscribeSocket = (listener: () => void) => {
    socket.listeners.add(listener)

    return () => void socket.listeners.delete(listener)
  }
  const setStatus = (status: SocketStatus) =>
    act(() => {
      socket.status = status
      socket.listeners.forEach((listener) => listener())
    })

  function Screen() {
    const snapshot = useSyncExternalStore(me.subscribe, me.getSnapshot)
    const status = useSyncExternalStore(subscribeSocket, () => socket.status)

    return (
      <AutoDuelScreen
        duel={me}
        snapshot={snapshot}
        status={status}
        transport={ends[role]}
        myName={role === 'host' ? 'Ana' : 'Beto'}
        deck={DECK}
        handSize={5}
        room={(auto) => <Room auto={auto} />}
        onLeave={() => (calls.leave += 1)}
        onAbandon={() => (calls.abandon += 1)}
        onRematch={() => {
          calls.rematch += 1
          me.rematch()
        }}
        onManual={(game) => calls.manual.push(game)}
        connect={connect}
      />
    )
  }

  render(<Screen />)
  const flush = () => act(() => room.flush())

  /** De la sala a la mesa: los dos listos, piedra-papel-tijera (gana Ana) y Ana va primera (el asiento 0 del núcleo); el enlace arma la sesión. */
  function start(seat: Seat = role === 'host' ? 0 : 1) {
    act(() => {
      duels.host.setReady(true)
      duels.guest.setReady(true)
      duels.host.chooseMethod('rps')
    })
    flush()
    act(() => {
      duels.host.pickRps('rock')
      duels.guest.pickRps('scissors')
      duels.host.chooseFirst(0)
    })
    flush()
    const session = fakeSession()

    core(() => link.set({ phase: 'playing', session, seat }))

    return session
  }

  return { room, ends, duels, link, calls, flush, start, setStatus }
}

const note = () => screen.queryByRole('note')
const field = () => document.querySelector<HTMLElement>('[aria-label="Campo"]')!

describe('auto-screen-online · la sala', () => {
  it('«Estoy listo» se apaga hasta que el enlace revisó los dos decks; el aviso dice qué pasa: info mientras espera, warning con tus cartas sin reglas, danger si se perdió', () => {
    const { link } = setup()
    const ready = () => screen.getByRole('button', { name: 'Estoy listo' })

    expect(link.room?.settings.auto).toBe(true)
    expect(ready()).toBeDisabled()
    core(() => link.set({ phase: 'awaitingDeck' }))
    expect(note()).toHaveAttribute('data-tone', 'info')
    expect(note()).toHaveTextContent('Esperando el deck de Beto…')
    core(() => link.set({ phase: 'checking' }))
    expect(note()).toHaveTextContent('Revisando que las cartas de los dos tengan reglas…')
    expect(ready()).toBeDisabled()
    // Las cartas sin reglas no frenan: «Estoy listo» anda y el aviso dice cuáles (las tuyas, con nombre) se juegan sin efecto.
    core(() => link.set({ phase: 'ready', problems: { mine: [100, 400], theirs: 1, reason: null } }))
    expect(ready()).toBeEnabled()
    expect(note()).toHaveAttribute('data-tone', 'warning')
    expect(note()).toHaveTextContent('2 cartas tuyas no tienen reglas automáticas: se juegan sin efecto. 1 carta de Beto no tiene reglas automáticas: se juega sin efecto. · Ash Blossom · Nibiru')
    // Una carta sin datos en ninguna base, de cualquiera de los dos, no deja jugar a ninguno: los dos ven cuál por su nombre (el del otro es texto suyo: va como texto).
    core(() => link.set({ phase: 'blocked', problems: { mine: [], theirs: 0, reason: null, missing: { mine: [{ code: 100, name: 'Ash Blossom' }], theirs: [{ code: 7, name: 'Carta <b>rara</b>' }] } } }))
    expect(ready()).toBeDisabled()
    expect(note()).toHaveAttribute('data-tone', 'warning')
    expect(note()).toHaveTextContent('No se puede jugar con reglas automáticas: «Ash Blossom» (tuya) y «Carta <b>rara</b>» de Beto no tienen datos para el núcleo.')
    expect(note()!.querySelector('b')).toBeNull()
    // Hasta 20 nombres; las demás, «y N más».
    core(() => link.set({ problems: { mine: [], theirs: 0, reason: null, missing: { mine: [], theirs: Array.from({ length: 22 }, (_, i) => ({ code: i + 1, name: `N${i + 1}` })) } } }))
    expect(note()).toHaveTextContent('«N20» de Beto y 2 más no tienen datos')
    expect(note()).not.toHaveTextContent('N21')
    core(() => link.set({ problems: { mine: [], theirs: 0, reason: null, missing: { mine: [{ code: 100, name: 'Ash Blossom' }], theirs: [] } } }))
    expect(note()).toHaveTextContent('No se puede jugar con reglas automáticas: «Ash Blossom» (tuya) no tiene datos para el núcleo.')
    core(() => link.set({ phase: 'blocked', problems: { mine: [], theirs: 0, reason: 'off' } }))
    expect(note()).toHaveTextContent('El duelo automático por enlace está apagado por ahora.')
    expect(ready()).toBeDisabled()
    core(() => link.set({ phase: 'ready', problems: { mine: [], theirs: 0, reason: null } }))
    expect(ready()).toBeEnabled()
    expect(note()).toBeNull()
    core(() => link.set({ phase: 'lost', problems: { mine: [], theirs: 0, reason: 'lost' } }))
    expect(note()).toHaveAttribute('data-tone', 'danger')
    expect(note()).toHaveTextContent('El duelo se perdió: el anfitrión recargó la página.')
  })

  it('el invitado que vuelve a ver al anfitrión pide el duelo de nuevo; al entrar, no', () => {
    const { ends, link, flush } = setup('guest')

    expect(link.resyncs).toBe(0)
    act(() => ends.host.disconnect())
    flush()
    act(() => ends.host.reconnect())
    flush()
    expect(link.resyncs).toBe(1)
  })

  it('el duelo que le reponen al invitado (el anfitrión recargó) no se vuelve a contar: la mesa aparece cuando la sesión se puso al día, sin barajar ni repartir ni aviso de vidas', () => {
    const { link, start } = setup('guest')
    const table = () => screen.queryByRole('region', { name: 'Mesa de práctica' })

    // El duelo nuevo sí se ve desde el arranque (y reparte).
    start()
    expect(table()).toBeInTheDocument()
    vi.mocked(playSfx).mockClear()

    const again = fakeSession()

    again.set({ status: 'loading' })
    core(() => link.set({ session: again }))
    expect(table()).toBeNull()
    core(() => again.set({ replaying: true }))
    expect(table()).toBeNull()
    const { overlay } = again.getSnapshot()

    core(() => again.set({ status: 'waiting', replaying: false, mineActions: [{ type: 'phase', phase: 'main1' }], overlay: { ...overlay, lp: [7900, 8000] } }))
    expect(table()).toBeInTheDocument()
    expect(document.querySelector('[data-life-delta]')).toBeNull()
    expect(vi.mocked(playSfx).mock.calls.map(([kind]) => kind)).toEqual([])
  })

  it('el anfitrión cuya conexión se cae y vuelve le repone el duelo al invitado (aunque el relay no le haya avisado que se fue); el invitado no, por su conexión', () => {
    const host = setup()

    host.setStatus('reconnecting')
    expect(host.link.resyncs).toBe(0)
    host.setStatus('open')
    expect(host.link.resyncs).toBe(1)

    const guest = setup('guest')

    guest.setStatus('reconnecting')
    guest.setStatus('open')
    expect(guest.link.resyncs).toBe(0)
  })
})

describe('auto-screen-online · la mesa', () => {
  it('la pregunta del otro es «Beto está eligiendo…» (sin Cancelar); la tuya se contesta en la mesa y va por la sesión', () => {
    vi.useFakeTimers()
    const { start } = setup()
    const session = start()

    core(() => session.set({ status: 'waiting', ask: null }))
    expect(lane()).toHaveAttribute('data-lane', 'thinking')
    expect(lane()).toHaveTextContent('Beto está eligiendo…')
    act(() => vi.advanceTimersByTime(THINKING_CANCEL_MS + 10))
    expect(within(lane()!).queryByRole('button', { name: 'Cancelar' })).toBeNull()
    core(() => session.ask(IDLE))
    expect(lane()).toBeNull()
    tap(handCard('Ash Blossom'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Invocación Normal' }))
    expect(session.answers).toEqual([{ type: 'select_idlecmd', action: 0, index: 0 }])
    expect(dispatches).toBe(0)
  })

  it('mantener apretado un monstruo no le cambia la posición (no se deshace: un toque largo sin querer sería una jugada); al soltarlo es un toque', () => {
    vi.useFakeTimers()
    const { start } = setup()
    const session = start()

    core(() => session.ask({ ...IDLE, pos_changes: [loc(200, L.MZONE, 0)] }))
    const maxx = screen.getByRole('button', { name: 'Maxx C' })

    fireEvent.pointerDown(maxx, { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
    expect(maxx).not.toHaveAttribute('data-holding')
    act(() => vi.advanceTimersByTime(HOLD_MS))
    fireEvent.pointerUp(maxx, { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
    expect(session.answers).toEqual([])
    expect(screen.getAllByRole('menuitem').map((item) => item.getAttribute('aria-label') ?? item.textContent)).toEqual(['Pasar a defensa'])
  })

  it('la mesa del duelo por enlace no lleva los pasos ni los combos de «Jugar solo» (su panel de la derecha es el chat)', () => {
    const { start } = setup()
    const session = start()

    core(() => session.ask(IDLE))
    expect(handCard('Ash Blossom')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Pasos y combos' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pasos y combos' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Guardar combo' })).toBeNull()
  })

  it('en escritorio, el visor de las pilas es una tira ancha sobre la fila de las Zonas Extra, con renglones que se deslizan de arriba abajo; una casilla que pregunta el núcleo la esconde hasta contestar, y jugar una carta suya la cierra', () => {
    const media = window.matchMedia

    // Desde 1101 px: a la derecha va la columna (Carta · Cadena · Chat); una sola jugada es su etiqueta.
    window.matchMedia = ((query: string) => ({ ...media(query), matches: query.includes('reduce') || query === '(min-width: 1101px)' })) as typeof window.matchMedia
    const { start } = setup()
    const session = start()
    const withZeus: CoreAsk = { ...IDLE, special_summons: [loc(500, L.EXTRA, 0)] }

    core(() => session.ask(withZeus))
    fireEvent.click(screen.getByRole('button', { name: 'Extra: 1' }))
    const slot = document.querySelector<HTMLElement>('[data-pile-slot]')!
    const list = within(within(slot).getByRole('dialog', { name: 'Extra · 1' })).getByRole('list')

    expect(slot.className).toContain('top-[var(--strip-top,0.5rem)]')
    expect(slot.className).toContain('bottom-[var(--strip-bottom,50%)]')
    // Las cartas del visor, siempre al medio, en renglones que bajan (ya no una grilla pegada a los costados).
    expect(list).toHaveClass('flex', 'flex-wrap', 'justify-center')
    expect(list.parentElement).toHaveClass('overflow-y-auto')
    core(() => session.ask({ type: 'select_place', player: 0, count: 1, field_mask: ~0b110 >>> 0 }))
    expect(screen.queryByRole('dialog', { name: 'Extra · 1' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Zona de monstruo 3: elegir' }))
    core(() => session.ask(withZeus))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Extra · 1' })).getByRole('button', { name: /^Zeus/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Invocación Especial · Zeus' }))
    expect(session.answers.at(-1)).toEqual({ type: 'select_idlecmd', action: 1, index: 0 })
    expect(screen.queryByRole('dialog', { name: 'Extra · 1' })).toBeNull()
    expect(dispatches).toBe(0)
  })

  it('pensando: el anfitrión puede cortar al núcleo; el invitado (seat 1) espera sin Cancelar y ve el turno de Ana', () => {
    vi.useFakeTimers()
    const { start } = setup('guest')
    const session = start()

    core(() => session.thinking())
    act(() => vi.advanceTimersByTime(THINKING_CANCEL_MS + 10))
    expect(lane()).toHaveTextContent('El núcleo está resolviendo…')
    expect(within(lane()!).queryByRole('button', { name: 'Cancelar' })).toBeNull()
    // El núcleo dice que el turno es del asiento 0 (Ana): el borde grueso va en su chapa (hasta 1100 px no hay texto del turno).
    expect(document.querySelector('[data-lp="theirs"]')).toHaveAttribute('data-active', 'true')
  })

  it('el anfitrión: pasado el plazo, «Cancelar» corta lo que el núcleo piensa', () => {
    vi.useFakeTimers()
    const { start } = setup()
    const session = start()

    core(() => session.thinking())
    act(() => vi.advanceTimersByTime(THINKING_CANCEL_MS + 10))
    fireEvent.click(within(lane()!).getByRole('button', { name: 'Cancelar' }))
    expect(session.cancels).toBe(1)
  })

  it('las vidas del núcleo son las de la sala: tu casilla, la barra y el rival las ven', () => {
    const { start, duels, flush } = setup()
    const session = start()

    core(() => session.set({ overlay: { ...session.getSnapshot().overlay, lp: [6500, 8000] } }))
    flush()
    expect(duels.host.getSnapshot().life.lp).toEqual([6500, 8000])
    expect(duels.guest.getSnapshot().life.lp).toEqual([6500, 8000])
    expect(screen.getByRole('group', { name: 'Puntos de vida de Ana: 6500' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Puntos de vida de Beto: 8000' })).toBeInTheDocument()
    expect(dispatches).toBe(0)
  })

  it('el fin por deck-out: el que pierde (Beto, asiento 1) pone sus vidas en 0 y el resultado dice la razón del núcleo', () => {
    const { start, duels, flush } = setup('guest')
    const session = start()

    core(() => session.end(0, 2))
    flush()
    expect(duels.guest.getSnapshot().life.lp[1]).toBe(0)
    expect(duels.host.getSnapshot().life.lp[1]).toBe(0)
    expect(screen.getByRole('dialog', { name: 'Perdiste' })).toHaveTextContent('No pudiste robar: te quedaste sin deck.')
    expect(dispatches).toBe(0)
  })

  it('la pausa tapa la mesa mientras falta el rival, y el campo no se mueve entre «sin pregunta», «esperando», «pregunta» y «pausa»', () => {
    const { start, ends, flush } = setup()
    const session = start()
    const board = field()
    const look = () => [board.className, board.getAttribute('style')]
    const before = look()

    core(() => session.set({ status: 'waiting', ask: null }))
    expect(field()).toBe(board)
    expect(look()).toEqual(before)
    core(() => session.ask(IDLE))
    expect(field()).toBe(board)
    expect(look()).toEqual(before)
    act(() => ends.guest.disconnect())
    flush()
    expect(screen.getByRole('alertdialog', { name: 'Duelo en pausa' })).toHaveTextContent('Beto salió del duelo.')
    expect(field()).toBe(board)
    expect(look()).toEqual(before)
    act(() => ends.guest.reconnect())
    flush()
    expect(screen.queryByRole('alertdialog', { name: 'Duelo en pausa' })).toBeNull()
    expect(dispatches).toBe(0)
  })

  it('el duelo que se pierde (el anfitrión recargó) tapa la mesa y deja volver al lobby', () => {
    const { start, link, calls } = setup('guest')

    start()
    core(() => link.set({ phase: 'lost', problems: { mine: [], theirs: 0, reason: 'lost' } }))
    const cover = screen.getByRole('alertdialog', { name: 'El duelo se perdió: el anfitrión recargó la página.' })

    fireEvent.click(within(cover).getByRole('button', { name: 'Volver al lobby' }))
    expect(calls.leave).toBe(1)
  })

  it('la sala sigue tras perder el duelo: «Jugar otro duelo» (con el foco) pide la revancha, espera al rival apagado y, cuando la acepta, vuelve a la sala', () => {
    const { start, link, calls, duels, flush } = setup('guest')

    start()
    core(() => link.set({ phase: 'lost', problems: { mine: [], theirs: 0, reason: 'lost' } }))
    const cover = screen.getByRole('alertdialog', { name: 'El duelo se perdió: el anfitrión recargó la página.' })
    const again = within(cover).getByRole('button', { name: 'Jugar otro duelo' })

    expect(again).toHaveFocus()
    expect(again).toBeEnabled()
    fireEvent.click(again)
    expect(calls.rematch).toBe(1)
    expect(duels.guest.getSnapshot().rematch.mine).toBe(true)
    expect(within(cover).getByRole('button', { name: 'Jugar otro duelo' })).toBeDisabled()
    expect(within(cover).getByRole('status')).toHaveTextContent('Esperando a Ana…')
    // Ana la acepta: la sala vuelve a definir quién empieza y la portada se va.
    flush()
    act(() => duels.host.rematch())
    flush()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByRole('region', { name: 'Sala' })).toBeInTheDocument()
  })

  it('perdido el duelo, si el rival la pidió primero «Jugar otro duelo» la acepta; sin rival en la sala, queda apagado', () => {
    const { start, link, duels, ends, flush } = setup()

    start()
    core(() => link.set({ phase: 'lost', problems: { mine: [], theirs: 0, reason: 'lost' } }))
    act(() => duels.guest.rematch())
    flush()
    const cover = screen.getByRole('alertdialog', { name: 'El duelo se perdió: el anfitrión recargó la página.' })

    expect(within(cover).getByRole('status')).toHaveTextContent('Beto quiere la revancha.')
    expect(within(cover).getByRole('button', { name: 'Jugar otro duelo' })).toBeEnabled()
    act(() => ends.guest.disconnect())
    flush()
    expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Jugar otro duelo' })).toBeDisabled()
  })

  it('ganar por deck-out: el resultado dice la razón del núcleo, y queda en la barra al mirar la mesa', () => {
    const { start, duels, flush } = setup()
    const session = start()

    core(() => session.end(0, 2))
    // Beto perdió (en su navegador): pone sus vidas en 0.
    act(() => duels.guest.changeLife(-8000))
    flush()
    const card = screen.getByRole('dialog', { name: '¡Ganaste!' })

    expect(card).toHaveTextContent('Beto no pudo robar.')
    // Las tuyas no cambian (las del núcleo y las de la sala ya son las mismas).
    expect(duels.host.getSnapshot().life.lp[0]).toBe(8000)
    fireEvent.click(within(card).getByRole('button', { name: 'Ver la mesa' }))
    expect(screen.getByText('Beto no pudo robar.')).toBeInTheDocument()
    expect(dispatches).toBe(0)
  })

  it('la revancha: «Revancha» vuelve a la sala, la sesión vieja (perdida) no toca las vidas del duelo nuevo y la nueva arma otra mesa', () => {
    const { start, duels, flush, link, calls } = setup()
    const first = start()

    // Ana pierde sin cartas para robar: sus vidas van a 0.
    core(() => first.end(1, 2))
    flush()
    expect(duels.guest.getSnapshot().life.lp[0]).toBe(0)
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Perdiste' })).getByRole('button', { name: 'Revancha' }))
    expect(calls.rematch).toBe(1)
    act(() => duels.guest.rematch())
    flush()
    // La sala otra vez: elige quien perdió (Ana).
    expect(screen.getByRole('region', { name: 'Sala' })).toBeInTheDocument()
    expect(duels.host.getSnapshot().life.lp).toEqual([8000, 8000])
    act(() => duels.host.chooseFirst(0))
    flush()
    // El enlace todavía tiene la sesión vieja (terminada, perdida): su mesa no pone en 0 las vidas del duelo nuevo.
    expect(duels.host.getSnapshot().life.lp).toEqual([8000, 8000])
    const second = fakeSession()

    core(() => link.set({ session: second, seat: 0 }))
    expect(first.destroyed).toBe(true)
    expect(screen.queryByRole('dialog', { name: 'Perdiste' })).toBeNull()
    expect(handCard('Ash Blossom')).toBeInTheDocument()
    expect(duels.host.getSnapshot().life.lp).toEqual([8000, 8000])
    expect(dispatches).toBe(0)
  })

  it('el reloj de turnos: con un rival que lo lleva, corre el de quien decide (el turno o la pregunta del núcleo) y la mesa lo muestra; con uno de antes, no hay', () => {
    const { start, duels, link, flush } = setup()
    const session = start()
    const dial = () => screen.queryByTestId('turn-dial')

    // Un rival de antes (sin `turnClock`): nada.
    expect(dial()).toBeNull()
    expect(duels.host.getSnapshot().turnClock.running).toBeNull()
    core(() => link.set({ clock: true }))
    flush()
    // Turno 1 de Ana, sin preguntas: el suyo.
    expect(dial()).toHaveAttribute('data-owner', '0')
    expect(duels.host.getSnapshot().turnClock.running).toBe(0)
    // El núcleo le pregunta a Beto: el de Beto.
    core(() => session.set({ status: 'waiting', ask: null, remoteAsk: { askId: 9, seat: 1, ask: { ...IDLE, player: 1 } } }))
    flush()
    expect(dial()).toHaveAttribute('data-owner', '1')
    expect(duels.host.getSnapshot().turnClock.running).toBe(1)
  })

  it('un Match: cada duelo que termina el núcleo suma al marcador de la sala, «Siguiente duelo» lleva al que sigue (elige quien perdió) y el segundo que gana uno cierra el Match', () => {
    const { start, duels, flush, link } = setup('host', { match: true })
    const first = start()

    // Ana pierde el primero por deck-out: Beto va 1–0 y el Match sigue.
    core(() => first.end(1, 2))
    flush()
    const card = screen.getByRole('dialog', { name: 'Perdiste' })

    expect(card).toHaveTextContent('Match 0–1.')
    fireEvent.click(within(card).getByRole('button', { name: 'Siguiente duelo' }))
    act(() => duels.guest.rematch())
    flush()
    expect(screen.getByRole('region', { name: 'Sala' })).toBeInTheDocument()
    expect(duels.host.getSnapshot().series).toMatchObject({ game: 2, wins: [0, 1], winner: null })
    expect(duels.host.getSnapshot().opening.chooser).toBe(0)
    act(() => duels.host.chooseFirst(0))
    flush()
    const second = fakeSession()

    core(() => link.set({ session: second, seat: 0 }))
    // El segundo lo gana Ana (Beto, sin vidas): 1–1, y sigue.
    core(() => second.end(0, 1))
    act(() => duels.guest.changeLife(-8000))
    flush()
    expect(screen.getByRole('dialog', { name: '¡Ganaste!' })).toHaveTextContent('Match 1–1.')
    expect(duels.guest.getSnapshot().series).toMatchObject({ wins: [1, 1], winner: null })
  })
})

describe('auto-screen-online · pasar a manual', () => {
  const moreOptions = () => {
    openOptions()

    return within(screen.getByRole('dialog', { name: 'Opciones' }))
  }
  const prompt = () => screen.getByText(/quiere seguir el duelo en modo manual/).closest<HTMLElement>('[data-prompt]')!

  it('un solo menú (Gastón, 2026-11-12: «el botón de 3 puntos compite con el de configuración»): sin ⋯ arriba; Opciones lleva «La mesa» y, en «El duelo», «Reconectar» y «Rendirse» al final', () => {
    const { start } = setup('guest')

    start()
    expect(screen.queryByRole('button', { name: 'Más opciones' })).toBeNull()
    const more = moreOptions()

    expect(more.getByRole('group', { name: 'La mesa' })).toContainElement(more.getByRole('switch', { name: 'Sonidos' }))
    expect(more.getByRole('group', { name: 'El duelo' })).toContainElement(more.getByRole('button', { name: 'Reconectar' }))
    expect(more.getAllByRole('button').at(-1)).toHaveAccessibleName('Rendirse')
    fireEvent.click(more.getByRole('button', { name: 'Reconectar' }))
    expect(screen.queryByRole('dialog', { name: 'Opciones' })).toBeNull()
  })

  it('Opciones lo pide; mientras espera, la línea lo dice con «Cancelar pedido» (y la fila también lo ofrece)', () => {
    vi.useFakeTimers()
    const { start, link } = setup('guest')

    start()
    const more = moreOptions()

    // Una fila sin párrafo de ayuda: lo que explica va en su `title`.
    expect(more.getByRole('button', { name: 'Pasar a manual' })).toHaveAttribute('title', 'Le preguntás a Ana: si acepta, siguen a mano los dos, con la mesa como está. El automático vuelve en la revancha.')
    fireEvent.click(more.getByRole('button', { name: 'Pasar a manual' }))
    expect(link.manuals).toEqual([true])
    core(() => link.set({ manual: 'asking' }))
    expect(more.getByRole('button', { name: 'Cancelar pedido' })).toHaveAttribute('title', 'Esperando a que Ana acepte seguir en modo manual…')
    fireEvent.click(more.getByRole('button', { name: 'Cancelar pedido' }))
    expect(link.manuals).toEqual([true, false])
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(lane()).toHaveAttribute('data-lane', 'thinking')
    expect(lane()).toHaveTextContent('Esperando a que Ana acepte seguir en modo manual…')
    act(() => vi.advanceTimersByTime(THINKING_CANCEL_MS + 10))
    fireEvent.click(within(lane()!).getByRole('button', { name: 'Cancelar pedido' }))
    expect(link.manuals).toEqual([true, false, false])
  })

  it('el pedido del rival va en el medio, como una pregunta: «Pasar a manual» lo acepta y «Seguir en automático» lo rechaza', () => {
    const { start, link } = setup()

    start()
    core(() => link.set({ manual: 'asked' }))
    expect(prompt()).toHaveTextContent('Beto quiere seguir el duelo en modo manual: cada uno mueve sus cartas a mano, con la mesa como está.')
    fireEvent.click(within(prompt()).getByRole('button', { name: 'Seguir en automático' }))
    fireEvent.click(within(prompt()).getByRole('button', { name: 'Pasar a manual' }))
    expect(link.manuals).toEqual([false, true])
    core(() => link.set({ manual: 'idle' }))
    expect(screen.queryByText(/quiere seguir el duelo en modo manual/)).toBeNull()
  })

  it('cómo terminó mi pedido es un aviso: rechazado, sin respuesta o con una carta bajo el control del otro (y entonces la fila no deja pedirlo y dice por qué)', () => {
    const { start, link } = setup()
    const session = start()

    vi.mocked(showToastMessage).mockClear()
    core(() => link.set({ manual: 'asking' }))
    core(() => link.set({ manual: 'declined' }))
    expect(showToastMessage).toHaveBeenLastCalledWith('Beto prefirió seguir en automático.', 'info')
    core(() => link.set({ manual: 'asking' }))
    core(() => link.set({ manual: 'expired' }))
    expect(showToastMessage).toHaveBeenLastCalledWith('Beto no contestó: el duelo sigue en automático.', 'info')
    core(() => link.set({ manual: 'blocked' }))
    expect(showToastMessage).toHaveBeenLastCalledWith('No se pudo pasar a manual: hay una carta bajo el control del otro jugador.', 'warning')

    // Una carta de Beto bajo tu control (`f.c1`): la mesa manual no podría seguirla.
    const mine = session.getSnapshot().mine

    core(() => session.set({ mine: { ...mine, mz: [mine.mz[0]!, { id: 'f.c1', pos: 'atk', counters: 0, materials: [] }, null, null, null] } }))
    const more = moreOptions()

    expect(more.getByRole('button', { name: 'Pasar a manual' })).toBeDisabled()
    expect(more.getByText('Ahora no se puede: hay una carta bajo el control del otro jugador.')).toBeInTheDocument()
  })

  it('acordado, la mesa queda quieta («Pasando a modo manual…»); el invitado sigue a mano con el corte y la mesa del corte', () => {
    const { start, link, calls } = setup('guest')
    const session = start()

    core(() => session.ask(IDLE))
    core(() => link.set({ manual: 'switching' }))
    expect(lane()).toHaveTextContent('Pasando a modo manual…')
    tap(handCard('Ash Blossom'))
    expect(screen.queryByRole('menuitem', { name: 'Invocación Normal' })).toBeNull()
    expect(calls.manual).toEqual([])
    vi.mocked(showToastMessage).mockClear()
    core(() => link.set({ manual: 'agreed', manualDropped: true }))
    // La partida entera: la mesa del arranque con todo lo jugado da la del corte (la manual arranca con ese historial).
    expect(calls.manual.map((game) => replayMat(game.initial, game.actions))).toEqual([session.getSnapshot().mine])
    expect(showToastMessage).toHaveBeenLastCalledWith('Siguen en modo manual. Lo que estaba a medio jugar se descartó: la mesa quedó como estaba.', 'info')
    expect(session.answers).toEqual([])
    expect(dispatches).toBe(0)
  })

  it('sin acuerdo, una mesa manual del invitado (un cliente modificado) no saca al anfitrión del automático', () => {
    const { start, duels, flush, calls, link } = setup()

    start()
    act(() => duels.guest.start(createMatState(['card-1-1', 'card-2-1'], [], 1)))
    flush()
    expect(duels.host.getSnapshot().theirs).not.toBeNull()
    core(() => link.set({ manual: 'asked' }))
    expect(calls.manual).toEqual([])
  })

  it('con el pase acordado (o rearmado ya cortado tras recargar), el anfitrión sigue a mano cuando le llega la mesa manual del invitado', () => {
    const { start, duels, flush, calls, link } = setup()
    const session = start()

    core(() => link.set({ manual: 'agreed' }))
    expect(calls.manual).toEqual([])
    act(() => duels.guest.start(createMatState(['card-1-1', 'card-2-1'], [], 1)))
    flush()
    expect(calls.manual.map((game) => replayMat(game.initial, game.actions))).toEqual([session.getSnapshot().mine])
  })
})

describe('auto-screen-online · deshacer', () => {
  const undoButton = () => screen.getByRole('button', { name: 'Deshacer' })
  const END = { type: 'select_idlecmd', action: 7, index: null } as const
  const UNDO = { state: 'idle', done: 0, mine: false, peer: true } as const

  it('con una jugada tuya, el ícono de Deshacer le pide permiso al rival; esperando, la línea lo dice con «Cancelar pedido» y el ícono queda apagado', () => {
    vi.useFakeTimers()
    const { start, link } = setup()
    const session = start()

    core(() => link.set({ undo: UNDO }))
    core(() => session.ask(IDLE))
    // Todavía no jugaste nada: no hay a qué volver.
    expect(undoButton()).toBeDisabled()
    core(() => session.set({ answers: [{ seat: 0, answer: END }] }))
    fireEvent.click(undoButton())
    expect(link.undos).toEqual([true])
    expect(session.undos).toBe(0)
    core(() => link.set({ undo: { ...UNDO, state: 'asking' } }))
    expect(undoButton()).toBeDisabled()
    expect(lane()).toHaveTextContent('Le pedís a Beto volver atrás tu última jugada…')
    act(() => vi.advanceTimersByTime(THINKING_CANCEL_MS + 10))
    fireEvent.click(within(lane()!).getByRole('button', { name: 'Cancelar pedido' }))
    expect(link.undos).toEqual([true, false])
    vi.useRealTimers()
  })

  it('el pedido del rival va en la línea, antes que la pregunta del núcleo: «No permitir» y «Permitir»', () => {
    const { start, link } = setup()
    const session = start()

    core(() => session.ask(IDLE))
    core(() => link.set({ undo: { ...UNDO, state: 'asked' } }))
    expect(lane()).toHaveAttribute('data-lane', 'ask')
    expect(lane()).toHaveTextContent('Beto quiere volver atrás su última jugada')
    fireEvent.click(within(lane()!).getByRole('button', { name: 'No permitir' }))
    fireEvent.click(within(lane()!).getByRole('button', { name: 'Permitir' }))
    expect(link.undos).toEqual([false, true])
  })

  it('cómo terminó mi pedido es un aviso; lo que se volvió atrás queda en el registro, de quien sea; con un rival de antes, no se ofrece', () => {
    const { start, link } = setup()
    const session = start()

    core(() => session.set({ answers: [{ seat: 0, answer: END }] }))
    vi.mocked(showToastMessage).mockClear()
    for (const [state, text] of [
      ['declined', 'Beto no permitió volver atrás la jugada.'],
      ['expired', 'Beto no contestó: la jugada sigue.'],
      ['none', 'No hay una jugada tuya para volver atrás.'],
    ] as const) {
      core(() => link.set({ undo: { ...UNDO, state: 'asking' } }))
      core(() => link.set({ undo: { ...UNDO, state } }))
      expect(showToastMessage).toHaveBeenLastCalledWith(text, 'info')
    }
    core(() => link.set({ undo: { ...UNDO, done: 1, mine: false } }))
    core(() => link.set({ undo: { ...UNDO, done: 2, mine: true } }))
    // El registro vive en el chat (la línea sobre el campo ya no existe).
    fireEvent.click(screen.getByRole('button', { name: /^Chat/ }))
    const chat = within(screen.getByRole('dialog'))

    expect(chat.getByText('Beto volvió atrás su última jugada.')).toBeInTheDocument()
    expect(chat.getByText('Volviste atrás tu última jugada.')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })

    core(() => link.set({ undo: { ...UNDO, peer: false } }))
    expect(undoButton()).toBeDisabled()
  })
})

describe('auto-screen-online · la fase del rival', () => {
  it('el primer turno del duelo no es un cambio de turno (ni «Tu turno» ni su banda); al pasar el turno, sí', () => {
    vi.useFakeTimers()
    const { start } = setup()
    const session = start()
    const turnBand = () => document.querySelector('[data-fx="banner"][data-turn]')

    // Mientras el núcleo arranca, el turno todavía no es tuyo; arranca el duelo y el turno 1 es tuyo: la mesa no lo anuncia como un pase.
    core(() => session.set({ status: 'waiting', ask: null, overlay: { ...session.getSnapshot().overlay, turn: 0, turnPlayer: 1 } }))
    core(() => session.set({ status: 'waiting', ask: null, overlay: { ...session.getSnapshot().overlay, turn: 1, turnPlayer: 0 } }))
    core(() => session.ask(IDLE))
    expect(turnBand()).toBeNull()
    expect(phaseButton().parentElement!.querySelector('[role="status"]')).not.toHaveTextContent('Tu turno')
    // El turno 2 es del rival y el 3 vuelve a vos: ése sí es un cambio de turno.
    core(() => session.set({ status: 'waiting', ask: null, overlay: { ...session.getSnapshot().overlay, turn: 2, turnPlayer: 1 } }))
    act(() => vi.advanceTimersByTime(3000))
    core(() => session.set({ status: 'waiting', ask: null, overlay: { ...session.getSnapshot().overlay, turn: 3, turnPlayer: 0 } }))
    expect(turnBand()).toHaveAttribute('data-side', 'mine')
  })

  it('en su turno el botón dice la fase que él ve (y en la banda de su color) y «Beto está eligiendo…» va sólo si contesta algo; vos le decís la tuya', () => {
    vi.useFakeTimers()
    const { start, link } = setup()
    const session = start()
    const phaseIs = (name: string) => expect(phaseButton()).toHaveAccessibleName(`Fases: ${name}`)

    // Mi turno, mis jugadas: le digo mi fase, sin estar eligiendo; una pregunta del núcleo sí es estar eligiendo.
    core(() => session.ask(IDLE))
    expect(link.phases.at(-1)).toEqual({ turn: 1, phase: session.getSnapshot().mine.phase, busy: false })
    core(() => session.ask({ type: 'select_yesno', player: 0, description: '31' }))
    expect(link.phases.at(-1)).toMatchObject({ turn: 1, busy: true })

    // El turno 2 es de Beto y el núcleo ya espera su respuesta, pero él no dijo nada de este turno: su mesa está en su Draw Phase y no está eligiendo.
    core(() => link.set({ rivalPhase: { turn: 1, phase: 'main1', busy: false } }))
    core(() => session.set({ status: 'waiting', ask: null, overlay: { ...session.getSnapshot().overlay, turn: 2, turnPlayer: 1 } }))
    phaseIs('Draw Phase')
    expect(lane()).toBeNull()
    // Pasa a su Standby Phase: se ve en el botón y en la banda lima (la del rival) y el lector la oye, todavía sin «está eligiendo».
    core(() => link.set({ rivalPhase: { turn: 2, phase: 'standby', busy: false } }))
    phaseIs('Standby Phase')
    expect(phaseButton().parentElement!.querySelector('[role="status"]')).toHaveTextContent(/Beto.*Standby Phase/)
    expect(document.querySelector('[data-fx="banner"]')).toHaveTextContent(/^Standby Phase$/)
    expect(document.querySelector('[data-fx="banner"]')).toHaveAttribute('data-side', 'theirs')
    expect(lane()).toBeNull()
    // Contesta algo del núcleo: ahora sí.
    core(() => link.set({ rivalPhase: { turn: 2, phase: 'main1', busy: true } }))
    phaseIs('Main Phase 1')
    expect(lane()).toHaveTextContent('Beto está eligiendo…')
    // Lo que dice del turno siguiente antes de que llegue el cambio de turno del núcleo no se adelanta: la del espejo, sin «está eligiendo».
    core(() => link.set({ rivalPhase: { turn: 3, phase: 'battle', busy: true } }))
    phaseIs(PHASES.find((phase) => phase.id === session.getSnapshot().theirs.phase)!.name)
    expect(lane()).toBeNull()

    // Un rival de antes no avisa: la fase del espejo y la línea con cualquier espera, como siempre.
    core(() => link.set({ rivalPhase: null, session }))
    phaseIs(PHASES.find((phase) => phase.id === session.getSnapshot().theirs.phase)!.name)
    expect(lane()).toHaveTextContent('Beto está eligiendo…')

    // El turno vuelve a vos: «Cambio de turno» en violeta (después, tu Draw Phase) y el lector oye «Tu turno».
    core(() => session.set({ status: 'waiting', ask: null, overlay: { ...session.getSnapshot().overlay, turn: 3, turnPlayer: 0 } }))
    expect(document.querySelector('[data-fx="banner"]')).toHaveAttribute('data-turn')
    expect(document.querySelector('[data-fx="banner"]')).toHaveAttribute('data-side', 'mine')
    expect(phaseButton().parentElement!.querySelector('[role="status"]')).toHaveTextContent('Tu turno')
  })

  it('Beto pasa sin jugar: «Cambio de turno», sus fases (las que avisa su mesa), «Cambio de turno» y tus fases, cada una su rato; tu robo, recién con tu Draw Phase a la vista', () => {
    vi.useFakeTimers()
    const { start, link } = setup()
    const session = start()
    const to = (phase: MatPhase, skipDraw = false): MatAction => ({ type: 'phase', phase, ...(skipDraw ? { skipDraw: true } : {}) })
    const hand = () => within(screen.getByRole('list', { name: 'Mano' })).queryAllByRole('listitem').length
    const line: { ms: number; band: string; hand: number }[] = []
    let ms = 0
    const run = (until: number) => {
      for (; ms < until; ms += 50) {
        const strip = document.querySelector<HTMLElement>('[data-fx="banner"]')
        const band = strip ? `${strip.hasAttribute('data-turn') ? 'Cambio de turno' : strip.textContent}/${strip.dataset.side}` : ''

        if (band !== line.at(-1)?.band || hand() !== line.at(-1)?.hand) line.push({ ms, band, hand: hand() })
        act(() => vi.advanceTimersByTime(50))
      }
    }

    core(() => session.ask(IDLE))
    const before = hand()
    // Terminás tu turno: tu End Phase y el pase; el turno 2 es de Beto, que arranca en su Draw Phase y avisa cada fase cuando su mesa la muestra, con el ritmo de esta misma mesa (su
    // turno le llega sin esperar a que la tuya muestre tu pase: su Standby, a los 1250 + 250 + 250 + 2 pasos).
    core(() => session.set({ status: 'waiting', ask: null, mineActions: [to('end'), to('draw', true)], order: ['mine', 'mine'], overlay: { ...session.getSnapshot().overlay, turn: 2, turnPlayer: 1 } }))
    core(() => link.set({ rivalPhase: { turn: 2, phase: 'draw', busy: false } }))
    run(TURN_BAND_MS + 500 + 2 * STEP_MS + 50)
    core(() => link.set({ rivalPhase: { turn: 2, phase: 'standby', busy: false } }))
    run(ms + 500)
    core(() => link.set({ rivalPhase: { turn: 2, phase: 'main1', busy: false } }))
    run(ms + 1250)
    core(() => link.set({ rivalPhase: { turn: 2, phase: 'end', busy: false } }))
    run(ms + 600)
    // Pasa: su turno entero llega del núcleo y, detrás, tu robo, tu Standby y tu Main Phase 1.
    const theirs = [{ type: 'draw', count: 1 } as MatAction, to('standby'), to('main1'), to('end'), to('draw', true)].map((action) => ({ action, reveal: {} }))

    core(() =>
      session.set({
        mineActions: [to('end'), to('draw', true), { type: 'draw', count: 1 }, to('standby'), to('main1')],
        theirsActs: theirs,
        order: ['mine', 'mine', 'theirs', 'theirs', 'theirs', 'theirs', 'theirs', 'mine', 'mine', 'mine'],
        overlay: { ...session.getSnapshot().overlay, turn: 3, turnPlayer: 0 },
      }),
    )
    core(() => session.ask(IDLE))
    run(ms + 3600)
    const bands = line.filter((item, i) => item.band !== '' && item.band !== line[i - 1]?.band)

    expect(bands.map((item) => item.band)).toEqual([
      'Cambio de turno/theirs',
      'Draw Phase/theirs',
      'Standby Phase/theirs',
      'Main Phase 1/theirs',
      'End Phase/theirs',
      'Cambio de turno/mine',
      'Draw Phase/mine',
      'Standby Phase/mine',
      'Main Phase 1/mine',
    ])
    const at = (band: string) => bands.find((item) => item.band === band)!.ms
    const drawn = line.find((item) => item.hand > before)!.ms

    expect(drawn).toBeGreaterThan(at('Draw Phase/mine'))
    expect(drawn).toBeLessThan(at('Standby Phase/mine'))
    // Cada fase, lo justo para leerla (también su Draw Phase, detrás de tu «Cambio de turno»).
    const shown = bands.slice(0, -1).map((item, i) => [item.band, bands[i + 1]!.ms - item.ms] as const)

    expect(shown.filter(([band, gap]) => !band.startsWith('Cambio') && gap < 450)).toEqual([])
    vi.useRealTimers()
  })
})
