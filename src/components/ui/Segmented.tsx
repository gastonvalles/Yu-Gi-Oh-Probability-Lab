import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

import { cx } from './cx'
import { ScrollRow } from './ScrollRow'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  /** Texto secundario bajo la etiqueta (p. ej. "5 cartas · 57%"). */
  detail?: string
  /** El color del detalle mientras la opción no está elegida: un ▲/▼ que le conviene (verde) o no (rojo) a quien lo lee. Elegida, sigue el color de la opción. */
  detailTone?: 'success' | 'danger'
  /** El detalle en palabras para el lector de pantalla (un «▲7» solo no se entiende): va como descripción de la opción, sin cambiarle el nombre. */
  detailLabel?: string
  /** Conteo a la derecha de la etiqueta. */
  count?: number
  /** Color propio cuando está elegida (variante track): verde para lo bueno, rojo para lo malo. */
  tone?: 'success' | 'danger'
  /** Lo que va arriba de la etiqueta (variante lens: el anillo de esa opción). Es decorativo: lo que dice va en `ariaLabel`. */
  leading?: ReactNode
  /** Nombre para lectores de pantalla, si la opción dice más que su etiqueta (p. ej. «Yendo 1º: 78 de cada 100»). */
  ariaLabel?: string
}

const DETAIL_TONE = { success: 'font-semibold text-success-soft', danger: 'font-semibold text-danger-soft' } as const

/**
 * track: pista lavanda con la opción elegida en violeta · chips: pastillas sueltas · scroll: las mismas pastillas en una sola fila que no se parte (va en un `ScrollRow`) ·
 * cards: tarjetas (como las fechas del diseño) · lens: la pista lavanda con una tarjeta por opción y su anillo arriba (la lente del Lab: Promedio / Yendo 1º / Yendo 2º). Lo elegido es violeta con el texto blanco, como en toda la app: en la pista y las pastillas,
 * relleno violeta con el texto blanco; en `cards`, el borde y el texto lima · list: las tarjetas una debajo de otra, alineadas a la izquierda y con el detalle que se parte (opciones con
 * una frase, como «Volver atrás» de «Seguir en manual»).
 */
type SegmentedVariant = 'track' | 'chips' | 'scroll' | 'cards' | 'lens' | 'list'

interface SegmentedProps<T extends string> {
  value: T
  onChange: (value: T) => void
  options: ReadonlyArray<SegmentedOption<T>>
  /** Nombre para lectores de pantalla. */
  label: string
  variant?: SegmentedVariant
  size?: 'sm' | 'md'
  /** Ocupa todo el ancho y reparte las opciones en partes iguales. */
  fullWidth?: boolean
  /** Opciones de relleno chico y en un solo renglón: para una pista que comparte la fila con otros controles (las respuestas del duelo automático). */
  dense?: boolean
  className?: string
}

const GROUP: Record<SegmentedVariant, string> = {
  // Partes iguales mientras entren; si no, cada opción mide al menos su texto («Cuando importa» no se sale de su píldora).
  track: 'grid auto-cols-[minmax(min-content,1fr)] grid-flow-col gap-1 rounded-control bg-lavender p-1',
  chips: 'flex flex-wrap gap-2',
  scroll: 'flex gap-2',
  cards: 'grid auto-cols-fr grid-flow-col gap-2 max-[400px]:gap-1',
  lens: 'grid auto-cols-fr grid-flow-col gap-1 rounded-card bg-lavender p-1',
  list: 'grid gap-2',
}

/** Opción elegida con color propio (verde / rojo) en lugar de la lima de lo elegido, con el texto blanco y sin brillo debajo (regla 9 de docs/design-system.md). */
const TONE_ON = {
  success: 'bg-success-solid text-white',
  danger: 'bg-danger text-white',
} as const

/** Lo elegido: el violeta con el texto blanco (7,6:1; sin hover: una opción elegida no se apaga al tocarla). */
const ON = 'bg-primary text-white'

const ITEM: Record<SegmentedVariant, { base: string; on: string; off: string }> = {
  track: {
    // En un celular angosto, menos relleno: tres opciones con su detalle («Primero · Segundo · Promedio») se salían de la pista a 320 px.
    base: 'rounded-lg px-3 max-[400px]:px-1.5',
    on: ON,
    off: 'text-foreground/85 hover:bg-tint/10',
  },
  chips: {
    base: 'rounded-control px-4',
    on: ON,
    off: 'bg-lavender text-foreground hover:bg-lavender-hover',
  },
  scroll: {
    // Píldoras, como los `FilterChips` de la misma fila deslizable: un filtro y una opción se ven iguales.
    base: 'shrink-0 rounded-full px-4',
    on: ON,
    off: 'bg-lavender text-foreground hover:bg-lavender-hover',
  },
  cards: {
    base: 'rounded-card border px-3 max-[400px]:px-1',
    // Una tarjeta elegida dice su estado con el borde (regla G.1 de docs/ux-ui-guidelines.md, como el ganador de Comparar), en lima y con el texto lima:
    // rellena de lima era lo más brillante de la pantalla y le ganaba al número que decide (el anillo del Lab), y teñida se ve sucia (como en `MatSnapshot`).
    on: 'border-info bg-card-background text-info-soft',
    off: 'border-border-subtle bg-card-background text-foreground hover:bg-surface-hover',
  },
  lens: {
    base: 'min-h-14 rounded-control px-1 py-1.5 text-body',
    // La elegida se enmarca en lima (no se rellena: el relleno era lo más brillante y le ganaba al número grande) y no repite su anillo: su número es el grande.
    on: 'text-info-soft inset-ring-2 inset-ring-info',
    off: 'text-foreground hover:bg-tint/10',
  },
  list: {
    base: 'rounded-card border px-3 py-2',
    on: 'border-info bg-card-background text-info-soft',
    off: 'border-border-subtle bg-card-background text-foreground hover:bg-surface-hover',
  },
}

/**
 * ¿La pista no entra en su lugar? Mientras entra, el grupo va solo (el DOM y el aspecto de siempre); si se pasa (cuatro opciones a 320 px), va dentro de un `ScrollRow` y se desliza
 * con su degradé y sus flechas, y vuelve a ir solo cuando le sobra lugar. `group` es el grupo; cuando se desliza, quien mide es la fila (su padre). Sin `ResizeObserver` (jsdom), nunca.
 */
function useOverflow(group: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const [overflows, setOverflows] = useState(false)

  useLayoutEffect(() => {
    const element = group.current
    const box = overflows ? element?.parentElement : element

    if (!enabled || !element || !box || typeof ResizeObserver === 'undefined') return

    const update = () => setOverflows(box.scrollWidth > box.clientWidth + 1)
    const observer = new ResizeObserver(update)

    observer.observe(box)
    if (box !== element) observer.observe(element)
    update()

    return () => observer.disconnect()
  }, [group, enabled, overflows])

  return enabled && overflows
}

/** Selector de una opción entre pocas (turno, tipo de regla, filtro): mismo control en toda la app. */
export function Segmented<T extends string>({ value, onChange, options, label, variant = 'track', size = 'md', fullWidth = false, dense = false, className }: SegmentedProps<T>) {
  const look = ITEM[variant]
  const list = variant === 'list'
  const id = useId()
  const groupRef = useRef<HTMLDivElement | null>(null)
  // Sólo el que mide lo que su texto (`w-fit`): `scroll` ya va en un `ScrollRow` de quien lo usa y `fullWidth` reparte el ancho que le dan.
  const slides = useOverflow(groupRef, variant !== 'scroll' && !fullWidth)

  const group = (
    // Deslizándose, mide lo que su texto pero sin tope (`w-fit` sin `max-w-full`): primero parte las etiquetas como siempre y, si ni así entra, se pasa de la fila y se desliza.
    <div ref={groupRef} role="radiogroup" aria-label={label} className={cx(GROUP[variant], variant === 'scroll' ? 'w-max' : fullWidth ? 'w-full' : slides ? 'w-fit' : 'w-fit max-w-full', className)}>
      {options.map((option) => {
        const active = option.value === value

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.ariaLabel ?? option.label}
            aria-describedby={option.detailLabel ? `${id}-${option.value}` : undefined}
            data-active={active ? 'true' : 'false'}
            className={cx(
              'grid min-w-0 content-center gap-0.5 font-semibold transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:shadow-focus',
              list ? 'justify-items-start text-left' : 'justify-items-center',
              dense ? 'rounded-lg px-1 pointer-coarse:min-w-11' : look.base,
              active ? (option.tone && variant === 'track' ? TONE_ON[option.tone] : look.on) : look.off,
              variant === 'lens' ? null : size === 'md' ? 'min-h-10 text-body pointer-coarse:min-h-11' : 'min-h-9 text-micro pointer-coarse:min-h-11',
              variant === 'cards' && size === 'md' && 'py-2',
            )}
            onClick={() => onChange(option.value)}
          >
            {option.leading ? <span className="mb-0.5 grid place-items-center" aria-hidden="true">{option.leading}</span> : null}
            <span className={cx('flex items-center gap-1.5', list ? 'justify-start' : 'justify-center text-center', dense ? 'whitespace-nowrap' : 'max-[520px]:whitespace-normal min-[520px]:whitespace-nowrap')}>
              {option.label}
              {option.count !== undefined ? <span className={cx('text-micro font-semibold tabular-nums', !active && 'opacity-70')}>{option.count}</span> : null}
            </span>
            {option.detail ? (
              // Elegida, el detalle sigue el color del texto de la opción, un poco más tenue (blanco sobre la lima, el verde o el rojo; lima en la tarjeta).
              <span aria-hidden={option.detailLabel ? true : undefined} className={cx('text-micro tabular-nums', list ? 'min-w-0 break-words' : dense ? 'max-[400px]:whitespace-normal min-[400px]:whitespace-nowrap' : 'max-[520px]:whitespace-normal min-[520px]:whitespace-nowrap', active ? 'font-normal opacity-80' : option.detailTone ? DETAIL_TONE[option.detailTone] : 'font-normal text-soft')}>
                {option.detail}
              </span>
            ) : null}
            {option.detailLabel ? (
              <span id={`${id}-${option.value}`} className="sr-only">
                {option.detailLabel}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )

  return slides ? <ScrollRow snug>{group}</ScrollRow> : group
}
