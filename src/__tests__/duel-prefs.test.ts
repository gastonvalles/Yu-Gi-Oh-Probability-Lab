import { describe, expect, it } from 'vitest'

import { DEFAULT_PREFS, PREFS_KEY, pickRoom, readPrefs, writePrefs, type DuelPrefs } from '../app/duel-prefs'
import type { PublicRoom } from '../app/duel-relay-rules'

const memory = () => {
  const data = new Map<string, string>()

  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) } as unknown as Storage
}

const room = (code: string, patch: Partial<PublicRoom> = {}): PublicRoom => ({ code, host: code, match: false, siding: false, format: 'tcg', limitMin: 50, createdAt: 1000, ...patch })

describe('las reglas que se recuerdan', () => {
  it('sin nada guardado valen las de siempre: TCG, 50 minutos, un solo duelo', () => {
    expect(DEFAULT_PREFS).toEqual({ limitMin: 50, turnLimit: true, turnMin: 7, turnBonusMin: 3, format: 'tcg', match: false, siding: false, genesysCap: 100 })
    expect(readPrefs(memory)).toEqual(DEFAULT_PREFS)
  })

  it('el límite por turno se recuerda aunque esté apagado, y lo guardado que no vale (minutos fuera de rango) vuelve a los de siempre', () => {
    const storage = memory()

    storage.setItem(PREFS_KEY, JSON.stringify({ turnLimit: false, turnMin: 12, turnBonusMin: 4 }))
    expect(readPrefs(() => storage)).toMatchObject({ turnLimit: false, turnMin: 12, turnBonusMin: 4 })

    storage.setItem(PREFS_KEY, JSON.stringify({ turnLimit: true, turnMin: 0, turnBonusMin: 99 }))
    expect(readPrefs(() => storage)).toMatchObject({ turnLimit: true, turnMin: 7, turnBonusMin: 3 })

    storage.setItem(PREFS_KEY, JSON.stringify({ turnMin: 'mucho' }))
    expect(readPrefs(() => storage)).toMatchObject({ turnLimit: true, turnMin: 7, turnBonusMin: 3 })
  })

  it('lo que se guarda vuelve igual; el siding sólo vale en un Match', () => {
    const storage = memory()
    const prefs: DuelPrefs = { limitMin: 0, turnLimit: false, turnMin: 10, turnBonusMin: 2, format: 'genesys', match: true, siding: true, genesysCap: 80 }

    writePrefs(prefs, () => storage)
    expect(readPrefs(() => storage)).toEqual(prefs)

    writePrefs({ ...prefs, match: false }, () => storage)
    expect(readPrefs(() => storage)).toMatchObject({ match: false, siding: false })
  })

  it('lo guardado que no se entiende (otra versión, otra persona) se revisa campo por campo', () => {
    const storage = memory()

    storage.setItem(PREFS_KEY, JSON.stringify({ limitMin: 40, format: 'otro', match: 'si', siding: true, genesysCap: 9 }))
    expect(readPrefs(() => storage)).toEqual(DEFAULT_PREFS)
    storage.setItem(PREFS_KEY, '{no es json')
    expect(readPrefs(() => storage)).toEqual(DEFAULT_PREFS)
    storage.setItem(PREFS_KEY, '[]')
    expect(readPrefs(() => storage)).toEqual(DEFAULT_PREFS)
    expect(readPrefs(() => { throw new Error('sin almacenamiento') })).toEqual(DEFAULT_PREFS)
    expect(() => writePrefs(DEFAULT_PREFS, () => { throw new Error('cuota') })).not.toThrow()
  })
})

describe('la sala a la que entra «Jugar ahora»', () => {
  it('sólo del mismo formato y del mismo tipo: no se entra a una mejor de 3 sin saberlo, ni a otro formato', () => {
    expect(pickRoom([room('A', { format: 'edison' }), room('B', { match: true })], DEFAULT_PREFS)).toBeNull()
    expect(pickRoom([], DEFAULT_PREFS)).toBeNull()
    expect(pickRoom([room('A', { match: true })], { ...DEFAULT_PREFS, match: true })?.code).toBe('A')
  })

  it('entre las compatibles, la del reloj elegido; y si empatan, la que hace más que espera', () => {
    expect(pickRoom([room('A', { limitMin: 0 }), room('B', { limitMin: 50, createdAt: 3000 }), room('C', { limitMin: 50, createdAt: 2000 })], DEFAULT_PREFS)?.code).toBe('C')
    expect(pickRoom([room('A', { limitMin: 0 }), room('B', { limitMin: 40 })], DEFAULT_PREFS)).not.toBeNull()
    expect(pickRoom([room('A', { limitMin: 0 }), room('B', { limitMin: 50 })], { ...DEFAULT_PREFS, limitMin: 0 })?.code).toBe('A')
  })

  it('sólo del mismo modo: con manual nunca entra a una automática, y al revés; una sala que no dice su modo no sirve, y sin el dato (un relay de antes) no se filtra', () => {
    const rooms = [room('A', { auto: true, createdAt: 1 }), room('M', { auto: false, createdAt: 2 }), room('X', { auto: null, createdAt: 0 })]

    expect(pickRoom(rooms, DEFAULT_PREFS, false)?.code).toBe('M')
    expect(pickRoom(rooms, DEFAULT_PREFS, true)?.code).toBe('A')
    expect(pickRoom([room('A', { auto: true }), room('X', { auto: null })], DEFAULT_PREFS, false)).toBeNull()
    expect(pickRoom([room('M', { auto: false })], DEFAULT_PREFS, true)).toBeNull()
    expect(pickRoom([room('V')], DEFAULT_PREFS, true)?.code).toBe('V')
  })

  it('en Genesys, sólo una sala con el mismo tope de puntos (si no, el deck de uno no valdría en la del otro); sin tope en la sala, vale el oficial de 100', () => {
    const prefs = { ...DEFAULT_PREFS, format: 'genesys' as const, genesysCap: 80 }

    expect(pickRoom([room('A', { format: 'genesys' }), room('B', { format: 'genesys', genesysCap: 100 })], prefs)).toBeNull()
    expect(pickRoom([room('A', { format: 'genesys' }), room('B', { format: 'genesys', genesysCap: 80 })], prefs)?.code).toBe('B')
    expect(pickRoom([room('A', { format: 'genesys' })], { ...prefs, genesysCap: 100 })?.code).toBe('A')
  })
})
