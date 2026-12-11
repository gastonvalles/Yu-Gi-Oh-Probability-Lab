import { describe, expect, it } from 'vitest'

import { createMatState, type MatAction } from '../app/practice-mat'
import {
  MAX_PRACTICE_SESSION_CHARS,
  PRACTICE_SESSION_KEY,
  clearPracticeSession,
  parsePracticeSession,
  peekPracticeSession,
  practiceDeckKey,
  readPracticeSession,
  writePracticeSession,
} from '../app/practice-session-store'
import type { MatSession } from '../app/use-mat-session'

// La práctica en curso guardada en el navegador (`practice-session-store.ts`): sin DOM, con un almacenamiento en memoria.

/** Un `localStorage` en memoria; `full`: la cuota está llena (setItem tira). */
function memoryStorage({ full = false } = {}): Storage & { items: Map<string, string> } {
  const items = new Map<string, string>()

  return {
    items,
    get length() {
      return items.size
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw new DOMException('quota', 'QuotaExceededError')
      items.set(key, value)
    },
    removeItem: (key: string) => void items.delete(key),
    clear: () => items.clear(),
  }
}

/** Un almacenamiento que no deja ni leer (modo privado de algunos navegadores). */
const brokenStorage = {
  get length(): number {
    throw new Error('no')
  },
  key: () => {
    throw new Error('no')
  },
  getItem: () => {
    throw new Error('no')
  },
  setItem: () => {
    throw new Error('no')
  },
  removeItem: () => {
    throw new Error('no')
  },
  clear: () => {
    throw new Error('no')
  },
} as Storage

const main = ['card-1-1', 'card-1-2', 'card-2-1', 'card-3-1', 'card-4-1', 'card-5-1']
const extra = ['card-9-1']
const KEY = practiceDeckKey(main, extra)
const actions: MatAction[] = [
  { type: 'draw', count: 1 },
  { type: 'place', id: 'card-1-1', zone: 'mz', index: 0, pos: 'atk', how: 'normal' },
]
const session: MatSession = { initial: createMatState(main, extra, 5), actions, cursor: 2, names: { 'card-1-1': 'Ash' }, replay: false, sure: false }

describe('la práctica en curso, guardada', () => {
  it('se guarda con su versión y la huella del deck, y se lee igual para ese deck', () => {
    const storage = memoryStorage()
    writePracticeSession(KEY, session, {}, storage)

    const raw = JSON.parse(storage.items.get(PRACTICE_SESSION_KEY)!) as Record<string, unknown>
    expect(raw).toMatchObject({ v: 1, deckKey: KEY })
    expect(raw.manual).toBeUndefined()
    // `sure: false` no viaja: sólo `true`.
    expect(readPracticeSession(KEY, storage)).toEqual({ v: 1, deckKey: KEY, session: { ...session, sure: undefined } })
    expect(readPracticeSession(KEY, storage)?.session).not.toHaveProperty('sure')
  })

  it('recuerda que se jugaba en la mesa manual', () => {
    const storage = memoryStorage()
    writePracticeSession(KEY, { ...session, sure: true }, { manual: true }, storage)

    expect(peekPracticeSession(storage)).toMatchObject({ manual: true, session: { sure: true } })
  })

  it('la huella no depende del orden y cambia con otras cartas, otra copia o el Extra', () => {
    expect(practiceDeckKey([...main].reverse(), extra)).toBe(KEY)
    expect(practiceDeckKey([...main, 'card-1-3'], extra)).not.toBe(KEY)
    expect(practiceDeckKey(main.map((id) => (id === 'card-5-1' ? 'card-6-1' : id)), extra)).not.toBe(KEY)
    expect(practiceDeckKey(main, [])).not.toBe(KEY)
    // Sólo ids y conteos: nada del nombre del deck ni de quien juega.
    expect(KEY).toMatch(/^\d+\.\d+\.[0-9a-z]+$/)
  })

  it('con otro deck no se retoma: se borra', () => {
    const storage = memoryStorage()
    writePracticeSession(KEY, session, {}, storage)

    expect(readPracticeSession(practiceDeckKey(main.slice(1), extra), storage)).toBeNull()
    expect(storage.items.has(PRACTICE_SESSION_KEY)).toBe(false)
  })

  it('lo ilegible no rompe ni se retoma (y se borra): JSON roto, otra versión, sin forma de mesa, una jugada sin tipo, un paso que no es número', () => {
    const bad = [
      '{',
      'null',
      '[]',
      JSON.stringify({ v: 2, deckKey: KEY, session }),
      JSON.stringify({ deckKey: KEY, session }),
      JSON.stringify({ v: 1, session }),
      JSON.stringify({ v: 1, deckKey: KEY, session: { ...session, initial: { deck: [] } } }),
      JSON.stringify({ v: 1, deckKey: KEY, session: { ...session, actions: [{ count: 1 }] } }),
      JSON.stringify({ v: 1, deckKey: KEY, session: { ...session, cursor: '2' } }),
      JSON.stringify({ v: 1, deckKey: KEY, session: { ...session, replay: 'no' } }),
      JSON.stringify({ v: 1, deckKey: KEY, session: { ...session, names: null } }),
    ]

    for (const text of bad) {
      const storage = memoryStorage()
      storage.items.set(PRACTICE_SESSION_KEY, text)
      expect(parsePracticeSession(text)).toBeNull()
      expect(readPracticeSession(KEY, storage)).toBeNull()
      expect(storage.items.has(PRACTICE_SESSION_KEY)).toBe(false)
    }
  })

  it('migra lo que se entiende a medias: el paso entra entre 0 y las jugadas, se va un nombre que no es texto y una mano del rival rota', () => {
    const text = JSON.stringify({
      v: 1,
      deckKey: KEY,
      session: { ...session, cursor: 99.7, names: { a: 'Ash', b: 3 }, initial: { ...session.initial, rival: { hand: 'x' } } },
    })
    const read = parsePracticeSession(text)

    expect(read?.session.cursor).toBe(2)
    expect(read?.session.names).toEqual({ a: 'Ash' })
    expect(read?.session.initial).not.toHaveProperty('rival')
    expect(parsePracticeSession(JSON.stringify({ v: 1, deckKey: KEY, session: { ...session, cursor: -3 } }))?.session.cursor).toBe(0)
  })

  it('una partida que pasa el tope no se guarda y borra la vieja (no se retoma otra cosa); una guardada que lo pasa no se lee', () => {
    const storage = memoryStorage()
    writePracticeSession(KEY, session, {}, storage)

    const huge: MatSession = { ...session, names: { big: 'x'.repeat(MAX_PRACTICE_SESSION_CHARS) } }
    writePracticeSession(KEY, huge, {}, storage)
    expect(storage.items.has(PRACTICE_SESSION_KEY)).toBe(false)
    expect(parsePracticeSession(JSON.stringify({ v: 1, deckKey: KEY, session: huge }))).toBeNull()
  })

  it('con la cuota llena o sin almacenamiento no rompe: no se guarda y no hay nada que retomar', () => {
    const full = memoryStorage({ full: true })
    full.items.set(PRACTICE_SESSION_KEY, JSON.stringify({ v: 1, deckKey: KEY, session: { ...session, cursor: 0 } }))
    expect(() => writePracticeSession(KEY, session, {}, full)).not.toThrow()
    // La vieja se borra: retomarla sería volver a otro paso.
    expect(readPracticeSession(KEY, full)).toBeNull()

    expect(() => writePracticeSession(KEY, session, {}, brokenStorage)).not.toThrow()
    expect(readPracticeSession(KEY, brokenStorage)).toBeNull()
    expect(peekPracticeSession(brokenStorage)).toBeNull()
    expect(() => clearPracticeSession(brokenStorage)).not.toThrow()
  })

  it('borrar la deja sin nada que retomar', () => {
    const storage = memoryStorage()
    writePracticeSession(KEY, session, {}, storage)
    clearPracticeSession(storage)

    expect(readPracticeSession(KEY, storage)).toBeNull()
  })
})
