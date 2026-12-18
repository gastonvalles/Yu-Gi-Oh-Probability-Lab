import type { MatSpot, MatState } from '../practice-mat'
import { spotOf, type CardRef } from './adapter'
import { LOCATION as L } from './protocol'

/**
 * Lo que la mesa del duelo automático dibuja encima de las casillas (#71, aprobada por Gastón el 2026-12-18): las zonas que el núcleo anuló y las cartas de equipo unidas a su
 * monstruo. Todo por área de la grilla de los dos campos (`DUEL_AREAS`: `m1`, `s3`, `fld`, `tm2`, `tfld`, `emz1`…), así no hace falta medir nada para ponerlo en su casilla.
 */

type Side = CardRef['side']

/** El área de una casilla: las del rival llevan una `t` delante; las Zonas Extra son compartidas y, vista desde acá, la 0 del rival es la de la derecha. */
export function areaOf(side: Side, zone: MatSpot, index: number): string {
  if (zone === 'emz') return `emz${side === 'mine' ? index + 1 : 2 - index}`
  return `${side === 'mine' ? '' : 't'}${zone === 'field' ? 'fld' : `${zone === 'mz' ? 'm' : 's'}${index + 1}`}`
}

/** Las casillas anuladas (`AutoOverlay.disabled`, desde tu asiento: un bit por casilla, como en `select_place`), por área. */
export function offAreas(mask: number): string[] {
  const areas: string[] = []

  for (let bit = 0; bit < 32; bit++) {
    const spot = (mask >>> bit) & 1 ? spotOf((bit >> 3) % 2 === 0 ? L.MZONE : L.SZONE, bit & 7) : null

    if (spot) areas.push(areaOf(bit < 16 ? 'mine' : 'theirs', spot.zone, spot.index))
  }
  return areas
}

/** Una carta de la mesa: el área de su casilla y su clave (`mine:<id>` o `theirs:<id>`, el id con el que la dibuja su mesa). */
export interface MarkSpot {
  area: string
  key: string
}

function spotIn(state: MatState, side: Side, id: string): string | null {
  for (const zone of ['mz', 'emz', 'st'] as const) {
    const index = state[zone].findIndex((placed) => placed?.id === id)

    if (index >= 0) return areaOf(side, zone, index)
  }
  return state.field?.id === id ? areaOf(side, 'field', 0) : null
}

/** Cada carta de equipo y su monstruo, en las mesas que se ven: si alguna de las dos todavía no llegó a su casilla (la mesa va a su ritmo), no se dibuja. */
export function equipSpots(equips: readonly { card: CardRef; target: CardRef }[], states: Readonly<Record<Side, MatState>>): { card: MarkSpot; target: MarkSpot }[] {
  return equips.flatMap(({ card, target }) => {
    const from = spotIn(states[card.side], card.side, card.id)
    const to = spotIn(states[target.side], target.side, target.id)

    return from && to ? [{ card: { area: from, key: `${card.side}:${card.id}` }, target: { area: to, key: `${target.side}:${target.id}` } }] : []
  })
}
