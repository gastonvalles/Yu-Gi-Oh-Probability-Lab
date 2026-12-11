import type { CSSProperties, HTMLAttributes } from 'react'

import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { TONE, type Tone } from './tone'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone
  size?: 'sm' | 'md'
  /** pill: redondeada (estados, conteos) · tag: esquinas suaves (tipos como "Salida"). */
  shape?: 'pill' | 'tag'
  /** Punto de color a la izquierda. */
  dot?: boolean
  icon?: IconName
  /** El texto puede ocupar varias líneas (un nombre largo, como "Regional Qualifier Stamp"): nunca más ancho que lo que tiene alrededor, y crece a lo alto en vez de salirse. */
  wrap?: boolean
  /**
   * Un color que no es un tono (`r g b`, como los de `FX_RGB`): el chip de un paso de la mesa lleva el color de su destello, el mismo de la pastilla del reproductor.
   * Reemplaza a `tone` (borde, fondo y texto salen de ese color).
   */
  rgb?: string
  /**
   * El texto de un chip `rgb` cuyo color, crudo, no llega a 4,5:1 sobre su propio tinte: un `r g b` de un token, más claro (el rojo del ataque va en `var(--danger-soft-rgb)`:
   * `FX_TEXT_RGB`). El borde y el fondo siguen saliendo de `rgb`.
   */
  textRgb?: string
  /** Sobre una foto (la portada de un deck): fondo oscuro casi opaco y texto blanco, porque el tinte de un tono no se lee sobre la imagen. Reemplaza a `tone`. */
  onImage?: boolean
  /**
   * Lleno en vez de teñido, con el texto blanco (dentro de un relleno de color el texto es blanco): sólo con `success` (el verde `success-solid`), `danger` y `brand` (el violeta
   * de marca); con otro tono no hace nada. Es la etiqueta «Salida» / «Problema» de una regla, del mismo color que su opción elegida en «Qué es», y la «Mano» de una carta para elegir.
   */
  solid?: boolean
}

const SIZE = {
  sm: 'h-5 gap-1 px-1.5 text-micro',
  md: 'h-6 gap-1.5 px-2 text-micro',
} as const

const SIZE_WRAP = {
  sm: 'min-h-5 gap-1 px-1.5 py-0.5 text-micro',
  md: 'min-h-6 gap-1.5 px-2 py-1 text-micro',
} as const

/** El borde, el fondo y el texto de `rgb`: las mismas proporciones que los tonos. El texto, de `textRgb` si lo hay. */
const RGB_TINT = 'border-[rgb(var(--badge-rgb)/0.4)] bg-[rgb(var(--badge-rgb)/0.12)] text-[rgb(var(--badge-text-rgb,var(--badge-rgb)))]'

/** Sobre una foto: el índigo del fondo casi opaco (como la duración sobre la miniatura de un replay). */
const ON_IMAGE = 'border-transparent bg-background/85 text-foreground'

/** Lleno: el relleno pasa por debajo del borde transparente, así mide lo mismo que la teñida. */
const SOLID: Partial<Record<Tone, string>> = {
  success: 'border-transparent bg-success-solid text-white',
  danger: 'border-transparent bg-danger text-white',
  brand: 'border-transparent bg-primary text-white',
}

/** Etiqueta compacta de estado, conteo o tipo. Un solo estilo para toda la app. */
export function Badge({ tone = 'neutral', size = 'md', shape = 'pill', dot = false, icon, wrap = false, rgb, textRgb, onImage = false, solid = false, className, style, children, ...props }: BadgeProps) {
  return (
    <span
      className={cx(
        'inline-flex items-center border font-semibold',
        wrap ? 'max-w-full text-left leading-snug whitespace-normal [overflow-wrap:anywhere]' : 'shrink-0 leading-none whitespace-nowrap',
        shape === 'pill' ? 'rounded-full' : 'rounded-tag',
        wrap ? SIZE_WRAP[size] : SIZE[size],
        rgb ? RGB_TINT : onImage ? ON_IMAGE : (solid && SOLID[tone]) || [TONE[tone].tint, TONE[tone].text],
        className,
      )}
      style={rgb ? ({ '--badge-rgb': rgb, ...(textRgb ? { '--badge-text-rgb': textRgb } : null), ...style } as CSSProperties) : style}
      {...props}
    >
      {dot ? <span className={cx('size-1.5 rounded-full', TONE[tone].fill)} aria-hidden="true" /> : null}
      {icon ? <Icon name={icon} size={size === 'sm' ? 11 : 13} strokeWidth={2} /> : null}
      {children}
    </span>
  )
}
