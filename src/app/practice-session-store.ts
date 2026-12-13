import { migrateMatTable, isMatTable } from './saved-combos'
import type { MatSession } from './use-mat-session'
import { isRecord } from './utils'
import type { MatAction } from './practice-mat'

/**
 * La práctica en curso de «Jugar solo» (la mesa manual), guardada en este navegador para que recargar o volver de otra app en el celular (la pestaña descartada) la retome como
 * estaba: la mano, el campo, las jugadas y el paso. Lleva sólo ids de cartas y jugadas, con la huella del deck con que se repartió (`deckKey`): con otro deck no se retoma.
 * Todo con try/catch: sin almacenamiento, con la cuota llena o con algo ilegible, la práctica vive sólo en la pestaña, como antes.
 */
export const PRACTICE_SESSION_KEY = 'ygo-lab:practice-session'
export const PRACTICE_SESSION_VERSION = 1
/** Tope del texto guardado (en caracteres): una partida larguísima no se guarda (y la vieja se borra, para no retomar otra cosa). */
export const MAX_PRACTICE_SESSION_CHARS = 256 * 1024

export interface StoredPracticeSession {
  v: typeof PRACTICE_SESSION_VERSION
  deckKey: string
  /** Se jugaba en la mesa manual con el automático prendido («Manual» en Solo o «Seguir en modo manual»): recargar vuelve a la manual. Si no, no está. */
  manual?: true
  session: MatSession
}

/** La huella de un deck (Main y Extra, sin importar el orden): FNV-1a de 32 bits de sus ids ordenados. Con otras cartas o copias, otra huella. */
export function practiceDeckKey(mainIds: readonly string[], extraIds: readonly string[]): string {
  const text = `${[...mainIds].sort().join(',')}|${[...extraIds].sort().join(',')}`
  let hash = 0x811c9dc5

  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }

  return `${mainIds.length}.${extraIds.length}.${(hash >>> 0).toString(36)}`
}

const isAction = (value: unknown): value is MatAction => isRecord(value) && typeof value.type === 'string'

/** La partida leída: forma mínima (el reducer es total, así que una jugada rara no rompe nada), la mano del rival que no se entiende se va y el paso queda entre 0 y las jugadas. */
function storedSession(value: unknown): MatSession | null {
  if (!isRecord(value) || !isMatTable(value.initial) || !Array.isArray(value.actions) || !value.actions.every(isAction) || !isRecord(value.names)) return null
  if (typeof value.cursor !== 'number' || !Number.isFinite(value.cursor) || typeof value.replay !== 'boolean') return null

  const actions = value.actions
  const names = Object.fromEntries(Object.entries(value.names).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))

  return {
    initial: migrateMatTable(value.initial),
    actions,
    cursor: Math.min(Math.max(0, Math.trunc(value.cursor)), actions.length),
    names,
    replay: value.replay,
    ...(value.sure === true ? { sure: true } : {}),
  }
}

/** De lo guardado a la versión de hoy; una versión que no se conoce (una más nueva, o algo que no es esto) no se lee. */
function migrate(value: Record<string, unknown>): Record<string, unknown> | null {
  switch (value.v) {
    case PRACTICE_SESSION_VERSION:
      return value
    default:
      return null
  }
}

/** Lee el texto guardado: null si falta, es muy grande, no es JSON o no tiene la forma. */
export function parsePracticeSession(raw: string | null): StoredPracticeSession | null {
  if (raw === null || raw.length > MAX_PRACTICE_SESSION_CHARS) return null

  let parsed: unknown

  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }

  const current = isRecord(parsed) ? migrate(parsed) : null
  const session = current ? storedSession(current.session) : null

  if (!current || !session || typeof current.deckKey !== 'string') return null

  return { v: PRACTICE_SESSION_VERSION, deckKey: current.deckKey, ...(current.manual === true ? { manual: true as const } : {}), session }
}

const storageOf = (storage?: Storage): Storage | null => {
  try {
    return storage ?? localStorage
  } catch {
    return null
  }
}

const readRaw = (storage: Storage | null): string | null => {
  try {
    return storage?.getItem(PRACTICE_SESSION_KEY) ?? null
  } catch {
    return null
  }
}

/** Lo guardado, sin mirar el deck (null si no hay o no se entiende). */
export const peekPracticeSession = (storage?: Storage): StoredPracticeSession | null => parsePracticeSession(readRaw(storageOf(storage)))

/** La práctica guardada para este deck; si es de otro deck o no se entiende, se borra y no hay nada que retomar. */
export function readPracticeSession(deckKey: string, storage?: Storage): StoredPracticeSession | null {
  const store = storageOf(storage)
  const raw = readRaw(store)

  if (raw === null) return null

  const stored = parsePracticeSession(raw)

  if (stored?.deckKey === deckKey) return stored

  clearPracticeSession(store ?? undefined)
  return null
}

export function writePracticeSession(deckKey: string, session: MatSession, { manual = false }: { manual?: boolean } = {}, storage?: Storage): void {
  const store = storageOf(storage)
  const record: StoredPracticeSession = { v: PRACTICE_SESSION_VERSION, deckKey, ...(manual ? { manual: true as const } : {}), session }

  try {
    const text = JSON.stringify(record)

    if (text.length > MAX_PRACTICE_SESSION_CHARS) {
      clearPracticeSession(store ?? undefined)
      return
    }

    store?.setItem(PRACTICE_SESSION_KEY, text)
  } catch {
    // La cuota llena o sin almacenamiento (modo privado): la práctica vive sólo en esta pestaña; la vieja no se retoma.
    clearPracticeSession(store ?? undefined)
  }
}

export function clearPracticeSession(storage?: Storage): void {
  try {
    storageOf(storage)?.removeItem(PRACTICE_SESSION_KEY)
  } catch {
    // Sin almacenamiento: no hay nada que borrar.
  }
}
