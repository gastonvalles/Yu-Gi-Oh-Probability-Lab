import type { ButtonHTMLAttributes, Ref } from 'react'

import { cx, variants } from './cx'
import { Icon, type IconName } from './Icon'
import { choiceChip, filterChip } from './surfaces'

/**
 * primary: la acción principal del grupo (una sola, y al final del pie) · secondary: una alternativa que hace algo, o acciones de igual peso (lavanda) ·
 * tertiary: lo que descarta o vuelve, sin caja (Cancelar, Volver) · onBrand: sobre una tarjeta violeta · outline: la acción de una tarjeta de una grilla
 * («Ver deck»), donde la lavanda no se distingue de la tarjeta; borde fino y lima al apuntarlo. Las reglas completas, en docs/design-system.md.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'onBrand' | 'outline'
type ButtonSize = 'sm' | 'md' | 'lg'
/** brand: violeta de la app · danger: acciones que borran o no se pueden deshacer · success: lo que confirma que se está listo o bien (verde) · confirm: violeta que se vuelve verde al apuntarlo (dar un paso por hecho, como «Listo»). */
export type ButtonColor = 'brand' | 'danger' | 'success' | 'confirm'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>
  variant?: ButtonVariant
  size?: ButtonSize
  color?: ButtonColor
  fullWidth?: boolean
  /** Ícono antes del texto: la acción se reconoce sin leer. */
  icon?: IconName
  iconEnd?: IconName
  /**
   * Apagado pero enfocable (`aria-disabled`): se ve como `disabled`, pero se enfoca, se lee y el clic llega, para que quien lo usa muestre qué falta (el «Crear regla» de
   * una regla incompleta marca lo que falta y lleva el foco ahí). Con el foco del teclado se ve entero: al 40 % el anillo del foco quedaría casi invisible.
   */
  disabledFocusable?: boolean
}

const FILLED: Record<ButtonColor, string> = {
  brand: 'bg-primary text-primary-foreground hover:bg-primary-hover',
  danger: 'bg-destructive text-white hover:brightness-110',
  success: 'bg-success-solid text-white hover:brightness-110',
  confirm: 'bg-primary text-primary-foreground hover:bg-success-solid hover:text-white',
}

/** Lavanda: relleno violeta oscuro con texto blanco; al pasar el mouse se aclara. */
const QUIET: Record<ButtonColor, string> = {
  brand: 'bg-lavender text-foreground hover:bg-lavender-hover',
  danger: 'bg-danger/20 text-white hover:bg-danger/30',
  success: 'bg-success/20 text-success-soft hover:bg-success/30',
  confirm: 'bg-lavender text-foreground hover:bg-success/30',
}

const GHOST: Record<ButtonColor, string> = {
  brand: 'bg-transparent text-foreground hover:bg-tint/10',
  danger: 'bg-transparent text-danger-soft hover:bg-danger/12',
  success: 'bg-transparent text-success-soft hover:bg-success/12',
  confirm: 'bg-transparent text-foreground hover:bg-success/12',
}

const ON_BRAND: Record<ButtonColor, string> = {
  brand: 'bg-lavender-light text-primary hover:bg-white',
  danger: 'bg-lavender-light text-primary hover:bg-white',
  success: 'bg-lavender-light text-primary hover:bg-white',
  confirm: 'bg-lavender-light text-primary hover:bg-white',
}

/**
 * Sin relleno y con un borde fino claro: se ve como botón sobre una tarjeta (la lavanda queda a 1,08:1 del fondo de la tarjeta) sin sumar un bloque de color por tarjeta.
 * Al apuntarlo (mouse o teclado) el borde, el texto y el ícono se encienden en lima, como el borde de la tarjeta. Como `onBrand`, no cambia con `color`.
 */
const OUTLINE_LOOK = 'border border-tint/45 bg-transparent text-foreground hover:border-info/80 hover:text-info-soft focus-visible:border-info/80 focus-visible:text-info-soft'
/** `danger`: lo que cierra algo sin borrarlo («Terminar turno» del duelo automático): sobre la caja levantada, con borde rojo de 2 px; al apuntarlo, el rojo tiñe el fondo. */
const OUTLINE: Record<ButtonColor, string> = {
  brand: OUTLINE_LOOK,
  danger: 'border-2 border-danger-soft bg-surface-raised text-foreground hover:bg-danger/12 focus-visible:bg-danger/12',
  success: OUTLINE_LOOK,
  confirm: OUTLINE_LOOK,
}

const COLORS = { primary: FILLED, secondary: QUIET, tertiary: GHOST, onBrand: ON_BRAND, outline: OUTLINE } as const

const ICON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 18, lg: 20 }

const buttonStyle = variants({
  // El rebote al tocar (`feel-press`, «Impacto Ligero»): 90 % → 108 % → 100 %. Los grandes se hunden menos (la pasada es proporcional): en uno ancho, 8 % serían 12 px de cada lado.
  base: 'feel-press inline-flex max-w-full shrink-0 items-center justify-center gap-2 font-semibold leading-tight focus-visible:outline-none focus-visible:shadow-focus disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none',
  variants: {
    size: {
      sm: 'min-h-9 rounded-control px-4 py-1.5 text-body pointer-coarse:min-h-11',
      md: 'min-h-11 rounded-control px-5 py-2 text-body',
      lg: 'min-h-12.5 rounded-card px-6 py-2.5 text-lead',
    },
  },
  defaults: { size: 'md' },
})

export function Button({
  variant = 'secondary',
  size = 'md',
  color = 'brand',
  fullWidth = false,
  icon,
  iconEnd,
  disabledFocusable = false,
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const iconSize = ICON_SIZE[size]

  return (
    <button
      type={type}
      aria-disabled={disabledFocusable || undefined}
      className={cx(buttonStyle({ size }, COLORS[variant][color]), fullWidth ? 'w-full [--feel-hundido:0.96]' : size === 'lg' && '[--feel-hundido:0.94]', disabledFocusable && 'opacity-40 focus-visible:opacity-100', className)}
      {...props}
    >
      {icon ? <Icon name={icon} size={iconSize} className="shrink-0" /> : null}
      {children}
      {iconEnd ? <Icon name={iconEnd} size={iconSize} className="shrink-0" /> : null}
    </button>
  )
}

/**
 * Lo que se aprieta en la calculadora de vidas: sin retardo táctil, sin el resaltado gris del celular y con respuesta inmediata (se hunde al 96 % mientras se aprieta; no rebota como
 * `Button`). Sin radio ni color: lo ponen la tecla (`KeyButton`) o la pieza de la calculadora que lo usa (el panel de cada duelista, el dado y la moneda).
 */
export const PRESSABLE =
  'touch-manipulation select-none font-semibold transition-[background-color,transform,color] duration-100 focus-visible:outline-none focus-visible:shadow-focus active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-35 [-webkit-tap-highlight-color:transparent]'

/**
 * lavender: la tecla de siempre (los dígitos, Borrar, volver, Registro) · primary: la que aplica, en violeta («=», Calcular) · danger y success: el «−» y el «+» llenos de los contadores ·
 * danger-tint y success-tint: la operación elegida del teclado (el «−» y el «+» con `aria-pressed`), teñida con su tono y la letra clara de ese tono · quiet: sin relleno y en lila, se
 * sombrea al apretarla (Reiniciar y Deshacer, entre las dos vidas). El color va siempre por `fill`, nunca por `className`: dos `bg-*` en la misma tecla los decide el orden de la hoja.
 */
export type KeyFill = 'lavender' | 'primary' | 'danger' | 'success' | 'danger-tint' | 'success-tint' | 'quiet'

const KEY_FILL: Record<KeyFill, string> = {
  lavender: 'bg-lavender text-foreground active:bg-lavender-hover',
  primary: 'bg-primary text-primary-foreground active:bg-primary-hover',
  danger: 'bg-danger text-foreground active:bg-danger/80',
  success: 'bg-success-solid text-foreground active:bg-success-solid/80',
  'danger-tint': 'bg-danger/25 text-danger-soft active:bg-danger/35',
  'success-tint': 'bg-success/20 text-success-soft active:bg-success/30',
  quiet: 'text-muted active:bg-tint/12',
}

/**
 * La tecla de la calculadora de vidas, como el teclado de Neuron: recta (`rounded-none`), grande y llena (`PRESSABLE`). Toma el tamaño de su celda (la grilla del teclado, la fila de abajo del
 * marcador): no tiene `size`; el alto mínimo (44 px: `min-h-11`), el tamaño de la letra y el acomodo del contenido los pone quien la usa. No es un `Button`: ése es la acción de un formulario o un
 * diálogo, con radio, aire propio y el rebote de `feel-press`. Muestra: «KeyButton · la calculadora de vidas» del catálogo.
 */
export function KeyButton({ fill = 'lavender', className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { fill?: KeyFill }) {
  return <button type={type} className={cx(PRESSABLE, 'rounded-none', KEY_FILL[fill], className)} {...props} />
}

/** choice: lavanda; la elegida (`aria-pressed`), violeta · filter: un filtro puesto, violeta con su X; se toca para quitarlo. */
export type ChipKind = 'choice' | 'filter'

const CHIP: Record<ChipKind, string> = { choice: choiceChip, filter: filterChip }

/**
 * La pastilla que se toca, con las clases de `ui/surfaces.ts` (`choiceChip`, `filterChip`). No es un `Button`: no rebota (`feel-press`), y su forma la dice lo que es (el radio de los
 * controles para elegir, la píldora para un filtro puesto). `choice` no tiene alto, aire ni letra: los pone quien la usa (las salidas de «No encontramos cartas», las búsquedas recientes);
 * `filter` trae los suyos (44 px con el dedo). Varias opciones de un mismo filtro van en `FilterChips`, no sueltas. Muestra: «Pastillas de selección» del catálogo.
 */
export function ChipButton({ kind = 'choice', className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ChipKind }) {
  return <button type={type} className={cx(CHIP[kind], className)} {...props} />
}
