import {
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { flushSync } from 'react-dom'

import {
  computeHandLayout,
  computeVerticalHandLayout,
  fanAngle,
  moveItem,
  slotIndexAtCenter,
  slotLeft,
  type HandLayout,
} from '../../app/practice-hand-layout'
import type { SpotlightKind } from '../../app/mat-effects'
import { LIFT_SCALE, pushWeight, settled, stepWeight, tiltOf, weightAt, type Weight } from '../../app/card-weight'
import { DEAL_EDGE_AT, DEAL_LAND_AT, DEAL_MS, dealFrames } from '../../app/deal-flight'
import { EASE_IN_OUT, EASE_OUT, UI_ANIMATION_MS, animationsOf } from '../../app/motion'
import { nativeOf, playFrames, type Playing } from '../../app/play-frames'
import { useTween } from '../../app/use-tween'
import { useElementWidth } from '../../app/use-element-width'
import { Presence } from '../../app/use-presence'
import { t } from '../../i18n'
import type { ApiCardReference, GlowKind } from '../../types'
import { CardArt } from '../CardArt'
import { cx } from '../ui/cx'
import type { ChainBadgeData, ChainMedal } from '../../app/card-glow'
import type { TallyView } from '../../app/auto/tally'
import { ChainBadge, FX_CARD, FxFrame, HAND_CARD_HOVER, SPOTLIGHT_TONE, TallyChip, TargetMark, VOIDED_ART, chainLinkLabel, fxVars, tallyLabel } from './MatFx'
import { CARD_BACK, glowFrame } from './practice-styles'
import { HAND_TOP_ROOM } from './compact-field'
import { HAND_FAN_RISE } from '../duel/their-hand'

/** Espacio sobre las cartas: el abanico sube un poco en el centro (el replay de un duelo pone su mano de abajo en el mismo lugar). */
const TOP_ROOM = HAND_TOP_ROOM
/** Espacio bajo las cartas: el abanico baja en los extremos y las cartas inclinadas sobresalen. */
const FAN_ROOM = 22
const DRAG_THRESHOLD = 6
/**
 * Las capas de la sombra del reparto y cuándo se ve cada una (`opacity`): la de la carta en el aire, que crece al salir y se apaga al aterrizar, y la suya (`own`), que vuelve al
 * apoyarse. Fundirlas una en otra se ve como una sombra que se anima entera.
 */
const dealShadows = (own: string) => [
  { shadow: '0 18px 26px rgb(0 0 0 / 0.5)', frames: [{ opacity: 0, easing: EASE_OUT }, { opacity: 1, offset: 0.3, easing: EASE_IN_OUT }, { opacity: 0, offset: DEAL_LAND_AT }, { opacity: 0 }] },
  { shadow: own, frames: [{ opacity: 0 }, { opacity: 0, offset: DEAL_LAND_AT - 0.2, easing: EASE_OUT }, { opacity: 1 }] },
]
/** Ancho por defecto mientras el contenedor no se midió (p. ej. en tests). */
const FALLBACK_WIDTH = 340

/** Carta de la mano: el estado (arrastre, brillo, atenuada, destello, objetivo) llega por data-attributes. */
const HAND_CARD = [
  // El ancho manda (`style`) y el alto sale de la proporción de la carta: nunca los dos fijos.
  'pointer-events-auto absolute left-0 top-0 aspect-[421/614] cursor-grab touch-none select-none overflow-hidden outline-none',
  '[-webkit-touch-callout:none] [-webkit-user-select:none]',
  '[--card-shadow:0_8px_18px_rgba(0,0,0,0.45),0_0_0_1px_rgb(var(--foreground-rgb)/0.1)]',
  // La sombra sale de `--card-shadow`: así el borde blanco de pasar el mouse y los aros de color se suman sin pisarse.
  '[box-shadow:var(--card-shadow)]',
  // Lo que se mueve va con `motion` (2026-12-16: nada de CSS pelado; ver `HandCard`): el abanico que se reacomoda (`transform`) y la carta que se eleva (`translate`), con una sola curva.
  // El aro de un brillo, el del menú, la sombra al levantarla y lo gris o atenuado cambian de una (una sombra animada corre en el hilo principal, y la carta que se enciende
  // destella con su propio `filter`, `anim-card-glow`: dos animaciones de la misma propiedad en un elemento sacan a la de la GPU).
  // Pasar el mouse: su borde se enciende en blanco, tenue, y se eleva (`data-lift`, que pone `HandCard`). La del menú, tocada o con el teclado, sube lo mismo (y crece: ver `restTransform`).
  HAND_CARD_HOVER,
  'data-[lift=true]:-translate-y-3.5',
  // El arte no debe capturar el toque ni arrancar el arrastre nativo de imágenes.
  '[&>:not([data-back])]:pointer-events-none [&>:not([data-back])]:[-webkit-user-drag:none]',
  'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info',
  'data-[state=dragging]:cursor-grabbing data-[state=dragging]:shadow-[0_24px_38px_rgba(0,0,0,0.55),0_0_0_2px_rgb(var(--primary-hover-rgb))]',
  'data-[muted=true]:grayscale data-[muted=true]:brightness-70',
  'data-[dim=true]:brightness-[0.42] data-[dim=true]:saturate-[0.6]',
  // Salidas en verde y problemas en rojo; en un duelo, lo que podés hacer y lo que se activa (`DUEL_GLOW`, en `FX_CARD`).
  'motion-safe:data-[glow=true]:anim-card-glow data-[glow=true]:[--glow-rgb:var(--accent-rgb)] data-[glow-kind=problem]:[--glow-rgb:var(--danger-rgb)]',
  'data-[glow=true]:shadow-[0_8px_18px_rgba(0,0,0,0.45),0_0_0_3px_rgb(var(--glow-rgb)),0_0_30px_5px_rgb(var(--glow-rgb)/0.7)]',
  // Activar, mostrar, declarar y marcar como objetivo: el aro de afuera (el marco de adentro y la mira son hijos de la carta).
  FX_CARD,
  'motion-reduce:anim-none',
].join(' ')

/** Dónde estaba la carta que se soltó (la `transform` que le escribía el arrastre): de ahí vuelve a su lugar en el abanico (`HandCard`). */
const releasedFrom = new WeakMap<Element, string>()
const isRunning = (animation: Animation) => animation.playState === 'running'
/** Si la animación mueve la `transform` (elevarla, con `translate`, no le pisa el lugar en el abanico). */
const movesTransform = (animation: Animation) => (animation.effect as KeyframeEffect | null)?.getKeyframes?.().some((frame) => 'transform' in frame) ?? true

export interface HandCardData {
  id: string
  name: string
  apiCard: ApiCardReference | null
  /** Imagen propia, para una carta que no es del deck y todavía no llegó entera (la que el rival te dio): sale del número que lleva su id. */
  art?: string
}

interface PracticeHandProps {
  cards: HandCardData[]
  /** Lugares de la mano inicial: fija el tamaño de las cartas, que no cambia al robar. */
  sizeSlots: number
  maxCardWidth: number
  fanDegrees: number
  /** Por qué brilla cada carta: una salida (verde) o un problema (rojo) del Lab o, en un duelo, lo que podés hacer (celeste), el efecto que podés activar desde la mano (borde amarillo) y lo que se activa (ámbar): `app/card-glow.ts`. */
  glowOf: (id: string) => GlowKind | null
  /** En un duelo, las cartas que están en la cadena a la vista: su nombre lo dice. */
  links?: ReadonlyMap<string, ChainBadgeData>
  /** Los medallones de la cadena de lo activado desde la mano, al resolver (`medalsOf`): van sobre la mano. */
  medals?: readonly ChainMedal[]
  /** En el duelo automático, lo que cuenta una carta de tu mano (Nibiru: `tally.ts`), por id: su número arriba a la derecha (`TallyChip`). */
  tallies?: ReadonlyMap<string, TallyView>
  /** Las que no brillan se oscurecen (una salida o un problema del Lab; en un duelo, no: la mano sigue a la vista). */
  dimUnlit: boolean
  /** Mano no jugable: las cartas se ven grises. */
  muted: boolean
  /** Carta que acaba de destacarse (destella), una clave que cambia en cada destaque y para qué fue; con `ids`, varias a la vez (revelar varias de la mano). */
  flash: { id: string; ids?: readonly string[]; key: number; kind: SpotlightKind } | null
  /** Cartas marcadas como objetivo: llevan una mira. */
  targeted: ReadonlySet<string>
  /** La carta de la que se está viendo el menú: lleva un marco celeste y sube sobre las vecinas. */
  selectedId: string | null
  /** Rect del mazo: de ahí salen las cartas al repartirse. */
  getDeckRect: () => DOMRect | null
  /** Si una carta que aparece en la mano se reparte desde el mazo o ya la trae otra animación (vuelve de una zona). */
  dealsFromDeck?: (id: string) => boolean
  /**
   * El campo (su rect y el ancho de una zona): al arrastrar una carta hacia él se va achicando hasta el
   * tamaño de la zona, con un poco de perspectiva, como si se hundiera en la mesa.
   */
  getField: () => { rect: DOMRect; zoneWidth: number } | null
  onReorder: (ids: string[]) => void
  /** Toque sin arrastre: abre el menú de la carta. */
  onTap: (card: HandCardData, rect: DOMRect) => void
  /** Mientras se arrastra fuera de la mano: la zona (`data-drop`) bajo el puntero, o null, y la carta que se arrastra. */
  onDragOver: (target: string | null, id: string) => void
  /** Se soltó sobre una zona de la mesa. */
  onDrop: (card: HandCardData, target: string) => void
  /**
   * Con el celular acostado (`landscapeDuelLayout`): la mano va en abanico vertical, de arriba abajo en su columna, en este alto (px), y sus cartas miden `maxCardWidth`. Sin abanico inclinado: las
   * cartas quedan derechas y se reordenan arrastrando a lo alto; el campo queda a la izquierda.
   */
  vertical?: number
  className?: string
}

/** Inclinación máxima (perspectiva) al llegar al campo; la de la velocidad del dedo se suma (`card-weight.ts`, con su crecer un 15 %). */
const MAX_TILT = 16

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** La zona (`data-drop`) bajo el puntero, sin contar la carta que se está arrastrando. */
function dropTargetAt(x: number, y: number, dragged: HTMLElement): { element: HTMLElement; drop: string } | null {
  const under = document.elementsFromPoint(x, y).find((element) => element !== dragged && !dragged.contains(element))
  const element = under?.closest<HTMLElement>('[data-drop]') ?? null
  const drop = element?.dataset.drop

  return element && drop ? { element, drop } : null
}

/** El lugar de una carta entre sus hermanas del DOM: cambia cuando React la mueve (la mano se reordenó). */
const siblingIndex = (element: HTMLElement) => (element.parentElement ? Array.prototype.indexOf.call(element.parentElement.children, element) : -1)

/**
 * Mano en abanico: un toque abre el menú de la carta, se reordena arrastrando dentro de la mano, se
 * arrastra fuera de la mano hasta una zona de la mesa, y se reparte desde el mazo.
 */
export function PracticeHand({ cards, sizeSlots, maxCardWidth, fanDegrees, glowOf, links, medals, tallies, dimUnlit, muted, flash, targeted, selectedId, getDeckRect, dealsFromDeck, getField, onReorder, onTap, onDragOver, onDrop, vertical, className }: PracticeHandProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const width = useElementWidth(containerRef) || FALLBACK_WIDTH
  // El tamaño de la carta sale de la mano inicial (no cambia al jugar o robar), pero la separación, el abanico y el centrado salen de las cartas que hay: al salir una, las que quedan se vuelven a centrar.
  const count = Math.max(1, cards.length)
  // Memorizado: es una prop de cada carta (`HandCard` va con `memo`), así que un objeto nuevo en cada render las redibujaría a todas.
  const layout = useMemo(() => (vertical ? computeVerticalHandLayout(vertical, count, maxCardWidth) : computeHandLayout(width, count, maxCardWidth, sizeSlots)), [vertical, width, count, maxCardWidth, sizeSlots])
  // En vertical la carta va centrada a lo ancho de la columna.
  const crossX = vertical ? Math.max(0, (width - layout.cardWidth) / 2) : 0
  const verticalRef = useRef(vertical)
  verticalRef.current = vertical
  // La carta arrastrada: sólo cuál es. Dónde está se escribe en su `transform` por el ref, un cuadro por vez, sin pasar por React.
  const [draggedId, setDraggedId] = useState<string | null>(null)
  // `at`: su lugar en el DOM cuando tomó el puntero (ver `handlePointerEnd`). `weight`: su peso (`card-weight.ts`); `x`, `y`, `scale` y `tilt`, lo último que pidió el dedo.
  const dragRef = useRef<{ id: string; pointerId: number; startX: number; startY: number; grabDx: number; moved: boolean; outside: string | null; element: HTMLElement; at: number; weight: Weight; x: number; y: number; scale: number; tilt: number } | null>(null)
  const cardsRef = useRef(cards)
  cardsRef.current = cards
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  const ids = cards.map((card) => card.id)

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>, id: string) => {
    if (event.button !== 0 || !containerRef.current) {
      return
    }

    const index = ids.indexOf(id)
    const rect = containerRef.current.getBoundingClientRect()
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      // En vertical, `grabDx` es a lo alto (la `y` de la carta en su columna).
      grabDx: vertical ? event.clientY - rect.top - slotLeft(layout, index) : event.clientX - rect.left - slotLeft(layout, index),
      moved: false,
      outside: null,
      element: event.currentTarget,
      at: siblingIndex(event.currentTarget),
      weight: weightAt(event.clientX, event.clientY, event.timeStamp),
      x: 0,
      y: 0,
      scale: LIFT_SCALE,
      tilt: 0,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  // Mientras se arrastra corre un cuadro por vez (`tick`): el movimiento nuevo (pointermove puede dispararse mucho más seguido que la pantalla) se aplica ahí, leyendo el rect del
  // contenedor sólo entonces, y el peso de la carta (`card-weight.ts`: crece, se inclina con la velocidad y se endereza cuando el dedo se frena) se escribe en su `transform`.
  const pendingMoveRef = useRef<{ clientX: number; clientY: number } | null>(null)
  const moveFrameRef = useRef(0)

  const tick = () => {
    moveFrameRef.current = 0
    const state = dragRef.current

    if (!state) return
    applyPendingMove(state)
    stepWeight(state.weight, state.scale, prefersReducedMotion())
    state.element.style.transform = `translate3d(${state.x}px, ${TOP_ROOM + state.y - 16}px, 0) ${tiltOf(state.weight, state.tilt, 900)}`
    // El cuadro siguiente, con los manejadores de ese momento (la mesa se redibuja mientras tanto: al reordenar, al encender una zona); quieta, hasta que el dedo se mueva.
    if (!settled(state.weight, state.scale)) moveFrameRef.current = window.requestAnimationFrame(nextTick)
  }

  const applyPendingMove = (state: NonNullable<typeof dragRef.current>) => {
    const move = pendingMoveRef.current
    pendingMoveRef.current = null

    if (!move || !containerRef.current) {
      return
    }

    const container = containerRef.current
    const rect = container.getBoundingClientRect()
    const current = layoutRef.current
    const isVertical = Boolean(verticalRef.current)
    // En vertical, `along` es la `y` que pide el dedo dentro de la columna; la carta se mueve libre en las dos direcciones desde su lugar.
    const along = isVertical ? move.clientY - rect.top - state.grabDx : move.clientX - rect.left - state.grabDx
    const x = isVertical ? (rect.width - current.cardWidth) / 2 + move.clientX - state.startX : along
    const y = isVertical ? along - TOP_ROOM + 16 : move.clientY - state.startY

    // Fuera de la mano la carta busca una zona de la mesa; adentro (o a los costados, a su altura), se reordena.
    const target = dropTargetAt(move.clientX, move.clientY, state.element)
    const overHand = target !== null && (target.drop === 'hand' || container.contains(target.element))
    const besideHand = target === null && (isVertical ? move.clientX >= rect.left && move.clientX <= rect.right : move.clientY >= rect.top && move.clientY <= rect.bottom)
    const insideHand = overHand || besideHand
    const outside = target && !insideHand ? target.drop : null

    // Camino hacia el campo: de la mano (levantada) al borde de abajo del campo la carta se achica hasta el
    // tamaño de la zona y se inclina, como si se hundiera en la mesa.
    const field = getField()
    let scale = LIFT_SCALE
    let tilt = 0

    if (field && !insideHand) {
      // En vertical el campo está a la izquierda de tu columna.
      const progress = isVertical ? clamp01((rect.left - move.clientX) / Math.max(1, rect.left - field.rect.right)) : clamp01((rect.top - move.clientY) / Math.max(1, rect.top - field.rect.bottom))
      const zoneScale = Math.min(LIFT_SCALE, field.zoneWidth / Math.max(1, current.cardWidth))
      scale = LIFT_SCALE + (zoneScale - LIFT_SCALE) * progress
      tilt = MAX_TILT * progress
    }

    state.x = x
    state.y = y
    state.scale = scale
    state.tilt = tilt

    if (outside !== state.outside) {
      state.outside = outside
      onDragOver(outside, state.id)
    }

    if (insideHand) {
      const currentIds = cardsRef.current.map((card) => card.id)
      const from = currentIds.indexOf(state.id)
      const to = isVertical ? slotIndexAtCenter(current, along + current.cardHeight / 2, currentIds.length, true) : slotIndexAtCenter(current, x + current.cardWidth / 2, currentIds.length)

      if (from !== -1 && to !== from) {
        onReorder(moveItem(currentIds, from, to))
      }
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const state = dragRef.current

    if (!state || state.pointerId !== event.pointerId || !containerRef.current) {
      return
    }

    if (!state.moved && Math.hypot(event.clientX - state.startX, event.clientY - state.startY) < DRAG_THRESHOLD) {
      return
    }

    // La carta pasa a "dragging" (corta su reacomodo) ya, no después del primer cuadro: si no, el primer movimiento se vería con el reacomodo encima.
    if (!state.moved) {
      flushSync(() => setDraggedId(state.id))
    }

    state.moved = true
    pendingMoveRef.current = { clientX: event.clientX, clientY: event.clientY }
    pushWeight(state.weight, event.clientX, event.clientY, event.timeStamp)

    if (!moveFrameRef.current) {
      moveFrameRef.current = window.requestAnimationFrame(nextTick)
    }
  }

  const handlePointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const state = dragRef.current

    if (!state || state.pointerId !== event.pointerId) {
      return
    }

    // Arrastrada por encima de otra, la mano se reordena y React mueve esta carta en el DOM (cambia de lugar entre sus hermanas): el navegador le saca el puntero,
    // pero el arrastre sigue (si no, en diagonal hacia el campo la carta volvía a la mano a mitad de camino). Si se lo saca otra cosa (el celular, sin avisar), termina.
    // El puntero se le vuelve a pedir un instante después, no adentro de este aviso: ahí WebKit (Safari en el iPhone) se cuelga y la página entera deja de responder (#34).
    // Mientras tanto los movimientos y el soltar llegan a la carta que quede debajo, y cuentan para esta (`state`).
    if (event.type === 'lostpointercapture' && state.element.isConnected && siblingIndex(state.element) !== state.at) {
      state.at = siblingIndex(state.element)
      const { pointerId } = event
      window.setTimeout(() => {
        if (dragRef.current !== state) return

        try {
          state.element.setPointerCapture(pointerId)
        } catch {
          // Sin puntero (ya se levantó el dedo en otro lado): termina sin soltarla en ninguna parte.
          finishDrag(state)
        }
      }, 0)
      return
    }

    finishDrag(state)
    // La carta es la del arrastre: el soltar puede llegarle a otra (la de debajo, mientras se vuelve a pedir el puntero).
    const card = cardsRef.current.find((entry) => entry.id === state.id)

    if (!card) {
      return
    }

    if (state.moved) {
      // Se mira la zona bajo el puntero al soltar (puede no haber llegado el último frame).
      const target = event.type === 'pointerup' ? dropTargetAt(event.clientX, event.clientY, state.element) : null
      const container = containerRef.current

      if (target && target.drop !== 'hand' && !(container && container.contains(target.element))) {
        onDrop(card, target.drop)
      }

      return
    }

    if (event.type === 'pointerup') {
      onTap(card, state.element.getBoundingClientRect())
    }
  }

  /** Termina el arrastre (sin soltar la carta): la saca del estado, corta los cuadros y apaga la zona que haya encendido. */
  const finishDrag = (state: NonNullable<typeof dragRef.current>) => {
    dragRef.current = null
    if (state.moved) releasedFrom.set(state.element, state.element.style.transform)
    window.cancelAnimationFrame(moveFrameRef.current)
    moveFrameRef.current = 0
    pendingMoveRef.current = null
    setDraggedId(null)

    if (state.outside !== null) {
      onDragOver(null, state.id)
    }
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>, id: string) => {
    const from = ids.indexOf(id)

    const [back, forward] = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']

    if (event.key === back && from > 0) {
      event.preventDefault()
      onReorder(moveItem(ids, from, from - 1))
    } else if (event.key === forward && from < ids.length - 1) {
      event.preventDefault()
      onReorder(moveItem(ids, from, from + 1))
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const card = cardsRef.current.find((entry) => entry.id === id)

      if (card) {
        onTap(card, event.currentTarget.getBoundingClientRect())
      }
    }
  }

  // Las cartas (con `memo`) reciben funciones fijas que leen siempre los últimos manejadores: tocar una no redibuja las demás.
  const latest = useRef({ handlePointerDown, handlePointerMove, handlePointerEnd, handleKeyDown, getDeckRect, tick })
  useLayoutEffect(() => {
    latest.current = { handlePointerDown, handlePointerMove, handlePointerEnd, handleKeyDown, getDeckRect, tick }
  })
  const nextTick = useCallback(() => latest.current.tick(), [])
  const onCardPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>, id: string) => latest.current.handlePointerDown(event, id), [])
  const onCardPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => latest.current.handlePointerMove(event), [])
  const onCardPointerEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => latest.current.handlePointerEnd(event), [])
  const onCardKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>, id: string) => latest.current.handleKeyDown(event, id), [])
  const deckRect = useCallback(() => latest.current.getDeckRect(), [])
  /** El lugar de la carta `index` en el abanico, en reposo: un poco más abajo y más inclinada cuanto más lejos del centro. */
  const restTransform = (index: number) =>
    vertical
      ? `translate3d(${crossX}px, ${slotLeft(layout, index)}px, 0) rotate(0deg)`
      : `translate3d(${slotLeft(layout, index)}px, ${TOP_ROOM + Math.abs(index - (count - 1) / 2) ** 2 * HAND_FAN_RISE}px, 0) rotate(${fanAngle(index, count, fanDegrees)}deg)`

  return (
    <div
      ref={containerRef}
      className={cx('relative w-full', className)}
      role="list"
      aria-label={t('practice.hand.label')}
      data-drop="hand"
      data-axis={vertical ? 'vertical' : undefined}
      style={{ height: vertical ?? layout.cardHeight + TOP_ROOM + FAN_ROOM }}
    >
      {cards.map((card, index) => {
        const isDragged = draggedId === card.id
        const flashing = flash?.id === card.id || flash?.ids?.includes(card.id) === true
        const selected = selectedId === card.id
        // El lugar que le toca en el abanico; la carta arrastrada lo ignora (ver `HandCard`) y vuelve a él al soltarse. La del menú se levanta: sube como al pasar el mouse
        // (`data-selected`, en `HAND_CARD`) y crece un 15 % (`card-weight.ts`) dentro de su `transform`, desde su centro (la propiedad `scale` la correría hacia el costado).
        const transform = selected ? `${restTransform(index)} scale(${LIFT_SCALE})` : restTransform(index)

        return (
          <HandCard
            key={card.id}
            card={card}
            layout={layout}
            transform={transform}
            zIndex={isDragged ? 100 : flashing || selected ? 50 : index + 1}
            state={isDragged ? 'dragging' : 'rest'}
            glow={glowOf(card.id)}
            muted={muted}
            dim={dimUnlit && glowOf(card.id) === null}
            flash={flashing ? flash : null}
            targeted={targeted.has(card.id)}
            link={links?.get(card.id) ?? null}
            tally={tallies?.get(card.id) ?? null}
            selected={selected}
            getDeckRect={deckRect}
            flyIn={dealsFromDeck ? dealsFromDeck(card.id) : true}
            containerRef={containerRef}
            onPointerDown={onCardPointerDown}
            onPointerMove={onCardPointerMove}
            onPointerEnd={onCardPointerEnd}
            onKeyDown={onCardKeyDown}
          />
        )
      })}
      {/* Los medallones de lo activado desde la mano, sobre la mano (donde se activó, aunque la carta se haya ido como costo). Después de las cartas: no cambian su lugar entre hermanas. */}
      <Presence>
        {medals?.length ? (
          <span data-hand-links="" aria-hidden="true" className="pointer-events-none absolute inset-0 z-60">
            <ChainBadge medals={medals} />
          </span>
        ) : null}
      </Presence>
      {cards.length === 0 ? <span className="absolute inset-0 grid place-items-center text-micro text-soft">{t('practice.hand.empty')}</span> : null}
    </div>
  )
}

interface HandCardProps {
  card: HandCardData
  layout: HandLayout
  transform: string
  zIndex: number
  state: 'rest' | 'dragging'
  glow: GlowKind | null
  muted: boolean
  dim: boolean
  flash: { key: number; kind: SpotlightKind } | null
  targeted: boolean
  /** Sus eslabones en la cadena a la vista: van en su nombre (la insignia la dibuja la mano). */
  link: ChainBadgeData | null
  /** Lo que cuenta (Nibiru en el duelo automático), o null: el número de arriba a la derecha y en su nombre. */
  tally: TallyView | null
  selected: boolean
  getDeckRect: () => DOMRect | null
  /** false: la carta llega de otro lado de la mesa (la trae el vuelo entre zonas), sin el reparto desde el mazo. */
  flyIn: boolean
  containerRef: React.RefObject<HTMLDivElement | null>
  /** Fijas (las arma `PracticeHand` una vez): reciben el id de la carta, así el `memo` de la carta no se rompe en cada render de la mano. */
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>, id: string) => void
  onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void
  onPointerEnd: (event: ReactPointerEvent<HTMLDivElement>) => void
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>, id: string) => void
}

/** Una carta de la mano. Con `memo`: un toque (abrir su menú, el destello de otra) sólo redibuja las cartas cuyas props cambian. */
const HandCard = memo(function HandCard({
  card,
  layout,
  transform,
  zIndex,
  state,
  glow,
  muted,
  dim,
  flash,
  targeted,
  link,
  tally,
  selected,
  getDeckRect,
  flyIn,
  containerRef,
  onPointerDown,
  onPointerMove,
  onPointerEnd,
  onKeyDown,
}: HandCardProps) {
  const elementRef = useRef<HTMLDivElement | null>(null)
  const backRef = useRef<HTMLDivElement | null>(null)
  const finalTransformRef = useRef(transform)
  finalTransformRef.current = transform
  // Pasar el mouse la eleva (`translate`, por `data-lift`), con `motion`; arrastrada o sin movimiento, no. El dedo no la eleva (en el celular no queda pegada).
  const [hovered, setHovered] = useState(false)
  const lift = selected || (hovered && state !== 'dragging' && !prefersReducedMotion())
  useTween(lift, ['translate'], { ms: UI_ANIMATION_MS, ease: EASE_OUT, target: elementRef })

  // El abanico se reacomoda (entra o sale una carta, se reordena, se abre su menú) y la carta que se soltó vuelve a su lugar: con `motion`, de donde estaba al lugar de ahora.
  // Lo que ya corre en ella y no es este reacomodo (el reparto, el barajado) sigue con lo suyo: al terminar la deja donde React la puso.
  const posedRef = useRef(transform)
  const slideRef = useRef<Playing | null>(null)
  useLayoutEffect(() => {
    const element = elementRef.current
    const was = posedRef.current
    const released = element ? releasedFrom.get(element) : undefined

    posedRef.current = transform
    if (element) releasedFrom.delete(element)
    if (state === 'dragging') {
      // El arrastre escribe su `transform` cuadro por cuadro: el reacomodo no la pisa.
      slideRef.current?.cancel()
      slideRef.current = null
      return
    }
    if (!element || typeof element.animate !== 'function' || prefersReducedMotion()) return
    const ours = slideRef.current ? nativeOf(slideRef.current) : []

    if (animationsOf(element).some((running) => isRunning(running) && !ours.includes(running) && movesTransform(running))) return
    const start = released ?? (ours.some(isRunning) ? getComputedStyle(element).transform : was)

    if (!start || start === transform) return
    slideRef.current?.cancel()
    const run = playFrames(element, [{ transform: start }, { transform }], UI_ANIMATION_MS, {
      easing: EASE_OUT,
      back: () => (element.dataset.state === 'dragging' ? null : finalTransformRef.current),
      done: () => {
        if (slideRef.current === run) slideRef.current = null
      },
    })
    slideRef.current = run
  }, [transform, state])

  // Al montarse (cuando se reparte) la carta vuela desde el mazo y se da vuelta en el camino.
  useLayoutEffect(() => {
    const element = elementRef.current
    const back = backRef.current
    const container = containerRef.current
    const deck = getDeckRect()

    if (!flyIn || !element || !back || !container || typeof element.animate !== 'function' || prefersReducedMotion()) {
      back?.style.setProperty('display', 'none')
      return
    }

    const area = container.getBoundingClientRect()
    const finalTransform = finalTransformRef.current
    const fromX = deck ? deck.left + deck.width / 2 - area.left - layout.cardWidth / 2 : layout.startX
    const fromY = deck ? deck.top + deck.height / 2 - area.top - layout.cardHeight / 2 : TOP_ROOM + 40
    const startScale = deck ? Math.max(0.3, deck.width / layout.cardWidth) : 0.6
    // Su lugar en el abanico (`restTransform`: `translate3d(x, y, 0) rotate(…)`); sin él, llega sin volar.
    const target = /translate3d\((-?[\d.]+(?:e[-+]?\d+)?)px, (-?[\d.]+(?:e[-+]?\d+)?)px/.exec(finalTransform)
    const fan = /rotate\((-?[\d.]+(?:e[-+]?\d+)?)deg\)/.exec(finalTransform)

    if (!target || !fan) {
      back.style.setProperty('display', 'none')
      return
    }

    const toX = Number(target[1])
    const toY = Number(target[2])
    const angle = Number(fan[1])
    // Del mazo a su lugar en el abanico por una curva baja, dándose vuelta en el camino, y un asentamiento corto. El camino y el giro 3D van en una sola animación (`dealFrames`).
    // Mientras tanto las demás cartas se corren para hacerle lugar (su transición de `transform`). Va con `motion` (`playFrames`), que al terminar la corta (si no, le sacaba a la
    // GPU cada vez que el abanico se abre o se cierra) y deja la carta con la `transform` que React le puso (la de ahora: mientras volaba, el abanico pudo correrla).
    const flight = playFrames(
      element,
      dealFrames({ x: fromX, y: fromY, rotate: -10, scale: startScale, opacity: 0.9 }, { x: toX, y: toY, rotate: angle, scale: 1, opacity: 1 }, 24),
      DEAL_MS,
      { back: (property, before) => (property !== 'transform' ? before : element.dataset.state === 'dragging' ? null : finalTransformRef.current), done: () => settle() },
    )
    // La sombra crece al subir y baja al aterrizar: tres capas fijas (la de arriba, la del rebote y la que la carta tiene, con su aro si brilla) que se funden con `opacity`, que lo
    // compone la GPU (animar `box-shadow` corría en el hilo principal en cada cuadro). Mientras vuela la carta no recorta (`overflow`) y apaga su sombra; al llegar queda la suya.
    const own = getComputedStyle(element).boxShadow
    const shadows = dealShadows(own).map(({ shadow, frames }) => {
      const layer = document.createElement('span')
      layer.setAttribute('aria-hidden', 'true')
      layer.dataset.dealShadow = ''
      layer.style.cssText = `position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:${shadow}`
      element.append(layer)

      return { layer, animation: playFrames(layer, frames, DEAL_MS) }
    })
    element.style.overflow = 'visible'
    element.style.boxShadow = 'none'
    // El dorso se cambia por la cara justo al quedar de canto, con el mismo reloj que el giro; al llegar se esconde (y su animación no queda colgada en la carta).
    // Se asienta con el primero que termine, el vuelo o el dorso: el vuelo puede no avisar (otra animación de `transform` que arranca apenas aterriza, como el barajado
    // de la mano que la esperaba, lo corta sin `done`) y el dorso, al terminar, volvía a verse (`playFrames` le devuelve su opacidad): la carta buscada y revelada
    // quedaba de dorso en tu propia mano.
    const flip = playFrames(back, [{ opacity: 1 }, { opacity: 1, offset: DEAL_EDGE_AT }, { opacity: 0, offset: DEAL_EDGE_AT }, { opacity: 0 }], DEAL_MS, { done: () => settle() })
    let landed = false
    const settle = () => {
      if (landed) return
      landed = true
      for (const { layer, animation } of shadows) {
        animation.cancel()
        layer.remove()
      }
      flip.cancel()
      back.style.setProperty('display', 'none')
      element.style.removeProperty('overflow')
      element.style.removeProperty('box-shadow')
    }

    return () => {
      flight.cancel()
      settle()
    }
    // Sólo al montarse: reordenar o redimensionar no debe volver a repartir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const frame = glowFrame(glow)
  const named = tallyLabel(card.name, tally)
  const label = targeted ? t('practice.card.targeted', { name: named }) : named
  const style: CSSProperties = {
    width: layout.cardWidth,
    // Arrastrada, la posición la escribe `PracticeHand` por el ref en cada cuadro: React no la toca (y al soltar vuelve a poner la de reposo).
    transform: state === 'dragging' ? undefined : transform,
    zIndex,
    // El color de su aro: el del destaque, o el rojo de la mira.
    ...fxVars(flash ? SPOTLIGHT_TONE[flash.kind] : 'red'),
  }

  return (
    <div
      ref={elementRef}
      role="listitem"
      tabIndex={0}
      aria-label={link ? chainLinkLabel(label, link) : label}
      title={card.name}
      data-card-id={card.id}
      className={HAND_CARD}
      data-state={state}
      data-glow={glow ? 'true' : 'false'}
      data-glow-kind={glow ?? undefined}
      data-dim={dim ? 'true' : 'false'}
      data-muted={muted ? 'true' : 'false'}
      data-flash={flash ? 'true' : 'false'}
      data-flash-kind={flash?.kind}
      data-targeted={targeted ? 'true' : 'false'}
      data-selected={selected ? 'true' : 'false'}
      data-lift={lift ? 'true' : 'false'}
      style={style}
      onPointerEnter={(event) => event.pointerType !== 'touch' && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDown={(event) => onPointerDown(event, card.id)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      // Un puntero que se pierde sin avisar (el navegador del celular) corta el arrastre: no queda una zona encendida. Si se perdió porque la mano se reordenó, se retoma (`handlePointerEnd`).
      onLostPointerCapture={onPointerEnd}
      onKeyDown={(event) => onKeyDown(event, card.id)}
      onContextMenu={(event) => event.preventDefault()}
    >
      <CardArt
        tilt
        remoteUrl={card.apiCard?.imageUrlSmall ?? card.apiCard?.imageUrl ?? card.art ?? null}
        name={card.name}
        className={cx('block h-full w-full bg-input object-cover', link?.voided && VOIDED_ART)}
        limitCard={card.apiCard}
        limitBadgeSize="sm"
      />
      <div ref={backRef} data-back className={CARD_BACK} aria-hidden="true" />
      {tally && state !== 'dragging' ? <TallyChip tally={tally} /> : null}
      {selected ? <FxFrame tone="cyan" /> : null}
      {frame ? <FxFrame {...frame} /> : null}
      {flash && flash.kind !== 'target' ? <FxFrame key={flash.key} tone={SPOTLIGHT_TONE[flash.kind]} shine /> : null}
      {targeted ? <TargetMark /> : null}
    </div>
  )
})
