import { useRef } from 'react'

import type { ArtChoice } from '../../app/use-card-art-options'
import { useWheelRow } from '../../app/use-wheel-row'
import { t } from '../../i18n'
import { CardArt } from '../CardArt'
import { cx } from '../ui/cx'

interface CardArtPickerProps {
  arts: readonly ArtChoice[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** La imagen de YGOPRODeck de la carta: si el escaneo de una impresión no existe, la miniatura muestra ésta y no unas iniciales. */
  fallbackUrl?: string | null
  /** En fila (bajo la carta) o en columna (al costado). */
  direction?: 'row' | 'column'
  className?: string
}

/**
 * Las miniaturas de los artes de la carta (los de YGOPRODeck y el escaneo de cada impresión, donde están las overframe, las de arte extendido y las
 * alternativas): tocar una cambia el arte grande; el nombre de la impresión sale al dejar el mouse encima.
 * Con un solo arte no se muestra nada. Sale siempre afuera de la carta que se inclina en 3D, para que no se mueva con ella.
 * Si son más de los que entran, la tira scrollea. En fila (bajo la carta) con su barra fina a la vista, para que se note y se pueda arrastrar con el mouse,
 * y se centra sólo mientras entra, con `auto` en los márgenes de las puntas: con `justify-center` las primeras quedarían cortadas a la izquierda, sin forma
 * de llegar a ellas; con el mouse, la rueda la recorre de costado. En columna (al costado de la carta, en una franja de 2.5 rem) la barra va escondida: una
 * barra de verdad le come el ancho a las miniaturas y las tapa; se recorre con el dedo o con la rueda. **Tiene el alto de la carta y nada más:** en columna
 * es `absolute inset-0` dentro de una caja `relative` del alto de la carta (quien la usa la pone), así sus miniaturas no cuentan para el alto de la fila (si
 * contaran, con once artes la fila medía 640 px y la carta, que se calcula con lo que queda de la pantalla, se achicaba) y lo que no entra se recorre por dentro.
 * Con el mouse también se recorre arrastrando (como con el dedo): sin eso, en una ventana angosta o con el celular emulado no quedaba cómo moverla, y el
 * clic que deja el arrastre caía en el fondo del detalle y lo cerraba.
 */
export function CardArtPicker({ arts, selectedId, onSelect, fallbackUrl = null, direction = 'row', className }: CardArtPickerProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const grab = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const single = arts.length < 2

  useWheelRow(listRef, direction === 'row' && !single)

  if (single) {
    return null
  }

  return (
    <div
      ref={listRef}
      role="group"
      aria-label={t('search.arts.label')}
      // Sólo el mouse: el dedo ya scrollea solo. Hasta pasar los 6 px es un clic común (elegir la miniatura); después, un arrastre.
      onPointerDown={(event) => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return

        const list = event.currentTarget

        grab.current = { x: event.clientX, y: event.clientY, left: list.scrollLeft, top: list.scrollTop, moved: false }
      }}
      onPointerMove={(event) => {
        const start = grab.current

        if (!start || event.buttons !== 1) return

        const dx = event.clientX - start.x
        const dy = event.clientY - start.y

        if (!start.moved) {
          if (Math.hypot(dx, dy) < 6) return

          start.moved = true
          event.currentTarget.setPointerCapture(event.pointerId)
        }

        event.currentTarget.scrollLeft = start.left - dx
        event.currentTarget.scrollTop = start.top - dy
      }}
      // El clic llega justo después de soltar: se traga y recién entonces se olvida el arrastre.
      onPointerUp={() => void setTimeout(() => (grab.current = null))}
      onPointerCancel={() => void setTimeout(() => (grab.current = null))}
      onClickCapture={(event) => {
        if (grab.current?.moved) {
          event.stopPropagation()
          event.preventDefault()
        }
      }}
      className={cx(
        'flex gap-1.5 overflow-auto overscroll-contain p-0.5',
        // En columna llena la caja que la contiene (la del alto de la carta): así no aporta alto a la fila y, con muchos artes, scrollea por dentro.
        // Con el dedo la galería sale 2 px a cada lado de la franja (y el relleno la devuelve a su lugar) para que entre la zona tocable de 44 px de cada miniatura: no mueve nada.
        direction === 'column' ? 'absolute inset-0 flex-col overflow-x-hidden pointer-coarse:-inset-x-0.5 pointer-coarse:px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden' : 'flex-row [&>:first-child]:ml-auto [&>:last-child]:mr-auto',
        className,
      )}
    >
      {arts.map((art, index) => {
        const selected = (selectedId ?? arts[0]!.id) === art.id

        return (
          <button
            key={art.id}
            type="button"
            aria-pressed={selected}
            title={art.label || undefined}
            aria-label={t('search.arts.pick', { n: index + 1, count: arts.length })}
            className={cx(
              // Con el dedo la zona tocable llega a 44 px de ancho (`touch-area`) sin agrandar la miniatura; el recorte de la imagen va en su propia caja porque un `overflow` del botón recortaría esa zona.
              'relative aspect-[421/614] w-9 shrink-0 rounded-tag border bg-input p-0 transition-[border-color,box-shadow] duration-150 pointer-coarse:touch-area focus-visible:outline-none focus-visible:shadow-focus',
              // La que no está elegida se apaga sólo en la imagen (`opacity` de la `img`, que ya la anima): sin imagen, las iniciales quedan en su color (con el botón al 70 %, 4,2:1).
              selected ? 'border-success shadow-[0_0_8px_rgb(var(--success-rgb)/0.55)]' : 'border-tint/25 hover:border-tint/60 [&_img]:opacity-70 hover:[&_img]:opacity-100',
            )}
            onClick={(event) => {
              // Está encima del fondo del detalle (que al tocarlo desagranda la carta): acá sólo se cambia de arte.
              event.stopPropagation()
              onSelect(art.id)
            }}
          >
            <span className="block size-full overflow-hidden rounded-[inherit]">
              <CardArt remoteUrl={art.imageUrlSmall ?? art.imageUrl} fallbackUrl={fallbackUrl} name="" className="block h-full w-full object-cover" />
            </span>
          </button>
        )
      })}
    </div>
  )
}
