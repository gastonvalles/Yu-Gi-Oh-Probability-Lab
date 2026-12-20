import { t, type MessageKey } from '../../i18n'
import type { ApiCardReference } from '../../types'
import { nowStat, type PickStat } from '../field-stats'
import { PHASES, type MatPhase, type MatPile, type MatPos, type MatSpot, type MatState, type MatTarget } from '../practice-mat'
import { spotOf, type Adapter, type AutoOverlay, type CardRef, type ChainLink, type Side, type TriggerCause } from './adapter'
import type { AskWhyView } from './ask-why'
import type { TallyView } from './tally'
import { passivePolicy } from './policies'
import { LOCATION as L, POSITION as P, parseAnswer, type AskOf, type AskType, type CoreAnswer, type CoreAsk, type Seat } from './protocol'

/**
 * Duelos automáticos · las preguntas del núcleo en la mesa de siempre (§2–§4 del diseño de F2b). Puro: sin React, sin DOM y sin el
 * paquete del núcleo. `openAsk` traduce una pregunta (`CoreAsk`) a lo que la pantalla muestra (`askView`): los ítems legales de cada carta,
 * las fases, las casillas que se encienden, las cartas que se eligen con su cuenta, el sí o no, las opciones y el orden; `step` lleva cada
 * toque a la respuesta (siempre por `parseAnswer`) cuando la pregunta queda completa. Un toque que la pregunta no admite no hace nada. Lo que
 * no tiene pantalla todavía, lo que tiene una sola respuesta y lo que decide un ajuste se contesta solo (`view.auto`).
 * Las palabras son las de la mesa (`practice.menu.*`); lo que pide un texto nuevo va como dato y lo compone la pantalla. Las validaciones son
 * las del núcleo (`playerop.cpp`): lo que se ofrece es lo que el núcleo acepta.
 */

/** Lo que se consulta del adaptador: la carta de un lugar, su código y las dos mesas (posiciones y pilas). `Adapter` lo cumple tal cual. */
export interface AskQueries extends Pick<Adapter, 'idAt' | 'codeOf'> {
  readonly mine: MatState
  readonly theirs: { readonly state: MatState }
  /** De quién es el turno y la fase del núcleo: una cadena vacía en tu Main Phase no pregunta (el menú de la mesa ofrece lo mismo). Sin él, pregunta. */
  readonly overlay?: Pick<AutoOverlay, 'turnPlayer' | 'phase'>
}

export interface AskContext {
  queries: AskQueries
  /** «Respuestas»: preguntar siempre que tengas algo que activar, o nunca. «Casilla»: preguntar, o la primera libre. */
  prefs: { chainMode: ChainMode; placeMode: 'ask' | 'auto' }
  /** La fase de ahora (la del overlay): marca la actual en `phaseItems`. */
  phase?: MatPhase | null
  /** La máscara de tipo del `.cdb` (como `AdapterOptions.typeOf`): una Mágica o Trampa de la mano dice «Activar». */
  typeOf?: (code: number) => number
  /** El rótulo de un efecto: el `strN` de la carta que nombra el `desc` (`splitDesc`), o null si no tiene (un texto del sistema, una carta sin ese texto). */
  effectLabel?: (code: number, description: string) => string | null
  /** La casilla donde se soltó la carta de la jugada elegida: si está libre, contesta una pregunta de una casilla (`select_place`) sin mostrarla. */
  prefer?: ZoneTarget
}

/** Cuándo pregunta una cadena que se puede pasar: `ask` («Siempre»), siempre que tengas algo que activar; `never`, nunca (las obligatorias, igual). */
export type ChainMode = 'ask' | 'never'

/** La clase de casilla a la que una jugada saca una carta de la mano: una de monstruo o una de Mágicas y Trampas (la de campo y las escalas las distingue la mesa). */
export type Into = 'monster' | 'spell'

/** Una opción de un menú. Elegirla es el gesto `{ kind: 'item', answer }`; con `children` no contesta: abre el segundo paso («¿cuál efecto?»). */
export interface AskItem {
  label: string
  answer?: CoreAnswer
  children?: AskItem[]
  /** Adónde saca la carta (Invocar, Colocar, activar una Mágica o Trampa de la mano, una escala): soltarla en esa clase de casilla la ofrece (`itemsInto`). */
  into?: Into
  /** El efecto que activa: para resaltar su frase en el detalle. */
  effect?: { code: number; description: string }
  /** Desde dónde se activa (una activación): su casilla, su pila o debajo de un Xyz. */
  at?: AskPlace
  /** En las fases: la de ahora, y las que el núcleo no ofrece. */
  current?: boolean
  disabled?: boolean
  /** En las fases: a cuál pasa (`phase-stops.ts` lo anota). */
  to?: MatPhase
}

/** Una carta de la pregunta: dónde está en la mesa (`ref`, o null si sólo se nombra por código) y dónde se toca. */
export interface AskCard {
  ref: CardRef | null
  code: number
  place: 'field' | 'hand' | 'pile' | 'material' | 'none'
  pile?: MatPile
  /** Sin `ref` (la mesa no la ubicó), dónde dice el núcleo que está y de quién es: para que el menú diga su lugar igual. */
  seen?: { from: MatPile | 'field' | 'material'; theirs: boolean }
  /** Lo que vale: en un Sacrificio, `release_param`; en una suma, `amount` (dos valores: u16 bajo y alto). */
  value?: number
}

export interface CardPick {
  type: 'select_card' | 'select_unselect_card' | 'select_tribute' | 'select_sum' | 'announce_card'
  /** En unselect_card, las elegibles y después las ya elegidas (su índice es la respuesta); en una suma, las de `selects` y después las fijas; al declarar, las que se ofrecen (por código). */
  cards: AskCard[]
  /** Las elegidas, en el orden en que se tocaron (las fijas y las ya elegidas, siempre). */
  chosen: number[]
  /** Las fijas: elegidas y no se sueltan. */
  locked: number[]
  /** Lo que un toque acepta ahora: soltar una elegida o sumar una que todavía deja completar la pregunta. */
  eligible: number[]
  /** Dónde se eligen: todas en la mesa (mi mano y los dos campos), todas en una pila mía (`pile`) o en una lista aparte. */
  surface: 'mat' | 'pile' | 'list'
  pile: MatPile | null
  min: number
  max: number
  /** La cuenta del rótulo: cartas elegidas de `max`; en Sacrificios, lo que valen de `min`; en una suma, los niveles de `amount`. */
  count: { now: number; need: number }
  /** Una suma «al menos» (Ritual) y no exacta. */
  atLeast?: boolean
  /** «Listo» contesta ahora. */
  done: boolean
}

export type { PickStat }

/**
 * La etiqueta de ATK/DEF de elegir en el campo: de las cartas de `ids` (las elegibles y las elegidas de un lado), las que son un monstruo en una zona de monstruos de `mat` y tienen
 * lo que consultó el anfitrión (`overlay.stats`: el ATK/DEF de ahora, nunca el impreso; una carta colocada del rival no lo trae; `nowStat`). También las tuyas boca abajo, que la
 * etiqueta de siempre (`fieldStatsOf`) no lleva. `cardOf`, la carta del catálogo de cada una si se la conoce: su Nivel, Rango o LINK (`nowStat`).
 */
export function pickStatsOf(mat: MatState, ids: Iterable<string>, stats: Readonly<Record<string, { attack: number; defense: number; level: number }>>, cardOf?: (id: string) => ApiCardReference | null | undefined): ReadonlyMap<string, PickStat> {
  const monsters = new Set([...mat.mz, ...mat.emz].flatMap((placed) => (placed ? [placed.id] : [])))
  const out = new Map<string, PickStat>()

  for (const id of ids) {
    const stat = monsters.has(id) ? nowStat(stats[id], cardOf?.(id)) : null

    if (stat) out.set(id, stat)
  }

  return out
}

export interface ZoneTarget extends MatTarget {
  side: Side
}

export interface ZonePick {
  count: number
  /** Las casillas libres (relativas a quien elige), de los dos lados: la pantalla las enciende donde están. */
  targets: ZoneTarget[]
  chosen: ZoneTarget[]
}

export interface AskPromptView {
  /** La carta del efecto (`select_effectyn`); null en un sí o no a secas. */
  card: AskCard | null
  /** Dónde está la carta del efecto: su casilla, su pila o debajo de un Xyz. */
  at?: AskPlace
  /** El núcleo pregunta por un efecto que se disparó (`desc` 221: «On [lugar], Activate Trigger Effect of [carta]?» de EDOPro). */
  trigger?: boolean
  description: string
  yes: CoreAnswer
  no: CoreAnswer
}

export interface AskOptionsView {
  of: 'option' | 'position' | 'number' | 'race' | 'attribute' | 'rps'
  /** Cuántas se eligen: una, o `count` Tipos o Atributos. Con todas elegidas, contesta. */
  count: number
  /** `value`: el índice (opción, número), la posición (1, 2, 4, 8), el bit (Tipo, Atributo) o la mano (piedra, papel o tijera, `RPS`). Sin `label`, la pantalla lo nombra. */
  options: { value: number; label?: string; description?: string }[]
  chosen: number[]
  /** En la posición, la carta (`select_position` la trae): el título la nombra. */
  card?: number
}

export interface AskSortView {
  cards: AskCard[]
  /** Los índices de `cards` en el orden en que se tocaron. */
  order: number[]
  done: boolean
}

/** Sacar contadores (`select_counter`): de qué cartas y cuántos de cada una. */
export interface AskCounterView {
  /** Las cartas con contadores; `value`, cuántos tiene cada una (lo más que se le saca). */
  cards: AskCard[]
  /** Cuántos se sacan de cada una (por índice de `cards`). */
  now: number[]
  /** Cuántos pide el núcleo, en total. */
  need: number
  done: boolean
}

export interface AskView {
  askId: number
  type: AskType
  title?: string
  /**
   * Se contesta sola, sin mostrar nada: `none`, sin ninguna respuesta segura (null: `announce_card` sin cartas que ofrecer); `forced`, una sola respuesta posible; `setting`, la decide un ajuste; `drop`, la casilla donde se soltó la carta (`prefer`).
   */
  auto: { answer: CoreAnswer | null; why: 'none' | 'forced' | 'setting' | 'drop' } | null
  /** Los ítems de cada carta de mi mesa, por id (las jugadas, el ataque, la cadena). */
  items: ReadonlyMap<string, AskItem[]>
  /** Los de las cartas que controla el rival y la pregunta deja activar (una obligatoria de su campo: el núcleo la ofrece a quien pregunta), por su id. */
  theirs: ReadonlyMap<string, AskItem[]>
  phaseItems: AskItem[]
  endTurn: CoreAnswer | null
  /** Lo que brilla (`can` de `app/card-glow.ts`): lo que se puede activar, invocar (de forma normal o especial), colocar como monstruo o atacar, lo que la pregunta pide elegir u ordenar y la carta del efecto preguntado (lo que sólo se coloca como Mágica o Trampa o cambia de posición se toca igual, sin brillar). */
  respond: CardRef[]
  /** Lo tuyo con un efecto que se puede activar ahora (también en `respond`): en tu mano brilla en amarillo (`ready`); en el resto, en celeste. */
  activate: CardRef[]
  /** Tus monstruos que pueden atacar ahora (`select_battlecmd.attacks`, sólo lo tuyo): además del celeste, llevan la espada. */
  attack: CardRef[]
  zonePick: ZonePick | null
  cardPick: CardPick | null
  prompt: AskPromptView | null
  options: AskOptionsView | null
  sort: AskSortView | null
  counters: AskCounterView | null
  /** Cancelar (o «No responder», o «Dejar como está») contesta ahora. */
  cancelable: boolean
  /** Una ventana de tu fase (la Draw, la Standby o la End Phase de tu turno): como en la mesa manual, sin cartel; el botón de fases la pasa. */
  phaseWindow: MatPhase | null
}

export type AskGesture =
  | { kind: 'item'; answer: CoreAnswer }
  /** Tocar una carta de la mesa. */
  | { kind: 'card'; ref: CardRef }
  /** Tocar una carta de una lista (`cards`, también las que no están en la mesa); sacando contadores, uno más de esa carta. */
  | { kind: 'pick'; index: number }
  | { kind: 'zone'; side: Side; zone: MatSpot; index: number }
  | { kind: 'option'; value: number }
  /** Declarar cualquier carta por su código (`announce_card`; el núcleo juzga el filtro y, si no vale, vuelve a preguntar). */
  | { kind: 'announce'; code: number }
  | { kind: 'done' }
  | { kind: 'cancel' }

interface Base {
  cards: AskCard[]
  items: Map<string, AskItem[]>
  theirs: Map<string, AskItem[]>
  phaseItems: AskItem[]
  endTurn: CoreAnswer | null
  prompt: AskPromptView | null
  options: AskOptionsView['options']
  targets: (ZoneTarget & { bit: number })[]
  auto: AskView['auto']
  phaseWindow: MatPhase | null
}

export interface AskState {
  readonly askId: number
  readonly ask: CoreAsk
  readonly title?: string
  /** Lo elegido, en orden: índices de `cards`, bits de casillas o valores de opciones. */
  readonly chosen: readonly number[]
  readonly base: Base
}

/** El campo `duel.auto` de `DuelMatLink` (§1.1): lo que la mesa necesita para contestar tocando. Lo arma la pantalla con `askView` y `step`. */
export interface AutoLink {
  /**
   * Las jugadas legales de una carta (como los `MenuItem` de la mesa), o null si no está en la pregunta. Con `drop` (la casilla libre donde se soltó una carta de la mano), sólo las que
   * la sacan a esa clase de casilla (`itemsInto`): elegir una deja la carta en esa casilla (`dropped`) y la casilla, para la pregunta de casillas que sigue (`AskContext.prefer`).
   */
  itemsFor: (id: string, drop?: MatTarget) => AutoMenuItem[] | null
  phaseItems: AutoMenuItem[]
  endTurn: (() => void) | null
  /** `detail`: debajo de la frase en el celular, qué jugada la pidió y de qué carta (`zonePlayText`). */
  zonePick: { label: string; detail?: string; targets: MatTarget[]; onPick: (zone: MatSpot, index: number) => void } | null
  /** `stats`: el ATK/DEF de ahora de tus monstruos del campo que se eligen (`pickStatsOf`), debajo de cada uno mientras se elige. `material`: se eligen materiales (`isMaterialPick`): las elegidas laten. */
  cardPick: { label: string; eligible: ReadonlySet<string>; chosen: readonly string[]; onToggle: (id: string) => void; done: { label: string; onSelect: () => void } | null; cancel: (() => void) | null; stats?: ReadonlyMap<string, PickStat>; material?: true } | null
  /** El ATK/DEF de ahora de tus monstruos boca arriba del campo, siempre (`fieldStatsOf`): la etiqueta de cada uno. Estable por valor: cambia sólo si cambia un número. */
  stats?: ReadonlyMap<string, PickStat>
  /** Lo que cuentan tus cartas boca arriba en las Mágicas y Trampas y las de tu mano (`talliesOf`), por id: su número. Estable por valor. */
  tallies?: ReadonlyMap<string, TallyView>
  /** De qué carta es lo que se elige en la mesa o en el visor (una casilla, cartas) y si es su costo o su efecto (`ask-why.ts`): la línea `AskWhy`, con lo que se pide. */
  why?: AskWhyView | null
  /** El visor de pilas con sólo las candidatas (una búsqueda en el deck); `many` como `PileMany`. */
  viewer: { pile: MatPile; ids: readonly string[]; many?: { label: (ids: readonly string[]) => string; onPick: (ids: string[], rect: DOMRect) => void; start?: readonly string[] } } | null
  /** Hay una pregunta pendiente para mí: sin ella, tocar una carta sólo la muestra en el detalle. */
  asking: boolean
  /** Escape: cancelar lo que se elige en la mesa (cartas, Sacrificios), «No responder» en una cadena o, en la casilla de una jugada tuya, volver a antes de ella (el núcleo no deja cancelar ahí); null si no se puede. */
  cancel: (() => void) | null
  /** La carta de la mano soltada en una casilla, con su jugada ya elegida: se dibuja ahí mientras el núcleo la cuenta (hasta que sale de la mano o vuelven tus jugadas del turno). */
  dropped: ({ id: string } & MatTarget) | null
  /** Mantener apretado un monstruo del campo (sólo en «Jugar solo», que se deshace): cambiar su posición sin menú, si tus jugadas del turno lo ofrecen; null si no. */
  holdFor: (id: string) => (() => void) | null
  /** Por qué una carta tuya no tiene jugadas ahora, lo que se sabe (`no-plays.ts` y las restricciones del núcleo, con su texto); null repasando o con el duelo terminado. */
  whyNot: ((id: string) => string[]) | null
}

/** La forma de `MenuItem` (`MatDialogs.tsx`), para que la mesa use los ítems tal cual. */
export interface AutoMenuItem {
  label: string
  onSelect: () => void
  utility?: boolean
  current?: boolean
  disabled?: boolean
  lead?: string
  hint?: string
  onPreview?: (active: boolean) => void
  children?: AutoMenuItem[]
  /** Con `children`: el submenú ancho y a la izquierda (la lista de efectos). */
  wide?: boolean
  divider?: boolean
}

type Loc = { code: number; controller: Seat; location: number; sequence: number; position?: number; overlay_sequence?: number }
type Active = Loc & { description: string }

const SPELL_TRAP = 0x2 | 0x4
/** La activación de un Monstruo de Péndulo como escala (`proc_pendulum.lua`). */
const PENDULUM_SCALE = '1160'
/** Los textos del sistema (`strings.conf` no viaja) que más usan las opciones, con las palabras de la mesa: agregar a la mano o mandar al cementerio (`aux.ToHandOrElse`). */
const SYSTEM_OPTIONS = { '573': 'practice.menu.toHand', '574': 'practice.menu.toGy' } as const
const PILE_OF: Partial<Record<number, MatPile>> = { [L.DECK]: 'deck', [L.HAND]: 'hand', [L.GRAVE]: 'gy', [L.REMOVED]: 'banished', [L.EXTRA]: 'extra' }
/** El `desc` con que el núcleo pregunta por un efecto que se disparó (texto 221 del sistema). Medido con el núcleo real: no dice si quedan otros por preguntar. */
const TRIGGER_DESC = '221'
/** Piedra, papel o tijera (`Duel.RockPaperScissors`, p. ej. Transmission Gear): el núcleo pregunta a los dos y gana el que sigue al otro (3 a 2, 2 a 1, 1 a 3); los nombres, los de EDOPro. */
const RPS = [
  [2, 'duel.games.rps.rock'],
  [3, 'duel.games.rps.paper'],
  [1, 'duel.games.rps.scissors'],
] as const
const POSITIONS = [
  [P.FACEUP_ATTACK, 'practice.menu.attack'],
  [P.FACEDOWN_ATTACK, 'practice.attack.faceDown'],
  [P.FACEUP_DEFENSE, 'practice.menu.defense'],
  [P.FACEDOWN_DEFENSE, 'practice.menu.banishFaceDown'],
] as const
const NODES = 20_000

const isMaterial = (card: Loc) => card.overlay_sequence !== undefined || (card.location & L.OVERLAY) !== 0
/** Dónde está una carta de la pregunta: su casilla, su pila o debajo de un Xyz. */
const placeOf = (card: Loc): AskPlace | null => (isMaterial(card) ? 'material' : (spotOf(card.location, card.sequence)?.zone ?? PILE_OF[card.location] ?? null))
const sameRef = (a: CardRef | null, b: CardRef) => a !== null && a.side === b.side && a.id === b.id
const answerKey = (answer: CoreAnswer) => JSON.stringify(parseAnswer(answer))

/**
 * El id de la carta de cada lugar, el mismo para el mismo lugar y distinto entre lugares. En una bolsa (el deck barajado, la mano del
 * rival) `idAt` da una cualquiera: si no tiene el código que dice la pregunta (o ya la tiene otro lugar), va otra de esa pila con ese código.
 */
function resolver(queries: AskQueries, seat: Seat) {
  const byPlace = new Map<string, CardRef | null>()
  const used = new Set<string>()

  return (card: Loc): CardRef | null => {
    const key = `${card.controller}/${card.location}/${card.sequence}/${card.overlay_sequence ?? ''}`

    if (byPlace.has(key)) return byPlace.get(key)!
    const side: Side = card.controller === seat ? 'mine' : 'theirs'
    const fits = (id: string | null | undefined, exact: boolean): id is string => {
      if (!id || used.has(`${side}:${id}`)) return false
      const code = queries.codeOf({ side, id })

      return card.code === 0 || code === card.code || (!exact && code === 0)
    }
    const at = card.location === 0 ? null : queries.idAt({ controller: card.controller, location: card.location, sequence: card.sequence, ...(card.overlay_sequence === undefined ? {} : { overlay_sequence: card.overlay_sequence }) })
    const pile = isMaterial(card) ? undefined : PILE_OF[card.location]
    const list = pile ? (side === 'mine' ? queries.mine : queries.theirs.state)[pile] : []
    const id = fits(at, false) ? at : (list.find((other) => fits(other, true)) ?? list.find((other) => fits(other, false)) ?? null)
    const ref = id ? { side, id } : null

    if (id) used.add(`${side}:${id}`)
    byPlace.set(key, ref)
    return ref
  }
}

function askCard(card: Loc, ref: CardRef | null, value?: number, seat?: Seat): AskCard {
  const pile = isMaterial(card) ? undefined : PILE_OF[card.location]
  const zone: NonNullable<AskCard['seen']>['from'] | undefined = isMaterial(card) ? 'material' : card.location === L.MZONE || card.location === L.SZONE ? 'field' : pile
  const place = !ref ? 'none' : zone === 'material' || zone === 'field' ? zone : card.location === L.HAND ? 'hand' : 'pile'
  const seen = !ref && zone && seat !== undefined ? { seen: { from: zone, theirs: card.controller !== seat } } : {}

  return { ref, code: card.code, place, ...(pile ? { pile } : {}), ...seen, ...(value === undefined ? {} : { value }) }
}

function positionOf(queries: AskQueries, ref: CardRef): MatPos | null {
  const state = ref.side === 'mine' ? queries.mine : queries.theirs.state

  return [...state.mz, ...state.emz, ...state.st, state.field].find((placed) => placed?.id === ref.id)?.pos ?? null
}

/** Todas en la mesa (mi mano o un campo), todas en una misma pila mía, o una lista aparte (varios lugares, materiales, por código, lo del rival). */
function surfaceOf(cards: readonly AskCard[]): { surface: CardPick['surface']; pile: MatPile | null } {
  if (cards.every((card) => card.place === 'field' || (card.place === 'hand' && card.ref!.side === 'mine'))) return { surface: 'mat', pile: null }
  const piles = new Set(cards.map((card) => (card.place === 'pile' && card.ref!.side === 'mine' ? card.pile! : null)))
  const [pile] = piles

  return piles.size === 1 && pile ? { surface: 'pile', pile } : { surface: 'list', pile: null }
}

/**
 * El orden en que se muestran las candidatas de una lista aparte (índices de `cards`: la respuesta sigue siendo la del núcleo). Las que están en un deck, el tuyo o el del rival, van por
 * nombre y en los lugares que ocupaban: el núcleo las manda en el orden del deck y verlo regalaría qué se roba primero (el visor del deck de `PracticeMat` también va por nombre). Las
 * que se pueden declarar quedan como las manda el anfitrión: lo que se vio, primero.
 */
export function listOrder(cards: readonly AskCard[], nameOf: (card: AskCard) => string): number[] {
  const order = cards.map((_, index) => index)
  const slots = order.filter((index) => cards[index]!.pile === 'deck')
  const byName = [...slots].sort((a, b) => nameOf(cards[a]!).localeCompare(nameOf(cards[b]!)) || a - b)

  slots.forEach((slot, rank) => {
    order[slot] = byName[rank]!
  })

  return order
}

/** Las casillas libres de una pregunta de casillas (el bit en 0), las que la mesa tiene: byte 0 y 1 las mías, 2 y 3 las del rival. */
function freeZones(mask: number): (ZoneTarget & { bit: number })[] {
  return Array.from({ length: 32 }, (_, bit) => bit).flatMap((bit) => {
    const spot = ((mask >>> bit) & 1) === 0 ? spotOf((bit >> 3) % 2 === 0 ? L.MZONE : L.SZONE, bit & 7) : null

    return spot ? [{ side: bit < 16 ? ('mine' as const) : ('theirs' as const), zone: spot.zone, index: spot.index, bit }] : []
  })
}

const placeOfBit = (player: Seat, bit: number) => ({ player: (bit < 16 ? player : 1 - player) as Seat, location: (bit >> 3) % 2 === 0 ? L.MZONE : L.SZONE, sequence: bit & 7 })

// ── Las sumas (`SelectSum`): cada carta vale su u16 bajo o su u16 alto ───────────────────────────────────────────────────────────────

const lowOf = (amount: number) => amount & 0xffff
const highOf = (amount: number) => amount >>> 16

/** Si las cartas (las fijas y las elegidas) cumplen la suma, como la revisa el núcleo. `picked`: las elegidas sin las fijas. */
function sumOk(ask: AskOf<'select_sum'>, amounts: readonly number[], picked: number): boolean {
  if (ask.select_max !== 0) {
    // «Al menos»: con los valores grandes se llega y, sin el más chico de los chicos, ya no.
    let sum = 0
    let most = 0
    let least = Infinity

    for (const amount of amounts) {
      const [low, high] = [lowOf(amount), highOf(amount)]
      const small = high > 0 && low > high ? high : low

      sum += small
      most += high > low ? high : low
      least = Math.min(least, small)
    }
    return amounts.length > 0 && most >= ask.amount && sum - least < ask.amount
  }
  // Exacta: cada carta con uno de sus valores (los que no son 0), y entre todas, `amount` justo.
  return picked >= ask.min && picked <= ask.max && amounts.reduce((sums, amount) => addSums(ask, sums, amount), new Set([0])).has(ask.amount)
}

/** Las sumas a las que se llega sumando una carta más (con su valor bajo o el alto), sin pasar de `amount`. */
const addSums = (ask: AskOf<'select_sum'>, sums: ReadonlySet<number>, amount: number) =>
  new Set([...sums].flatMap((sum) => [lowOf(amount), highOf(amount)].filter((value) => value > 0).map((value) => sum + value)).filter((sum) => sum <= ask.amount))

/** Si sumando cartas a las elegidas (y a las fijas) se llega a una suma que vale. */
function sumCompletes(ask: AskOf<'select_sum'>, chosen: readonly number[]): boolean {
  const rest = ask.selects.map((_, i) => i).filter((i) => !chosen.includes(i))
  const fixed = [...ask.selects_must.map((card) => card.amount), ...chosen.map((i) => ask.selects[i]!.amount)]

  if (ask.select_max === 0) {
    // Exacta: por cuántas cartas van elegidas, las sumas a las que se llega; las que quedan se suman de a una (de más a menos, para no repetirlas).
    const reach: Set<number>[] = []

    reach[chosen.length] = fixed.reduce((sums, amount) => addSums(ask, sums, amount), new Set([0]))
    for (const i of rest) {
      for (let count = ask.max - 1; count >= chosen.length; count -= 1) {
        if (reach[count]) reach[count + 1] = new Set([...(reach[count + 1] ?? []), ...addSums(ask, reach[count]!, ask.selects[i]!.amount)])
      }
    }
    return reach.some((sums, count) => count >= ask.min && count <= ask.max && sums.has(ask.amount))
  }

  // «Al menos»: búsqueda con poda (pasado el punto en que sobra una, no hay arreglo). ponytail: tope de nodos; si no alcanza, la carta se
  // ofrece igual y «Listo» sólo se enciende con una suma que vale.
  if ([...fixed, ...rest.map((i) => ask.selects[i]!.amount)].reduce((sum, amount) => sum + Math.max(lowOf(amount), highOf(amount)), 0) < ask.amount) return false
  let nodes = 0
  const search = (amounts: number[], from: number): boolean => {
    if (sumOk(ask, amounts, 0)) return true
    if ((nodes += 1) > NODES) return true
    if (!sumAlive(ask, amounts)) return false
    for (let k = from; k < rest.length; k += 1) if (search([...amounts, ask.selects[rest[k]!]!.amount], k + 1)) return true
    return false
  }

  return search(fixed, 0)
}

/** «Al menos»: sumar cartas sólo agranda «la suma sin la más chica», así que una vez que llega a `amount` no hay arreglo. */
function sumAlive(ask: AskOf<'select_sum'>, amounts: readonly number[]): boolean {
  if (amounts.length === 0) return true
  const smalls = amounts.map((amount) => (highOf(amount) > 0 && lowOf(amount) > highOf(amount) ? highOf(amount) : lowOf(amount)))

  return smalls.reduce((sum, value) => sum + value, 0) - Math.min(...smalls) < ask.amount
}

// ── Las jugadas: de las listas de la pregunta a los ítems de cada carta ─────────────────────────────────────────────────────────────

function activateLabel(card: Active, ref: CardRef | null, ctx: AskContext): string {
  const down = card.position !== undefined ? (card.position & P.FACEDOWN) !== 0 : ref !== null && positionOf(ctx.queries, ref) === 'set'

  if (card.location === L.SZONE && down) return t('practice.menu.activate')
  if (card.location === L.HAND && card.description === PENDULUM_SCALE) return t('practice.menu.asScale')
  if (card.location === L.HAND && ((ctx.typeOf?.(card.code) ?? 0) & SPELL_TRAP) !== 0) return t('practice.menu.activate')

  return t('practice.menu.activateEffect')
}

/** Las jugadas que sacan una carta de la mano a la clase de casilla donde se la soltó (`into`); de un «¿cuál efecto?», sólo los que van ahí (si queda uno, sin preguntar). */
export function itemsInto(items: readonly AskItem[], into: Into): AskItem[] {
  return items.flatMap((item) => {
    const children = item.children?.filter((child) => child.into === into)

    if (!children) return item.into === into ? [item] : []
    return children.length > 1 ? [{ ...item, children }] : children
  })
}

/**
 * Dos botones de una misma ficha nunca llevan el mismo texto, y una jugada es un solo botón. Una carta con dos procedimientos de invocación (Black-Winged Assault Dragon: su Sincronía y el suyo
 * propio) llega del núcleo como la misma carta, en el mismo lugar, dos veces en `special_summons`: el índice no elige el procedimiento (con el núcleo real, contestar con la segunda lleva a la
 * misma Sincronía; con dos que se pueden, pregunta él), así que va un solo botón que contesta con la primera. Sin respuesta (ítems ya armados), los del mismo texto se numeran.
 */
export function distinctLabels<T extends { label: string; answer?: unknown }>(items: readonly T[]): T[] {
  const seenPlay = new Set<string>()
  const unique = items.filter((item) => item.answer === undefined || (seenPlay.has(item.label) ? false : (seenPlay.add(item.label), true)))
  const counts = new Map<string, number>()

  for (const item of unique) counts.set(item.label, (counts.get(item.label) ?? 0) + 1)
  const seen = new Map<string, number>()

  return unique.map((item) => {
    if ((counts.get(item.label) ?? 0) < 2) return item
    const n = (seen.get(item.label) ?? 0) + 1

    seen.set(item.label, n)
    return { ...item, label: t('auto.play.numbered', { label: item.label, n }) }
  })
}

/** El verbo corto de cada jugada de nombre largo (la fila de la ficha del celular): las demás («Colocar», «Activar», «Atacar») ya son cortas. */
const SHORT_PLAYS = [
  ['practice.menu.normalSummon', 'auto.play.short.normalSummon'],
  ['practice.menu.specialSummon', 'auto.play.short.specialSummon'],
  ['practice.menu.pendulumSummon', 'auto.play.short.pendulumSummon'],
  ['practice.menu.flipSummon', 'auto.play.short.flipSummon'],
  ['practice.menu.activateEffect', 'auto.play.short.activateEffect'],
  ['practice.menu.toAttack', 'auto.play.short.toAttack'],
  ['practice.menu.toDefense', 'auto.play.short.toDefense'],
] as const
/** Qué dice «Elegí una casilla» debajo, por la jugada que la pidió: invocar (Normal, Especial o de Péndulo), colocar o activar. */
const ZONE_PLAYS = [
  ['practice.menu.normalSummon', 'auto.pick.zoneFor.summon'],
  ['practice.menu.specialSummon', 'auto.pick.zoneFor.summon'],
  ['practice.menu.pendulumSummon', 'auto.pick.zoneFor.summon'],
  ['practice.menu.set', 'auto.pick.zoneFor.set'],
  ['practice.menu.activate', 'auto.pick.zoneFor.activate'],
] as const

/** Una jugada numerada por `distinctLabels` («Invocación Especial 2»): su número (null sin número); null si no es esa jugada. */
function numberOf(label: string, base: string): { n: string | null } | null {
  if (label === base) return { n: null }
  const rest = label.startsWith(`${base} `) ? label.slice(base.length + 1) : ''

  return /^\d+$/.test(rest) ? { n: rest } : null
}

/**
 * El nombre corto de una jugada para la fila de la ficha del celular (tres en un renglón a 360 px): «Invocación Normal» → «Invocar», «Activar efecto» → «Efecto»; una numerada conserva su número
 * («Especial 2»). Lo que no está en la tabla (lo ya corto, el texto de un efecto) queda igual.
 */
export function shortPlayLabel(label: string): string {
  for (const [long, short] of SHORT_PLAYS) {
    const numbered = numberOf(label, t(long))

    if (numbered) return numbered.n === null ? t(short) : t('auto.play.numbered', { label: t(short), n: numbered.n })
  }
  return label
}

/** Debajo de «Elegí una casilla» (celular): para qué jugada y de qué carta («para Invocar a Tri-Brigade Fraktall»); null si la jugada no saca la carta a una casilla. */
export function zonePlayText(label: string, name: string): string | null {
  const found = ZONE_PLAYS.find(([long]) => numberOf(label, t(long)) !== null)

  return found ? t(found[1], { name }) : null
}

/**
 * Los ítems de cada carta, de mi mesa (`items`) y del rival (`theirs`: lo que la pregunta deja activar de una carta suya). «Activar efecto» de una carta con varias entradas pregunta
 * cuál (`children`): cada uno con su texto o, sin él, con la palabra de su activación. Sin número: el orden de la pregunta no es el del texto de la carta (el núcleo saca lo que ahora no se puede).
 */
function itemsOf(ask: AskOf<'select_idlecmd' | 'select_battlecmd' | 'select_chain'>, resolve: (card: Loc) => CardRef | null, ctx: AskContext): Pick<Base, 'items' | 'theirs'> {
  const out: Pick<Base, 'items' | 'theirs'> = { items: new Map(), theirs: new Map() }
  const add = (ref: CardRef | null, item: AskItem) => {
    const items = ref?.side === 'mine' ? out.items : out.theirs

    if (ref) items.set(ref.id, [...(items.get(ref.id) ?? []), item])
  }
  const list = <C extends Loc>(cards: readonly C[], label: (card: C, ref: CardRef | null) => string, answer: (index: number) => CoreAnswer, into?: Into) =>
    cards.forEach((card, index) => {
      const ref = resolve(card)

      add(ref, { label: label(card, ref), answer: answer(index), ...(into ? { into } : {}) })
    })
  // Activar una Mágica o una Trampa de la mano (o un Péndulo como escala) la pone en una casilla de Mágicas y Trampas; un efecto de un monstruo de la mano, no.
  const intoOf = (card: Active): { into?: Into } => (card.location === L.HAND && (card.description === PENDULUM_SCALE || ((ctx.typeOf?.(card.code) ?? 0) & SPELL_TRAP) !== 0) ? { into: 'spell' } : {})
  const activations = (cards: readonly Active[], answer: (index: number) => CoreAnswer) => {
    const byCard = new Map<string, { ref: CardRef; indices: number[] }>()

    cards.forEach((card, index) => {
      const ref = resolve(card)
      const key = ref && `${ref.side}:${ref.id}`
      const seen = key ? (byCard.get(key)?.indices ?? []) : null

      // El mismo efecto dos veces (un disparo por cada evento: dos Juego Rápido encadenadas) es una sola fila, la primera: si se puede de nuevo, la próxima pregunta lo vuelve a traer.
      // Sin texto propio (`'0'`) no se distingue de otro efecto de la carta: quedan los dos.
      if (seen && (card.description === '0' || !seen.some((other) => cards[other]!.description === card.description))) byCard.set(key!, { ref: ref!, indices: [...seen, index] })
    })
    for (const { ref, indices } of byCard.values()) {
      const effect = (index: number) => ({ code: cards[index]!.code, description: cards[index]!.description })
      const label = activateLabel(cards[indices[0]!]!, ref, ctx)
      // En una cadena, de dónde sale (la pestaña de la banda de responder).
      const at = ask.type === 'select_chain' ? placeOf(cards[indices[0]!]!) : null

      add(
        ref,
        indices.length === 1
          ? { label, answer: answer(indices[0]!), effect: effect(indices[0]!), ...intoOf(cards[indices[0]!]!), ...(at ? { at } : {}) }
          : {
              label,
              ...(at ? { at } : {}),
              children: indices.map((index) => ({
                label: ctx.effectLabel?.(cards[index]!.code, cards[index]!.description) || activateLabel(cards[index]!, ref, ctx),
                answer: answer(index),
                effect: effect(index),
                ...intoOf(cards[index]!),
              })),
            },
      )
    }
  }

  switch (ask.type) {
    case 'select_idlecmd': {
      const idle = (action: number) => (index: number): CoreAnswer => ({ type: 'select_idlecmd', action, index })

      // En el orden de la mesa manual (`listCardActions`): Normal, Colocar, Especial, activar y, de una Mágica o Trampa, Colocar después de Activar.
      list(ask.summons, () => t('practice.menu.normalSummon'), idle(0), 'monster')
      list(ask.monster_sets, () => t('practice.menu.set'), idle(3), 'monster')
      // La Invocación de Péndulo es la Especial de la escala (`EFFECT_SPSUMMON_PROC_G` en su zona).
      list(ask.special_summons, (card) => t(card.location === L.SZONE ? 'practice.menu.pendulumSummon' : 'practice.menu.specialSummon'), idle(1), 'monster')
      activations(ask.activates, idle(5))
      list(ask.spell_sets, () => t('practice.menu.set'), idle(4), 'spell')
      list(
        ask.pos_changes,
        (_, ref) => {
          const pos = ref ? positionOf(ctx.queries, ref) : null

          return t(pos === 'set' ? 'practice.menu.flipSummon' : pos === 'def' ? 'practice.menu.toAttack' : 'practice.menu.toDefense')
        },
        idle(2),
      )
      break
    }
    case 'select_battlecmd': {
      // Con monstruos del rival, a cuál (o si directo) lo pregunta el núcleo después; sin ninguno y si puede, es un ataque directo.
      const rivalMonsters = Array.from({ length: 7 }, (_, sequence) => ctx.queries.idAt({ controller: (1 - ask.player) as Seat, location: L.MZONE, sequence })).some((id) => id !== null)

      list(ask.attacks, (card) => t(card.can_direct && !rivalMonsters ? 'practice.menu.attackDirectly' : 'practice.menu.battleAttack'), (index) => ({ type: 'select_battlecmd', action: 1, index }))
      activations(ask.chains, (index) => ({ type: 'select_battlecmd', action: 0, index }))
      break
    }
    case 'select_chain':
      activations(ask.selects, (index) => ({ type: 'select_chain', index }))
      break
  }
  const distinct = (map: ReadonlyMap<string, AskItem[]>) => new Map([...map].map(([id, list]) => [id, distinctLabels(list)] as const))

  return { items: distinct(out.items), theirs: distinct(out.theirs) }
}

/** Las ventanas de tus fases por el `hint_timing` de una cadena (`TIMING_DRAW_PHASE`, `TIMING_STANDBY_PHASE`, `TIMING_END_PHASE`): en el turno del rival vienen en `hint_timing_other`. */
const PHASE_WINDOWS = [
  [0x1, 'draw'],
  [0x2, 'standby'],
  [0x20, 'end'],
] as const
/** `PHASE_MAIN1 | PHASE_MAIN2` (la fase del núcleo), `TIMING_MAIN_END` y `TIMING_DRAW | TIMING_TOHAND` (el robo de la Draw Phase, solo). */
const MAIN_PHASES = 0x4 | 0x100
const MAIN_END = 0x4
const POST_DRAW = 0x210000

/** Las seis fases, como el botón de fase de la mesa: las que el núcleo ofrece pasan a ella con su respuesta; la de ahora se marca; las demás (una saltada), apagadas. */
function phaseItemsOf(offered: Partial<Record<MatPhase, CoreAnswer>>, phase: MatPhase | null | undefined): AskItem[] {
  return PHASES.map(({ id, name }) => {
    const answer = offered[id]

    if (id === phase) return { label: name, current: true }

    return answer === undefined ? { label: name, disabled: true } : { label: name, to: id, answer }
  })
}

// ── Abrir una pregunta ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** El estado de una pregunta recién llegada (lo que depende de la mesa se resuelve acá, una vez). Si `askView(state).auto`, se contesta sola. */
/** Los nombres de las cartas para una línea del registro («A, B ×2»): los de la misma carta van juntos, con cuántas son. */
export function namesList(names: readonly string[]): string {
  const counts = new Map<string, number>()

  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)

  return [...counts].map(([name, count]) => (count > 1 ? `${name} ×${count}` : name)).join(', ')
}

export type AskPlace = MatSpot | MatPile | 'material'

/** «¿Activás el efecto?» con lo mínimo para decidir: qué pasó justo antes, sin nombres, y dónde está la carta (la carta la dice su arte; lo que hace, su detalle). */
interface EffectAskText {
  /** Un efecto que se dispara (`trigger`): qué pasó («Tras la Invocación Normal», «En la Standby Phase») o, sin saberlo, «Efecto que se dispara». */
  kicker: string | null
  text: string
  /** El lugar, corto, para la pestaña sobre la carta («Campo», «Cementerio»). */
  place: string | null
}

/** El lugar, corto, para la pestaña sobre una carta: «Campo» (cualquier casilla), la pila («Mano», «Cementerio»…); debajo de un Xyz o sin saberlo, nada. */
export const placeLabel = (at: AskPlace | null | undefined): string | null =>
  at === undefined || at === null || at === 'material' ? null : at === 'mz' || at === 'emz' || at === 'st' || at === 'field' ? t('practice.mat.field') : t(`practice.place.${at}`)

/** Una carta con la que se puede responder a una cadena (`respondOffer`). */
interface RespondCandidate {
  ref: CardRef
  /** `side:id`, único entre las candidatas. */
  key: string
  at: AskPlace | null
  /** Lo que contesta elegirla, si tiene un solo efecto; con varios, null (su menú pregunta cuál: `items`). */
  answer: CoreAnswer | null
  effect: { code: number; description: string } | null
  items: AskItem[]
}

/** La cadena que se puede pasar, como la banda de responder: a qué eslabón (el último), qué número tomaría tu respuesta y con qué cartas. */
interface RespondOffer {
  /** El eslabón al que se responde y su número (1 = CL1); null si la cadena recién se abriría con tu respuesta. */
  to: { link: ChainLink; number: number } | null
  /** El número de eslabón de tu respuesta. */
  link: number
  candidates: RespondCandidate[]
}

/**
 * La banda de responder de una cadena que se puede pasar (no la obligatoria ni la ventana de una fase tuya), con la cadena de ahora (`overlay.chain`: sólo eslabones que esperan
 * mientras se arma). Tus cartas primero y después las del rival que la pregunta deja activar, en el orden de la pregunta. Null si la pregunta no es ésa.
 */
export function respondOffer(view: AskView, chain: readonly ChainLink[]): RespondOffer | null {
  if (view.type !== 'select_chain' || view.phaseWindow || !view.cancelable) return null
  const candidates = (['mine', 'theirs'] as const).flatMap((side) =>
    [...(side === 'mine' ? view.items : view.theirs)].map(([id, items]): RespondCandidate => {
      const single = items.length === 1 && !items[0]!.children ? items[0]! : null

      return { ref: { side, id }, key: `${side}:${id}`, at: items[0]?.at ?? null, answer: single?.answer ?? null, effect: single?.effect ?? null, items }
    }),
  )
  const last = chain.at(-1)

  return { to: last ? { link: last, number: chain.length } : null, link: chain.length + 1, candidates }
}

/**
 * El sí o no a secas (`select_yesno`): el texto de la carta (`effectLabel`, su `strN`), sin texto, «¿Lo hacés?». Como el rótulo de una opción o de un efecto, va en inglés también en
 * español (el `.cdb` sólo lo trae así, como los nombres y textos de las cartas: `docs/i18n.md`): un número («Efecto 4») no le dice nada a nadie, y el `strN` de una opción ni siquiera es un efecto.
 */
export function yesNoText(label: string | null): string {
  return label ?? t('auto.ask.fallback')
}

/** Lo que dice la pregunta de un efecto (`select_effectyn`): con la carta, «¿Activás el efecto de «X»?». */
export function effectAskText(prompt: AskPromptView, cause: TriggerCause | null, name?: string): EffectAskText {
  const kicker = !prompt.trigger
    ? null
    : cause?.kind === 'phase'
      ? t('auto.ask.inPhase', { phase: PHASES.find((phase) => phase.id === cause.phase)!.name })
      : cause
        ? t('auto.ask.afterEvent', { event: t(`auto.ask.event.${cause.kind}`) })
        : t('auto.ask.kicker')

  return { kicker, text: name ? t('auto.ask.effectOf', { name }) : t('auto.ask.effect'), place: placeLabel(prompt.at) }
}

/** El título de responder a una cadena: qué pasó (el último eslabón, con su carta) y qué se te pide; sin cadena, sólo la pregunta. */
export function respondTitle(offer: RespondOffer, name: string): string {
  return offer.to ? t('auto.respond.activated', { name }) : t('auto.respond.now')
}

export function openAsk(input: { askId: number; ask: CoreAsk; title?: string }, ctx: AskContext): AskState {
  const { ask } = input
  const resolve = resolver(ctx.queries, ask.player)
  const base: Base = { cards: [], items: new Map(), theirs: new Map(), phaseItems: phaseItemsOf({}, ctx.phase), endTurn: null, prompt: null, options: [], targets: [], auto: null, phaseWindow: null }
  const cardsOf = <C extends Loc>(list: readonly C[], value?: (card: C) => number) => list.map((card) => askCard(card, resolve(card), value?.(card), ask.player))
  const auto = (answer: CoreAnswer | null, why: NonNullable<AskView['auto']>['why']) => void (base.auto = { answer: answer && parseAnswer(answer), why })

  switch (ask.type) {
    case 'select_idlecmd':
    case 'select_battlecmd': {
      const idle = ask.type === 'select_idlecmd'
      const answer = (action: number): CoreAnswer => ({ type: ask.type, action, index: null }) as CoreAnswer
      const offered: Partial<Record<MatPhase, CoreAnswer>> = idle
        ? { ...(ask.to_bp ? { battle: answer(6) } : {}), ...(ask.to_ep ? { end: answer(7) } : {}) }
        : { ...(ask.to_m2 ? { main2: answer(2) } : {}), ...(ask.to_ep ? { end: answer(3) } : {}) }

      Object.assign(base, itemsOf(ask, resolve, ctx))
      base.phaseItems = phaseItemsOf(offered, ctx.phase)
      base.endTurn = offered.end ?? null
      break
    }
    case 'select_chain': {
      Object.assign(base, itemsOf(ask, resolve, ctx))
      // «Siempre» (Gastón, 2026-11-02: todo efecto rápido o con su condición cumplida pregunta) pregunta en cada ventana con algo tuyo que activar: una Trampa colocada en
      // la Standby, el fin de la Main, la Battle o la End Phase del rival. Sin nada que responda de verdad (`spe_count` 0), dos ventanas no: el post-robo (la de la Draw
      // Phase viene enseguida: serían dos paradas) y una cadena vacía en tu Main Phase (salvo su fin), donde el menú de la mesa ofrece lo mismo. En tus fases (la Draw, la
      // Standby y la End Phase de tu turno: `hint_timing`) se juega como en la mesa manual: brilla lo que se activa y el botón de fases pasa. «Nunca», no. Forzada, siempre.
      const own = !ask.forced && ask.selects.length > 0 ? (PHASE_WINDOWS.find(([bit]) => (ask.hint_timing & bit) !== 0)?.[1] ?? null) : null
      const turn = ctx.queries.overlay
      const ownMain = turn?.turnPlayer === ask.player && (turn.phase & MAIN_PHASES) !== 0 && (ask.hint_timing & MAIN_END) === 0
      const redundant = ask.spe_count === 0 && !ask.forced && !own && (ownMain || (ask.hint_timing | ask.hint_timing_other) === POST_DRAW)
      const quiet = ctx.prefs.chainMode === 'never' || redundant

      // Forzada sin ninguna carta que la mesa ubique (el espejo del rival no la tiene donde dice la pregunta): la primera, que siempre vale, antes que una pregunta sin nada que tocar.
      const unseen = ask.forced && base.items.size === 0 && base.theirs.size === 0

      if (quiet || ask.selects.length === 0 || unseen) auto({ type: ask.type, index: ask.forced && ask.selects.length > 0 ? 0 : null }, ask.selects.length === 0 || unseen ? 'forced' : 'setting')
      else if (own) {
        const pass: CoreAnswer = { type: ask.type, index: null }

        // Pasar es ir a la fase que sigue (de la DP también a la M1: la SP se pasa sola) o, en la End Phase, terminar el turno.
        base.phaseWindow = own
        base.phaseItems = phaseItemsOf(own === 'draw' ? { standby: pass, main1: pass } : own === 'standby' ? { main1: pass } : { draw: pass }, own)
        base.endTurn = own === 'end' ? pass : null
      }
      break
    }
    case 'select_effectyn': {
      const at = placeOf(ask)

      base.prompt = { card: askCard(ask, resolve(ask)), ...(at ? { at } : {}), ...(ask.description === TRIGGER_DESC ? { trigger: true } : {}), description: ask.description, yes: { type: ask.type, yes: true }, no: { type: ask.type, yes: false } }
      break
    }
    case 'select_yesno':
      base.prompt = { card: null, description: ask.description, yes: { type: ask.type, yes: true }, no: { type: ask.type, yes: false } }
      break
    case 'select_option':
      base.options = ask.options.map((description, value) => {
        const system = SYSTEM_OPTIONS[description as keyof typeof SYSTEM_OPTIONS]
        const label = ctx.effectLabel?.(0, description) || (system ? t(system) : null)

        return { value, description, ...(label ? { label } : {}) }
      })
      break
    case 'announce_number':
      base.options = ask.options.map((number, value) => ({ value, label: String(Number(number)) }))
      break
    case 'rock_paper_scissors':
      base.options = RPS.map(([value, key]) => ({ value, label: t(key) }))
      break
    case 'select_position':
      base.options = POSITIONS.filter(([position]) => (ask.positions & position) !== 0).map(([value, key]) => ({ value, label: t(key) }))
      if (base.options.length === 1) auto({ type: ask.type, position: base.options[0]!.value }, 'forced')
      break
    case 'announce_race':
    case 'announce_attrib': {
      const available = BigInt(ask.available)

      base.options = Array.from({ length: 64 }, (_, bit) => bit).filter((bit) => ((available >> BigInt(bit)) & 1n) !== 0n).map((value) => ({ value }))
      break
    }
    case 'select_card':
      base.cards = cardsOf(ask.selects)
      break
    case 'select_tribute':
      base.cards = cardsOf(ask.selects, (card) => card.release_param)
      break
    case 'select_sum':
      base.cards = [...cardsOf(ask.selects, (card) => card.amount), ...cardsOf(ask.selects_must, (card) => card.amount)]
      break
    case 'select_unselect_card':
      base.cards = cardsOf([...ask.select_cards, ...ask.unselect_cards])
      break
    case 'sort_card':
    case 'sort_chain':
      base.cards = cardsOf(ask.cards)
      break
    // Declarar una carta: una de las que ofrece el anfitrión, por código (no están en la mesa), o cualquier otra por su nombre (`announce`). Sin la lista (un anfitrión de antes), no hay respuesta segura.
    case 'announce_card':
      base.cards = (ask.cards ?? []).map((code) => ({ ref: null, code, place: 'none' }))
      if (!ask.cards) auto(null, 'none')
      break
    case 'select_counter':
      base.cards = cardsOf(ask.cards, (card) => card.count)
      // Una sola manera: una sola carta con contadores, o todos los que hay.
      if (ask.cards.filter((card) => card.count > 0).length === 1 || ask.cards.reduce((sum, card) => sum + card.count, 0) === ask.count) auto(passivePolicy()(ask), 'forced')
      break
    case 'select_disfield':
      // Las casillas a inutilizar, tuyas o del rival: sin ajuste (cuál se pierde importa), salvo que haya una sola manera.
      base.targets = freeZones(ask.field_mask)
      if (base.targets.length <= ask.count) auto(passivePolicy()(ask), 'forced')
      break
    case 'select_place': {
      // Por bit: las mías primero.
      base.targets = freeZones(ask.field_mask)
      // La casilla donde se soltó la carta, si se pide una sola y está libre: es de las que dice la máscara, así que siempre vale.
      const wanted = ctx.prefer
      const dropped = wanted && ask.count === 1 ? base.targets.find((target) => target.side === wanted.side && target.zone === wanted.zone && target.index === wanted.index) : undefined
      const first: CoreAnswer = { type: ask.type, places: (dropped ? [dropped] : base.targets.slice(0, ask.count)).map((target) => placeOfBit(ask.player, target.bit)) }

      // La soltada, una sola manera (tantas libres como casillas pide) o un ajuste. Las del rival (un Kaiju) se encienden en su campo.
      if (dropped) auto(first, 'drop')
      else if (base.targets.length <= ask.count) auto(first, 'forced')
      else if (ctx.prefs.placeMode === 'auto') auto(first, 'setting')
      break
    }
  }

  return { askId: input.askId, ask, ...(input.title === undefined ? {} : { title: input.title }), chosen: [], base }
}

// ── Lo que se muestra ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Lo que se ve de la pregunta con lo elegido hasta ahora. */
export function askView(state: AskState): AskView {
  const { ask, base, chosen } = state
  const view: AskView = {
    askId: state.askId,
    type: ask.type,
    ...(state.title === undefined ? {} : { title: state.title }),
    auto: base.auto,
    items: base.items,
    theirs: base.theirs,
    phaseItems: base.phaseItems,
    endTurn: base.endTurn,
    respond: [],
    activate: [],
    attack: [],
    zonePick: null,
    cardPick: null,
    prompt: base.prompt,
    options: null,
    sort: null,
    counters: null,
    cancelable: false,
    phaseWindow: base.phaseWindow,
  }

  if (base.auto) return view

  switch (ask.type) {
    case 'select_idlecmd':
    case 'select_battlecmd':
    case 'select_chain':
      // Brilla lo que se activa (sólo las activaciones llevan `effect` o `children`), lo que se invoca de forma normal (`action` 0) o especial (1, también la de Péndulo, desde la mano, el campo,
      // las pilas o el Extra), lo que se coloca como monstruo (3; Gastón, 2026-12-10) y lo tuyo que ataca (`select_battlecmd` `action` 1, que además lleva la espada); lo que sólo se coloca como
      // Mágica o Trampa (4) o cambia de posición (2), no. Lo del rival que se activa, también (después de lo tuyo); lo suyo nunca ataca en tu pregunta.
      view.attack = [...base.items].flatMap(([id, items]) => (items.some((item) => item.answer?.type === 'select_battlecmd' && item.answer.action === 1) ? [{ side: 'mine' as const, id }] : []))
      view.activate = [...base.items].flatMap(([id, items]) => (items.some((item) => item.effect || item.children) ? [{ side: 'mine' as const, id }] : []))
      view.respond = (['mine', 'theirs'] as const).flatMap((side) =>
        [...(side === 'mine' ? base.items : base.theirs)].flatMap(([id, items]) =>
          items.some((item) => item.effect || item.children || (item.answer?.type === 'select_idlecmd' && [0, 1, 3].includes(item.answer.action))) || (side === 'mine' && view.attack.some((ref) => ref.id === id))
            ? [{ side, id }]
            : [],
        ),
      )
      view.cancelable = ask.type === 'select_chain' && !ask.forced
      break
    case 'select_effectyn':
      view.respond = base.prompt?.card?.ref ? [base.prompt.card.ref] : []
      break
    case 'select_option':
    case 'select_position':
    case 'announce_number':
    case 'announce_race':
    case 'announce_attrib':
    case 'rock_paper_scissors':
      view.options = {
        of: ({ select_option: 'option', select_position: 'position', announce_number: 'number', announce_race: 'race', announce_attrib: 'attribute', rock_paper_scissors: 'rps' } as const)[ask.type],
        count: ask.type === 'announce_race' || ask.type === 'announce_attrib' ? ask.count : 1,
        options: base.options,
        chosen: [...chosen],
        ...(ask.type === 'select_position' && ask.code ? { card: ask.code } : {}),
      }
      break
    case 'select_place':
    case 'select_disfield':
      view.zonePick = { count: ask.count, targets: base.targets.map(({ side, zone, index }) => ({ side, zone, index })), chosen: base.targets.filter((target) => chosen.includes(target.bit)).map(({ side, zone, index }) => ({ side, zone, index })) }
      break
    case 'sort_card':
    case 'sort_chain':
      view.sort = { cards: base.cards, order: [...chosen], done: chosen.length === base.cards.length }
      view.respond = base.cards.flatMap((card) => (card.ref ? [card.ref] : []))
      view.cancelable = true
      break
    case 'select_counter': {
      const now = base.cards.map((_, i) => chosen.filter((index) => index === i).length)

      view.counters = { cards: base.cards, now, need: ask.count, done: chosen.length === ask.count }
      view.respond = base.cards.flatMap((card) => (card.ref && card.value ? [card.ref] : []))
      break
    }
    case 'select_card':
    case 'select_tribute':
    case 'select_sum':
    case 'select_unselect_card':
      view.cardPick = cardPickOf(ask, base.cards, chosen)
      view.respond = view.cardPick.eligible.flatMap((i) => (base.cards[i]!.ref ? [base.cards[i]!.ref!] : []))
      view.cancelable = ask.type === 'select_unselect_card' ? ask.can_cancel && !ask.can_finish : ask.type !== 'select_sum' && ask.can_cancel
      break
    // Una de una lista aparte: el toque contesta.
    case 'announce_card':
      view.cardPick = { type: ask.type, cards: base.cards, chosen: [], locked: [], eligible: base.cards.map((_, i) => i), surface: 'list', pile: null, min: 1, max: 1, count: { now: 0, need: 1 }, done: false }
      break
  }

  return view
}

/** El título de la pregunta de a qué monstruo atacar (`HINTMSG_ATTACKTARGET`). */
export const ATTACK_TARGET_HINT = '549'

/**
 * ¿Se eligen materiales? Los títulos de Fusión, Sincronía, Xyz y Enlace (`HINTMSG_FMATERIAL`, `_SMATERIAL`, `_XMATERIAL`, `_LMATERIAL`). El Ritual no: sus Sacrificios llegan con
 * `HINTMSG_RELEASE` (500, `proc_ritual.lua`), el mismo de cualquier costo de «Sacrificar», y no se distinguen.
 */
export const isMaterialPick = (title: string | undefined) => title === '511' || title === '512' || title === '513' || title === '533'

/**
 * Para qué se eligen las cartas: el `HINT_SELECTMSG` que precede a la pregunta (`AskState.title`), con las palabras de las cartas. Es la tabla propia de los textos del sistema
 * (`strings.conf` no viaja: licencia, sólo inglés, 54 KB): cada código, con el sentido de su nombre en `constant.lua` (`HINTMSG_*`); 500 a 512, 519, 526, 527, 533 y 551 se
 * comprobaron además con el núcleo real. Uno sin mapear (560 «Select», el texto de una carta) deja el título genérico.
 */
const PICK_PURPOSE: Readonly<Record<string, Extract<MessageKey, `auto.pick.why.${string}`>>> = {
  '500': 'auto.pick.why.tribute',
  '501': 'auto.pick.why.discard',
  '502': 'auto.pick.why.destroy',
  '503': 'auto.pick.why.banish',
  '504': 'auto.pick.why.toGy',
  '505': 'auto.pick.why.returnToHand',
  '506': 'auto.pick.why.addToHand',
  '507': 'auto.pick.why.toDeck',
  '508': 'auto.pick.why.normalSummon',
  '509': 'auto.pick.why.specialSummon',
  '510': 'auto.pick.why.set',
  '511': 'auto.pick.why.fusion',
  '512': 'auto.pick.why.synchro',
  '513': 'auto.pick.why.xyz',
  '514': 'auto.pick.why.faceUp',
  '515': 'auto.pick.why.faceDown',
  '516': 'auto.pick.why.attack',
  '517': 'auto.pick.why.defense',
  '518': 'auto.pick.why.equip',
  '519': 'auto.pick.why.detach',
  '520': 'auto.pick.why.control',
  '521': 'auto.pick.why.replace',
  '522': 'auto.pick.why.faceUpAttack',
  '523': 'auto.pick.why.faceUpDefense',
  '524': 'auto.pick.why.faceDownAttack',
  '525': 'auto.pick.why.faceDownDefense',
  '526': 'auto.pick.why.reveal',
  '527': 'auto.pick.why.place',
  '528': 'auto.pick.why.position',
  '529': 'auto.pick.why.yours',
  '530': 'auto.pick.why.rival',
  '531': 'auto.pick.why.tributeSummon',
  '532': 'auto.pick.why.detachFrom',
  '533': 'auto.pick.why.link',
  '550': 'auto.pick.why.activate',
  '551': 'auto.pick.why.target',
  '566': 'auto.pick.why.activate',
  '572': 'auto.pick.why.counter',
  '575': 'auto.pick.why.negate',
  '576': 'auto.pick.why.atkDef',
  '577': 'auto.pick.why.applyTo',
  '578': 'auto.pick.why.attach',
  '579': 'auto.pick.why.returnToGy',
}

/**
 * El título de una elección de cartas: cuántas, para qué (el código de pista, si está en la tabla) y, si se eligen varias, cuántas van («Elegí 2 cartas para desterrar · 1 de 2»):
 * la cuenta va sólo con un total mayor que 1. Sin nombres de carta: la que ataca ya lleva su aro en la mesa y la tira es de un renglón.
 */
export function pickTitle(pick: CardPick, hint?: string): string {
  if (pick.type === 'announce_card') return t('auto.pick.announce')
  if (pick.type === 'select_tribute') return pick.count.need > 1 ? t('auto.pick.tribute', { chosen: pick.count.now, total: pick.count.need }) : t('auto.pick.tributeOne')
  if (pick.type === 'select_sum') return t(pick.atLeast ? 'auto.pick.sumAtLeast' : 'auto.pick.sum', { chosen: pick.count.now, total: pick.count.need })
  if (pick.type === 'select_card' && hint === ATTACK_TARGET_HINT) return t('auto.pick.attackTarget')
  const what = pick.min === pick.max ? t('auto.pick.cards', { count: pick.max }) : t('auto.pick.range', { min: pick.min, max: pick.max })
  const why = hint === undefined ? undefined : PICK_PURPOSE[hint]
  const title = why ? t('auto.pick.for', { what, why: t(why) }) : what

  return pick.max > 1 ? `${title} · ${t('auto.pick.count', { chosen: pick.count.now, max: pick.count.need })}` : title
}

/**
 * El título de elegir casillas, de un renglón: «Elegí una casilla» (la carta que va ya está levantada en tu mano; el núcleo manda su código como título de `select_place`, pero no se repite). Con
 * varias, cuántas; si todas son del rival (dar el control), lo dice.
 */
export function zoneTitle(view: Pick<AskView, 'type' | 'zonePick'>): string {
  const pick = view.zonePick!

  if (view.type === 'select_disfield') return t('auto.pick.disfield', { count: pick.count })
  if (pick.targets.length && pick.targets.every((target) => target.side === 'theirs')) return t('auto.pick.zoneRival', { count: pick.count })
  return t('auto.pick.zone', { count: pick.count })
}

/** El título de las opciones del núcleo: qué se elige (de un efecto, por su pista: 550/566 activar, 556 aplicar) y, en la posición, de qué carta (`name`). */
export function optionsTitle(options: AskOptionsView, hint: string | undefined, name: string | null): string {
  switch (options.of) {
    case 'position':
      return name ? t('auto.options.positionOf', { name }) : t('auto.options.position')
    case 'number':
      return t('auto.options.number')
    case 'race':
      return t('auto.options.race', { count: options.count })
    case 'attribute':
      return t('auto.options.attribute', { count: options.count })
    case 'rps':
      return t('duel.games.rps.title')
    default:
      return t(hint === '550' || hint === '566' ? 'auto.options.effect' : hint === '556' ? 'auto.options.apply' : 'auto.options.option')
  }
}

function cardPickOf(ask: AskOf<'select_card' | 'select_tribute' | 'select_sum' | 'select_unselect_card'>, cards: AskCard[], chosen: readonly number[]): CardPick {
  const all = cards.map((_, i) => i)
  const open = all.filter((i) => !chosen.includes(i))
  const pick = (picked: number[], locked: number[], eligible: number[], count: CardPick['count'], done: boolean, extra: Partial<CardPick> = {}): CardPick => ({
    type: ask.type,
    cards,
    chosen: [...locked, ...picked],
    locked,
    eligible: [...picked, ...eligible.filter((i) => !picked.includes(i))],
    ...surfaceOf(cards),
    min: ask.min,
    max: ask.max,
    count,
    done,
    ...extra,
  })

  switch (ask.type) {
    case 'select_card': {
      const top = Math.min(ask.max, cards.length)

      return pick([...chosen], [], chosen.length < top ? open : [], { now: chosen.length, need: ask.max }, chosen.length >= ask.min && chosen.length <= ask.max)
    }
    case 'select_tribute': {
      const worth = (list: readonly number[]) => list.reduce((sum, i) => sum + ask.selects[i]!.release_param, 0)
      // Se puede sumar una si, con las que más valen de las que quedan, todavía se llega a `min` sin pasar de `max` cartas.
      const reaches = (list: number[]) =>
        list.length <= ask.max &&
        worth(list) +
          all
            .filter((i) => !list.includes(i))
            .map((i) => ask.selects[i]!.release_param)
            .sort((a, b) => b - a)
            .slice(0, ask.max - list.length)
            .reduce((sum, value) => sum + value, 0) >=
          ask.min

      return pick([...chosen], [], open.filter((i) => reaches([...chosen, i])), { now: worth(chosen), need: ask.min }, worth(chosen) >= ask.min && chosen.length <= ask.max)
    }
    case 'select_sum': {
      const must = ask.selects_must.map((_, i) => ask.selects.length + i)
      const amounts = [...ask.selects_must, ...chosen.map((i) => ask.selects[i]!)].map((card) => card.amount)

      return pick(
        [...chosen],
        must,
        open.filter((i) => i < ask.selects.length && sumCompletes(ask, [...chosen, i])),
        { now: amounts.reduce((sum, amount) => sum + (lowOf(amount) || highOf(amount)), 0), need: ask.amount },
        sumOk(ask, amounts, chosen.length),
        { atLeast: ask.select_max !== 0 },
      )
    }
    case 'select_unselect_card': {
      const already = ask.unselect_cards.map((_, i) => ask.select_cards.length + i)

      return pick(already, [], all, { now: already.length, need: ask.max }, ask.can_finish)
    }
  }
}

// ── Los toques ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Un toque: acumula lo elegido o contesta (con la pregunta completa). Lo que la pregunta no admite devuelve el mismo estado, sin respuesta. */
export function step(state: AskState, gesture: AskGesture): { state: AskState; answer?: CoreAnswer } {
  const view = askView(state)
  const { ask } = state
  const same = { state }
  const answer = (value: CoreAnswer) => {
    const parsed = parseAnswer(value)

    return parsed ? { state, answer: parsed } : same
  }
  const next = (chosen: number[]) => ({ state: { ...state, chosen } })

  if (view.auto) return same

  switch (gesture.kind) {
    case 'item': {
      const offered = [...[...view.items.values(), ...view.theirs.values()].flat().flatMap((item) => [item, ...(item.children ?? [])]), ...view.phaseItems].flatMap((item) => (item.answer ? [item.answer] : []))

      if (view.endTurn) offered.push(view.endTurn)
      if (view.prompt) offered.push(view.prompt.yes, view.prompt.no)
      const key = answerKey(gesture.answer)

      return offered.some((item) => answerKey(item) === key) ? answer(gesture.answer) : same
    }

    case 'cancel':
      if (!view.cancelable) return same
      if (ask.type === 'select_card' || ask.type === 'select_tribute') return answer({ type: ask.type, indices: null })
      if (ask.type === 'sort_card' || ask.type === 'sort_chain') return answer({ type: ask.type, order: null })
      if (ask.type === 'select_chain' || ask.type === 'select_unselect_card') return answer({ type: ask.type, index: null })
      return same

    case 'done':
      if (view.sort?.done && (ask.type === 'sort_card' || ask.type === 'sort_chain')) return answer({ type: ask.type, order: view.sort.cards.map((_, i) => view.sort!.order.indexOf(i)) })
      if (view.counters) return view.counters.done ? answer({ type: 'select_counter', counters: view.counters.now }) : same
      if (!view.cardPick?.done) return same
      return answer(cardAnswer(ask, view.cardPick))

    case 'card': {
      const index = (view.cardPick?.cards ?? view.sort?.cards ?? []).findIndex((card) => sameRef(card.ref, gesture.ref))

      return index < 0 ? same : step(state, { kind: 'pick', index })
    }

    case 'pick': {
      const { index } = gesture

      if (view.sort) {
        if (index < 0 || index >= view.sort.cards.length) return same
        return next(state.chosen.includes(index) ? state.chosen.filter((i) => i !== index) : [...state.chosen, index])
      }
      // Uno más de esa carta, si le quedan y todavía falta sacar.
      if (view.counters) return view.counters.now[index]! < (view.counters.cards[index]?.value ?? 0) && !view.counters.done ? next([...state.chosen, index]) : same
      const pick = view.cardPick

      if (!pick?.eligible.includes(index)) return same
      if (ask.type === 'select_unselect_card') return answer({ type: ask.type, index })
      if (ask.type === 'announce_card') return answer({ type: ask.type, code: pick.cards[index]!.code })
      if (state.chosen.includes(index)) return next(state.chosen.filter((i) => i !== index))
      const after = next([...state.chosen, index])
      const now = askView(after.state).cardPick!

      // Contesta sola sólo la de una carta obligatoria (`max = 1`, sin botón: el primer toque). Eligiendo varias (o una que se puede saltear, con «Listo»), nunca: completa, sólo enciende la
      // principal, y hasta tocarla se puede soltar una (Gastón, 2026-11-12: elegir la última no le daba tiempo de revisar).
      return now.done && now.max === 1 && now.min >= 1 && now.eligible.every((i) => now.chosen.includes(i)) ? answer(cardAnswer(ask, now)) : after
    }

    case 'announce':
      return ask.type === 'announce_card' && Number.isInteger(gesture.code) && gesture.code > 0 ? answer({ type: ask.type, code: gesture.code }) : same

    case 'zone': {
      const target = state.base.targets.find((item) => item.side === gesture.side && item.zone === gesture.zone && item.index === gesture.index)

      if (!view.zonePick || !target) return same
      if (state.chosen.includes(target.bit)) return next(state.chosen.filter((bit) => bit !== target.bit))
      const chosen = [...state.chosen, target.bit]

      return chosen.length === view.zonePick.count ? answer({ type: ask.type === 'select_disfield' ? ask.type : 'select_place', places: chosen.map((bit) => placeOfBit(ask.player, bit)) }) : next(chosen)
    }

    case 'option': {
      const options = view.options

      if (!options?.options.some((option) => option.value === gesture.value)) return same
      if (state.chosen.includes(gesture.value)) return next(state.chosen.filter((value) => value !== gesture.value))
      const chosen = [...state.chosen, gesture.value]

      if (chosen.length < options.count) return next(chosen)
      switch (ask.type) {
        case 'select_option':
        case 'announce_number':
          return answer({ type: ask.type, index: chosen[0]! })
        case 'select_position':
          return answer({ type: ask.type, position: chosen[0]! })
        case 'rock_paper_scissors':
          return answer({ type: ask.type, value: chosen[0]! })
        case 'announce_race':
          return answer({ type: ask.type, races: String(chosen.reduce((mask, bit) => mask | (1n << BigInt(bit)), 0n)) })
        case 'announce_attrib':
          return answer({ type: ask.type, attributes: chosen.reduce((mask, bit) => mask | (1 << bit), 0) })
        default:
          return same
      }
    }
  }
}

/** La respuesta de una elección de cartas completa (en una suma, sin las fijas: el núcleo ya las cuenta). */
function cardAnswer(ask: CoreAsk, pick: CardPick): CoreAnswer {
  const picked = pick.chosen.filter((i) => !pick.locked.includes(i))

  return ask.type === 'select_unselect_card' ? { type: ask.type, index: null } : ({ type: ask.type, indices: picked } as CoreAnswer)
}
