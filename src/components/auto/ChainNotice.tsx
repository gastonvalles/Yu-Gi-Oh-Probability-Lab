import { useCallback, useEffect, useState, type ComponentProps } from 'react'

import { CHAIN_LEAVE_MS, chainDwell, chainFeed, nextShown, stepsUpTo, type ChainOutcome, type ChainRowState, type ChainStep } from '../../app/auto/chain-feed'

// El catálogo y el replay corren la escena con el ritmo real: los valores del núcleo salen de acá (`auto-isolation.test.ts`).
export { CHAIN_LEAVE_MS, CHAIN_LINGER_MS, chainDwell, chainFeed, nextShown, stepsUpTo } from '../../app/auto/chain-feed'
import { frameClass, type CardFrame } from '../../app/card-frame'
import { SPARK } from '../../app/flipbooks'
import { EASE_IN_OUT, EASE_LLEGADA, EASE_OUT } from '../../app/motion'
import { useTween, type Tween } from '../../app/use-tween'
import { DESKTOP_DECK_BUILDER_MEDIA_QUERY, useMediaQuery } from '../../app/use-media-query'
import { t } from '../../i18n'
import { CardArt } from '../CardArt'
import { cx } from '../ui/cx'
import { Flipbook } from '../ui/Flipbook'

/** Un eslabón como lo muestra la cadena: su número, de quién es y la carta. */
export interface ChainNoticeRow {
  /** 1 = el primero. */
  number: number
  /** «Vos» o el nombre del rival (el catálogo lo pasa). */
  who?: string
  /** Es tuyo (lo dice su nombre accesible; el número va blanco y celeste para los dos, como en Master Duel). */
  mine: boolean
  name: string
  art: string | null
  /** El tipo de la carta: sin imagen, el fondo va en el color de su marco (`frameKindOf`). Sin esto, neutro. */
  frame?: CardFrame
  state: ChainRowState
  /** Negado o sin efecto: el eslabón que lo hizo (1 = el primero), si se sabe. */
  by?: number
  /** Resuelta: lo que hizo, si el núcleo lo dice sin duda («Añade 1 carta», `outcomeLabel`). */
  outcome?: string
}

export const outcomeLabel = ({ kind, count }: ChainOutcome) => t(`auto.chain.outcome.${kind}`, { count })

/** Qué le pasa a un eslabón, en palabras y sin números de eslabón: lo que hizo, «Sin efecto por Ash Blossom» o su estado. */
const whatHappened = (row: ChainNoticeRow, rows: readonly ChainNoticeRow[]) => {
  const by = row.by ? rows.find((link) => link.number === row.by)?.name : undefined
  const state = t(`auto.chain.state.${row.state}`)

  return row.outcome ?? (by ? t('auto.chain.byCard', { state, card: by }) : state)
}

/** La cadena contada en el paso `at`: se ven sus primeros `seen` mensajes; `cut`, se llegó saltando (no se cuenta); `gone`, la cadena terminada que ya se escondió. */
interface PacedChain {
  key: unknown
  at: number
  seen: number
  cut: boolean
  gone: number
}

/**
 * La cadena de un repaso, paso a paso (el repaso del automático y la mesa manual de un combo): un paso adelante (`at` + 1) cuenta los mensajes de ese paso desde lo que ya se veía,
 * con su ritmo (`nextShown`, `chainDwell`); saltar a otro paso, o un `key` distinto, la corta. `at` null, apagada. `leave(key)` esconde la cadena terminada `key` (el repaso, al irse
 * la escena). Devuelve el mismo objeto mientras nada cambia (`auto-screen-renders.test.tsx`).
 */
export function usePacedChain(steps: readonly ChainStep[], at: number | null, key: unknown = null) {
  const [paced, setPaced] = useState<PacedChain | null>(null)
  const leave = useCallback((gone: number) => setPaced((current) => (current && current.gone !== gone ? { ...current, gone } : current)), [])

  if (at === null ? paced !== null : paced?.at !== at || paced.key !== key) {
    if (at === null) setPaced(null)
    else {
      const due = stepsUpTo(steps, at)
      const stepped = paced !== null && paced.key === key && at === paced.at + 1
      const whole = chainFeed(steps, due)

      setPaced({ key, at, seen: nextShown(steps, stepped ? stepsUpTo(steps, paced.at) : due, due), cut: !stepped, gone: stepped ? paced.gone : whole?.done ? whole.key : -1 })
    }
  }
  useEffect(() => {
    if (!paced || paced.cut) return
    const due = stepsUpTo(steps, paced.at)

    if (paced.seen >= due) return
    const timer = window.setTimeout(() => setPaced((current) => (current === paced ? { ...current, seen: nextShown(steps, paced.seen, due) } : current)), chainDwell(steps, paced.seen - 1))

    return () => window.clearTimeout(timer)
  }, [paced, steps])

  return [paced, leave] as const
}

/**
 * Dónde queda cada carta en la escena (de 3:4) cuando espera, por lo nueva que es (`[0]`, la última que entró), como en Master Duel: la última, abajo y adelante, la más grande; la
 * anterior, arriba en la esquina opuesta, más chica, separadas para que la cadena cuelgue en el hueco; las de antes, cada vez más chicas y más arriba. **Alternan de lado** como en el
 * video de Master Duel: un eslabón impar entra abajo a la izquierda (`left`) y uno par abajo a la derecha (`right`, el espejo). En escritorio se separan más (`wide`: la capa del
 * campo tiene ancho de sobra). Al entrar otra, todas se corren un lugar (sólo `transform`). Se mueven con `translate` desde el centro (fracciones de la carta: un tercio del ancho).
 * `bond` es el centro de cada lugar en el `viewBox` de 300 × 400 de la cadena (la carta mide 100 × 146 y su centro sin correr es 150, 187); `side`, de qué lado queda (el número va en
 * la esquina de abajo de ese lado). La inclinación 3D, quieta, va en `chain-tilt-*` (`index.css`).
 */
export const LAYOUT = {
  narrow: {
    left: {
      depth: [
        'z-5 -translate-x-2/5 translate-y-1/2 -rotate-8 scale-140 chain-tilt-front',
        'translate-x-4/5 -translate-y-2/5 rotate-5 scale-95 chain-tilt-back',
        '-translate-x-4/5 -translate-y-3/5 -rotate-3 scale-75 chain-tilt-back',
        'translate-x-1/10 -translate-y-3/4 rotate-3 scale-60 chain-tilt-back',
      ],
      bond: [
        [110, 260],
        [230, 129],
        [70, 100],
        [160, 78],
      ],
    },
    right: {
      depth: [
        'z-5 translate-x-2/5 translate-y-1/2 rotate-8 scale-140 chain-tilt-front-flip',
        '-translate-x-4/5 -translate-y-2/5 -rotate-5 scale-95 chain-tilt-back-flip',
        'translate-x-4/5 -translate-y-3/5 rotate-3 scale-75 chain-tilt-back-flip',
        '-translate-x-1/10 -translate-y-3/4 -rotate-3 scale-60 chain-tilt-back-flip',
      ],
      bond: [
        [190, 260],
        [70, 129],
        [230, 100],
        [140, 78],
      ],
    },
  },
  wide: {
    left: {
      depth: [
        'z-5 -translate-x-4/5 translate-y-1/2 -rotate-8 scale-150 chain-tilt-front',
        'translate-x-6/5 -translate-y-1/3 rotate-5 scale-100 chain-tilt-back',
        '-translate-x-1/5 -translate-y-2/3 -rotate-3 scale-75 chain-tilt-back',
        'translate-x-2/5 -translate-y-full rotate-3 scale-60 chain-tilt-back',
      ],
      bond: [
        [70, 260],
        [270, 138],
        [130, 90],
        [190, 41],
      ],
    },
    right: {
      depth: [
        'z-5 translate-x-4/5 translate-y-1/2 rotate-8 scale-150 chain-tilt-front-flip',
        '-translate-x-6/5 -translate-y-1/3 -rotate-5 scale-100 chain-tilt-back-flip',
        'translate-x-1/5 -translate-y-2/3 rotate-3 scale-75 chain-tilt-back-flip',
        '-translate-x-2/5 -translate-y-full -rotate-3 scale-60 chain-tilt-back-flip',
      ],
      bond: [
        [230, 260],
        [30, 138],
        [170, 90],
        [110, 41],
      ],
    },
  },
} satisfies Record<string, Record<'left' | 'right', { depth: string[]; bond: Array<readonly [number, number]> }>>
/** De qué lado queda cada lugar cuando la última entró a la izquierda (con la última a la derecha, al revés). */
export const SIDE_LEFT = ['left', 'right', 'left', 'right'] as const
/** El número pisa la esquina de abajo del lado de afuera de su carta. */
const NUMBER_CORNER = { left: 'bottom-0 left-0 -translate-x-1/3 translate-y-1/3', right: 'bottom-0 right-0 translate-x-1/3 translate-y-1/3' } as const
/** Cuánto tarda en apagarse un tramo de cadena que quedó entre lugares viejos (su fundido, más un margen). */
const FADE_MS = 250
/**
 * Los tiempos de la escena (ms; el video los copia, `video-chain.ts`): una carta se corre de lugar en `move`; la nueva espera `newest` y sube en `rise`; la cadena entre cartas entra
 * `bondDelay` después (pasada la línea de energía) en `fade`, que es también lo que tardan el velo, la salida y lo que se apaga.
 */
export const STAGE_TIMES = { move: 350, newest: 100, rise: 280, bondDelay: 400, fade: 200 } as const
const FADE: Tween = { ms: STAGE_TIMES.fade, ease: EASE_OUT }
const FADE_IN: Tween = { ...FADE, from: () => ({ opacity: '0' }) }
/** Lo que mueve cada capa (`useTween`, con `motion`): la escena se achica y se va; la carta se corre, gira, se inclina y se funde; la cadena se corta y se apaga. */
const STAGE_PROPS = ['scale', 'opacity']
const CARD_PROPS = ['translate', 'rotate', 'scale', 'transform', 'opacity']
const BOND_PROPS = ['translate', 'opacity']
/** La nueva sube desde abajo (de su lugar, con la altura entera de la carta: ni de costado ni en diagonal) y aparece; llega ya inclinada y de su tamaño. */
function riseFrom({ translate = 'none' }: Record<string, string>) {
  const [x] = translate.split(/\s/)

  return { translate: `${x === 'none' ? '0px' : x} 100%`, opacity: '0' }
}
const RISE: Tween = { ms: STAGE_TIMES.rise, delay: STAGE_TIMES.newest, ease: EASE_LLEGADA, from: riseFrom }
const MOVE: Tween = { ms: STAGE_TIMES.move, ease: EASE_IN_OUT }

/** Un `div` o un `g` que, cuando cambia `at`, va de como estaba a como lo dejan sus clases (`useTween`). */
function TweenDiv({ at, props, tween, ...rest }: { at: unknown; props: readonly string[]; tween: Tween } & ComponentProps<'div'>) {
  const ref = useTween<HTMLDivElement>(at, props, tween)

  return <div ref={ref} {...rest} />
}

function TweenG({ at, props, tween, ...rest }: { at: unknown; props: readonly string[]; tween: Tween } & ComponentProps<'g'>) {
  const ref = useTween<SVGGElement>(at, props, tween)

  return <g ref={ref} {...rest} />
}
/** Cuántas cartas se ven a la vez; las de antes se achican y se van hacia arriba, y vuelven cuando se resuelven las de adelante. */
export const SHOWN = LAYOUT.narrow.left.depth.length
/** Cada cuánto va un eslabón a lo largo de la cadena y cuánto cuelga en el medio (en unidades del `viewBox`): eslabones chicos y apretados, como en Master Duel. */
const LINK_STEP = 10.5
export const SAG = 30

type Pose = 'slot' | 'back' | 'out'

/** Cuánto se mete la cadena en cada carta desde su centro, por su lugar (las grandes, más): cruza de borde a borde y pisa un poco cada carta, como en Master Duel. */
export const BOND_TRIM = [44, 30, 22, 18]

type Point = readonly [number, number]

/** Los lugares de los eslabones sobre una cadena que cuelga de `from` a `to` (una curva con su panza hacia abajo, `sag`): cada `step`, con su ángulo. */
export function hangingLinks(from: Point, to: Point, sag: number, step = LINK_STEP): Array<{ x: number; y: number; angle: number }> {
  const control: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + sag]
  const at = (t: number): Point => [(1 - t) ** 2 * from[0] + 2 * (1 - t) * t * control[0] + t ** 2 * to[0], (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * control[1] + t ** 2 * to[1]]
  const links: Array<{ x: number; y: number; angle: number }> = []
  let [x, y] = from
  let walked = step / 2

  for (let i = 1; i <= 80; i += 1) {
    const [nx, ny] = at(i / 80)
    const piece = Math.hypot(nx - x, ny - y)

    while (walked <= piece && piece > 0) {
      links.push({ x: x + ((nx - x) * walked) / piece, y: y + ((ny - y) * walked) / piece, angle: (Math.atan2(ny - y, nx - x) * 180) / Math.PI })
      walked += step
    }
    walked -= piece
    ;[x, y] = [nx, ny]
  }
  return links
}

/**
 * Los eslabones de metal, dibujados por nosotros: chicos y apretados, alternan uno de frente (un aro) y uno de canto (una barra). Cada uno con su sombra abajo, su cuerpo plateado y su
 * brillo arriba (el volumen son trazos quietos corridos, sin gradientes ni filtros). `size`: 1 en la escena, menos en las esquinas de las cartas.
 */
function Links({ links, size = 1, offset = 0 }: { links: ReadonlyArray<{ x: number; y: number; angle: number }>; size?: number; offset?: number }) {
  const w = 16 * size
  const h = 9 * size
  const s = size

  return links.map(({ x, y, angle }, i) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`}>
      {(i + offset) % 2 === 0 ? (
        <>
          <rect x={-w / 2} y={-h / 2 + 0.8 * s} width={w} height={h} rx={h / 2} strokeWidth={4.4 * s} className="fill-none stroke-chain-metal-lo" />
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} strokeWidth={3 * s} className="fill-none stroke-chain-metal" />
          <rect x={-w / 2 + 2.2 * s} y={-h / 2 - 0.9 * s} width={w - 4.4 * s} height={1.4 * s} rx={0.7 * s} className="fill-chain-metal-hi" />
        </>
      ) : (
        <>
          <rect x={-w / 2} y={-2.6 * s} width={w} height={6 * s} rx={2.6 * s} className="fill-chain-metal-lo" />
          <rect x={-w / 2 + 0.8 * s} y={-2.6 * s} width={w - 1.6 * s} height={4.2 * s} rx={2.1 * s} className="fill-chain-metal" />
          <rect x={-w / 2 + 2.4 * s} y={-2.2 * s} width={w - 4.8 * s} height={1.2 * s} rx={0.6 * s} className="fill-chain-metal-hi" />
        </>
      )}
    </g>
  ))
}

/** El tramo de `from` a `to` que va de borde a borde de las cartas (cada punta se mete `BOND_TRIM` desde el centro de su lugar). */
export function trimmed(from: Point, to: Point, fromAt: number, toAt: number): [Point, Point] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
  const [ux, uy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]

  return [
    [from[0] + ux * BOND_TRIM[fromAt]!, from[1] + uy * BOND_TRIM[fromAt]!],
    [to[0] - ux * BOND_TRIM[toAt]!, to[1] - uy * BOND_TRIM[toAt]!],
  ]
}

/**
 * La cadena entre dos cartas, colgando y por encima de ellas. Se dibuja entre los lugares a los que van las cartas, así que entra recién cuando llegaron y la línea de energía ya las
 * unió (`bondDelay`, con opacidad) y la que quedó entre los lugares viejos se apaga mientras viajan (`fading`), nunca de golpe. Al empezar a resolverse (`broken`) se corta en el
 * medio: las dos mitades se separan y se apagan (sólo `translate`/`opacity`, en lo que dura la salida de la escena; con movimiento reducido, sólo se apagan).
 */
function Bond({ number, from, to, fromAt, toAt, broken = false, fading = false }: { number: number; from: Point; to: Point; fromAt: number; toAt: number; broken?: boolean; fading?: boolean }) {
  const [start, end] = trimmed(from, to, fromAt, toAt)
  const links = hangingLinks(start, end, SAG)
  const half = Math.ceil(links.length / 2)

  return (
    <TweenG
      at={fading}
      props={['opacity']}
      tween={fading ? FADE : { ...FADE_IN, delay: STAGE_TIMES.bondDelay }}
      data-chain-bond={number}
      {...(broken ? { 'data-broken': '' } : {})}
      {...(fading ? { 'data-fading': '' } : {})}
      className={fading ? 'opacity-0' : 'opacity-100'}
    >
      {[links.slice(0, half), links.slice(half)].map((piece, i) => (
        <TweenG key={i} at={broken} props={BOND_PROPS} tween={FADE} className={cx(broken && (i === 0 ? '-translate-x-3 translate-y-2 opacity-0' : 'translate-x-3 translate-y-2 opacity-0'))}>
          <Links links={piece} offset={i === 0 ? 0 : half} />
        </TweenG>
      ))}
    </TweenG>
  )
}

/**
 * La conexión («Impacto Ligero», módulo C): al encadenarse un eslabón, una línea de energía (`fx-energia`, con su núcleo blanco) une la carta anterior con la nueva de un trazo, de borde
 * a borde de sus lugares: crece desde la anterior en 150 ms cuando las cartas ya casi llegaron, se queda un instante y se apaga mientras asienta la cadena de metal (`anim-chain-energy`,
 * 250 a 650 ms de los 700 del eslabón: no alarga `chainDwell`). Un solo elemento HTML que estira `scale` desde su punta y apunta con `rotate` (compositor; en SVG repintaría). Con «Efectos:
 * Livianos» queda (dice qué se encadena con qué); con movimiento reducido no está.
 */
/** Los tiempos de `anim-chain-energy` (`index.css`; el video los lee de acá y `replay-video-chain.test.ts` vigila que sigan iguales): espera 250 ms y dura 400; crece hasta el 37,5 %, se queda hasta el 50 % y se apaga. */
export const ENERGY_LINE = { delay: 250, ms: 400, grow: 0.375, hold: 0.5 } as const
/** Cuándo la línea de energía llega a la carta nueva (lo que espera `anim-chain-energy` más su trazo): ahí salta la chispa (`SPARK`). */
export const ENERGY_REACH_MS = ENERGY_LINE.delay + ENERGY_LINE.ms * ENERGY_LINE.grow

function EnergyLine({ from, to }: { from: Point; to: Point }) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]

  return (
    <span
      aria-hidden="true"
      data-chain-energy=""
      style={{ left: `${(from[0] / 300) * 100}%`, top: `${(from[1] / 400) * 100}%`, width: `${(Math.hypot(dx, dy) / 300) * 100}%`, rotate: `${(Math.atan2(dy, dx) * 180) / Math.PI}deg` }}
      className="pointer-events-none absolute z-6 -mt-2 h-4 origin-left anim-chain-energy motion-reduce:hidden"
    >
      <span className="absolute inset-0 bg-linear-to-b from-transparent via-fx-energia/80 to-transparent" />
      <span className="absolute inset-x-0 top-1/2 -mt-0.5 h-1 bg-white" />
    </span>
  )
}

/** Los tramos cortos de cadena (unos cinco eslabones) que abrazan dos esquinas de cada carta (arriba a la izquierda y abajo a la derecha), en el `viewBox` de la carta (100 × 146). */
export const CORNER_TIES:ReadonlyArray<readonly [Point, Point]> = [
  [
    [-11, 22],
    [22, -11],
  ],
  [
    [78, 157],
    [111, 124],
  ],
]

/**
 * Los dígitos del número, en bloques (3 × 5 celdas de 14, gruesos y cuadrados como el número de Master Duel, dibujados por nosotros): el 1 con su banderita y su base. Cada fila
 * dice qué celdas van llenas.
 */
const GLYPHS: readonly string[][] = [
  ['###', '#.#', '#.#', '#.#', '###'],
  ['##.', '.#.', '.#.', '.#.', '###'],
  ['###', '..#', '###', '#..', '###'],
  ['###', '..#', '###', '..#', '###'],
  ['#.#', '#.#', '###', '..#', '..#'],
  ['###', '#..', '###', '..#', '###'],
  ['###', '#..', '###', '#.#', '###'],
  ['###', '..#', '..#', '..#', '..#'],
  ['###', '#.#', '###', '#.#', '###'],
  ['###', '#.#', '###', '..#', '###'],
]
export const CELL = 14
export const DIGIT_STEP = 3 * CELL + 10
/** Las celdas de un número, dígito por dígito: cada una, un cuadrado. */
export const glyphCells = (value: number) =>
  [...String(value)].flatMap((digit, i) => (GLYPHS[Number(digit)] ?? []).flatMap((line, row) => [...line].flatMap((cell, col) => (cell === '#' ? [{ x: DIGIT_STEP * i + col * CELL, y: row * CELL }] : []))))

/**
 * El número del eslabón como en Master Duel: blanco, en bloques gruesos, con contorno y resplandor celestes bien marcados, el mismo para los dos jugadores. Tres capas quietas, cada
 * una con todas las celdas (así no se ven las uniones): el halo ancho y tenue, el contorno y el relleno blanco encima. `flash`: la copia amarilla que destella al entrar.
 */
function ChainNumber({ value, flash = false, className }: { value: number; flash?: boolean; className?: string }) {
  // Todas las celdas en un solo camino: el relleno es la unión, sin costuras entre celdas.
  const d = glyphCells(value)
    .map(({ x, y }) => `M${x} ${y}h${CELL}v${CELL}h-${CELL}z`)
    .join('')
  const layer = (strokeWidth: number, tone: string) => <path d={d} {...(strokeWidth ? { strokeWidth, strokeLinejoin: 'miter' as const } : {})} className={tone} />


  return (
    <svg aria-hidden="true" {...(flash ? { 'data-chain-flash': '' } : {})} viewBox={`-12 -12 ${DIGIT_STEP * String(value).length + 14} ${5 * CELL + 24}`} className={cx('absolute h-1/2 overflow-visible', className)}>
      {flash ? (
        layer(16, 'fill-chain-flash stroke-chain-flash/60')
      ) : (
        <>
          <g>{layer(18, 'fill-chain-glow/30 stroke-chain-glow/25')}</g>
          <g>{layer(8, 'fill-chain-glow stroke-chain-glow')}</g>
          <g>{layer(0, 'fill-white')}</g>
        </>
      )}
    </svg>
  )
}

/** Los rayos del estallido de entrada (en un `viewBox` de −100 a 100): 18, de largo alternado, desde el centro. */
export const BURST_RAYS = Array.from({ length: 18 }, (_, i) => ({ angle: i * 20, reach: i % 2 === 0 ? 98 : 72 }))

/** El estallido de rayos dorados que sale de atrás de la carta que entra (Master Duel): una capa quieta que escala y se apaga (`anim-fx-flash`); con movimiento reducido, no está. */
function Burst() {
  return (
    <span aria-hidden="true" data-chain-burst="" className="absolute -inset-1/2 -z-1 anim-fx-flash motion-reduce:hidden">
      <svg viewBox="-100 -100 200 200" preserveAspectRatio="none" className="block size-full overflow-visible">
        {BURST_RAYS.map(({ angle, reach }) => (
          <polygon key={angle} points={`-5,0 5,0 0,-${reach}`} transform={`rotate(${angle})`} className="fill-chain-burst/70" />
        ))}
        <circle r={34} className="fill-chain-flash/50" />
      </svg>
    </span>
  )
}

/**
 * La cadena en grande del duelo automático, **sólo al encadenar**, igual a Master Duel (Gastón: «debemos clonar esto, debe quedar igual de ser posible»; todo dibujado por nosotros).
 * La pone la mesa en `duel.chain`, en la capa centrada sobre el campo: llena su alto (3:4; quien la usa le da un alto).
 * - **Armar:** cada activación sube desde abajo a su lugar con su fundido (`RISE`: 280 ms con `EASE_LLEGADA` tras 100 ms: dentro del eslabón, antes de que la línea de energía
 *   la toque), con un estallido de rayos dorados detrás (`Burst`) y un destello
 *   amarillo alrededor de la carta y de su número. La última va adelante y abajo, la más grande, alternando de lado (impar a la izquierda, par a la derecha); la anterior, arriba en la
 *   esquina opuesta; las de antes, más chicas y más arriba (`LAYOUT`); desde la quinta, se van hacia arriba. Cada carta entera, con su halo blanco (una sombra quieta), una leve
 *   inclinación 3D y atada por dos esquinas con cadena; entre carta y carta la cadena, de eslabones chicos, cuelga en curva por delante. El número, enorme, blanco en bloques con
 *   contorno y resplandor celestes (`ChainNumber`), pisa la esquina de abajo del lado de afuera. El
 *   nombre va sólo en la carta sin imagen (con imagen ya está impreso). La última, mientras espera respuesta, late (su marco celeste, `anim-chain-wait`, cada 1333 ms como Master
 *   Duel). Al empezar a resolver, la cadena se corta en el medio mientras la escena se va.
 * - **El velo:** mientras está, toda la pantalla baja y se azula (Gastón: «debería oscurecer todo»): una capa `fixed inset-0` al lado de la escena, en su misma capa (la de la cadena de
 *   la mesa), así queda debajo de la escena y de la pregunta («¿Respondés?») y encima de las manos, las chapas, las barras, los paneles y el menú lateral; sólo `opacity`; no ataja toques.
 * - **Sin línea a la vista:** «Se resuelve del último al primero» (y, resolviendo, qué pasó con cada uno) va en un `role="status"` oculto, para el lector de pantalla.
 * - **Respondiendo** (`answering`, con la hoja o la ventana de «¿Respondés?» abierta): la escena se achica hacia arriba, así el número de la última carta no queda debajo del cartel.
 * - **Corrida** (`away`, mientras el núcleo pregunta algo que no es responder): ni cartas, ni velo a la vista, y vuelve después.
 * - **Resolver**: apenas empieza, la escena y el velo se van con un fundido corto (`CHAIN_LEAVE_MS`, sin alargar `chainDwell`) y no vuelven; quedan los medallones donde se activó cada
 *   eslabón (`ChainBadge`, `medalsOf`) y lo que pasó, en la línea oculta y en Pasos.
 * - Se mueve con `motion` (`useTween`; Gastón: nada de CSS pelado): sólo `translate`/`rotate`/`scale`/`opacity` y la inclinación de cada lugar; el halo, el resplandor y el
 *   volumen de la cadena son capas quietas. Con movimiento reducido aparece y se va sin moverse ni destellar (sólo la opacidad). No ataja toques (`pointer-events-none`). El ritmo
 *   lo pone quien la usa (`chainDwell`, `use-auto-asks.tsx`).
 */
export function ChainStage({
  rows,
  current,
  done = false,
  away = false,
  answering = false,
}: {
  rows: readonly ChainNoticeRow[]
  /** El que se resuelve (índice en `rows`); -1 mientras se arma. */
  current: number
  done?: boolean
  /** Se corre: el núcleo te pregunta algo que no es responder (el campo se ve entero). */
  away?: boolean
  /** Está abierto «¿Respondés?»: la escena se achica hacia arriba. */
  answering?: boolean
}) {
  // Resolviendo (algún eslabón dejó de esperar) o terminada: la escena se va con un fundido y queda sólo la línea oculta.
  const over = done || current >= 0 || rows.some((link) => link.state !== 'chained')
  const [gone, setGone] = useState(over)

  if (!over && gone) setGone(false)
  useEffect(() => {
    if (!over) return
    const timer = window.setTimeout(() => setGone(true), CHAIN_LEAVE_MS)

    return () => window.clearTimeout(timer)
  }, [over])
  // En escritorio las cartas se separan más (la capa del campo tiene ancho de sobra).
  // La última entra de un lado y la anterior queda arriba del otro, alternando (impar a la izquierda, par a la derecha).
  const mirror = (rows[rows.length - 1]?.number ?? 1) % 2 === 0
  const { depth: DEPTH, bond: BOND } = LAYOUT[useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY) ? 'wide' : 'narrow'][mirror ? 'right' : 'left']
  const sideOf = (at: number) => {
    const side = SIDE_LEFT[Math.min(at, SHOWN - 1)]!

    return mirror ? (side === 'left' ? 'right' : 'left') : side
  }
  const row = rows[current >= 0 ? current : rows.length - 1]
  const depth = (index: number) => rows.length - 1 - index
  const pose = (index: number): Pose => (away ? 'out' : depth(index) >= SHOWN ? 'back' : 'slot')
  const hidden = away || over
  // La cadena entre cada carta y la anterior, mientras las dos están en la escena: un tramo por par de lugares. Cuando las cartas se corren, el tramo viejo se apaga (`fading`, un rato)
  // y el nuevo entra cuando llegan.
  const bonds = rows.flatMap((link, index) =>
    index === 0 || pose(index - 1) !== 'slot' || pose(index) !== 'slot'
      ? []
      : [{ key: `${link.number}:${BOND[depth(index - 1)]!.join()}:${BOND[depth(index)]!.join()}`, number: link.number, from: BOND[depth(index - 1)]!, to: BOND[depth(index)]!, fromAt: depth(index - 1), toAt: depth(index) }],
  )
  // La línea de energía: de la anterior a la que acaba de entrar, mientras las dos están a la vista.
  const energy = !hidden && rows.length > 1 ? trimmed(BOND[1]!, BOND[0]!, 1, 0) : null
  const [drawn, setDrawn] = useState(bonds)
  const [fading, setFading] = useState<typeof bonds>([])
  const isNow = (key: string) => bonds.some((bond) => bond.key === key)

  if (bonds.map((bond) => bond.key).join() !== drawn.map((bond) => bond.key).join()) {
    setFading([...fading, ...drawn].filter((bond) => !isNow(bond.key)))
    setDrawn(bonds)
  }
  useEffect(() => {
    if (!fading.length) return
    const timer = window.setTimeout(() => setFading([]), FADE_MS)

    return () => window.clearTimeout(timer)
  }, [fading])
  const status = (
    <p data-testid={over ? 'chain-notice' : undefined} role="status" className="sr-only">
      {current < 0 || !row ? t('auto.chain.order') : t('auto.chain.say', { card: row.name, what: whatHappened(row, rows) })}
    </p>
  )

  if (!row) return null
  if (over && gone) return status
  return (
    <>
      <TweenDiv at={hidden} props={['opacity']} tween={FADE_IN} aria-hidden="true" data-chain-veil="" className={cx('pointer-events-none fixed inset-0 bg-chain-veil/65', hidden ? 'opacity-0' : 'opacity-100')} />
      {/* Mientras entra un eslabón, el campo baja todavía más. */}
      {hidden ? null : <div key={`veil-${rows.length}`} aria-hidden="true" data-chain-dim="" className="pointer-events-none fixed inset-0 anim-chain-veil bg-chain-veil/45 motion-reduce:hidden" />}
      <TweenDiv
        at={`${answering}:${over}`}
        props={STAGE_PROPS}
        tween={FADE}
        data-testid={over ? undefined : 'chain-notice'}
        data-chain-stage=""
        {...(away ? { 'data-away': '' } : {})}
        {...(over ? { 'data-leaving': '' } : {})}
        className={cx('pointer-events-none relative aspect-3/4 h-full max-w-full origin-top select-none', answering && 'scale-85', over && 'opacity-0')}
      >
        <svg aria-hidden="true" viewBox="0 0 300 400" className="absolute inset-0 z-6 size-full overflow-visible">
          {[...fading.map((bond) => ({ ...bond, gone: true })), ...bonds.map((bond) => ({ ...bond, gone: false }))].map(({ key, gone, ...bond }) => (
            <Bond key={key} {...bond} broken={over} fading={gone} />
          ))}
        </svg>
        {/* Una por eslabón (su `key`): la animación corre al montarse. */}
        {energy ? <EnergyLine key={`energy-${rows.length}`} from={energy[0]} to={energy[1]} /> : null}
        {/* La chispa donde la línea toca la carta nueva, cuando llega: la misma para toda la cadena (cada eslabón la corre de nuevo, `play`), sin montar otra imagen. */}
        {energy ? <Flipbook play={rows.length} book={SPARK} delay={ENERGY_REACH_MS} center className="absolute z-6 aspect-square w-1/4" style={{ left: `${(energy[1][0] / 300) * 100}%`, top: `${(energy[1][1] / 400) * 100}%` }} /> : null}
        {rows.map((link, index) => {
          const at = pose(index)
          // La que acaba de entrar: adelante y más grande, con su destello alrededor y en su número.
          const newest = index === rows.length - 1 && !hidden
          // El número pisa la esquina de abajo del lado de afuera de su carta (como en Master Duel).
          const corner = NUMBER_CORNER[sideOf(depth(index))]
          const place = at === 'out' ? '-translate-y-1/4 scale-80 opacity-0' : at === 'back' ? '-translate-y-full scale-50 opacity-0' : DEPTH[depth(index)]

          return (
            <TweenDiv
              key={link.number}
              at={place}
              props={CARD_PROPS}
              // La nueva sube desde abajo a su lugar (Master Duel), corta y frenando; las demás se corren de lugar.
              tween={newest ? RISE : MOVE}
              role="img"
              aria-label={t(link.mine ? 'auto.chain.linkMine' : 'auto.chain.linkTheirs', { number: link.number, card: link.name, state: whatHappened(link, rows) })}
              data-chain-card={link.number}
              data-pose={at}
              className={cx('absolute left-1/3 top-2/7 aspect-[421/614] w-1/3 shadow-chain-halo', link.art ? 'bg-input' : link.frame ? frameClass(link.frame) : 'bg-input', place)}
            >
              {newest ? <Burst /> : null}
              <CardArt remoteUrl={link.art} name={link.name} {...(link.frame ? { frame: link.frame } : {})} className="block size-full object-cover" />
              {link.art ? null : <span data-chain-name="" className="absolute inset-x-1 top-1 truncate bg-background/85 px-1 text-micro font-semibold text-foreground">{link.name}</span>}
              {/* La que espera respuesta late (Master Duel, cada 1333 ms): un marco celeste que va de 1 a 0,5 de opacidad, no la carta, que se seguiría leyendo; se corta al resolver. */}
              {newest ? <span aria-hidden="true" data-chain-wait="" className="absolute -inset-1 anim-chain-wait border-2 border-chain-glow motion-reduce:hidden" /> : null}
              {newest ? <span aria-hidden="true" data-chain-glow=""className="absolute -inset-2 anim-fx-flash border-4 border-chain-flash motion-reduce:hidden" /> : null}
              <svg aria-hidden="true" viewBox="0 0 100 146" preserveAspectRatio="none" data-chain-ties="" className="absolute inset-0 size-full overflow-visible">
                {CORNER_TIES.map(([from, to], i) => (
                  <Links key={i} links={hangingLinks(from, to, 2, 7.5)} size={0.7} />
                ))}
              </svg>
              <span aria-hidden="true" data-chain-number={link.number} className="contents">
                <ChainNumber value={link.number} className={corner} />
                {newest ? <ChainNumber value={link.number} flash className={cx(corner, 'anim-fx-flash motion-reduce:hidden')} /> : null}
              </span>
            </TweenDiv>
          )
        })}
        {over ? null : status}
      </TweenDiv>
      {over ? status : null}
    </>
  )
}

