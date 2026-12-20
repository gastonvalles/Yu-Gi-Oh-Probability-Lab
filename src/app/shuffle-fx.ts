import { EASE_IN_OUT, EASE_OUT, EASE_SNAP, animationsOf, ownTransform, prefersReducedMotion, transformTransition } from './motion'
import { isNamedAnimation } from './named-motion'
import { playFrames, type Playing } from './play-frames'

/** El barajado que corre en cada carta (con `motion`, Motion 3/5): uno nuevo corta el que siga en curso en esa carta, y `shuffling` lo mira. */
const shuffles = new WeakMap<Element, Playing>()
const playing = (card: Element) => shuffles.get(card)?.state === 'running'

/**
 * El barajado del mazo, en ms: sus capas se parten en dos paquetes (las pares a un lado, las impares al otro), caen al centro de a una alternando lado (la de más abajo primero,
 * así se intercalan a la vista) y la pila se golpea contra la mesa. `spread` y `lift`: cuánto se abren los paquetes, en anchos y altos de carta. `shift`: el mazo se baraja corrido
 * hacia la mesa (está en su borde: a la derecha, en el plano de cada lado), y vuelve con el golpe.
 */
export const DECK_RIFFLE = { split: 160, dropFrom: 170, dropSpan: 220, drop: 90, knock: 560, openFrom: 560, openSpan: 0, open: 60, spread: 0.38, lift: 0.32, shift: 0.38 }
/**
 * El barajado de una mano, en ms (Gastón: «las cartas se juntan en vez de realmente barajarse»; antes se apilaban y los paquetes se abrían ±0,42 de carta, casi sin cruzarse).
 * Cada carta sale de su lugar en el abanico a su paquete (`split`, con un desfase de hasta `splitSpan` de izquierda a derecha): las pares a la izquierda, en un carril alto
 * (`high`, en altos de carta), y las impares a la derecha, en uno bajo (`low`), a `spread` anchos de carta del centro; ya ahí, se cruzan los paquetes (`cross`, en `crossMs`,
 * desfasadas hasta `crossSpan` según su lugar en el paquete): cada uno sigue en su carril, así uno pasa por encima del otro. Del otro lado caen al centro de a una alternando
 * (`dropFrom`, el riffle: se intercalan), la pila se golpea (`knock`) y se abre salteada a su lugar exacto.
 */
export const HAND_RIFFLE = { split: 200, splitSpan: 60, cross: 250, crossSpan: 64, crossMs: 190, dropFrom: 520, dropSpan: 140, drop: 90, knock: 760, openFrom: 770, openSpan: 80, open: 150, spread: 0.72, high: 0.3, low: 0.04 }

/** Cuánto dura barajar el mazo (el reparto de una mano nueva espera a que termine). */
export const DECK_SHUFFLE_MS = DECK_RIFFLE.openFrom + DECK_RIFFLE.openSpan + DECK_RIFFLE.open
/** Cuánto dura barajar una mano: partirla en dos paquetes, cruzarlos, el riffle y abrirla. */
export const HAND_SHUFFLE_MS = HAND_RIFFLE.openFrom + HAND_RIFFLE.openSpan + HAND_RIFFLE.open

/** Ruido fijo por carta (sin `Math.random`: el mismo barajado siempre, y las pruebas estables): ninguna carta cae igual que su vecina. */
const NOISE = [0.6, -0.9, 0.3, -0.4, 1, -0.7, 0.8, -0.2, 0.5, -1, 0.1, 0.9]
const noise = (index: number) => NOISE[index % NOISE.length]!
/** En qué orden se abre la mano (una permutación fija): salteado, no de izquierda a derecha, que se leería como volver a ponerlas. */
const openRank = (count: number) => {
  const order = Array.from({ length: count }, (_, index) => index).sort((a, b) => ((a * 37 + 11) % 101) - ((b * 37 + 11) % 101))

  return (index: number) => order.indexOf(index)
}

/** La curva de cada tramo (la del paso donde empieza; sin ella, de corrido). */
export type RiffleEase = 'out' | 'inOut' | 'snap'
const CURVE = { out: EASE_OUT, snap: EASE_SNAP, inOut: EASE_IN_OUT } satisfies Record<RiffleEase, string>
/**
 * Un paso del barajado de una carta: en `at` ms, cuánto se corre (`x`, `y`: px, en el plano de su mano o de su pila, antes de su `transform`) y cuánto gira de más (`r`, grados,
 * después: en la pila le saca la inclinación del abanico). Lo arma `riffleSteps` y lo dibujan la mesa (`shuffle`) y el video (`video-fx.ts`).
 */
export interface RiffleStep {
  at: number
  x: number
  y: number
  r: number
  ease?: RiffleEase
}
/**
 * Lo que el barajado sabe de una carta: su lugar en la mano o la pila, su tamaño y, en la mano, cuánto la corre la pila (`gather`: hasta el centro del abanico, ya derecha).
 * `rise`: hacia dónde se levantan los paquetes (−1, hacia arriba: tu mano; 1, hacia abajo: la del rival, que está arriba de todo). `unit`: lo que mide un px de la mesa (el video
 * dibuja más grande o más chico).
 */
export interface RiffleCard {
  index: number
  count: number
  width: number
  height: number
  gather?: { dx: number; dy: number; straight: number } | null
  rise?: 1 | -1
  unit?: number
}

/** `value` de cada carta, corrido para que lo que ocupan las `count` cartas quede centrado (cinco cartas son tres a un lado y dos al otro): la mano no se corre. */
const centered = (count: number, value: (index: number) => number) => {
  const all = Array.from({ length: Math.max(1, count) }, (_, index) => value(index))
  const middle = (Math.min(...all) + Math.max(...all)) / 2

  return (index: number) => value(index) - middle
}

/** Los pasos del barajado del mazo (`DECK_RIFFLE`): cada capa sale corrida hacia la mesa a su paquete, cae al centro alternando lado y vuelve con el golpe. */
function deckSteps({ index, count, width, height, unit = 1 }: RiffleCard): RiffleStep[] {
  const plan = DECK_RIFFLE
  const dx = -plan.shift * width
  const side = index % 2 === 0 ? -1 : 1
  const inPacket = index >> 1
  const packet = { x: dx + side * (plan.spread * width + inPacket * 3 * unit) + noise(index) * 2 * unit, y: -plan.lift * height - inPacket * 3 * unit + noise(index + 3) * 1.5 * unit, r: side * (7 + noise(index + 5) * 2) }
  const landed = { x: dx - side * 0.12 * width, y: -index * 0.6 * unit, r: -side * 2 }
  const knocked = { x: 0, y: 2 * unit, r: 0 }
  const home = { x: 0, y: 0, r: 0 }
  const dropAt = plan.dropFrom + (count > 1 ? (index * plan.dropSpan) / (count - 1) : 0)
  const openAt = plan.openFrom + (count > 1 ? (openRank(count)(index) * plan.openSpan) / (count - 1) : 0)

  return [
    { at: 0, ...home, ease: 'out' },
    { at: plan.split, ...packet },
    { at: dropAt, ...packet, ease: 'inOut' },
    { at: dropAt + plan.drop, ...landed, ease: 'snap' },
    { at: plan.knock, ...knocked },
    { at: openAt, ...knocked, ease: 'inOut' },
    { at: openAt + plan.open, ...home },
    { at: DECK_SHUFFLE_MS, ...home },
  ]
}

/**
 * Los pasos del barajado de una mano (`HAND_RIFFLE`), relativos a la pila (`gather`): a su paquete, el cruce, el riffle, el golpe y de vuelta a su lugar. Las medidas van en
 * anchos y altos de carta (la del rival es más chica: se abre menos, en proporción) y cada lado se centra en el promedio, así la mano no se corre.
 */
function handSteps({ index, count, width, height, gather, rise = -1, unit = 1 }: RiffleCard): RiffleStep[] {
  const plan = HAND_RIFFLE
  const { dx, dy, straight } = gather ?? { dx: 0, dy: 0, straight: 0 }
  const sideOf = (card: number) => (card % 2 === 0 ? -1 : 1)
  const last = Math.max(0, count - 1)
  const deepest = Math.max(1, last >> 1)
  // En su paquete: abierto hacia afuera de a poco (se ve el canto de cada carta) y en su carril (las pares, altas; las impares, bajas).
  const packetX = (card: number, side: number) => side * (plan.spread * width + (card >> 1) * 0.05 * width) + noise(card) * 0.02 * width
  const before = centered(count, (card) => packetX(card, sideOf(card)))
  const after = centered(count, (card) => packetX(card, -sideOf(card)))
  // Cae pasando un poco del centro hacia el lado del que no viene: se ve que entra entre las otras.
  const landedX = centered(count, (card) => sideOf(card) * 0.1 * width)
  const side = sideOf(index)
  const lane = rise * ((side < 0 ? plan.high : plan.low) * height + (index >> 1) * 0.02 * height) + noise(index + 3) * 0.6 * unit
  const at = (x: number, y: number, r: number) => ({ x: dx + x, y: dy + y, r: straight + r })
  const home = { x: 0, y: 0, r: 0 }
  const packet = at(before(index), lane, side * (9 + noise(index + 5) * 2))
  const crossed = at(after(index), lane, -side * (9 + noise(index + 5) * 2))
  const landed = at(landedX(index), rise * index * 0.6 * unit, side * 2)
  const knocked = at(0, -rise * 2 * unit, 0)
  const splitFrom = last > 0 ? (index / last) * plan.splitSpan : 0
  const crossFrom = plan.cross + ((index >> 1) / deepest) * plan.crossSpan
  const dropAt = plan.dropFrom + (last > 0 ? (index * plan.dropSpan) / last : 0)
  const openAt = plan.openFrom + (last > 0 ? (openRank(count)(index) * plan.openSpan) / last : 0)

  return [
    { at: 0, ...home, ease: 'inOut' },
    { at: splitFrom, ...home, ease: 'inOut' },
    { at: plan.split + splitFrom / 2, ...packet },
    { at: crossFrom, ...packet, ease: 'inOut' },
    { at: crossFrom + plan.crossMs, ...crossed },
    { at: dropAt, ...crossed, ease: 'inOut' },
    { at: dropAt + plan.drop, ...landed, ease: 'snap' },
    { at: plan.knock, ...knocked },
    { at: openAt, ...knocked, ease: 'inOut' },
    { at: openAt + plan.open, ...home },
    { at: HAND_SHUFFLE_MS, ...home },
  ]
}

/** Los pasos del barajado de una carta del mazo (`deck`) o de una mano (`hand`): la mesa los vuelve cuadros (`shuffle`) y el video, poses (`video-fx.ts`). Siempre termina en su lugar. */
export const riffleSteps = (kind: 'deck' | 'hand', card: RiffleCard): RiffleStep[] => (kind === 'deck' ? deckSteps(card) : handSteps(card))

/** Dónde está una carta (su centro, corrido de su caja) y cuánto gira, según su `transform`. Sin `DOMMatrix` (las pruebas), en su caja y derecha. */
function placeOf(own: string): { x: number; y: number; angle: number } {
  if (!own || typeof DOMMatrixReadOnly !== 'function') return { x: 0, y: 0, angle: 0 }
  const matrix = new DOMMatrixReadOnly(own)

  return { x: matrix.e, y: matrix.f, angle: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI }
}

const isCss = (animation: Animation) =>
  (typeof CSSTransition === 'function' && animation instanceof CSSTransition) || (typeof CSSAnimation === 'function' && animation instanceof CSSAnimation) || isNamedAnimation(animation)
/** Lo que todavía trae a la carta (el reparto, un vuelo entre zonas): se baraja cuando aterriza, no en el aire. Las transiciones y las animaciones con nombre (`anim-…`) no se esperan, ni la que ya terminó y se queda con su `fill` (`getAnimations` la sigue devolviendo y su `finished` ya está resuelto: esperarla volvía a llamar a `shuffle` sin parar y la página se colgaba). */
const arriving = (animations: readonly Animation[]) =>
  animations.filter((animation) => !isCss(animation) && animation.playState !== 'finished' && animation.playState !== 'idle' && animation.finished !== undefined && Number.isFinite(Number(animation.effect?.getComputedTiming?.().endTime)))

const n = (value: number) => Math.round(value * 100) / 100

/**
 * Baraja a la vista las cartas dadas. Cada carta sale de su lugar (el abanico de la mano; la pila del mazo) y vuelve a él: sus cuadros llevan su `transform` en el medio
 * (`translate(…)` antes, en el plano de la mano, y `rotate(…)` después, que en la pila le saca la inclinación del abanico), en `replace`, así va entera en la GPU. Una sola fase
 * de lectura (las animaciones de todas, su lugar y su tamaño) y después las escrituras: leer una carta después de escribir en otra recalculaba los estilos carta por carta.
 */
function shuffle(cards: Iterable<Element>, kind: 'deck' | 'hand'): void {
  const gather = kind === 'hand'

  if (prefersReducedMotion()) return

  // La carta que se arrastra va con el dedo: no se baraja.
  const list = [...cards].filter((card) => typeof card.animate === 'function' && (card as HTMLElement).dataset?.state !== 'dragging')
  // Dos barajados de la mano que se pisan (el del paso y el del núcleo, o uno detrás del otro) no vuelven a empezar: el que corre sigue y el segundo se funde con él.
  if (gather && list.some(playing)) return
  // El mazo que se vuelve a barajar corta el que corre (antes de leer sus animaciones: las de `motion` no tienen un id que las separe de un vuelo).
  for (const card of list) shuffles.get(card)?.cancel()
  const animations = list.map((card) => animationsOf(card))
  const pending = animations.flatMap(arriving)

  if (pending.length > 0) {
    // Un vuelo que se cancela (la mesa se midió de nuevo y lo reemplazó por otro) rechaza su `finished`: se mira otra vez qué falta, en vez de perder el barajado.
    const again = () => shuffle(list.filter((card) => card.isConnected), kind)

    Promise.all(pending.map((animation) => animation.finished)).then(again, again)
    return
  }

  const bases = list.map((card, index) => ownTransform(card, animations[index]))
  const transitions = list.map((card, index) => transformTransition(card, animations[index]))
  const total = gather ? HAND_SHUFFLE_MS : DECK_SHUFFLE_MS
  // La mano del rival está arriba de todo: sus paquetes se levantan hacia el campo (hacia arriba se saldrían de la pantalla).
  const rise = list.some((card) => card.closest?.('[data-rival-drop="hand"]')) ? 1 : -1
  const group: Riffle = { list, owns: bases, inline: list.map((card) => (card as HTMLElement).style?.transform ?? ''), kind, rise, total, animations: [] }
  const frames = riffleFrames(group, list.map(sizeOf))

  list.forEach((card, index) => {
    // Sale del fin de su transición (al robar, la mano que se abre): la tapa, así que se corta, y la del barajado queda sola y va en la GPU (con las dos, Chromium sacaba a la transición).
    transitions[index]?.cancel()
    play(group, index, frames[index]!)

    if (gather && riffles && typeof Element === 'function' && card instanceof Element) {
      riffles.map.set(card, group)
      riffles.observer.observe(card, { attributes: true, attributeFilter: ['style', 'data-state'] })
    }
  })
}

/** Lo que mide una carta (sin medida, una carta sin dibujar o las pruebas, una de 64 px: los paquetes se abren igual). */
function sizeOf(card: Element): { width: number; height: number } {
  const width = (card as HTMLElement).offsetWidth || 64

  return { width, height: (card as HTMLElement).offsetHeight || (width * 614) / 421 }
}

/**
 * El centro de la pila de una mano: el medio de los lugares de sus cartas en el abanico (su `transform`, en el plano de la mano) y un poco hacia donde se levantan los paquetes (`rise`).
 * Siempre el de las cartas como están ahora: si la mano cambia a mitad (otra cantidad, otro tamaño de mesa), se vuelve a sacar (`riffles`). Antes quedaba el del arranque, y con la mano
 * achicada a mitad (la mesa que se acomoda) la pila se iba a un costado (medido: 34 px a la derecha y 48 abajo de su caja).
 */
export function riffleCenter(places: ReadonlyArray<{ x: number; y: number }>, rise: 1 | -1): { x: number; y: number } {
  const mean = (key: 'x' | 'y') => places.reduce((sum, place) => sum + place[key], 0) / Math.max(1, places.length)

  return { x: mean('x'), y: mean('y') + rise * 12 }
}

/**
 * Un barajado en curso: sus cartas, el lugar de cada una (`owns`, su `transform` lista para ir delante; `inline`, la que React le escribió), hacia dónde se levanta, su duración y
 * sus animaciones.
 */
interface Riffle {
  list: readonly Element[]
  owns: string[]
  inline: string[]
  kind: 'deck' | 'hand'
  rise: 1 | -1
  total: number
  animations: Playing[]
}

/**
 * Baraja la carta `index` con sus cuadros, desde `time` segundos (rehecho a mitad, sigue con el mismo reloj). Al terminar queda con la `transform` que React le escribió (`motion` deja
 * escrito el último cuadro: sería el mismo lugar, pero escrito de otra forma).
 */
function play(riffle: Riffle, index: number, frames: Keyframe[], time = 0): void {
  const card = riffle.list[index]!
  const animation = playFrames(card, frames, riffle.total, {
    back: () => riffle.inline[index]!,
    done: () => {
      riffles?.map.delete(card)
      shuffles.delete(card)
    },
  })

  if (time) animation.time = time
  riffle.animations[index] = animation
  shuffles.set(card, animation)
}

/** Los cuadros de cada carta, desde su lugar: en la mano, a la pila de en medio de las que siguen en la mesa (`riffleCenter`). El mazo ya está apilado. */
function riffleFrames({ list, owns, kind, rise, total }: Riffle, sizes: ReadonlyArray<{ width: number; height: number }>): Keyframe[][] {
  const places = owns.map((own) => placeOf(own.trim()))
  const center = riffleCenter(places.filter((_, index) => list[index]?.isConnected !== false), rise)
  const count = list.length

  return owns.map((own, index) => {
    const place = places[index]!
    const gather = kind === 'hand' ? { dx: center.x - place.x, dy: center.y - place.y, straight: -place.angle } : null
    const steps = riffleSteps(kind, { index, count, ...sizes[index]!, rise, gather })

    return steps.map(({ at, x, y, r, ease }) => ({
      offset: Math.round((at / total) * 1e4) / 1e4,
      transform: `translate(${n(x)}px, ${n(y)}px) ${own}rotate(${n(r)}deg)`,
      ...(ease ? { easing: CURVE[ease] } : {}),
    }))
  })
}

/**
 * La mano cambia mientras se baraja (entra o sale una carta, se reacomoda, se levanta la del menú, cambia la pantalla) y React le escribe a cada carta su lugar nuevo debajo del
 * barajado, que lleva el viejo en sus cuadros: terminaba ahí y saltaba de golpe al nuevo (medido: toda la mano, hasta 49 px en un cuadro). Ahora los cuadros de todas se rehacen con
 * los lugares y tamaños nuevos y el mismo reloj (la pila, en el medio de la mano de ahora: `riffleCenter`) y se corta la transición que eso dispara, como al empezar. La carta que toma
 * el dedo deja de barajarse: manda el arrastre.
 */
const riffles = typeof MutationObserver === 'function'
  ? {
      map: new WeakMap<Element, Riffle>(),
      observer: new MutationObserver((records) => {
        const changed = new Set<Riffle>()

        for (const card of new Set(records.map((record) => record.target as HTMLElement))) {
          const riffle = riffles!.map.get(card)
          const index = riffle ? riffle.list.indexOf(card) : -1
          const animation = riffle?.animations[index]

          if (!riffle || !animation || animation.state !== 'running') continue
          if (card.dataset.state === 'dragging') {
            animation.cancel()
            continue
          }
          transformTransition(card)?.cancel()
          riffle.inline[index] = card.style.transform
          riffle.owns[index] = card.style.transform ? `${card.style.transform} ` : ''
          changed.add(riffle)
        }
        // Todas las cartas del barajado a la vez: una lectura (los tamaños) y después las escrituras. `motion` no cambia los cuadros de una animación en marcha: se corta y
        // arranca otra con los nuevos en el mismo momento del barajado.
        for (const riffle of changed) {
          const frames = riffleFrames(riffle, riffle.list.map(sizeOf))

          riffle.animations.forEach((animation, index) => {
            if (animation.state !== 'running') return
            const time = animation.time

            animation.cancel()
            play(riffle, index, frames[index]!, time)
          })
        }
      }),
    }
  : null

/** Baraja el mazo (sus capas de dorso, `[data-layer]`): se parte en dos paquetes, se intercalan cayendo al centro y la pila se golpea contra la mesa. */
export const shuffleDeck = (layers: Iterable<Element>) => shuffle(layers, 'deck')

/** Baraja una mano (la propia o los dorsos del rival): dos paquetes que se cruzan, el riffle y se abre salteada a sus lugares (`HAND_RIFFLE`). El orden de la mano no cambia. */
export const shuffleHand = (cards: Iterable<Element>) => shuffle(cards, 'hand')

/** ¿Alguna de estas cartas se está barajando? Un barajado del núcleo que llega junto con el de la jugada (buscar en el deck baraja la mano) no lo vuelve a empezar. */
export const shuffling = (cards: Iterable<Element>) => [...cards].some(playing)
