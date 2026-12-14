import createCore, {
  cardMatchesOpcode,
  OcgCoreInternal,
  OcgLocation,
  OcgPosition,
  OcgProcessResult,
  OcgQueryFlags,
  OcgResponseType as R,
  ocgMessageTypeStrings,
  type InitializerSync,
  type OcgAttribute,
  type OcgCardData,
  type OcgCoreSync,
  type OcgDuelHandle,
  type OcgMessage,
  type OcgQueryFlags as QueryFlags,
  type OcgRace,
  type OcgResponse,
  type SelectFieldPlace,
} from 'ocgcore-wasm'
import { preloadedReaders } from './auto-data'
import type { TransportFactory } from './auto-session'
import { needsScript, scriptName, teamOrder } from './deck-map'
import { coreSeedOf, isDuelKey } from './duel-key'
import { askFor, eventFor, statsFor } from './referee'
import {
  ASK_SHAPES,
  EVENT_SHAPES,
  IGNORED_MESSAGES,
  MAX_LIST,
  MAX_TEXT,
  readShape,
  type AskType,
  type AutoCommand,
  type AutoEvent,
  type CardStat,
  type CoreAnswer,
  type CoreAsk,
  type EventType,
  type FaultKind,
  type PlacedCard,
  type Setup,
  type Seat,
  type WireEvent,
} from './protocol'

/**
 * El anfitrión del núcleo: posee una instancia de `ocgcore-wasm` (build sync) y un duelo, recibe `AutoCommand` y emite `AutoEvent` ya
 * filtrados por asiento (`referee.ts`). No toca el DOM ni Node: corre igual en Vitest, en un Worker o en un servidor. Los lectores son
 * síncronos e inyectados: en Node salen de archivos, en el navegador los traerá precargados quien lo use.
 *
 * Lo que el núcleo 11.0 y el paquete 0.1.6 no hacen y se resuelve acá (medido en F0):
 * - `constant.lua` y `utility.lua` no se cargan solos; el deck inicial no se baraja (lo baraja `teamOrder`, con la semilla o la clave) y siempre
 *   empieza el jugador 0 (el deck que va primero).
 * - `MSG_WIN` no corta el duelo: el fin es el primer `win`.
 * - Una instancia nueva por duelo (y por cada `rewind`). Aun así, entre dos corridas iguales el núcleo puede contar en otro orden las
 *   pistas seguidas (`PLAYER_HINT` y `CARD_HINT`, al vencer un efecto): `canonical` las ordena, así el mismo duelo da los mismos eventos.
 * - El paquete deja fijo `enableUnsafeLibraries: true` (los scripts tienen `io` y `os` de Lua): los scripts son de un clon conocido, no del usuario.
 * - `send` y `freeDuel` arreglan dos defectos del paquete (ver cada una).
 */

interface HostOptions {
  /** Cómo se carga el wasm. Hay que pasar `wasmBinary` o `locateFile`: si faltan los dos, el paquete baja además el wasm en base64 (+344 KB, +3,5 s). */
  core: Pick<InitializerSync, 'wasmBinary' | 'locateFile' | 'instantiateWasm'>
  cardReader: (code: number) => OcgCardData | null
  /** `constant.lua`, `utility.lua` y sus bibliotecas, y `c<código>.lua`. `null` si no existe (una ficha no tiene script: es normal). */
  scriptReader: (name: string) => string | null
  /** Deja leer una carta que no está en el duelo (la que se declara, `announce_card`): sin esto, sólo valen las precargadas. */
  fetchCard?: (code: number) => Promise<void>
  emit: (event: AutoEvent) => void
  /** Para pruebas: cada mensaje del núcleo tal como llega, antes de filtrarlo (el oráculo de la información oculta lo usa). */
  tap?: (message: OcgMessage) => void
}

export interface AutoHost {
  handle(command: AutoCommand): Promise<void>
  /** Las respuestas aceptadas, en orden: con la semilla y los decks, el duelo entero. */
  readonly answers: readonly CoreAnswer[]
  /** Lo que tardó el núcleo, después de cada respuesta aceptada, en llegar a la pregunta siguiente (ms). */
  readonly timings: readonly number[]
  /** Los scripts que el núcleo pidió después de `startDuel` (las fichas, y lo que un script carga en caliente). */
  readonly hotScripts: readonly string[]
  /** El núcleo y el duelo vivos (para las pruebas que consultan el estado real). */
  readonly live: { lib: OcgCoreSync; handle: OcgDuelHandle } | null
}

type CreateCommand = Extract<AutoCommand, { t: 'create' }>

const HINT_SELECTMSG = 3
const LOG_TYPES = ['error', 'script', 'debug', 'undefined']
const ASKS = new Set(Object.keys(ASK_SHAPES))
const EVENTS = new Set(Object.keys(EVENT_SHAPES))
const IGNORED = new Set<string>(IGNORED_MESSAGES)
const STAT_FLAGS = (OcgQueryFlags.CODE | OcgQueryFlags.POSITION | OcgQueryFlags.ATTACK | OcgQueryFlags.DEFENSE | OcgQueryFlags.LEVEL) as QueryFlags
const HAND_FLAGS = (STAT_FLAGS | OcgQueryFlags.IS_PUBLIC) as QueryFlags

const TYPE_MONSTER = 0x1
const REASON_RELEASE = 0x2
const REASON_SUMMON = 0x10
const RELEASE_FLAGS = (OcgQueryFlags.CODE | OcgQueryFlags.REASON) as QueryFlags
const FROM_PLAY = OcgLocation.MZONE | OcgLocation.SZONE | OcgLocation.HAND
/** Las preguntas de la Invocación por Péndulo misma (qué cartas, dónde y en qué posición): mientras pregunta una de éstas, la Invocación sigue. */
const PENDULUM_ASKS = new Set(['select_unselect_card', 'select_card', 'select_place', 'select_position'])
/** Las que piden la carta siguiente de la misma Invocación: con una de éstas detrás, viene otra (`more`). */
const NEXT_CARD_ASKS = new Set(['select_place', 'select_position'])

const REASON_DESTROY = 0x1

/**
 * El motivo del `move` que el núcleo acaba de contar (de la mano o del campo a otro lado): el mensaje no lo trae, pero la carta lo guarda (`reason`): un Sacrificio (`REASON_RELEASE`,
 * con `REASON_SUMMON` en una Invocación por Sacrificio) o una destrucción (`REASON_DESTROY`: en batalla o por un efecto; mandarla por costo o por efecto sin destruir no lo lleva).
 * Se consulta en su lugar nuevo antes de que el núcleo siga (`duelProcess` corta tras cada paso que cuenta algo, y en un paso una carta se mueve una vez); si ahí no está la misma
 * carta, 0 (no se marca nada).
 */
function reasonOf(lib: OcgCoreSync, handle: OcgDuelHandle, move: { card: number; from: { location: number }; to: { controller: Seat; location: number; sequence: number } }): number {
  if ((move.from.location & FROM_PLAY) === 0 || (move.to.location & (OcgLocation.MZONE | OcgLocation.SZONE | OcgLocation.OVERLAY)) !== 0 || move.to.location === 0) return 0
  const card = lib.duelQuery(handle, { flags: RELEASE_FLAGS, controller: move.to.controller, location: move.to.location as OcgLocation, sequence: move.to.sequence, overlaySequence: 0 })

  return card?.code === move.card && card.reason !== undefined ? card.reason : 0
}
/** El script de una carta sin reglas automáticas (`vanillaScript`). */
const VANILLA_SCRIPT = 'local s,id=GetID()\nfunction s.initial_effect(c) end\n'
const LUA_LOCATION: Record<number, string> = { [OcgLocation.DECK]: 'LOCATION_DECK', [OcgLocation.HAND]: 'LOCATION_HAND', [OcgLocation.MZONE]: 'LOCATION_MZONE', [OcgLocation.SZONE]: 'LOCATION_SZONE', [OcgLocation.GRAVE]: 'LOCATION_GRAVE', [OcgLocation.REMOVED]: 'LOCATION_REMOVED', [OcgLocation.EXTRA]: 'LOCATION_EXTRA' }

/**
 * El script que arma una mesa rearmada (`setup`) antes de `startDuel`, con `Debug.AddCard` (`libdebug.cpp`, el modo puzzle de EDOPro; probado en `auto-resume.slow.test.ts`):
 * las pilas en su orden (el deck, de abajo hacia arriba, cada una arriba: `sequence` 0), las casillas con su posición, un monstruo en las Mágicas y Trampas 0 o 4 es una escala
 * (`LOCATION_PZONE`), la de Campo es `LOCATION_FZONE`, los monstruos del campo cuentan como invocados bien (`true`) y cada material se agrega sobre la casilla ya ocupada.
 */
export function resumeScript(setup: Setup, typeOf: (code: number) => number): string {
  const lines = setup.lp.map((lp, player) => `Debug.SetPlayerInfo(${player}, ${Math.max(0, Math.trunc(lp))}, 0, 1)`)
  const byLocation = (location: number) => setup.cards.filter((card) => card.location === location).sort((a, b) => a.sequence - b.sequence)
  const add = (card: PlacedCard, location: string, sequence: number, proc = false) => lines.push(`Debug.AddCard(${card.code}, ${card.controller}, ${card.controller}, ${location}, ${sequence}, ${card.position}${proc ? ', true' : ''})`)

  for (const location of [OcgLocation.DECK, OcgLocation.HAND, OcgLocation.GRAVE, OcgLocation.REMOVED, OcgLocation.EXTRA]) for (const card of byLocation(location)) add(card, LUA_LOCATION[location]!, 0)
  for (const card of byLocation(OcgLocation.MZONE)) {
    add(card, 'LOCATION_MZONE', card.sequence, true)
    for (const code of card.materials ?? []) lines.push(`Debug.AddCard(${code}, ${card.controller}, ${card.controller}, LOCATION_MZONE, ${card.sequence}, ${OcgPosition.FACEUP})`)
  }
  for (const card of byLocation(OcgLocation.SZONE)) {
    if (card.sequence === 5) add(card, 'LOCATION_FZONE', 0)
    else if ((card.sequence === 0 || card.sequence === 4) && (typeOf(card.code) & TYPE_MONSTER) !== 0) add(card, 'LOCATION_PZONE', card.sequence === 0 ? 0 : 1)
    else add(card, 'LOCATION_SZONE', card.sequence)
  }

  return lines.join('\n')
}

/** `bigint` → texto decimal, en profundidad: lo que el paquete decodifica, listo para JSON. */
const jsonify = (value: unknown): unknown =>
  typeof value === 'bigint' ? value.toString() : Array.isArray(value) ? value.map(jsonify) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, jsonify(item)])) : value

/** La semilla del núcleo (Xoshiro256**, nunca toda en 0) a partir de la semilla u32 del duelo; con la clave del duelo por enlace es `coreSeedOf`. */
const coreSeed = (seed: number): [bigint, bigint, bigint, bigint] => [BigInt(seed) + 1n, 0x9e3779b97f4a7c15n, BigInt(seed) * 0x2545f491n + 7n, 0xd1b54a32d192ed03n]

/** El handle interno del paquete (el puntero del duelo y la entrada de sus lectores). */
function internals(handle: OcgDuelHandle): { handle: number; callback: number } {
  return (handle as unknown as Record<symbol, { handle: number; callback: number }>)[Object.getOwnPropertySymbols(handle)[0]!]!
}

/**
 * Manda la respuesta. Arreglo para el paquete 0.1.6: su codificador de `SORT_CARD` (también el de `SORT_CHAIN`) antepone la cantidad
 * (`i8 n` + n bytes) y el núcleo espera sólo los n bytes (`playerop.cpp`, `sort_card`), así que todo orden explícito vuelve como `RETRY`;
 * se escriben los n bytes a mano. ponytail: parche local, sacarlo cuando el paquete lo corrija.
 */
export function send(lib: OcgCoreSync, handle: OcgDuelHandle, response: OcgResponse): void {
  if (response.type !== R.SORT_CARD || !response.order) return lib.duelSetResponse(handle, response)
  const mod = lib[OcgCoreInternal].module
  const top = mod.stackSave()
  const ptr = mod.stackAlloc(response.order.length)

  ;(mod as unknown as { HEAPU8: Uint8Array }).HEAPU8.set(Uint8Array.from(response.order), ptr)
  mod._ocgapiDuelSetResponse(internals(handle).handle, ptr, response.order.length)
  mod.stackRestore(top)
}

/** Libera el duelo y la entrada de sus lectores, que `destroyDuel` del paquete 0.1.6 deja en su `Map` interno (fuga: crece el heap con cada duelo). */
function freeDuel(lib: OcgCoreSync, handle: OcgDuelHandle): void {
  const { callback } = internals(handle)

  lib.destroyDuel(handle)
  lib[OcgCoreInternal].callbacks.delete(callback)
}

/** Dónde trae un evento códigos de carta: `code` y `card` de un lugar, las listas de `cards` y de `returned_to_extra`. */
const CODE_KEYS = new Set(['code', 'card', 'cards', 'returned_to_extra'])

/** Los códigos de carta de un evento ya filtrado para un asiento (`eventFor`): lo que ese asiento vio. Lo que no puede ver viaja con código 0 y no cuenta. */
export function seenCodes(value: unknown, out: Set<number>, key = ''): Set<number> {
  if (Array.isArray(value)) for (const item of value) seenCodes(item, out, key)
  else if (typeof value === 'number') {
    if (value > 0 && CODE_KEYS.has(key)) out.add(value)
  } else if (value !== null && typeof value === 'object') for (const [field, item] of Object.entries(value)) seenCodes(item, out, field)

  return out
}

const HINTS = new Set(['card_hint', 'player_hint'])

/** Los eventos con cada tramo de pistas seguidas (`card_hint`, `player_hint`) en un orden fijo: el núcleo no lo garantiza entre corridas. */
export function canonical(events: readonly WireEvent[]): WireEvent[] {
  const out: WireEvent[] = []

  for (let i = 0; i < events.length; ) {
    let j = i

    while (j < events.length && HINTS.has(events[j]!.type)) j += 1
    if (j === i) out.push(events[i++]!)
    else {
      out.push(...events.slice(i, j).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)))
      i = j
    }
  }

  return out
}

/**
 * Corre `create` con la hora fija. El Lua del núcleo se siembra con la hora al crear el duelo (`luai_makeseed`, `time(NULL)` → `Date.now()` en el wasm), y con otra semilla
 * el mismo duelo puede salir distinto (una pista de Solfachord Happiness que vence un turno más tarde): deshacer, el replay y la misma semilla tienen que re-simular igual.
 */
function atFixedTime<T>(create: () => T): T {
  const now = Date.now

  Date.now = () => 0
  try {
    return create()
  } finally {
    Date.now = now
  }
}

/** El texto en `MAX_TEXT` como mucho (un error de Lua trae la pila entera): más largo, `parseAutoEvent` no lo lee y el `fault` se perdería. No parte un par sustituto. */
export function clip(text: string): string {
  if (text.length <= MAX_TEXT) return text
  const cut = text.slice(0, MAX_TEXT - 1)

  return `${/[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut}…`
}

/** La respuesta en el formato del paquete. */
export function toResponse(answer: CoreAnswer): OcgResponse {
  switch (answer.type) {
    case 'select_battlecmd':
      return { type: R.SELECT_BATTLECMD, action: answer.action, index: answer.index }
    case 'select_idlecmd':
      return { type: R.SELECT_IDLECMD, action: answer.action, index: answer.index }
    case 'select_effectyn':
      return { type: R.SELECT_EFFECTYN, yes: answer.yes }
    case 'select_yesno':
      return { type: R.SELECT_YESNO, yes: answer.yes }
    case 'select_option':
      return { type: R.SELECT_OPTION, index: answer.index }
    case 'select_card':
      return { type: R.SELECT_CARD, indicies: answer.indices }
    case 'select_chain':
      return { type: R.SELECT_CHAIN, index: answer.index }
    case 'select_place':
      return { type: R.SELECT_PLACE, places: answer.places as SelectFieldPlace[] }
    case 'select_disfield':
      return { type: R.SELECT_DISFIELD, places: answer.places as SelectFieldPlace[] }
    case 'select_position':
      return { type: R.SELECT_POSITION, position: answer.position as OcgPosition }
    case 'select_tribute':
      return { type: R.SELECT_TRIBUTE, indicies: answer.indices }
    case 'sort_card':
    case 'sort_chain':
      return { type: R.SORT_CARD, order: answer.order }
    case 'select_counter':
      return { type: R.SELECT_COUNTER, counters: answer.counters }
    case 'select_sum':
      return { type: R.SELECT_SUM, indicies: answer.indices }
    case 'select_unselect_card':
      return { type: R.SELECT_UNSELECT_CARD, index: answer.index }
    // El codificador junta la lista con OR: la máscara entera va como un solo elemento.
    case 'announce_race':
      return { type: R.ANNOUNCE_RACE, races: [BigInt(answer.races) as OcgRace] }
    case 'announce_attrib':
      return { type: R.ANNOUNCE_ATTRIB, attributes: [answer.attributes as OcgAttribute] }
    case 'announce_card':
      return { type: R.ANNOUNCE_CARD, card: answer.code }
    case 'announce_number':
      return { type: R.ANNOUNCE_NUMBER, value: answer.index }
    case 'rock_paper_scissors':
      return { type: R.ROCK_PAPER_SCISSORS, value: answer.value as 1 | 2 | 3 }
  }
}

/**
 * La cola de comandos del anfitrión (el Worker y `localTransport`): de a uno y en orden. Un `rewind` con otro `rewind` justo detrás no se re-simula: la sesión sólo mira la
 * última tanda que pidió y cada re-simulación es un núcleo nuevo desde el turno 1 (crear el duelo, unos 440 ms en un celular, y rehacer todas las respuestas). Sin esto, tocar
 * Deshacer N veces seguidas eran N re-simulaciones en fila con la mesa «pensando». El saltado manda igual el `loading` 0 de su tanda (la sesión cuenta una por pedido) y el
 * anfitrión conserva sus respuestas: el `rewind` de detrás (a una jugada anterior) recorta de ahí.
 */
export function commandQueue(ready: Promise<unknown>, run: (command: AutoCommand) => Promise<void> | void, emit: (event: AutoEvent) => void): (command: AutoCommand) => void {
  let queue = ready
  const waiting: AutoCommand[] = []

  return (command) => {
    waiting.push(command)
    queue = queue
      .then(() => {
        const next = waiting.shift()!

        return next.t === 'rewind' && waiting[0]?.t === 'rewind' ? emit({ t: 'loading', done: 0, total: 0 }) : run(next)
      })
      .catch((error: unknown) => emit({ t: 'fault', kind: 'crash', message: `core host failed: ${error instanceof Error ? error.message : String(error)}` }))
  }
}

/**
 * El anfitrión en el mismo proceso (pruebas y Node), como transporte de `auto-session.ts`: los mismos comandos y eventos que el Worker
 * (`core-host.worker.ts`), de a uno y en orden (`commandQueue`). `onHost` deja ver el anfitrión (las pruebas consultan el estado real del núcleo).
 */
export function localTransport(core: HostOptions['core'], onHost?: (host: AutoHost) => void): TransportFactory {
  return (data) => {
    let listener: ((event: AutoEvent) => void) | null = null
    let alive = true
    const emit = (event: AutoEvent) => {
      if (alive) listener?.(event)
    }
    const host = data.then((loaded) => {
      const made = createAutoHost({ core, ...preloadedReaders(loaded, emit), emit })

      onHost?.(made)
      return made
    })
    // Si los datos no llegan, la sesión ya lo dice: los comandos no van a ningún lado. Terminado, lo que quede en la cola no corre, salvo `destroy`.
    const send = commandQueue(
      host.catch(() => {}),
      async (command) => (alive || command.t === 'destroy' ? (await host).handle(command) : undefined),
      emit,
    )

    return {
      send,
      onEvent: (next) => void (listener = next),
      // Como el Worker al morir: lo que quede en la cola no corre y el duelo se libera.
      terminate() {
        alive = false
        send({ t: 'destroy' })
      },
    }
  }
}

export function createAutoHost(options: HostOptions): AutoHost {
  if (!options.core.wasmBinary && !options.core.locateFile) throw new Error('core-host: pass wasmBinary or locateFile (without them the package also downloads the base64 wasm)')
  const { emit } = options
  const answers: CoreAnswer[] = []
  const timings: number[] = []
  const hotScripts: string[] = []
  let live: { lib: OcgCoreSync; handle: OcgDuelHandle } | null = null
  let setup: CreateCommand | null = null
  let pending: { askId: number; seat: Seat; ask: CoreAsk; title?: string } | null = null
  let nextAskId = 1
  let started = false
  let ended = false
  /**
   * Lo que cada asiento vio en el duelo, en el orden en que lo vio: los eventos que le llegaron (ya filtrados) y la mano del otro que un efecto deja a la vista (`stats`, sin mensaje).
   * Con su deck (la lista que armó), de ahí salen las que puede declarar (`announce_card`): nunca el deck, la mano ni el Extra boca abajo del otro, que en el duelo por enlace viajarían
   * al invitado. Se rearma con cada re-simulación.
   */
  let known: [Set<number>, Set<number>] = [new Set(), new Set()]
  /**
   * Lo que el núcleo no dice y se sabe por la respuesta: quién está haciendo una Invocación por Péndulo (contestó la Invocación Especial de una carta de su Zona de Péndulo, `ask-ui.ts`;
   * dura mientras el núcleo pregunte por esa Invocación, `PENDULUM_ASKS`) y si el último Sacrificio fue el de una Invocación (la marca va a la Invocación Normal que sigue).
   */
  let pendulum: Seat | null = null
  let tributeSummon = false

  /** Las marcas del anfitrión en un evento del núcleo, antes de repartirlo: el Sacrificio y la destrucción en `move`, el Sacrificio en la Invocación que paga y el Péndulo en `spsummoning`. */
  function mark(event: WireEvent, lib: OcgCoreSync, handle: OcgDuelHandle): WireEvent {
    switch (event.type) {
      case 'move': {
        const reason = reasonOf(lib, handle, event)
        // Destruida desde una casilla del campo (no un material de debajo de un Xyz).
        const destroyed = (reason & REASON_DESTROY) !== 0 && (event.from.location & (OcgLocation.MZONE | OcgLocation.SZONE)) !== 0 && (event.from.location & OcgLocation.OVERLAY) === 0

        if ((reason & REASON_RELEASE) === 0) return destroyed ? { ...event, destroyed: true } : event
        if ((reason & REASON_SUMMON) !== 0) tributeSummon = true
        return { ...event, tribute: true }
      }
      case 'summoning':
        if (!tributeSummon) return event
        tributeSummon = false
        return { ...event, tribute: true }
      case 'set': {
        const paid = tributeSummon

        tributeSummon = false
        return paid ? { ...event, tribute: true } : event
      }
      case 'spsummoning':
        return pendulum === null ? event : { ...event, pendulum: true }
      // Terminó la Invocación (o algo se encadenó): lo que se invoque después ya no es por Péndulo.
      case 'spsummoned':
      case 'chaining':
        pendulum = null
        return event
      default:
        return event
    }
  }

  const fault = (kind: FaultKind, message: string, cards?: number[]) => emit({ t: 'fault', kind, message: clip(message), ...(cards ? { cards } : {}) })

  /** Las que `seat` puede declarar: las que vio (primero) y las de su deck que cumplen el filtro (`cardMatchesOpcode`: la regla del núcleo; un arte alternativo no vale, su original sí). */
  function declarable(seat: Seat, opcodes: readonly string[]): number[] {
    const filter = opcodes.map(BigInt)
    const codes = new Set<number>()
    const deck = setup ? [...setup.decks[seat]!.main, ...setup.decks[seat]!.extra] : []

    for (const code of new Set([...known[seat], ...deck])) {
      const card = options.cardReader(code)
      const original = card?.alias ? options.cardReader(card.alias) : null

      for (const named of [card, original]) if (named && cardMatchesOpcode(named, filter)) codes.add(named.code)
    }

    return [...codes]
  }

  function free() {
    if (live) freeDuel(live.lib, live.handle)
    live = null
    pending = null
    pendulum = null
    tributeSummon = false
    started = false
    ended = false
  }

  function ask(next: { seat: Seat; ask: CoreAsk; title?: string }) {
    pending = { askId: nextAskId++, ...next }
    const asked = next.ask.type === 'announce_card' ? { ...next.ask, cards: declarable(next.seat, next.ask.opcodes) } : next.ask

    emit({ t: 'ask', seat: next.seat, askId: pending.askId, ask: askFor(next.seat, asked), ...(next.title === undefined ? {} : { title: next.title }) })
  }

  function stats(lib: OcgCoreSync, handle: OcgDuelHandle) {
    const cards: CardStat[] = []

    for (const controller of [0, 1] as const) {
      for (const location of [OcgLocation.MZONE, OcgLocation.SZONE]) {
        lib.duelQueryLocation(handle, { flags: STAT_FLAGS, controller, location }).forEach((card, sequence) => {
          if (card?.code) cards.push({ code: card.code, controller, location, sequence, position: card.position ?? 0, attack: card.attack ?? 0, defense: card.defense ?? 0, level: card.level ?? 0 })
        })
      }
      // La mano, sólo lo que es público por un efecto (`EFFECT_PUBLIC`: Ceremonial Bell, Respect Play): el núcleo no manda ningún mensaje, se consulta (`statsFor` la deja pasar).
      lib.duelQueryLocation(handle, { flags: HAND_FLAGS, controller, location: OcgLocation.HAND }).forEach((card, sequence) => {        if (card?.code && card.isPublic) cards.push({ code: card.code, controller, location: OcgLocation.HAND, sequence, position: card.position ?? 0, attack: card.attack ?? 0, defense: card.defense ?? 0, level: card.level ?? 0 })
      })
    }
    for (const seat of [0, 1] as const) {
      const seen = statsFor(seat, cards)

      for (const card of seen) known[seat].add(card.code)
      emit({ t: 'stats', seat, cards: seen })
    }
  }

  /** Corre el núcleo hasta la próxima pregunta o el fin, reparte lo que contó y pregunta. Devuelve si el núcleo rechazó la última respuesta. */
  function run(previous: typeof pending): boolean {
    const { lib, handle } = live!
    const events: [WireEvent[], WireEvent[]] = [[], []]
    let question: { seat: Seat; ask: CoreAsk } | null = null
    const titles: (string | undefined)[] = []
    let retry = false
    let win: { player: number; reason: number } | null = null
    let status: number = OcgProcessResult.CONTINUE

    try {
      while (status === OcgProcessResult.CONTINUE && !win) {
        status = lib.duelProcess(handle)
        for (const message of lib.duelGetMessage(handle)) {
          // El fin es el primer WIN: lo que el núcleo cuente después (más WIN, pistas, otra pregunta) no viaja.
          if (win) break
          const name = ocgMessageTypeStrings.get(message.type as never) as string | undefined
          const raw = message as OcgMessage & Record<string, unknown>

          options.tap?.(message)

          if (name === 'retry') retry = true
          else if (name === 'win') win ??= { player: raw.player as number, reason: raw.reason as number }
          else if (name === 'hint' && raw.hint_type === HINT_SELECTMSG) titles[raw.player as number] = String(raw.hint)
          else if (name && ASKS.has(name)) {
            const parsed = readShape(ASK_SHAPES[name as AskType], jsonify(raw))

            if (parsed) question = { seat: (raw.player as Seat) ?? 0, ask: { type: name, ...parsed } as CoreAsk }
            else fault('unhandled', `question with an unknown shape: ${name}`)
          } else if (name && EVENTS.has(name)) {
            const parsed = readShape(EVENT_SHAPES[name as EventType], jsonify(raw))

            if (!parsed) fault('unhandled', `message with an unknown shape: ${name}`)
            else {
              const event = mark({ type: name, ...parsed } as WireEvent, lib, handle)

              for (const seat of [0, 1] as const) {
                const seen = eventFor(seat, event)

                if (seen) {
                  events[seat].push(seen)
                  seenCodes(seen, known[seat])
                }
              }
            }
          } else if (!name || !IGNORED.has(name)) fault('unhandled', `unhandled message: ${name ?? message.type}`)
        }
      }
    } catch (error) {
      ended = true
      fault('crash', `core crashed: ${error instanceof Error ? error.message : String(error)}`)
      return false
    }

    // La Invocación por Péndulo cuenta cada carta en una tanda (entre una y otra pregunta dónde y en qué posición va la siguiente): la última lleva `more` sólo si sigue la Invocación.
    const going = pendulum !== null && question?.seat === pendulum && PENDULUM_ASKS.has(question.ask.type)
    const next = going && NEXT_CARD_ASKS.has(question!.ask.type)

    if (!going) pendulum = null
    for (const told of events) {
      const last = told.findLastIndex((event) => event.type === 'spsummoning' && event.pendulum)

      told.forEach((event, index) => {
        if (event.type === 'spsummoning' && event.pendulum && (index < last || next)) told[index] = { ...event, more: true }
      })
    }
    if (question) events[1 - question.seat]!.push({ type: 'waiting' })
    // Una tanda de más de `MAX_LIST` no se lee del otro lado: viaja en varias, en orden y con el mismo `n`. Un `move` que quede al final de una
    // pierde el `summoning` que lo sigue (el adaptador lo busca en la misma tanda): la mesa no dice si fue Normal o Especial, nada más.
    for (const seat of [0, 1] as const) {
      const told = canonical(events[seat])

      for (let i = 0; i < told.length; i += MAX_LIST) emit({ t: 'events', seat, n: answers.length, events: told.slice(i, i + MAX_LIST) })
    }
    stats(lib, handle)

    if (win || status === OcgProcessResult.END) {
      ended = true
      emit({ t: 'end', winner: win ? win.player : 2, reason: win ? win.reason : 0 })
    } else if (question) {
      const asked: { seat: Seat; ask: CoreAsk } = question
      const title = titles[asked.seat]

      ask({ ...asked, ...(title === undefined ? {} : { title }) })
    } else if (retry && previous) {
      fault('retry', `RETRY: the core rejected the answer to ${previous.ask.type}`)
      ask(previous)
    } else {
      ended = true
      fault('crash', 'the core is waiting without a question')
    }
    return retry && !question
  }

  function give(answer: CoreAnswer) {
    const asked = pending

    if (!asked || ended || !live) return
    if (answer.type !== asked.ask.type) {
      fault('answer', `answer ${answer.type} to a ${asked.ask.type} question`)
      return
    }
    pending = null
    answers.push(answer)
    if (answer.type === 'select_idlecmd' && asked.ask.type === 'select_idlecmd' && answer.action === 1 && answer.index !== null && asked.ask.special_summons[answer.index]?.location === OcgLocation.SZONE) pendulum = asked.seat
    const start = performance.now()

    send(live.lib, live.handle, toResponse(answer))
    if (run(asked)) answers.pop()
    else timings.push(performance.now() - start)
  }

  /**
   * Una carta con efecto y sin script juega sin efectos, como en Dueling Nexus: con un script vacío (sin él, el núcleo igual la deja sin efectos, pero avisa un error de
   * script por cada copia al llamar a `initial_effect`). Las fichas y los Normales no lo piden.
   */
  function vanillaScript(name: string): string | null {
    const code = /^c(\d+)\.lua$/.exec(name)?.[1]
    const card = code ? options.cardReader(Number(code)) : null

    return card && needsScript(card) && scriptName(card) === name ? VANILLA_SCRIPT : null
  }

  async function start(command: CreateCommand, replay: readonly CoreAnswer[]) {
    free()
    const codes = [...new Set([...command.decks.flatMap((deck) => [...deck.main, ...deck.extra]), ...(command.setup?.cards.flatMap((card) => [card.code, ...(card.materials ?? [])]).filter((code) => code > 0) ?? [])])]
    // Una carta sin script juega sin efectos (`deck-map.ts`); una sin datos no puede jugar: la sesión la deja afuera, así que un `create` que la nombra está mal armado.
    const missing = codes.filter((code) => !options.cardReader(code))

    if (missing.length > 0) {
      fault('rules', `cards without data: ${missing.length}`, missing)
      return
    }

    // Una clave que no es la de `duel-key.ts` no pasa `parseAutoCommand`; ésta llegó sin pasar por él. El texto no la repite: la clave no sale del anfitrión.
    if (command.key !== undefined && !isDuelKey(command.key)) {
      fault('setup', 'invalid duel key')
      return
    }
    let orders: number[][]

    try {
      orders = command.decks.map((_, team) => teamOrder(command, team))
    } catch (error) {
      fault('setup', error instanceof Error ? error.message : String(error))
      return
    }

    known = [new Set(), new Set()]
    emit({ t: 'loading', done: 0, total: codes.length })
    const lib = await createCore({ sync: true, ...options.core })
    const team = (player: CreateCommand['players'][number]) => ({ startingLP: player.lp, startingDrawCount: player.hand, drawCountPerTurn: player.draw })
    const handle = atFixedTime(() =>
      lib.createDuel({
        flags: BigInt(command.flags),
        seed: command.key === undefined ? coreSeed(command.seed) : coreSeedOf(command.key),
        team1: team(command.players[0]!),
        team2: team(command.players[1]!),
        cardReader: (code) => options.cardReader(code),
        scriptReader: (name) => {
          if (started) hotScripts.push(name)

          return options.scriptReader(name) ?? vanillaScript(name)
        },
        errorHandler: (type, text) => fault('script', `${LOG_TYPES[type] ?? type}: ${text}`),
      }),
    )

    if (!handle) {
      fault('setup', 'createDuel returned null')
      return
    }
    live = { lib, handle }
    for (const name of ['constant.lua', 'utility.lua']) {
      const text = options.scriptReader(name)

      if (text === null || !lib.loadScript(handle, name, text)) {
        fault('setup', `could not load ${name}`)
        free()
        return
      }
    }
    if (command.setup) {
      // La mesa rearmada (pasar de manual a automático): cada carta donde estaba, con la biblioteca `Debug` del modo puzzle (materiales, zonas de Péndulo y la invocación hecha bien).
      const lua = resumeScript(command.setup, (code) => options.cardReader(code)?.type ?? 0)

      if (!lib.loadScript(handle, 'resume.lua', lua)) {
        fault('setup', 'could not rebuild the table in the core')
        free()
        return
      }
    } else {
      // Cada carta del Main va arriba (sequence 0): se agregan al revés, así `orders[team][0]` queda arriba de todo.
      orders.forEach((order, team) => {
        for (const code of [...order].reverse()) lib.duelNewCard(handle, { team: team as Seat, duelist: 0, code, controller: team as Seat, location: OcgLocation.DECK, sequence: 0, position: OcgPosition.FACEDOWN_DEFENSE })
        for (const code of command.decks[team]!.extra) lib.duelNewCard(handle, { team: team as Seat, duelist: 0, code, controller: team as Seat, location: OcgLocation.EXTRA, sequence: 0, position: OcgPosition.FACEDOWN_DEFENSE })
      })
    }
    lib.startDuel(handle)
    started = true
    emit({ t: 'loading', done: codes.length, total: codes.length })
    run(null)
    for (const answer of replay) {
      await readable(answer)
      give(answer)
    }
  }

  /** La carta declarada, legible antes de contestar (también re-simulando: la misma fila, la misma respuesta aceptada). */
  async function readable(answer: CoreAnswer) {
    if (answer.type === 'announce_card') await options.fetchCard?.(answer.code)
  }

  return {
    answers,
    timings,
    hotScripts,
    get live() {
      return live
    },
    async handle(command) {
      switch (command.t) {
        case 'create':
          setup = command
          answers.length = 0
          timings.length = 0
          hotScripts.length = 0
          await start(command, command.answers ?? [])
          break
        // Una respuesta vieja (dos toques, una reconexión) se descarta en `give`: no es la de la pregunta pendiente.
        case 'answer':
          if (pending && command.askId === pending.askId) {
            await readable(command.answer)
            give(command.answer)
          }
          break
        case 'rewind':
          // Más allá de lo jugado no hay a dónde volver: callarlo dejaría a quien lo pidió esperando la re-emisión para siempre.
          if (command.to > answers.length) fault('crash', `cannot rewind to ${command.to}: there are ${answers.length} answers`)
          else if (setup) {
            const keep = answers.slice(0, command.to)

            answers.length = 0
            timings.length = 0
            hotScripts.length = 0
            await start(setup, keep)
          }
          break
        case 'destroy':
          free()
          setup = null
          break
      }
    },
  }
}
