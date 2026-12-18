import { animate } from 'motion/mini'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { MarkSpot } from '../../app/auto/field-marks'
import { bezier, EASE_SNAP, UI_ANIMATION_MS, prefersReducedMotion } from '../../app/motion'
import { t } from '../../i18n'

interface Line {
  x1: number
  y1: number
  x2: number
  y2: number
}

/**
 * Las zonas anuladas y los equipos sobre la mesa del duelo automático (#71, la hoja que aprobó Gastón el 2026-12-18), cada cosa en el `gridArea` de su casilla:
 * - la zona anulada, con el borde rojo punteado, el rayado y la señal de prohibido (entra con su opacidad);
 * - la ficha de un equipo (un eslabón y cuántos equipos lleva esa carta) en la carta equipada y en su monstruo, que entra con `anim-pop`;
 * - con el mouse encima de una de las dos (o al tocarla, o con el foco), la línea punteada que las une: crece desde la carta equipada (sólo aparece, con el movimiento reducido).
 * La línea se mide con `offset*` desde la capa que la contiene (lo que mide la grilla, sin la inclinación de la vista 3D, que también se la aplica a la línea).
 */
export function FieldMarks({ off, equips }: { off: readonly string[]; equips: readonly { card: MarkSpot; target: MarkSpot }[] }) {
  const layer = useRef<HTMLSpanElement | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const counts = new Map<string, number>()

  for (const { card, target } of equips) {
    counts.set(card.area, (counts.get(card.area) ?? 0) + 1)
    counts.set(target.area, (counts.get(target.area) ?? 0) + 1)
  }
  const areas = [...new Set([...off, ...counts.keys()])]

  useEffect(() => {
    const box = layer.current
    const grid = box?.parentElement

    if (!box || !grid || !equips.length) return
    const center = (area: string) => {
      const cell = grid.querySelector<HTMLElement>(`[data-mark-area="${area}"]`)

      return cell ? [cell.offsetLeft - box.offsetLeft + cell.offsetWidth / 2, cell.offsetTop - box.offsetTop + cell.offsetHeight / 2] : null
    }
    let shown: string | null = null
    // La carta que se señala (`mine:<id>` o `theirs:<id>`) y, si es de un equipo, las líneas a sus compañeras; dentro de la misma carta no se vuelven a dibujar.
    const show = (event: Event) => {
      const card = (event.target as Element).closest?.<HTMLElement>('[data-card-id],[data-rival-card-id]')
      const key = card ? (card.dataset.cardId ? `mine:${card.dataset.cardId}` : `theirs:${card.dataset.rivalCardId}`) : null

      if (key === shown) return
      shown = key
      setLines(
        equips.flatMap(({ card: from, target }) => {
          const [a, b] = key && (from.key === key || target.key === key) ? [center(from.area), center(target.area)] : []

          return a && b ? [{ x1: a[0]!, y1: a[1]!, x2: b[0]!, y2: b[1]! }] : []
        }),
      )
    }
    const over = (event: PointerEvent) => event.pointerType !== 'touch' && show(event)
    const down = (event: PointerEvent) => event.pointerType === 'touch' && show(event)
    const leave = () => {
      shown = null
      setLines([])
    }

    grid.addEventListener('pointerover', over)
    grid.addEventListener('pointerdown', down)
    grid.addEventListener('pointerleave', leave)
    grid.addEventListener('focusin', show)
    return () => {
      grid.removeEventListener('pointerover', over)
      grid.removeEventListener('pointerdown', down)
      grid.removeEventListener('pointerleave', leave)
      grid.removeEventListener('focusin', show)
    }
  }, [equips])

  useLayoutEffect(() => {
    for (const line of layer.current?.querySelectorAll('line') ?? []) {
      if (typeof line.animate === 'function') animate(line, prefersReducedMotion() ? { opacity: [0, 1] } : { opacity: [0, 1], scale: [0, 1] }, { duration: UI_ANIMATION_MS / 1000, ease: bezier(EASE_SNAP) })
    }
  }, [lines])

  return (
    <>
      {areas.map((area) => {
        const count = counts.get(area)

        return (
          <span key={area} data-mark-area={area} className="pointer-events-none relative z-7" style={{ gridArea: area }}>
            {off.includes(area) ? (
              <span role="img" aria-label={t('duel.zone.off')} data-anim-ms={UI_ANIMATION_MS} className="absolute inset-0 grid place-items-center rounded-md border-2 border-dashed border-danger-soft bg-[repeating-linear-gradient(135deg,rgb(var(--danger-soft-rgb)/0.3)_0_5px,transparent_5px_11px)] anim-fx-frame-in">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[30%] max-w-6 fill-none stroke-danger-soft stroke-[2.4] [stroke-linecap:round]">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M5.6 18.4 18.4 5.6" />
                </svg>
              </span>
            ) : null}
            {count ? (
              <span role="img" aria-label={t('duel.equip.chip', { count })} className="absolute -bottom-1.5 -left-1.5 flex h-4.5 items-center gap-px rounded-full bg-background/92 pl-0.5 pr-1 text-micro font-extrabold leading-none text-foreground ring-1 ring-chain-metal anim-pop motion-reduce:anim-fx-frame-in">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3 fill-none stroke-chain-metal stroke-[2.4] [stroke-linecap:round]">
                  <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
                </svg>
                {count}
              </span>
            ) : null}
          </span>
        )
      })}
      <span ref={layer} aria-hidden="true" className="pointer-events-none relative z-7" style={{ gridArea: '1 / 1 / -1 / -1' }}>
        <svg className="absolute inset-0 h-full w-full overflow-visible">
          {lines.map((line, index) => (
            <line key={index} {...line} className="stroke-chain-metal stroke-[2.5] [stroke-dasharray:2_5] [stroke-linecap:round]" style={{ transformBox: 'view-box', transformOrigin: `${line.x1}px ${line.y1}px` }} />
          ))}
        </svg>
      </span>
    </>
  )
}
