import { useContext, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'

import type { PickStat } from '../../app/auto/ask-ui'
import type { TallyView } from '../../app/auto/tally'
import { pileLinksOf, type ChainBadgeData, type ChainMedal } from '../../app/card-glow'
import type { MarkTarget, Marks } from '../../app/duel-protocol'
import type { SpotlightKind } from '../../app/mat-effects'
import { DEAL_EDGE_AT, DEAL_MS, dealFrames } from '../../app/deal-flight'
import { flatTransform, type Point } from '../../app/flat-quad'
import { HAND_TURN_FADE_MS, HAND_TURN_MS, HAND_TURN_STAGGER_MS } from '../../app/hand-reveal'
import { EASE_IN_OUT, EASE_OUT, UI_ANIMATION_MS, animationsOf, prefersReducedMotion } from '../../app/motion'
import { nativeOf, playFrames, type Playing } from '../../app/play-frames'
import { useTableCard } from '../../app/use-table-card'
import { useMatView } from '../../app/mat-view'
import { computeHandLayout, computeVerticalHandLayout, fanAngle } from '../../app/practice-hand-layout'
import { PHASES, type MatPile, type MatSpot, type MatState, type Placed } from '../../app/practice-mat'
import { DESKTOP_DECK_BUILDER_MEDIA_QUERY, useMediaQuery } from '../../app/use-media-query'
import { HAND_FAN_RISE, THEIR_FAN_RISE, THEIR_HAND, TheirHandSize } from './their-hand'
import { Presence } from '../../app/use-presence'
import { t } from '../../i18n'
import { CardArt } from '../CardArt'
import { cx } from '../ui/cx'
import { HitArea, IconButton } from '../ui/IconButton'
import { CARD_HOVER, ChainBadge, FX_CARD, FxFrame, SPOTLIGHT_TONE, SolveGlow, StatTag, TallyChip, TargetMark, VOIDED_ART, chainLinkLabel, fxVars, pickStatLabel, statLabel, tallyLabel } from '../probability/MatFx'
import { FieldArt, PickMarks, fieldArtSrc } from '../probability/MatArena'
import { CardBack, PILE_TITLES } from '../probability/MatDialogs'
import { CELL, CELL_MONSTER, CELL_SPELL, PENDULUM_GEM, PileBadge, ZONE_CARD, ZoneLines } from '../probability/PracticeMat'
import { PILE_TOP, PileStack } from '../probability/PileStack'
import { DECK_LAYERS } from '../probability/practice-styles'
import { MaterialCount, MaterialStack } from '../probability/MaterialStack'

/**
 * La mesa del duelo: los dos campos en una sola grilla, como la mesa real. El rival arriba y espejado (su
 * Main Monster Zone 1 queda del lado derecho de la pantalla, su Extra Deck arriba a la derecha, su Banish a
 * la izquierda), las dos Zonas Extra de monstruos en el medio, compartidas, y la mesa propia abajo. Las cartas del
 * rival miran hacia él (de cabeza, como en la mesa real) y las tuyas hacia vos; el aviso de un contador o de un material y las
 * miras quedan derechos.
 *
 * Dibuja y nada más: quien la usa decide qué se puede tocar (la mesa propia es la de siempre, con su menú y su
 * arrastre; la del rival es de sólo lectura).
 */

/** Lo que el duelo sabe de un lado: su mesa y cómo se ve cada carta. */
export interface DuelSideView {
  state: MatState
  /** El arte de una carta que se ve; `null` cuando no se sabe cuál es (boca abajo, secreta). */
  artOf: (id: string) => string | null
  /** Cartas en la mano: la del rival no se ve, sólo cuántas son. */
  handCount?: number
  /** La carta que acaba de destacarse (activada, mostrada, declarada o marcada como objetivo): destella un instante; cambiar `key` lo repite. */
  flash?: { id: string; key: number; kind: SpotlightKind }
  /** Lo que el otro jugador marcó como objetivo de este lado: cartas (por su id) y pilas enteras. */
  marks?: Marks
  /** Lo que se está señalando de este lado (el rival, o yo): una carta (por su id) o una pila; late un rato. */
  point?: { card?: string; pile?: MatPile } | null
  /** Marcar algo de este lado (el del rival, desde quien juega del otro): quien llama abre su menú pegado a `rect`, con `place` por título. Sin esto, la mesa es de sólo lectura. */
  onMark?: (target: MarkTarget, rect: DOMRect, place: string) => void
  /** Las cartas de este lado que se pueden elegir ahora (el duelo automático: a qué atacar, el objetivo de un efecto): laten como los monstruos que se pueden atacar en la mesa manual (`data-attack-target`). */
  pickable?: ReadonlySet<string>
  /** El ATK/DEF de los monstruos boca arriba (`fieldStatsOf`: el de ahora en el duelo automático, el impreso en el manual): una etiqueta debajo de cada uno (`StatTag`) y en su nombre, siempre. */
  stats?: ReadonlyMap<string, PickStat>
  /** El ATK/DEF de ahora de los que se eligen (`pickStatsOf`): en su nombre dice «elegible». */
  pickStats?: ReadonlyMap<string, PickStat>
  /** Las casillas de este lado que se pueden elegir ahora (el duelo automático: la casilla del rival donde va un Kaiju, las que se inutilizan): llevan las marcas de elegir de la mesa y se tocan. */
  zones?: { targets: readonly { zone: MatSpot; index: number }[]; onPick: (zone: MatSpot, index: number) => void }
  /** Las cartas de este lado cuyo efecto se está activando o resolviendo (los eslabones de la cadena, paso a paso): brillan en lima, y la pila que tenga una adentro, también. */
  act?: ReadonlySet<string>
  /** Las de este lado cuyo eslabón se está resolviendo ahora (`solvingOf`, #70): su luz ámbar crece (`SolveGlow`) y las otras de `act` esperan con el aro quieto. Sin él, no se resuelve ninguna. */
  solving?: ReadonlySet<string>
  /** Las cartas de este lado que están en la cadena a la vista, con sus eslabones: su nombre lo dice y la negada se ve gris. */
  links?: ReadonlyMap<string, ChainBadgeData>
  /** Los medallones de la cadena al resolver, por lugar (`medalsOf`): van donde se activó cada eslabón (la casilla, aunque quede vacía; la pila; la mano). */
  medals?: ReadonlyMap<string, readonly ChainMedal[]>
  /** Lo que cuentan sus cartas (el duelo automático, `talliesOf`: Angelechy Shatranga), por id: el número de arriba a la derecha (`TallyChip`) y en su nombre. */
  tallies?: ReadonlyMap<string, TallyView>
}

/** Qué se dibuja: los dos campos, sólo el propio o sólo el del rival (para elegir entre uno y otro en una pantalla chica). */
export type DuelShow = 'both' | 'mine' | 'theirs'

interface DuelTableProps {
  mine: DuelSideView
  theirs: DuelSideView
  show?: DuelShow
  /** De quién es el turno: la tira del medio muestra su fase. */
  turn?: 'mine' | 'theirs'
  className?: string
  /** Lo que va adentro de la grilla del campo, encima de las casillas (la banda de la fase, que se ubica sola en la fila del medio). */
  children?: ReactNode
  /**
   * La fase como en la mesa que se juega (el replay de un duelo): la caja de la fase al medio del campo (`p2`, la misma `IconButton` `tile`: lima en el turno de abajo, lila en el del otro), de sólo
   * lectura, en vez de la tira de las seis siglas.
   */
  centerPhase?: boolean
  /** La caja del campo en el duelo del celular (`phoneDuelLayout`: filas, ancho, alto y las variables de las casillas con forma de carta); lleva `data-phone`. */
  phoneStyle?: CSSProperties | undefined
}

type Owner = 'mine' | 'theirs'

// El campo del rival, espejado: de la fila de arriba a la de abajo, Deck · Mágicas y Trampas 5…1 · Extra, y GY · Monstruos 5…1 · Zona de campo.
const THEIR_ROWS = ["'tdeck ts5 ts4 ts3 ts2 ts1 textra'", "'tgy tm5 tm4 tm3 tm2 tm1 tfld'"]
const MINE_ROWS = ["'fld m1 m2 m3 m4 m5 gy'", "'extra s1 s2 s3 s4 s5 deck'"]

/** La tira del medio: el Banish de cada uno en su costado, las dos Zonas Extra (sobre la 2.ª y la 4.ª columna) y las fases entre medio. */
const middleRow = (theirs: boolean, mine: boolean) => `'${theirs ? 'tban' : '.'} p1 emz1 p2 emz2 p3 ${mine ? 'ban' : '.'}'`

/** Las áreas de la mesa con los dos campos, para quien arma la grilla por su cuenta (la mesa de práctica, que pone las suyas). */
export const DUEL_AREAS = [...THEIR_ROWS, middleRow(true, true), ...MINE_ROWS].join(' ')

/**
 * Las columnas de los costados miden lo justo de una carta (0,6857 de una del centro): todas las cartas del campo miden lo mismo. `isolate`: el arte de una magia de campo (`FieldArt`, `-z-9`) queda detrás de las casillas y no detrás de la pantalla.
 * Siete columnas en todos los anchos, también en el celular (Gastón, 2026-11-10: «en mobile tenemos espacio para usar el campo default, el de desktop»): el Deck y el Extra en los extremos, la Zona de campo y el Cementerio a los costados de los monstruos.
 */
const GRID =
  'relative isolate grid grid-cols-[minmax(0,0.6857fr)_repeat(5,minmax(0,1fr))_minmax(0,0.6857fr)] gap-1 data-phone:gap-0.75 [grid-template-areas:var(--areas)] min-[1101px]:justify-center min-[1101px]:gap-2 min-[1101px]:grid-cols-[minmax(0,calc(var(--cell,6.5rem)*0.6857))_repeat(5,minmax(0,var(--cell,6.5rem)))_minmax(0,calc(var(--cell,6.5rem)*0.6857))]'

const ZONE_LABEL: Record<MatSpot, () => string> = {
  mz: () => t('practice.zone.mz'),
  emz: () => t('practice.zone.emz'),
  st: () => t('practice.zone.st'),
  field: () => t('practice.zone.field'),
}

const zoneLabel = (owner: Owner, spot: MatSpot, index: number) => {
  const own = spot === 'field' ? ZONE_LABEL.field() : t('practice.zone.numbered', { zone: ZONE_LABEL[spot](), n: index + 1 })
  return owner === 'theirs' ? t('duel.zone.theirs', { zone: own }) : own
}

const CARD_SHADOW = 'shadow-[0_6px_14px_rgba(0,0,0,0.45),0_0_0_1px_rgb(var(--foreground-rgb)/0.1)]'

export function DuelTable({ mine, theirs, show = 'both', turn = 'mine', className, children, centerPhase = false, phoneStyle }: DuelTableProps) {
  const showMine = show !== 'theirs'
  const showTheirs = show !== 'mine'
  const rows = [...(showTheirs ? THEIR_ROWS : []), middleRow(showTheirs, showMine), ...(showMine ? MINE_ROWS : [])]
  const phase = (turn === 'mine' ? mine : theirs).state.phase
  const hand = theirs.handCount
  const now = PHASES.find((entry) => entry.id === phase)

  return (
    <div className={cx('grid gap-1.5', className)}>
      {showTheirs && hand !== undefined ? <TheirHand count={hand} align="start" medals={theirs.medals?.get('hand') ?? null} /> : null}
      <div role="group" aria-label={t('duel.table.label')} data-phone={phoneStyle ? '' : undefined} className={GRID} style={{ '--areas': rows.join(' '), ...phoneStyle } as CSSProperties}>
        {showTheirs ? <SideCells side={theirs} owner="theirs" /> : null}
        {[0, 1].map((index) => (
          <SharedZone key={index} area={`emz${index + 1}`} index={index} mine={mine} theirs={theirs} />
        ))}
        {centerPhase ? (
          // La de la mesa (`PracticeMat`, `p2`): cuadrada, del lado menor de su casilla y con 44 px de piso; no se toca (es un replay).
          <div className="relative grid min-h-0 min-w-0 place-items-center [container-type:size]" style={{ gridArea: 'p2' }}>
            <IconButton tone="tile" size="sm" tabIndex={-1} aria-disabled="true" aria-label={t('duel.phase.current', { phase: now?.name ?? '' })} data-active={turn === 'mine'} disabled={turn !== 'mine'} className="pointer-events-none size-[100cqmin]! min-h-11 min-w-11 border-2! text-lead font-extrabold leading-none">
              {now?.short}
            </IconButton>
          </div>
        ) : (
          [0, 2, 4].map((start, index) => (
            <div key={start} className="grid grid-cols-2 gap-0.5 self-center min-[1101px]:gap-1" style={{ gridArea: `p${index + 1}` }}>
              {PHASES.slice(start, start + 2).map((entry) => (
                <PhaseTag key={entry.id} short={entry.short} name={entry.name} active={phase === entry.id} />
              ))}
            </div>
          ))
        )}
        {showMine ? <SideCells side={mine} owner="mine" /> : null}
        {children}
      </div>
    </div>
  )
}

/** Un botón transparente sobre una carta o una pila del rival: se toca para marcarla como objetivo (el menú sale pegado). */
function MarkButton({ label, onMark, className }: { label: string; onMark: (rect: DOMRect) => void; className?: string }) {
  return (
    <HitArea
      aria-label={label}
      title={label}
      className={cx('z-10 rounded-none opacity-0 before:absolute before:-inset-1 focus-visible:opacity-100', className)}
      onClick={(event) => onMark((event.currentTarget.closest<HTMLElement>('[role="group"]') ?? event.currentTarget).getBoundingClientRect())}
    />
  )
}

/**
 * La mano del rival: sólo se ve cuántas cartas tiene, de dorso, en abanico y encimadas como las nuestras (ascendente: el centro más alto y los extremos más cerca del campo). `shrink-0` es lo que la deja verse: va dentro de una columna que scrollea y,
 * como la mano reserva su alto, sin él la columna la aplastaba a 0 px y sólo quedaban sus sombras, como puntitos. Con `cards` (el rival de handtraps del duelo automático) va boca arriba, en el mismo lugar y del mismo tamaño.
 * Con `null` en un lugar de `cards`, esa carta sigue de dorso: las que son de conocimiento público (se mostraron, o vinieron a la mano de una zona a la vista: `public`) van boca arriba con un aro naranja que late (el del aviso) y se abren al
 * tocarlas, y las demás no se ven ni por el lector de pantalla. Lo que se revela gira en su lugar (`turn`, `app/hand-reveal.ts`): sin carta grande ni visor.
 */
export function TheirHand({
  count,
  cards,
  marked = false,
  pointed = false,
  onMark,
  onCard,
  onCardHover,
  medals,
  align = 'center',
  below = false,
  label,
  dealFrom,
  turn,
}: {
  count: number
  /**
   * Las cartas que giran ahora (`app/hand-reveal.ts`), por su lugar en el abanico y en el orden del escalonado: hacia la cara (`up`: en `cards` ya va su cara) o hacia el dorso (`down`: en
   * `cards` va todavía la cara que se va, y se dibuja de dorso). La cara que se va gira hasta quedar de canto y la que llega se abre del otro lado, con una sola curva; con movimiento
   * reducido, un fundido. Una `key` nueva vuelve a girar; si la mano cambia en el medio, no se repite.
   */
  turn?: { key: number; to: 'up' | 'down'; indices: readonly number[] } | null
  /**
   * Repartiendo (el replay de un duelo al empezar): de dónde sale cada carta que se suma (el deck de ese lado). Vuela a su lugar en el abanico con el vuelo del reparto de la mesa
   * (`dealFrames`, `DEAL_MS`), de dorso y dándose vuelta en el camino si va boca arriba. Sin esto (o con movimiento reducido) la carta aparece en su lugar.
   */
  dealFrom?: () => DOMRect | null
  /** Lo que dice el lector de pantalla, si no es la mano del rival (el replay de un duelo: de quién es). */
  label?: string
  /** Debajo del campo (la mano de abajo en el replay de un duelo): el abanico espejado, como la tuya en la mesa (el centro más alto, las puntas bajan) y colgado del borde de arriba; lleva la marca de la mano propia (`data-drop`), de donde salen y a donde llegan sus vuelos. */
  below?: boolean
  /** Los medallones de lo que activó desde la mano (duelo automático, al resolver): sobre el abanico. */
  medals?: readonly ChainMedal[] | null
  /** Cómo la pone su lugar: centrada (encima del campo de la mesa) o arrimada a la izquierda (en una grilla: `DuelTable`, la vista del espectador). */
  align?: 'center' | 'start'
  /** Boca arriba, en su orden (sin esto, de dorso). */
  cards?: ReadonlyArray<{ name: string; art: string | null; public?: boolean } | null>
  /** El otro jugador la marcó como objetivo. */
  marked?: boolean
  /** Se la está señalando ahora (late un rato). */
  pointed?: boolean
  /** Tocarla para marcarla (sólo quien juega contra ese rival). */
  onMark?: (rect: DOMRect) => void
  /** Boca arriba: tocar una carta (su lugar en `cards`) la muestra, y apuntarla con el mouse también. */
  onCard?: (index: number, rect: DOMRect) => void
  onCardHover?: (index: number) => void
}) {
  const open = cards && onCard ? onCard : undefined
  const desktop = useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY)
  const view = useMatView()
  const boxRef = useRef<HTMLDivElement | null>(null)
  const size = useContext(TheirHandSize)
  const { cardWidth, maxWidth, room } = size ?? (desktop ? THEIR_HAND.desktop : THEIR_HAND.mobile)
  // Con el celular acostado, en abanico vertical en su columna (`landscapeDuelLayout`).
  const vertical = size?.vertical
  const shown = Math.min(cards?.length ?? count, 12)
  // El tamaño sale de una mano de 5 y no cambia al jugar; la separación sí (con más cartas se juntan más).
  const layout = vertical ? computeVerticalHandLayout(vertical, Math.max(1, shown), cardWidth) : computeHandLayout(maxWidth, Math.max(1, shown), cardWidth, 5)
  const span = vertical ? layout.cardWidth : layout.cardWidth + layout.step * Math.max(0, shown - 1)
  // Centrada, la caja mide siempre lo de la mano más ancha y el abanico se corre adentro (`offset`, en la `transform` de cada dorso, que ya viaja): si la caja cambiara de
  // ancho, el layout se rehacía y la caja se volvía a enderezar (4 medidas) en cada cuadro de la transición. Arrimada a la izquierda su borde no se mueve: mide el abanico.
  const width = align === 'center' ? maxWidth : span
  const offset = (width - span) / 2
  // El lugar del abanico, dentro de la caja: ahí late el aro de lo que se señala y van la mira y el botón de marcarla.
  const fanBox: CSSProperties = { left: offset, width: span }
  // El lugar de cada carta en el abanico: el espejo de la nuestra (Gastón, 2026-11-12): el centro es lo más cercano al campo y las puntas suben, abiertas hacia el rival.
  // Debajo del campo (la mano de abajo del replay), el de tu mano en la mesa.
  const poseAt = (index: number) => {
    // Vertical: derechas y de arriba abajo, centradas a lo ancho de la caja.
    if (vertical) return { x: offset, y: layout.startX + index * layout.step, rotate: 0 }
    const raise = Math.abs(index - (shown - 1) / 2) ** 2 * (below ? HAND_FAN_RISE : THEIR_FAN_RISE)

    return { x: offset + index * layout.step, y: below ? raise : -raise, rotate: (below ? 1 : -1) * fanAngle(index, shown, 2.2) }
  }
  const transformAt = (index: number) => {
    const pose = poseAt(index)

    return `translate(${pose.x}px, ${pose.y}px) rotate(${pose.rotate}deg)`
  }
  // La `transform` que React le escribe ahora a cada carta: el reparto termina dejándole ésta (como `PracticeHand`), no la que tenía al despegar. Mientras vuela se reparten otras y
  // el abanico la corre; volver a la de antes la dejaba clavada en el abanico de cuando salió (medido: la mano de 5 con un hueco, la 2.ª, 3.ª y 4.ª corridas a la derecha).
  const transformAtRef = useRef(transformAt)
  transformAtRef.current = transformAt
  // Las cartas que se suman mientras se reparte salen del deck (`dealFrom`), como en `PracticeHand`: el camino y el giro en una sola animación, que se cancela al terminar.
  const dealtRef = useRef(shown)
  // Las que el reparto está trayendo: el reacomodo del abanico no las toca (las deja donde las pone el reparto, que termina en su lugar de ahora).
  const dealing = useRef(new WeakSet<Element>())

  useLayoutEffect(() => {
    const from = dealtRef.current
    const box = boxRef.current
    dealtRef.current = shown
    const deck = shown > from && box && !prefersReducedMotion() ? (dealFrom?.() ?? null) : null

    if (!deck || !box) return
    const area = box.getBoundingClientRect()
    const height = (layout.cardWidth * 614) / 421
    const cards = box.querySelectorAll<HTMLElement>('[data-their-card]')

    for (let index = from; index < shown; index += 1) {
      const card = cards[index]

      if (typeof card?.animate !== 'function') continue
      const to = poseAt(index)
      const start = { x: deck.left + deck.width / 2 - area.left - layout.cardWidth / 2, y: deck.top + deck.height / 2 - area.top - (below || vertical ? 0 : room - height) - height / 2 }
      dealing.current.add(card)
      playFrames(card, dealFrames({ ...start, rotate: -10, scale: Math.max(0.3, deck.width / layout.cardWidth), opacity: 0.9 }, { ...to, scale: 1, opacity: 1 }, 24), DEAL_MS, {
        back: (property, before) => (property === 'transform' && card.isConnected ? transformAtRef.current(index) : before),
        done: () => dealing.current.delete(card),
      })
      // Boca arriba: el dorso se ve hasta quedar de canto, con el mismo reloj que el giro.
      const back = card.querySelector('[data-deal-back]')

      if (back) playFrames(back, [{ opacity: 1 }, { opacity: 1, offset: DEAL_EDGE_AT }, { opacity: 0, offset: DEAL_EDGE_AT }, { opacity: 0 }], DEAL_MS)
    }
    // Sólo cuando se suman cartas; la medida es la de ese dibujo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])

  // Cómo se reacomoda la mano cuando entra o sale una carta (2026-12-16, con `motion`: nada de CSS pelado): cada dorso que ya estaba viaja de su lugar de antes al de ahora con el tiempo de
  // la mesa y la curva de lo que viaja de un lugar a otro (`EASE_IN_OUT`: arranca suave y llega suave). La caja no cambia de ancho: sólo se mueve `transform`, en la GPU. Si cambia a mitad
  // de camino, sale de donde iba. Lo que entra lo trae el reparto, y un dorso que ya se mueve por otra cosa (el reparto, el barajado) sigue con lo suyo, como antes le ganaba a la
  // transición. Con movimiento reducido, de un golpe.
  const poses = Array.from({ length: shown }, (_, index) => transformAt(index))
  const posesKey = poses.join('|')
  const posedRef = useRef(poses)
  const sliding = useRef(new WeakMap<Element, Playing>())

  useLayoutEffect(() => {
    const was = posedRef.current
    const box = boxRef.current

    posedRef.current = poses
    if (!box || prefersReducedMotion()) return
    // Primero se lee todo (de dónde sale cada una, quién ya se mueve) y después se escribe: leer entre escritura y escritura recalcula el estilo cada vez.
    const moves = [...box.querySelectorAll<HTMLElement>('[data-their-card]')].flatMap((card, index) => {
      const from = was[index]
      const to = transformAtRef.current(index)

      if (from === undefined || from === to || dealing.current.has(card) || typeof card.animate !== 'function') return []
      const own = sliding.current.get(card)
      // El reacomodo de antes cuenta como nuestro sólo si sigue corriendo: si otro lo cortó (el barajado), `done` no llega y queda guardado igual.
      const ours = own ? nativeOf(own) : []
      const live = ours.some((running) => running.playState === 'running')
      // Lo que corre en ella y no es nuestro es de otro (el barajado): sigue con lo suyo.
      const busy = animationsOf(card).some((running) => running.playState === 'running' && !ours.includes(running))

      return busy ? [] : [{ card, index, to, own, start: live ? getComputedStyle(card).transform : from }]
    })

    for (const { card, index, to, own, start } of moves) {
      own?.cancel()
      sliding.current.set(
        card,
        playFrames(card, [{ transform: start }, { transform: to }], UI_ANIMATION_MS, {
          easing: EASE_IN_OUT,
          back: () => (card.isConnected ? transformAtRef.current(index) : to),
          done: () => sliding.current.delete(card),
        }),
      )
    }
    // Sólo cuando cambia el lugar de alguna; lo de antes es el dibujo anterior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posesKey])

  // El giro de lo que se revela: la capa de encima (la cara que se va) gira hasta quedar de canto y la de abajo (la que llega) se abre del otro lado, en el mismo reloj
  // (como dar vuelta una carta en la mesa: una sola curva, así no se frena de canto). Sólo `transform` y `opacity`, adentro de la carta: su lugar en el abanico no se toca.
  const turnAt = turn ? `${turn.key}:${turn.to}` : null

  useLayoutEffect(() => {
    const box = boxRef.current

    if (!turn || !box) return
    const cards = box.querySelectorAll<HTMLElement>('[data-their-card]')
    const reduced = prefersReducedMotion()

    turn.indices.forEach((index, order) => {
      const main = cards[index]?.querySelector<HTMLElement>('[data-turn-main]')
      const over = cards[index]?.querySelector<HTMLElement>('[data-turn-over]')

      if (!main || !over || typeof over.animate !== 'function') return
      if (reduced) {
        playFrames(over, [{ opacity: 1 }, { opacity: 0 }], HAND_TURN_FADE_MS, { easing: EASE_OUT })
        return
      }
      const timing = { delay: order * HAND_TURN_STAGGER_MS, easing: EASE_IN_OUT, fill: 'backwards' as const }
      const at = (angle: number) => `perspective(700px) rotateY(${angle}deg)`

      playFrames(over, [{ transform: at(0), opacity: 1 }, { transform: at(90), opacity: 1, offset: 0.5 }, { transform: at(90), opacity: 0, offset: 0.5 }, { transform: at(90), opacity: 0 }], HAND_TURN_MS, timing)
      playFrames(main, [{ transform: at(-90), opacity: 0 }, { transform: at(-90), opacity: 0, offset: 0.5 }, { transform: at(-90), opacity: 1, offset: 0.5 }, { transform: at(0), opacity: 1 }], HAND_TURN_MS, timing)
    })
    // Sólo cuando empieza un giro: si la mano cambia en el medio, no se repite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnAt])

  // Cuelga del borde de arriba del campo, que en la vista 3D se inclina: la perspectiva la aplastaba (medido: de 0,686 a 1,1 de ancho sobre alto). Se la endereza
  // (`flatTransform`): apoyada en el mismo punto, del ancho de su borde de abajo y con su proporción. Se rehace si cambia de tamaño ella, la mesa o la pantalla, o la vista.
  useLayoutEffect(() => {
    const box = boxRef.current

    if (!box) return
    const straighten = () => {
      box.style.transform = ''
      box.style.transformOrigin = ''
      const corners = ['left:0;top:0', 'right:0;top:0', 'right:0;bottom:0', 'left:0;bottom:0'].map((place): Point => {
        const mark = document.createElement('i')

        mark.setAttribute('style', `position:absolute;width:0;height:0;${place}`)
        box.appendChild(mark)
        const { x, y } = mark.getBoundingClientRect()

        mark.remove()
        return [x, y]
      }) as [Point, Point, Point, Point]
      const flat = flatTransform(box.offsetWidth, box.offsetHeight, corners)

      if (flat) {
        box.style.transformOrigin = '0 0'
        box.style.transform = flat
      }
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(straighten)

    straighten()
    for (let node: HTMLElement | null = box; node; node = node.parentElement) if (node === box || getComputedStyle(node).transform !== 'none') observer?.observe(node)
    window.addEventListener('resize', straighten)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', straighten)
    }
  }, [view])

  return (
    // Sólo el abanico recibe el toque (como cuando la caja medía eso): el resto de la caja deja pasar.
    // Repartiendo (`data-dealing`), las cartas que entran las trae ella del mazo: los vuelos de la mesa (`useCardFlights`) no mandan otra encima.
    <div ref={boxRef} {...(below ? { 'data-drop': 'hand' } : { 'data-rival-drop': 'hand' })} {...(dealFrom ? { 'data-dealing': '' } : {})} data-targeted={marked ? 'true' : 'false'} className="pointer-events-none relative isolate shrink-0" data-axis={vertical ? 'vertical' : undefined} style={{ width, height: vertical ?? room }}>
      {/* Debajo de las cartas, como la caja de antes: el aro de lo que se señala (que la sube a z 6: las cartas van en z 7). */}
      <div data-pointed={pointed ? 'true' : undefined} className="pointer-events-auto absolute inset-y-0" style={fanBox} />
      <div role={open ? 'group' : 'img'} aria-label={label ?? (cards ? (cards.includes(null) ? (cards.some(Boolean) ? t('duel.hand.theirsPublic', { count: cards.length, cards: cards.flatMap((card) => (card ? [card.name] : [])).join(', ') }) : t('duel.hand.theirs', { count })) : t('duel.hand.theirsShown', { cards: cards.map((card) => card!.name).join(', ') })) : t('duel.hand.theirs', { count }))} className="absolute inset-0 z-7">
        {Array.from({ length: shown }, (_, index) => {
          const turning = turn?.indices.includes(index) ? turn : null
          // Girando hacia el dorso, la cara que llega en `cards` es la que se va: va encima y la carta ya es de dorso.
          const leaving = turning?.to === 'down' ? (cards?.[index] ?? null) : null
          const card = leaving ? null : cards?.[index]

          return (
            <span
              key={index}
              title={card?.name}
              // La marca que busca el barajado del rival: no depende del rol del abanico (`img` o `group`, según se pueda tocar).
              data-their-card=""
              // El ancho manda y el alto sale de la proporción de la carta (nunca los dos fijos).
              // Con la mano tocable para marcarla, lo que está de dorso deja pasar el toque al botón de marcar, que queda debajo mientras haya cartas que se abren.
              // La que gira queda encima de sus vecinas mientras se muestra: encimadas en el abanico, de ella se veía una franja.
              className={cx('absolute left-0 block aspect-[421/614] overflow-hidden', open && onMark && !card ? 'pointer-events-none' : 'pointer-events-auto', turning && 'z-1', below || vertical ? 'top-0' : 'bottom-0', CARD_SHADOW)}
              style={{ width: layout.cardWidth, transform: transformAt(index) }}
            >
              {/* La cara (o el dorso) con su aro: giran juntos. */}
              <span data-turn-main="" className="relative block h-full w-full">
                {card ? <CardArt remoteUrl={card.art} name={card.name} className="block h-full w-full object-cover" /> : <CardBack className="h-full" />}
                {card?.public ? <i aria-hidden="true" data-public="" className="pointer-events-none absolute inset-0 border-2 border-warning motion-safe:anim-pulse-twice" /> : null}
              </span>
              {turning ? (
                <span key={turnAt} aria-hidden="true" data-turn-over="" data-turn={turning.to} className="pointer-events-none absolute inset-0 opacity-0">
                  {leaving ? <CardArt remoteUrl={leaving.art} name={leaving.name} className="block h-full w-full object-cover" /> : <CardBack className="h-full" />}
                </span>
              ) : null}
              {card && dealFrom ? (
                <span aria-hidden="true" data-deal-back="" className="pointer-events-none absolute inset-0 opacity-0">
                  <CardBack className="h-full" />
                </span>
              ) : null}
              {card && open ? (
                <HitArea
                  aria-label={card.name}
                  onClick={(event) => open(index, event.currentTarget.getBoundingClientRect())}
                  onPointerEnter={(event) => (event.pointerType === 'touch' ? undefined : onCardHover?.(index))}
                />
              ) : null}
            </span>
          )
        })}
      </div>
      <Presence>
        {medals?.length ? (
          <div data-hand-links="" className="pointer-events-none absolute inset-y-0 z-8" style={fanBox}>
            <ChainBadge medals={medals} />
          </div>
        ) : null}
      </Presence>
      {marked || onMark ? (
        <div className={cx('absolute inset-y-0', open ? 'z-6' : 'z-8')} style={fanBox}>
          {marked ? <TargetMark /> : null}
          {onMark ? <MarkButton label={t('duel.mark.label', { place: PILE_TITLES.hand })} onMark={onMark} className="pointer-events-auto" /> : null}
        </div>
      ) : null}
    </div>
  )
}

function PhaseTag({ short, name, active }: { short: string; name: string; active: boolean }) {
  return (
    <span
      title={name}
      aria-label={active ? t('duel.phase.current', { phase: name }) : name}
      className={cx(
        'grid aspect-square w-full min-w-0 place-items-center rounded-full border text-[0.55rem] font-extrabold leading-none min-[1101px]:text-micro',
        // La de ahora, en lima como la caja de la fase en la mesa que se juega: el violeta lleno queda para la acción con texto.
        active ? 'border-info text-info' : 'border-tint/25 text-soft',
      )}
    >
      {short}
    </span>
  )
}

/** Las dos Zonas Extra son de los dos jugadores: la de la izquierda de uno es la de la derecha del otro. Si las ocupan los dos, se ve la propia y un aviso. */
function SharedZone({ area, index, mine, theirs }: { area: string; index: number; mine: DuelSideView; theirs: DuelSideView }) {
  const own = mine.state.emz[index] ?? null
  const other = theirs.state.emz[1 - index] ?? null
  const conflict = own !== null && other !== null
  const label = conflict ? t('duel.zone.conflict', { zone: zoneLabel('mine', 'emz', index) }) : zoneLabel('mine', 'emz', index)

  return (
    <div role="group" aria-label={label} className={cx(CELL_MONSTER, conflict && 'border-solid border-danger')} style={{ gridArea: area }}>
      <ZoneLines kind="monster" />
      {own ? <CardOnZone placed={own} spot="emz" side={mine} owner="mine" label={label} /> : other ? <CardOnZone placed={other} spot="emz" side={theirs} owner="theirs" label={label} /> : null}
      <Presence>{mine.medals?.get(`emz:${index}`) ? <ChainBadge medals={mine.medals.get(`emz:${index}`)!} /> : theirs.medals?.get(`emz:${1 - index}`) ? <ChainBadge medals={theirs.medals.get(`emz:${1 - index}`)!} /> : null}</Presence>
      {conflict ? <span aria-hidden="true" className="absolute right-0.5 top-0.5 z-2 grid size-4 place-items-center rounded-full bg-danger text-[0.6rem] font-extrabold leading-none text-white">!</span> : null}
    </div>
  )
}

/** La carta del rival que ocupa, vista desde acá, la Zona Extra `index` (0 = izquierda), para dibujarla dentro de la casilla propia; null si no hay. */
export function sharedZoneCard(theirs: DuelSideView, index: number) {
  const placed = theirs.state.emz[1 - index] ?? null
  const medals = theirs.medals?.get(`emz:${1 - index}`)
  return placed || medals ? (
    <>
      {placed ? <CardOnZone placed={placed} spot="emz" side={theirs} owner="theirs" label={zoneLabel('mine', 'emz', index)} /> : null}
      <Presence>{medals ? <ChainBadge medals={medals} /> : null}</Presence>
    </>
  ) : null
}

/** Las zonas y pilas de un lado, y el arte de su magia de campo boca arriba de fondo de su mitad. Las áreas del rival llevan una `t` delante (`tm1`, `tgy`…). */
export function SideCells({ side, owner }: { side: DuelSideView; owner: Owner }) {
  const prefix = owner === 'theirs' ? 't' : ''
  const { state } = side

  return (
    <>
      <FieldArt side={owner} src={fieldArtSrc(state.field, side.artOf)} />
      <Zone area={`${prefix}fld`} spot="field" index={0} placed={state.field} side={side} owner={owner} />
      {state.mz.map((placed, index) => (
        <Zone key={`m${index}`} area={`${prefix}m${index + 1}`} spot="mz" index={index} placed={placed} side={side} owner={owner} />
      ))}
      {state.st.map((placed, index) => (
        <Zone key={`s${index}`} area={`${prefix}s${index + 1}`} spot="st" index={index} placed={placed} side={side} owner={owner} />
      ))}
      <Pile area={`${prefix}deck`} pile="deck" side={side} owner={owner} />
      <Pile area={`${prefix}extra`} pile="extra" side={side} owner={owner} />
      <Pile area={`${prefix}gy`} pile="gy" side={side} owner={owner} />
      <Pile area={`${prefix}ban`} pile="banished" side={side} owner={owner} />
    </>
  )
}

function Zone({ area, spot, index, placed, side, owner }: { area: string; spot: MatSpot; index: number; placed: Placed | null; side: DuelSideView; owner: Owner }) {
  const label = zoneLabel(owner, spot, index)
  // Las puntas de la fila de Mágicas y Trampas son zonas de péndulo. Espejado, el índice 0 del rival queda del lado derecho, como en la mesa real.
  const gem = spot === 'st' ? PENDULUM_GEM[index] : undefined
  const zones = side.zones?.targets.some((target) => target.zone === spot && target.index === index) ? side.zones : null
  const pick = zones ? () => zones.onPick(spot, index) : undefined

  return (
    <div
      role={pick ? 'button' : 'group'}
      tabIndex={pick ? 0 : undefined}
      aria-label={pick ? t('practice.zone.pick', { zone: label }) : label}
      data-pick={pick ? 'true' : undefined}
      data-pointed={placed !== null && side.point?.card === placed.id ? 'true' : undefined}
      className={spot === 'field' ? CELL : spot === 'st' ? CELL_SPELL : CELL_MONSTER}
      style={{ gridArea: area }}
      onClick={pick}
      onKeyDown={
        pick
          ? (event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              pick()
            }
          : undefined
      }
    >
      {spot === 'field' ? null : <ZoneLines kind={spot === 'st' ? 'spell' : 'monster'} />}
      {pick ? <PickMarks diamond={!placed} /> : null}
      {gem && !placed ? <span aria-hidden="true" className={cx('absolute left-1/2 top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px]', gem)} /> : null}
      {spot === 'field' && !placed ? <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-[0.5rem] font-semibold uppercase tracking-[0.04em] text-soft min-[1101px]:text-[0.6rem]">{t('practice.zone.fieldLabel')}</span> : null}
      {placed ? <CardOnZone placed={placed} spot={spot} side={side} owner={owner} label={label} /> : null}
      <Presence>{side.medals?.get(spot === 'field' ? 'field' : `${spot}:${index}`) ? <ChainBadge medals={side.medals.get(spot === 'field' ? 'field' : `${spot}:${index}`)!} /> : null}</Presence>
    </div>
  )
}

/**
 * Una carta en una zona, de sólo lectura. Parada ocupa el alto de la casilla; en defensa o boca abajo en una zona de monstruo se
 * acuesta a su tamaño dentro de su casilla cuadrada. Boca abajo, la propia se ve atenuada (sabés cuál es) y la del rival de dorso.
 */
function CardOnZone({ placed, spot, side, owner, label }: { placed: Placed; spot: MatSpot; side: DuelSideView; owner: Owner; label: string }) {
  const art = side.artOf(placed.id)
  const flash = side.flash?.id === placed.id ? side.flash : null
  const targeted = side.state.targeted.includes(placed.id) || (side.marks?.cards.includes(placed.id) ?? false)
  const faceDown = placed.pos === 'set'
  const sideways = spot !== 'st' && spot !== 'field' && placed.pos !== 'atk'
  const back = (owner === 'theirs' && faceDown) || art === null
  // De una carta de esta mesa se sabe su arte, no si es un Xyz; los materiales sólo se ponen debajo de uno (Invocación Xyz o «Adjuntar» a un Xyz), así que se muestran los que tenga. Boca abajo también: siguen debajo, a la vista.
  const materials = placed.materials.length
  const acting = side.act?.has(placed.id) ?? false
  // La cadena resolviéndose (#70): la de este eslabón crece; las otras de la cadena esperan quietas.
  const solve = side.solving ? (side.solving.has(placed.id) ? 'now' : acting ? 'wait' : null) : null
  const place = spot === 'field' ? 'absolute inset-x-0 top-0 mx-auto aspect-[421/614] w-full' : ZONE_CARD
  const link = side.links?.get(placed.id)
  const picked = side.pickStats?.get(placed.id)
  const stat = picked ?? side.stats?.get(placed.id) ?? null
  const tally = side.tallies?.get(placed.id) ?? null
  const named = tallyLabel(picked ? pickStatLabel(label, picked) : stat ? statLabel(label, stat) : label, tally)
  // Se acuesta (o se para) y se eleva con el mouse encima, con `motion`.
  const cardRef = useRef<HTMLDivElement | null>(null)
  const { lift, hover } = useTableCard(cardRef, { sideways })

  return (
    <>
      {/* Antes de la carta, así queda detrás. La del rival, de media vuelta como su carta. */}
      <MaterialStack count={materials} sideways={sideways} rival={owner === 'theirs'} />
      {solve === 'now' ? <SolveGlow className={cx(place, sideways && '[transform:rotate(90deg)]')} /> : null}
      <div
        ref={cardRef}
        {...hover}
        data-lift={lift ? 'true' : 'false'}
        data-card-id={owner === 'mine' ? placed.id : undefined}
        // La carta del rival, por el id (opaco) que él le dio: de ahí sale y a ahí llega la espada de un ataque.
        data-rival-card-id={owner === 'theirs' ? placed.id : undefined}
        // El aro de lo que acaba de hacer (activar, mostrar, declarar, marcar como objetivo) y la mira de lo que está marcado: igual que en las cartas propias.
        style={fxVars(flash ? SPOTLIGHT_TONE[flash.kind] : 'red')}
        data-flash={flash ? 'true' : 'false'}
        data-flash-kind={flash?.kind}
        data-targeted={targeted ? 'true' : 'false'}
        data-attack-target={side.pickable?.has(placed.id) ? 'true' : undefined}
        data-glow={acting ? 'true' : 'false'}
        data-glow-kind={acting ? 'act' : undefined}
        data-solve={solve ?? undefined}
        className={cx(place, 'overflow-hidden bg-input [--card-shadow:0_6px_14px_rgba(0,0,0,0.45),0_0_0_1px_rgb(var(--foreground-rgb)/0.1)] [box-shadow:var(--card-shadow)]', CARD_HOVER, FX_CARD, sideways && '[transform:rotate(90deg)]')}
      >
        <span className={cx('block h-full w-full', owner === 'mine' && faceDown && 'brightness-[0.4] saturate-[0.55]', owner === 'theirs' && 'rotate-180', link?.voided && VOIDED_ART)}>
          {back ? <CardBack className="h-full" /> : <CardArt remoteUrl={art} name={link ? chainLinkLabel(named, link) : named} className="block h-full w-full object-cover" />}
        </span>
        {/* La cantidad queda derecha, como los contadores: es para leerla desde acá. */}
        <MaterialCount count={materials} sideways={sideways} />
        {acting ? <FxFrame tone="gold" fine orbit={solve !== 'wait'} /> : null}
        {flash && flash.kind !== 'target' ? <FxFrame key={flash.key} tone={SPOTLIGHT_TONE[flash.kind]} shine /> : null}
        {targeted ? <TargetMark /> : null}
        {side.onMark && owner === 'theirs' ? <MarkButton label={t('duel.mark.label', { place: named })} onMark={(rect) => side.onMark!({ card: placed.id }, rect, label)} /> : null}
        {placed.counters > 0 ? <span className="absolute left-0.5 top-0.5 z-2 rounded-full bg-primary px-1.5 py-px text-[0.6rem] font-extrabold leading-tight text-white">{placed.counters}</span> : null}
        {tally ? <TallyChip tally={tally} /> : null}
      </div>
      {spot === 'mz' || spot === 'emz' ? <StatTag stat={stat} /> : null}
    </>
  )
}

/** Una pila: Main y Extra de dorso; GY y Banish con su carta de arriba (de dorso si está boca abajo); siempre la cantidad. Lleva la marca de su lado (`data-drop` o `data-rival-drop`): de ahí salen y ahí llegan las cartas que vuelan (también para quien mira). */
function Pile({ area, pile, side, owner }: { area: string; pile: Exclude<MatPile, 'hand'>; side: DuelSideView; owner: Owner }) {
  const cards = side.state[pile]
  // El Extra se ve de dorso, salvo que tenga cartas boca arriba (Monstruos de Péndulo): ahí se ve la última que llegó.
  const up = pile === 'extra' ? side.state.extraUp : []
  const top = pile === 'gy' || pile === 'banished' ? (cards[cards.length - 1] ?? null) : (up[up.length - 1] ?? null)
  // La casilla muestra la última carta marcada como objetivo que se ve adentro (en el Extra, las boca arriba); si no hay ninguna, la de arriba.
  const seen = pile === 'extra' ? up : cards
  const shown = [...side.state.targeted, ...(side.marks?.cards ?? [])].filter((id) => seen.includes(id)).at(-1) ?? top
  const swapped = shown !== top
  const back = pile === 'deck' ? cards.length > 0 : pile === 'extra' ? cards.length > 0 && up.length === 0 : shown !== null && side.state.facedown.includes(shown)
  const art = shown !== null && !back ? side.artOf(shown) : null
  // La pila entera marcada, o una carta de adentro marcada como objetivo (se vea o no): la mira queda sobre la pila. Y lo que destella (activar, marcar) adentro, también.
  const marked = (side.marks?.piles.includes(pile) ?? false) || cards.some((id) => side.state.targeted.includes(id) || (side.marks?.cards.includes(id) ?? false))
  const flash = side.flash && cards.includes(side.flash.id) ? side.flash : null
  const acting = cards.some((id) => side.act?.has(id))
  const link = pileLinksOf(cards, side.links)
  const rivalDeck = pile === 'deck' && owner === 'theirs' && cards.length > 0
  const label = `${PILE_TITLES[pile]}: ${cards.length}${up.length > 0 ? `, ${t('practice.pile.faceUpCount', { count: up.length })}` : ''}`

  return (
    <div role="group" aria-label={link ? chainLinkLabel(label, link) : label} title={PILE_TITLES[pile]} data-drop={owner === 'mine' ? pile : undefined} data-rival-drop={owner === 'theirs' ? pile : undefined} data-pointed={side.point?.pile === pile ? 'true' : undefined} data-targeted={marked ? 'true' : 'false'} data-flash={flash ? 'true' : 'false'} data-flash-kind={flash?.kind} data-glow={acting ? 'true' : 'false'} data-glow-kind={acting ? 'act' : undefined} className={cx(CELL, FX_CARD, '[--card-shadow:0_0_0_0_transparent] data-[glow=true]:z-6')} style={{ gridArea: area, ...fxVars(flash ? SPOTLIGHT_TONE[flash.kind] : 'red') }}>
      {/* El grosor del deck y del Extra, en perspectiva con el campo: el canto que se ve es el de abajo (el que mira a quien juega), también en las pilas del rival. */}
      {pile === 'deck' || pile === 'extra' ? <PileStack count={cards.length} /> : null}
      {/* El deck del rival, de capas como el propio y fuera del recorte: así se baraja a la vista cuando lo toca (`shuffleDeck`). */}
      {rivalDeck
        ? [...DECK_LAYERS, ''].map((layer, index) => (
            <span key={index} data-layer className={cx('absolute inset-0', layer)}>
              <CardBack className="h-full" />
            </span>
          ))
        : null}
      {/* El recorte va en un contenedor aparte: la casilla no recorta, así el área que se toca (`before` de `CELL` y del botón de marcar) puede salirse 4 px de ella. */}
      <span className={PILE_TOP}>
      {/* La carta de arriba del rival, como las de su campo, mira hacia él. */}
      {!rivalDeck && cards.length > 0 ? (art ? <CardArt key={shown} remoteUrl={art} name={PILE_TITLES[pile]} className={cx('block h-full w-full object-cover', owner === 'theirs' && 'rotate-180', swapped && 'anim-pop motion-reduce:anim-none', link?.voided && VOIDED_ART)} /> : <CardBack key={shown} className={cx('h-full', owner === 'theirs' && 'rotate-180', swapped && 'anim-pop motion-reduce:anim-none', link?.voided && VOIDED_ART)} />) : null}
      {/* El chip de las boca arriba va fuera del arte: no gira con la carta del rival. */}
      <PileBadge count={cards.length} up={up.length} />
      {flash && flash.kind !== 'target' ? <FxFrame key={flash.key} tone={SPOTLIGHT_TONE[flash.kind]} shine /> : null}
      {marked ? <TargetMark key={`mira:${shown}`} /> : null}
      </span>
      {side.onMark && owner === 'theirs' ? <MarkButton label={t('duel.mark.label', { place: PILE_TITLES[pile] })} onMark={(rect) => side.onMark!({ pile }, rect, PILE_TITLES[pile])} /> : null}
      <Presence>{side.medals?.get(pile) ? <ChainBadge medals={side.medals.get(pile)!} /> : null}</Presence>
    </div>
  )
}
