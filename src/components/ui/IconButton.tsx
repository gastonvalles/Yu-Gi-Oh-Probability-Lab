import type { ButtonHTMLAttributes, ComponentProps } from 'react'

import { cx, variants } from './cx'
import { Icon } from './Icon'

type IconButtonSize = 'sm' | 'md' | 'lg'

/**
 * Los botones que son sólo un ícono no llevan fondo y son siempre blancos: el aviso de que se pueden tocar es que el ícono se pone lima
 * al pasar el mouse, y lima se queda mientras el botón está seleccionado (`aria-pressed`, `aria-selected` o `data-active`); un poco menos
 * de opacidad al apretar, y rebota como todo botón (`feel-press`); el foco lleva el aro de siempre. El tono sólo cambia el tamaño y la forma:
 * raised: el de las barras de herramientas (por defecto) · close: la X de los encabezados · ghost: el de las zonas del deck (papelera, ordenar) ·
 * flat: el grande de la práctica · outline: redondo con borde, que también se enciende en lima (cambiar A y B en Comparar) · tile: el de la mesa (el + y la fase del campo, la fila de abajo
 * del duelo), en una caja oscura de 44 px con un borde fino que se vuelve lima si está prendido (`aria-pressed`, `data-active`: la fase en tu turno); apagado, el ícono o la sigla en lila (se sigue leyendo).
 * Con su nombre debajo es `TileButton`.
 * primary y play son la excepción: redondos y con relleno, la acción principal de una barra: primary, violeta (enviar un mensaje); play, lima (reproducir un replay: la lima es lo que se toca, como el botón de la fase de ahora).
 * swatch: un círculo que es su color (`style={{ backgroundColor }}`; el color del ícono lo pone quien lo usa, para que contraste): el color de una fila de tier list. El elegido (`aria-pressed`) lleva el aro lima.
 */
type IconButtonTone = 'raised' | 'close' | 'ghost' | 'flat' | 'outline' | 'tile' | 'primary' | 'play' | 'swatch'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: IconButtonSize
  tone?: IconButtonTone
}

const BASE =
  'feel-press inline-flex shrink-0 items-center justify-center p-0 focus-visible:outline-none focus-visible:shadow-focus [&_svg]:block'

/** Lo común de los que van sin fondo: ícono blanco que se pone lima al pasar el mouse o al estar seleccionado, más tenue al apretar o si está deshabilitado. */
const BARE =
  'bg-transparent text-white hover:text-info aria-pressed:text-info aria-selected:text-info data-[active=true]:text-info active:opacity-70 disabled:pointer-events-none disabled:opacity-40'

/** La caja de la mesa (`tile` y `TileButton`): el borde fino está siempre, así prenderlo sólo le cambia el color (nada se corre) y se ve también sobre un panel del color de la caja (la línea de fases). */
const TILE_BOX = 'rounded-card border border-border bg-card-background [&_svg]:stroke-[1.5]'

const SIZES: Record<IconButtonTone, Record<IconButtonSize, string>> = {
  raised: { sm: 'size-9 pointer-coarse:size-11 [&_svg]:size-4', md: 'size-10 pointer-coarse:size-11 [&_svg]:size-[1.125rem]', lg: 'size-11 [&_svg]:size-5' },
  // En táctil los chicos crecen a 44 px (área mínima recomendada) sin cambiar el ícono.
  close: { sm: 'size-8 pointer-coarse:size-11 [&_svg]:size-4', md: 'size-9 pointer-coarse:size-11 [&_svg]:size-[1.125rem]', lg: 'size-10 pointer-coarse:size-11 [&_svg]:size-5' },
  ghost: { sm: 'size-8 pointer-coarse:size-11 [&_svg]:size-4', md: 'size-10 pointer-coarse:size-11 [&_svg]:size-5', lg: 'size-10 pointer-coarse:size-11 [&_svg]:size-5' },
  flat: { sm: 'size-11 [&_svg]:size-6', md: 'size-12 [&_svg]:size-7', lg: 'size-12 [&_svg]:size-7' },
  outline: { sm: 'size-9 pointer-coarse:size-11 [&_svg]:size-4', md: 'size-10 pointer-coarse:size-11 [&_svg]:size-[1.125rem]', lg: 'size-12 [&_svg]:size-5' },
  tile: { sm: 'size-11 [&_svg]:size-5', md: 'size-11 [&_svg]:size-5', lg: 'size-12 [&_svg]:size-6' },
  primary: { sm: 'size-10 pointer-coarse:size-11 [&_svg]:size-[1.125rem]', md: 'size-12 [&_svg]:size-5', lg: 'size-14 [&_svg]:size-6' },
  play: { sm: 'size-10 pointer-coarse:size-11 [&_svg]:size-[1.125rem]', md: 'size-12 [&_svg]:size-5', lg: 'size-14 [&_svg]:size-6' },
  swatch: { sm: 'size-8 pointer-coarse:size-11 [&_svg]:size-4', md: 'size-10 pointer-coarse:size-11 [&_svg]:size-[1.125rem]', lg: 'size-11 [&_svg]:size-5' },
}

const toneStyle = variants({
  base: BASE,
  variants: {
    tone: {
      raised: cx('rounded-control', BARE),
      close: cx('rounded-full', BARE),
      ghost: cx('rounded-control', BARE),
      flat: cx('rounded-full [&_svg]:stroke-[1.3]', BARE),
      outline: cx('rounded-full border border-tint/30 hover:border-info/80', BARE),
      tile: cx(
        TILE_BOX,
        'text-white hover:text-info aria-expanded:text-info aria-pressed:border-info aria-pressed:text-info data-[active=true]:border-info data-[active=true]:text-info active:opacity-70 disabled:pointer-events-none disabled:text-muted',
      ),
      primary: 'rounded-full bg-primary text-primary-foreground hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none',
      play: 'rounded-full bg-primary text-white hover:brightness-110 disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none',
      swatch: 'rounded-full active:opacity-70 disabled:pointer-events-none disabled:opacity-40 aria-pressed:shadow-focus',
    },
  },
  defaults: { tone: 'raised' },
})

export function IconButton({ size = 'md', tone = 'raised', className = '', type = 'button', ...props }: IconButtonProps) {
  return <button type={type} className={cx(toneStyle({ tone }, SIZES[tone][size]), className)} {...props} />
}

/**
 * La caja de la mesa (`tile`, de 40 px) con su nombre debajo: la botonera de «Jugar solo automático» (Automático, Cadena, Pasos, Opciones) y la línea de fases. Se toca todo el botón (56 × 56) y el estado lo
 * dicen la caja y el nombre a la vez: blancos en reposo, lima al apuntarlo, y lima con el borde lima si está prendido (`aria-pressed`) o es el de ahora (`aria-current`); apagado pero enfocable
 * (`aria-disabled`, «Todavía no»), en lila. Sin rellenos: en la mesa el violeta lleno es sólo de la acción principal con texto (Listo, Pasar turno). `children`: el ícono o la sigla; `label`, el nombre.
 */
export function TileButton({ label, children, className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      className={cx(
        'feel-press group grid min-w-14 cursor-pointer justify-items-center gap-1 rounded-control border-0 bg-transparent p-0 text-white outline-none focus-visible:shadow-focus hover:not-aria-disabled:text-info aria-pressed:text-info aria-[current=true]:text-info aria-disabled:cursor-default aria-disabled:text-muted active:opacity-70 disabled:pointer-events-none disabled:opacity-40',
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className={cx(TILE_BOX, 'grid size-10 place-items-center transition-colors [&_svg]:size-5 group-aria-pressed:border-info group-aria-[current=true]:border-info group-aria-disabled:border-border-subtle')}>
        {children}
      </span>
      <span aria-hidden="true" className="whitespace-nowrap text-micro font-semibold leading-none">
        {label}
      </span>
    </button>
  )
}

/**
 * El área tocable invisible: un botón sin dibujo propio que cubre su caja (`absolute inset-0`) sobre el arte de una carta o la miniatura de un video. Lo que se ve es lo de abajo, o lo que
 * lleve adentro (la lupa de «Ver carta», el ▶ del video); del botón sólo se ve el foco (`shadow-focus`, con el radio de los controles que el reset le da a todo `<button>`, o el que le pase
 * quien lo usa). No rebota ni cambia de color: `feel-press` achicaría la carta o el video (por eso no es un `IconButton`); el hover, la opacidad y la capa (`z-*`) los pone quien lo usa.
 * - **Props:** las de un `<button>` (`type="button"` de fábrica). Sin texto propio: siempre con `aria-label` (y `title`, si al apuntarlo conviene decir qué hace).
 * - **Hacer:** ponerlo adentro de una caja `relative` del tamaño de lo que se toca. **No hacer:** usarlo para un botón que se ve (va `Button` o `IconButton`).
 * - **Usos:** «Ver carta» sobre la miniatura de un cartel y de la ficha (`auto/AutoPanel.tsx`, `probability/CardSheet.tsx`), marcar o abrir una carta del rival (`duel/DuelTable.tsx`) y
 *   reproducir un replay (`replays/VideoPlayer.tsx`) o abrirlo desde su miniatura (`replays/ReplaysScreen.tsx`, `replays/LiveStreams.tsx`: la caja `relative aspect-video` da la forma y el
 *   `HitArea` recorta la imagen con `overflow-hidden`). Muestra: «HitArea · el área tocable invisible» del catálogo.
 * - **`layout="flow"`:** el mismo botón sin dibujo, pero en el flujo y del tamaño de lo que lleva adentro (alineado a la izquierda): el título y los datos de un replay, contra quién en
 *   la barra de Solo, el encabezado que pliega una sección del Lab, una carta de una grilla, el «Borrar» de las búsquedas recientes. Su nombre es su texto (el `aria-label`, sólo si el
 *   texto no alcanza). El acomodo, el radio, el hover y el alto los pone quien lo usa: **44 px con el dedo** (`min-h-11`, o `pointer-coarse:min-h-11` si con el mouse mide menos).
 *   No es un `Button tertiary`: ése suma alto, aire, hover, radio y el rebote. Muestra: «HitArea flow · el botón de texto sin relleno» del catálogo.
 * - **`layout="bare"`:** el mismo botón sin dibujo y sin acomodo (ni `absolute inset-0` ni `text-left`): el texto queda centrado, como en todo `<button>`, y la posición, el alto y el
 *   dibujo los pone quien lo usa. Para lo que tiene su forma propia y no es ni una capa que cubre ni un texto a la izquierda: los lugares de la barra de abajo del celular
 *   (`shell/MobileTabBar.tsx`), las filas de los menús de la mesa (`probability/MatDialogs.tsx`, centradas o a la izquierda), el asa que minimiza el panel del duelo automático
 *   (`auto/AutoPanel.tsx`), la «Ayuda» de la clasificación. Con el dedo, también 44 px. **No hacer:** usarlo para una acción con caja (va `Button`) ni para un ícono suelto (va
 *   `IconButton`). Muestra: «HitArea bare · el botón sin acomodo» del catálogo.
 */
export function HitArea({ layout = 'cover', className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { layout?: 'cover' | 'flow' | 'bare' }) {
  return <button type={type} className={cx(layout === 'cover' ? 'absolute inset-0' : layout === 'flow' && 'text-left', 'focus-visible:outline-none focus-visible:shadow-focus', className)} {...props} />
}

type CloseButtonProps = Omit<IconButtonProps, 'children'>

export function CloseButton({ tone = 'close', ...props }: CloseButtonProps) {
  return (
    <IconButton {...props} tone={tone}>
      <CloseIcon />
    </IconButton>
  )
}

/** La X del set de íconos, para usarla suelta (chips, campos). */
export function CloseIcon(props: Omit<ComponentProps<typeof Icon>, 'name'>) {
  return <Icon name="x" strokeWidth={2} {...props} />
}
