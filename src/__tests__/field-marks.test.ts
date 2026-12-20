import { describe, expect, it } from 'vitest'

import { areaOf, equipSpots, offAreas } from '../app/auto/field-marks'
import { createMatState, type MatState } from '../app/practice-mat'

const placed = (id: string) => ({ id, pos: 'atk' as const, counters: 0, materials: [] })

function table(fill: (state: MatState) => void): MatState {
  const state = createMatState([], [], 0)

  fill(state)
  return state
}

describe('areaOf', () => {
  it('nombra las casillas de los dos campos como la grilla del duelo', () => {
    expect(areaOf('mine', 'mz', 0)).toBe('m1')
    expect(areaOf('mine', 'st', 4)).toBe('s5')
    expect(areaOf('mine', 'field', 0)).toBe('fld')
    expect(areaOf('theirs', 'mz', 2)).toBe('tm3')
    expect(areaOf('theirs', 'st', 0)).toBe('ts1')
    expect(areaOf('theirs', 'field', 0)).toBe('tfld')
  })

  it('las Zonas Extra son compartidas: la 0 del rival es la de la derecha', () => {
    expect(areaOf('mine', 'emz', 0)).toBe('emz1')
    expect(areaOf('mine', 'emz', 1)).toBe('emz2')
    expect(areaOf('theirs', 'emz', 0)).toBe('emz2')
    expect(areaOf('theirs', 'emz', 1)).toBe('emz1')
  })
})

describe('offAreas', () => {
  it('sin bits no hay casillas anuladas', () => {
    expect(offAreas(0)).toEqual([])
  })

  it('lee la máscara desde tu asiento: tus monstruos, Zonas Extra, Mágicas/Trampa y Campo, después las del rival', () => {
    expect(offAreas((1 << 0) | (1 << 5) | (1 << 6) | (1 << 9) | (1 << 13))).toEqual(['m1', 'emz1', 'emz2', 's2', 'fld'])
    expect(offAreas(((1 << 4) | (1 << 5) | (1 << 12) | (1 << 13)) << 16)).toEqual(['tm5', 'emz2', 'ts5', 'tfld'])
  })

  it('ignora los bits que no son casillas', () => {
    expect(offAreas((1 << 7) | (1 << 14) | (1 << 15) | (1 << 31))).toEqual([])
  })
})

describe('equipSpots', () => {
  const mine = table((state) => {
    state.mz[1] = placed('card-1')
    state.st[3] = placed('card-2')
    state.field = placed('card-3')
  })
  const theirs = table((state) => {
    state.emz[0] = placed('rival-1')
    state.st[0] = placed('rival-2')
  })

  it('une la carta de equipo con su monstruo, de los dos lados de la mesa', () => {
    expect(
      equipSpots(
        [
          { card: { side: 'mine', id: 'card-2' }, target: { side: 'mine', id: 'card-1' } },
          { card: { side: 'theirs', id: 'rival-2' }, target: { side: 'mine', id: 'card-1' } },
          { card: { side: 'mine', id: 'card-3' }, target: { side: 'theirs', id: 'rival-1' } },
        ],
        { mine, theirs },
      ),
    ).toEqual([
      { card: { area: 's4', key: 'mine:card-2' }, target: { area: 'm2', key: 'mine:card-1' } },
      { card: { area: 'ts1', key: 'theirs:rival-2' }, target: { area: 'm2', key: 'mine:card-1' } },
      { card: { area: 'fld', key: 'mine:card-3' }, target: { area: 'emz2', key: 'theirs:rival-1' } },
    ])
  })

  it('no dibuja la unión si alguna de las dos cartas todavía no llegó a su casilla', () => {
    expect(
      equipSpots(
        [
          { card: { side: 'mine', id: 'card-9' }, target: { side: 'mine', id: 'card-1' } },
          { card: { side: 'mine', id: 'card-2' }, target: { side: 'theirs', id: 'rival-9' } },
        ],
        { mine, theirs },
      ),
    ).toEqual([])
  })
})
