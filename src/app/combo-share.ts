import { passcodeOf, type ReplayChainStep } from './duel-replay'
import { PHASES, type MatAction, type MatPhase, type MatState, type Placed } from './practice-mat'
import { isNoteKey, MAX_NOTE, normalizeNote, uniqueComboName, type ComboTheirs, type ComboTheirStep, type SavedCombo } from './saved-combos'
import { createId, isRecord } from './utils'

/**
 * Un combo que viaja dentro de un enlace (`#combo=<datos>`, sin servidor ni cuenta), con un sobre versionado
 * (`{ app, kind: 'combo', v: 1, combo }`, sin el id local; el enlace se escribe en `v: 2`, la forma compacta de más abajo, en `v: 3` si lleva notas o en `v: 4` si lleva el
 * rival o la cadena); lo que se escribió con cualquiera se lee para siempre, y `kind` deja lugar para otras cosas (un duelo entero).
 *
 * Lo que llega es de otra persona: **entrada no confiable**. Antes de decodificar se topa el largo, la descompresión se corta a `MAX_JSON_BYTES` (una bomba de
 * deflate no pasa) y del JSON se copian sólo los campos conocidos, con sus tipos, rangos y largos, y los ids de carta con su patrón (ni `__proto__` ni un host: el arte
 * sale del passcode por el proxy de siempre). Nada lanza: todo error es un `ShareError`.
 */

const COMBO_SHARE_VERSION = 1
const APP = 'ygoultralab'
const COMBO_HASH = 'combo'
/** Tope de un enlace para ofrecerlo: WhatsApp, Discord y Telegram pasan ~8 mil caracteres sin cortarlos. Más largo, se ofrece el video. */
export const MAX_LINK_LENGTH = 7500
/** Tope de lo que se acepta decodificar (un enlace pegado o abierto) y del JSON ya descomprimido (anti-bomba). */
export const MAX_PAYLOAD_CHARS = 200_000
const MAX_JSON_BYTES = 256 * 1024

export type SharedCombo = Omit<SavedCombo, 'id'>
/** `duel`: es el replay de un duelo (`duel-replay.ts`), que se abre en Replays. */
export type ShareError = 'notCombo' | 'newer' | 'broken' | 'tooBig' | 'duel'
export type ShareResult = { ok: true; combo: SharedCombo } | { ok: false; error: ShareError }

/** El sobre, listo para JSON. */
export function comboEnvelope({ name, deckName, savedAt, initial, names, actions, auto, theirs, chain, sure }: SavedCombo | SharedCombo) {
  return { app: APP, kind: 'combo', v: COMBO_SHARE_VERSION, combo: { name, deckName, savedAt, initial, names, actions, ...(auto ? { auto } : {}), ...(theirs ? { theirs } : {}), ...(chain ? { chain } : {}), ...(sure ? { sure } : {}) } }
}

// ── Enlace ──

const toBase64Url = (bytes: Uint8Array) => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64Url = (text: string): Uint8Array | null => {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
    return Uint8Array.from(binary, (char) => char.charCodeAt(0))
  } catch {
    return null
  }
}

/** Lee un stream hasta `limit` bytes: más, null (corta la bomba sin terminar de inflarla). */
async function readCapped(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array | null> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      void reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.length
  }
  return out
}

const streamOf = (bytes: Uint8Array) => new Blob([bytes as BlobPart]).stream()

/** Los datos de un enlace: `z` + deflate-raw en base64url; `j` + el JSON en base64url (un navegador sin `CompressionStream`). La versión va adentro, en el sobre. */
export async function packPayload(value: unknown): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(value))
  if (typeof CompressionStream === 'undefined') return `j${toBase64Url(json)}`
  const packed = await readCapped(streamOf(json).pipeThrough(new CompressionStream('deflate-raw')), Number.MAX_SAFE_INTEGER)
  return `z${toBase64Url(packed!)}`
}

/** El enlace va en v2 (`compactEnvelope`, menos de la mitad que v1). */
export const encodeComboPayload = (combo: SavedCombo | SharedCombo): Promise<string> => packPayload(compactEnvelope(combo))

/** El texto (el JSON) de los datos de un enlace, con el tope de lo descomprimido (`maxJson`). No lanza. */
export async function unpackPayload(payload: string, maxJson = MAX_JSON_BYTES): Promise<{ ok: true; text: string } | { ok: false; error: 'broken' | 'tooBig' }> {
  if (payload.length > MAX_PAYLOAD_CHARS) return { ok: false, error: 'tooBig' }
  const bytes = fromBase64Url(payload.slice(1))
  if (!bytes || bytes.length === 0) return { ok: false, error: 'broken' }

  try {
    let json: Uint8Array | null
    if (payload[0] === 'z') {
      if (typeof DecompressionStream === 'undefined') return { ok: false, error: 'broken' }
      json = await readCapped(streamOf(bytes).pipeThrough(new DecompressionStream('deflate-raw')), maxJson)
    } else if (payload[0] === 'j') {
      json = bytes.length > maxJson ? null : bytes
    } else {
      return { ok: false, error: 'broken' }
    }
    if (!json) return { ok: false, error: 'tooBig' }
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(json) }
  } catch {
    return { ok: false, error: 'broken' }
  }
}

/** El enlace del combo: la app (mismo origen y ruta que el del duelo) con los datos en el hash. */
export const buildComboLink = (origin: string, pathname: string, payload: string) => `${origin}${pathname}#${COMBO_HASH}=${payload}`

/** Los datos de un enlace de combo (entero, sólo el hash o los datos solos), o null si no lo es. */
export function comboPayloadOf(text: string): string | null {
  const trimmed = text.trim()
  const match = /#combo=([A-Za-z0-9_-]+)\s*$/.exec(trimmed) ?? /^([zj][A-Za-z0-9_-]+)$/.exec(trimmed)
  return match ? match[1]! : null
}

/** Decodifica los datos de un enlace. No lanza. */
export async function decodeComboPayload(payload: string): Promise<ShareResult> {
  const unpacked = await unpackPayload(payload)
  return unpacked.ok ? parseComboText(unpacked.text) : unpacked
}

/** Un enlace pegado: si no es de un combo, lo dice. */
export async function readComboLink(text: string): Promise<ShareResult> {
  if (text.length > MAX_PAYLOAD_CHARS + 1000) return { ok: false, error: 'tooBig' }
  const payload = comboPayloadOf(text)
  return payload ? decodeComboPayload(payload) : { ok: false, error: 'notCombo' }
}

// ── Archivo ──

/** Un nombre de archivo sin lo que un sistema de archivos no acepta (`fallback` si no queda nada). */
export function safeFileName(name: string, fallback: string, suffix: string): string {
  const safe = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60)
  return `${safe || fallback}${suffix}`
}


/** Lee el JSON del sobre (el de un enlace, ya descomprimido). No lanza. */
export function parseComboText(text: string): ShareResult {
  if (text.length > MAX_JSON_BYTES) return { ok: false, error: 'tooBig' }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { ok: false, error: 'notCombo' }
  }
  if (isRecord(value) && value.app === APP && value.kind === 'duel') return { ok: false, error: 'duel' }
  if (!isRecord(value) || value.app !== APP || value.kind !== 'combo' || typeof value.v !== 'number') return { ok: false, error: 'notCombo' }
  if (value.v > DUEL_VERSION) return { ok: false, error: 'newer' }
  if (value.v !== COMBO_SHARE_VERSION && value.v !== COMPACT_VERSION && value.v !== NOTES_VERSION && value.v !== DUEL_VERSION) return { ok: false, error: 'broken' }
  const combo = value.v === COMBO_SHARE_VERSION ? readCombo(value.combo) : readCompact(value.c, value.v, value.m, value.x)
  return combo ? { ok: true, combo } : { ok: false, error: 'broken' }
}

/** Lo importado pasa a la lista: un id nuevo y un nombre que no repite otro. */
export const toSavedCombo = (shared: SharedCombo, combos: readonly SavedCombo[]): SavedCombo => ({ id: createId('combo'), ...shared, name: uniqueComboName(shared.name, combos) })

// ── Validación: se copian sólo los campos conocidos ──

/** Los ids que usa la mesa: copias de carta (`card-<passcode>-<n>`), fichas, las del rival simulado (`rival.`) y las del rival de un duelo (`f.c12`, `c12`). */
const ID = /^(?:rival\.|f\.)?(?:card-\d{1,12}-\d{1,4}|token-\d{1,4}|c\d{1,6})$/
const MAX_TEXT = 120
const MAX_PILE = 200
const MAX_ACTIONS = 3000
const MAX_BATCH = 80
const MAX_NAMES = 600

const fail = (): never => {
  throw new TypeError('combo')
}

const str = (value: unknown, max = MAX_TEXT): string => (typeof value === 'string' && value.length <= max ? value : fail())
const id = (value: unknown): string => (typeof value === 'string' && ID.test(value) ? value : fail())
const ids = (value: unknown, max = MAX_PILE): string[] => (Array.isArray(value) && value.length <= max ? value.map(id) : fail())
const int = (value: unknown, min: number, max: number): number => (Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : fail())
const oneOf = <T extends string>(value: unknown, options: readonly T[]): T => (options.includes(value as T) ? (value as T) : fail())
const opt = <T>(value: unknown, read: (value: unknown) => T): T | undefined => (value === undefined ? undefined : read(value))
const yes = (value: unknown): true => (value === true ? true : fail())
const rec = (value: unknown): Record<string, unknown> => (isRecord(value) && !Array.isArray(value) ? value : fail())
/** Un objeto sin las claves que no vinieron (`exactOptionalPropertyTypes`). */
const clean = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T

const POS = ['atk', 'def', 'set'] as const
const PILE = ['deck', 'extra', 'hand', 'gy', 'banished'] as const
const ZONE = ['mz', 'emz', 'st'] as const
const SPOT = [...ZONE, 'field'] as const
const PHASE_IDS: readonly MatPhase[] = PHASES.map((phase) => phase.id)
const SEED = 2 ** 53

function placed(value: unknown): Placed | null {
  if (value === null) return null
  const v = rec(value)
  return { id: id(v.id), pos: oneOf(v.pos, POS), counters: int(v.counters, 0, 999), materials: ids(v.materials, 20) }
}

const zones = (value: unknown, size: number) => (Array.isArray(value) && value.length === size ? value.map(placed) : fail())

function state(value: unknown): MatState {
  const v = rec(value)
  const rival = v.rival === undefined ? undefined : rec(v.rival)
  return clean({
    deck: ids(v.deck),
    extra: ids(v.extra),
    hand: ids(v.hand),
    gy: ids(v.gy),
    banished: ids(v.banished),
    mz: zones(v.mz, 5),
    emz: zones(v.emz, 2),
    st: zones(v.st, 5),
    field: placed(v.field ?? null),
    tokens: int(v.tokens, 0, 9999),
    phase: oneOf(v.phase, PHASE_IDS),
    turn: int(v.turn, 1, 9999),
    facedown: ids(v.facedown),
    extraUp: ids(v.extraUp),
    targeted: ids(v.targeted),
    rival: rival ? { hand: ids(rival.hand, 20), used: ids(rival.used, 20) } : undefined,
  })
}

function action(value: unknown, nested = false): MatAction {
  const v = rec(value)
  const index = () => int(v.index, 0, 4)
  const shuffle = () => opt(v.shuffle, (seed) => int(seed, -SEED, SEED))
  // Los materiales de un Xyz que cambia de manos en un duelo (`mat-control.ts`).
  const materials = () => opt(v.materials, (list) => ids(list, 20))
  const flags = () => ({ faceDown: opt(v.faceDown, (f) => (typeof f === 'boolean' ? f : fail())), faceUp: opt(v.faceUp, (f) => (typeof f === 'boolean' ? f : fail())) })

  switch (v.type) {
    case 'draw':
      return clean({ type: 'draw', count: int(v.count, 0, 99), ids: opt(v.ids, (list) => ids(list, 99)) })
    case 'mill':
      return { type: 'mill', count: int(v.count, 0, 99) }
    case 'shuffle':
      return { type: 'shuffle', seed: int(v.seed, -SEED, SEED) }
    // `tribute`, `destroyed` y `more`: las marcas del núcleo (`MatAction`); `more`, sólo en una Invocación por Péndulo.
    case 'move':
      return clean({ type: 'move', id: id(v.id), to: oneOf(v.to, [...PILE, 'deck-bottom'] as const), ...flags(), shuffle: shuffle(), tribute: opt(v.tribute, yes), destroyed: opt(v.destroyed, yes) })
    case 'place': {
      const how = opt(v.how, (raw) => oneOf(raw, ['normal', 'special', 'pendulum', 'scale'] as const))
      return clean({ type: 'place', id: id(v.id), zone: oneOf(v.zone, SPOT), index: index(), pos: oneOf(v.pos, POS), how, shuffle: shuffle(), tribute: opt(v.tribute, yes), more: opt(v.more, how === 'pendulum' ? yes : fail) })
    }
    // `up`: los Péndulos que van al Extra boca arriba (`MatAction`).
    case 'tribute':
      return clean({ type: 'tribute', id: id(v.id), tributes: ids(v.tributes, 5), zone: oneOf(v.zone, ZONE), index: index(), pos: oneOf(v.pos, POS), up: opt(v.up, (list) => ids(list, 5)) })
    case 'summon':
      return clean({ type: 'summon', id: id(v.id), how: oneOf(v.how, ['fusion', 'synchro', 'xyz', 'link'] as const), materials: ids(v.materials, 20), zone: oneOf(v.zone, ZONE), index: index(), pos: oneOf(v.pos, POS), up: opt(v.up, (list) => ids(list, 20)) })
    case 'attach':
      return { type: 'attach', id: id(v.id), to: id(v.to) }
    case 'position':
      return { type: 'position', id: id(v.id), pos: oneOf(v.pos, POS) }
    case 'counter':
      return { type: 'counter', id: id(v.id), delta: int(v.delta, -999, 999) }
    case 'token':
      return clean({ type: 'token', zone: oneOf(v.zone, ZONE), index: index(), pos: opt(v.pos, (pos) => oneOf(pos, ['atk', 'def'] as const)), auto: opt(v.auto, yes) })
    case 'activate':
      return clean({ type: 'activate', id: id(v.id), cost: opt(v.cost, (cost) => oneOf(cost, ['discard', 'banish'] as const)), effect: opt(v.effect, (effect) => int(effect, 0, 50)) })
    case 'reveal':
    case 'declare':
    case 'target':
    case 'rivalUse':
      return { type: v.type, id: id(v.id) }
    case 'attack':
      return clean({ type: 'attack', id: id(v.id), target: opt(v.target, id) })
    case 'phase':
      return clean({ type: 'phase', phase: oneOf(v.phase, PHASE_IDS), skipDraw: opt(v.skipDraw, yes) })
    case 'give':
      return clean({ type: 'give', id: id(v.id), materials: materials(), auto: opt(v.auto, yes) })
    case 'take':
      return clean({ type: 'take', id: id(v.id), zone: oneOf(v.zone, ['mz', 'st', 'field'] as const), index: index(), pos: oneOf(v.pos, POS), materials: materials(), auto: opt(v.auto, yes) })
    case 'regain':
      return clean({ type: 'regain', id: id(v.id), to: oneOf(v.to, [...PILE, 'deck-bottom', 'mz', 'st', 'field'] as const), index: opt(v.index, (i) => int(i, 0, 4)), pos: opt(v.pos, (pos) => oneOf(pos, POS)), ...flags(), materials: materials(), auto: opt(v.auto, yes) })
    case 'batch':
      // Un lote dentro de otro no hace nada en la mesa: no se acepta.
      return nested ? fail() : { type: 'batch', actions: Array.isArray(v.actions) && v.actions.length <= MAX_BATCH ? v.actions.map((part) => action(part, true)) : fail() }
    default:
      return fail()
  }
}

function names(value: unknown): Record<string, string> {
  const entries = Object.entries(rec(value))
  if (entries.length > MAX_NAMES) fail()
  // Las claves pasan el patrón de id (nunca `__proto__`) y van a un objeto nuevo.
  return Object.fromEntries(entries.map(([key, name]) => [id(key), str(name)]))
}

/**
 * Las notas de los pasos (texto de otra persona): la clave, una jugada que existe; el texto, una línea de hasta `MAX_NOTE` tal como la escribe la app (normalizada: un salto, un
 * doble espacio o un borde es un enlace armado a mano, y no se acepta). Ninguna, no hay notas. Se muestran como texto: nada de adentro se interpreta.
 */
function notes(value: unknown, actions: number): Record<string, string> | undefined {
  const entries = Object.entries(rec(value))
  if (entries.length > actions) fail()
  const read = entries.map(([key, text]) => [isNoteKey(key, actions) ? key : fail(), str(text, MAX_NOTE)] as const)
  if (read.some(([, text]) => !text || normalizeNote(text) !== text)) fail()
  return read.length > 0 ? Object.fromEntries(read) : undefined
}

// ── El rival y la cadena (los usan el combo de «Jugar solo automático» y el replay de un duelo) ──

const REAL = /^card-\d{1,12}-\d{1,4}$/
const real = (value: unknown): string => (typeof value === 'string' && REAL.test(value) ? value : fail())
const MAX_REVEAL = 400
/** id opaco → id real; las claves pasan su patrón (nunca `__proto__`) y van a un objeto nuevo. */
const reveal = (value: unknown, max = MAX_REVEAL, key: (id: unknown) => string = id): Record<string, string> => {
  const all = Object.entries(rec(value))
  return all.length <= max ? Object.fromEntries(all.map(([opaque, realId]) => [key(opaque), real(realId)])) : fail()
}

const CHAIN_KINDS = ['chain', 'solving', 'solved', 'negated', 'disabled', 'end'] as const
const OUTCOME_KINDS = ['add', 'draw', 'summon', 'grave', 'banish'] as const
const side = (value: unknown): 0 | 1 => (value === 0 || value === 1 ? value : fail())
const spot = (value: unknown) => int(value, 0, 0xffff)

function chainStep(value: unknown, steps: number): ReplayChainStep {
  const v = rec(value)
  const link = v.link === undefined ? undefined : rec(v.link)
  const place = link?.place === undefined ? undefined : list(link.place, 3)
  const outcome = v.outcome === undefined ? undefined : rec(v.outcome)
  if (place && place.length !== 3) fail()

  return clean({
    at: int(v.at, 0, steps),
    kind: oneOf(v.kind, CHAIN_KINDS),
    index: int(v.index, -1, 63),
    link: link && clean({ code: int(link.code, 0, 999_999_999_999), side: side(link.side), place: place && ([side(place[0]), spot(place[1]), spot(place[2])] as [0 | 1, number, number]) }),
    by: v.by === undefined ? undefined : int(v.by, 1, 64),
    outcome: outcome && { kind: oneOf(outcome.kind, OUTCOME_KINDS), count: int(outcome.count, 1, 99) },
  })
}

/** La cadena, en el orden en que llegó (`at` de 0 a `steps`); vacía, no hay. */
function chain(value: unknown, steps: number, max: number): ReplayChainStep[] | undefined {
  const items = list(value, max).map((item) => chainStep(item, steps))
  if (items.some((item, i) => i > 0 && item.at < items[i - 1]!.at)) fail()
  return items.length > 0 ? items : undefined
}

/**
 * Un mensaje de la cadena compacto: `[at, tipo, eslabón, ...]` (el tipo, su lugar en `CHAIN_KINDS`), y detrás, al encadenarse, `carta, lado[, lado del lugar, LOCATION, secuencia]`
 * (la carta, su lugar en la tabla, o `null` si no se supo); negado o sin efecto, `por`; resuelto, `qué, cuántas` (`OUTCOME_KINDS`).
 */
export function chainTuple({ at, kind, index, link, by, outcome }: ReplayChainStep, ref: (id: string) => number): unknown[] {
  const head = [at, CHAIN_KINDS.indexOf(kind), index]
  if (link) return [...head, link.code ? ref(`card-${link.code}-1`) : null, link.side, ...(link.place ?? [])]
  if (by) return [...head, by]
  return outcome ? [...head, OUTCOME_KINDS.indexOf(outcome.kind), outcome.count] : head
}

/** La forma larga de un mensaje compacto (`chainTuple`); `chainStep` lo valida. */
export function chainOfTuple(value: unknown, ref: (n: unknown) => string): unknown {
  const [at, kind, index, ...more] = list(value, 8)
  const head = { at, kind: CHAIN_KINDS[int(kind, 0, CHAIN_KINDS.length - 1)], index }
  if (head.kind === 'chain') {
    const [card, who, ...place] = more
    return { ...head, link: { code: card === null ? 0 : (passcodeOf(ref(card)) ?? fail()), side: who, ...(place.length > 0 ? { place } : {}) } }
  }
  if (head.kind === 'negated' || head.kind === 'disabled') return more.length > 0 ? { ...head, by: more[0] } : head
  if (head.kind === 'solved' && more.length > 0) return { ...head, outcome: { kind: OUTCOME_KINDS[int(more[0], 0, OUTCOME_KINDS.length - 1)], count: more[1] } }
  return more.length > 0 ? fail() : head
}

const MAX_COMBO_CHAIN = 3000

/** El rival de un combo: su mesa al empezar, lo que se veía y sus jugadas (`[at, jugada, revela?]`, `at` de 0 a `steps` y en orden). */
function theirs(value: unknown, steps: number): ComboTheirs {
  const v = rec(value)
  const items = list(v.steps, MAX_ACTIONS).map((item): ComboTheirStep => {
    const [at, play, shown, ...rest] = list(item, 3)
    if (rest.length > 0) fail()
    return shown === undefined ? [int(at, 0, steps), action(play)] : [int(at, 0, steps), action(play), reveal(shown, 60)]
  })
  if (items.some((item, i) => i > 0 && item[0] < items[i - 1]![0])) fail()
  return { initial: state(v.initial), reveal: reveal(v.reveal), steps: items }
}

function readCombo(value: unknown): SharedCombo | null {
  try {
    const v = rec(value)
    const savedAt = str(v.savedAt, 40)
    if (Number.isNaN(Date.parse(savedAt))) fail()
    const actions = Array.isArray(v.actions) && v.actions.length <= MAX_ACTIONS ? v.actions.map((entry) => action(entry)) : fail()
    return clean({
      name: str(v.name).trim(),
      deckName: str(v.deckName),
      savedAt,
      initial: state(v.initial),
      names: names(v.names),
      actions,
      auto: opt(v.auto, yes),
      notes: opt(v.notes, (n) => notes(n, actions.length)),
      theirs: opt(v.theirs, (raw) => theirs(raw, actions.length)),
      chain: opt(v.chain, (raw) => chain(raw, actions.length, MAX_COMBO_CHAIN)),
      sure: opt(v.sure, yes),
    })
  } catch {
    return null
  }
}

// ── v2, la del enlace: lo mismo, compacto ──

/**
 * `{ app, kind: 'combo', v: 2, c: [name, deckName, savedAt, tabla, mesa, jugadas, auto?] }`: el mismo sobre (una versión vieja de la app dice `newer`, «recargá»), sin `names` (los
 * nombres se piden por passcode al abrir; sin red, «Carta») y con cada id como su lugar en una tabla que va una sola vez: `[passcode, n]` (o el passcode solo, n = 1) es
 * `card-<passcode>-1…n`; detrás, como texto, los ids de otra forma (fichas, el rival, el duelo). La mesa y cada jugada son tuplas en el orden de `FIELDS`, y los valores fijos,
 * su lugar en `ENUMS`. **`ENUMS` y `FIELDS` son el formato: sólo se agrega al final.** Leer v2 es armar la forma de v1 y pasarla por el mismo `readCombo` (la validación es una).
 * `savedAt` va en ms si vuelve igual; si no, el texto.
 *
 * v3 es v2 con las notas de los pasos al final: `c: [..., jugadas, auto | null, notas]` (`{ "<jugada>": "texto" }`). Se escribe **sólo si hay alguna nota**: un combo sin notas
 * sigue en v2, byte a byte, y lo lee cualquier versión de la app; una que no conoce v3 dice `newer`.
 *
 * v4 suma lo de «Jugar solo automático»: `c: [..., auto | null, notas | null, rival | null, cadena | null]`. Se escribe **sólo si hay rival o cadena** (`expandCompact`).
 *
 * `m` y `x`, al lado de `c` (no adentro: no cambia la versión), dicen que las marcas de las jugadas son seguras (`sure`) y las llevan (`marksOf`, con su regla). Una versión de la
 * app que no conoce una clave la ignora y abre el combo como antes, sin esas marcas (sin escena de Péndulo: nunca una falsa).
 */
const COMPACT_VERSION = 2
const NOTES_VERSION = 3
const DUEL_VERSION = 4
const MAX_TABLE = 1000
const MAX_COPIES = 99
const ENUMS = ['atk', 'def', 'set', 'mz', 'emz', 'st', 'field', 'deck', 'extra', 'hand', 'gy', 'banished', 'deck-bottom', 'normal', 'special', 'pendulum', 'scale', 'fusion', 'synchro', 'xyz', 'link', 'discard', 'banish', ...PHASE_IDS] as const
/** Los campos de cada jugada, en orden: `#` un id, `*` una lista de ids, `@` uno de `ENUMS`; `actions`, las del lote; lo demás, tal cual. El tipo va primero, por su lugar acá. */
const FIELDS: Record<MatAction['type'], readonly string[]> = {
  draw: ['count', '*ids'],
  mill: ['count'],
  shuffle: ['seed'],
  move: ['#id', '@to', 'faceDown', 'faceUp', 'shuffle'],
  place: ['#id', '@zone', 'index', '@pos', '@how', 'shuffle'],
  tribute: ['#id', '*tributes', '@zone', 'index', '@pos', '*up'],
  summon: ['#id', '@how', '*materials', '@zone', 'index', '@pos', '*up'],
  attach: ['#id', '#to'],
  position: ['#id', '@pos'],
  counter: ['#id', 'delta'],
  token: ['@zone', 'index', '@pos', 'auto'],
  activate: ['#id', '@cost', 'effect'],
  reveal: ['#id'],
  declare: ['#id'],
  target: ['#id'],
  rivalUse: ['#id'],
  attack: ['#id', '#target'],
  phase: ['@phase', 'skipDraw'],
  give: ['#id', 'auto', '*materials'],
  take: ['#id', '@zone', 'index', '@pos', 'auto', '*materials'],
  regain: ['#id', '@to', 'index', '@pos', 'faceDown', 'faceUp', 'auto', '*materials'],
  batch: ['actions'],
}
const TYPES = Object.keys(FIELDS) as Array<MatAction['type']>
/** La mesa va como `[deck, extra, mano, rival | null, ...lo de acá]`; esto es cómo está en una mesa recién repartida (lo que falta al final, es esto). */
const FRESH_MAT: readonly unknown[] = [[], [], [null, null, null, null, null], [null, null], [null, null, null, null, null], null, 0, ENUMS.indexOf('draw'), 1, [], [], []]
const keyOf = (field: string) => field.replace(/^[#*@]/, '')
const CARD_COPY = /^card-(\d{1,12})-(\d{1,2})$/

/**
 * La tabla de ids de lo que va a viajar (`values`, que se recorre entero) y cómo se empacan con ella una mesa y una jugada: la usan el combo y el replay de un duelo
 * (`duel-replay-share.ts`). `codes`: los passcodes de la tabla, en su orden.
 */
export function compactWriter(values: unknown) {
  // La tabla: los passcodes en el orden en que aparecen, con su copia más alta; lo que no es `card-<passcode>-<n>` tal cual, como texto.
  const seen = new Set<string>()
  const collect = (value: unknown): void => {
    if (typeof value === 'string') {
      if (ID.test(value)) seen.add(value)
    } else if (value && typeof value === 'object') Object.values(value).forEach(collect)
  }
  collect(values)
  const copies = new Map<number, number>()
  const others: string[] = []
  for (const cardId of seen) {
    const match = CARD_COPY.exec(cardId)
    const [code, copy] = [Number(match?.[1]), Number(match?.[2])]
    if (match && cardId === `card-${code}-${copy}` && copy >= 1 && copy <= MAX_COPIES) copies.set(code, Math.max(copies.get(code) ?? 0, copy))
    else others.push(cardId)
  }
  const table = [...[...copies].flatMap(([code, count]) => Array.from({ length: count }, (_, n) => `card-${code}-${n + 1}`)), ...others]
  const index = new Map(table.map((cardId, n) => [cardId, n]))
  const ref = (cardId: string) => index.get(cardId)!
  const refs = (list: readonly string[]) => list.map(ref)
  const place = (card: Placed | null) => card && [ref(card.id), ENUMS.indexOf(card.pos), card.counters, refs(card.materials)]
  const action = (item: MatAction): unknown[] => {
    const values = FIELDS[item.type].map((field) => {
      const value = (item as unknown as Record<string, unknown>)[keyOf(field)]
      if (value === undefined) return null
      if (field[0] === '#') return ref(value as string)
      if (field[0] === '*') return refs(value as string[])
      if (field[0] === '@') return ENUMS.indexOf(value as (typeof ENUMS)[number])
      return field === 'actions' ? (value as MatAction[]).map(action) : value
    })
    while (values.length > 0 && values.at(-1) === null) values.pop()
    return [TYPES.indexOf(item.type), ...values]
  }
  const mat = (s: MatState) => {
    const rest = [refs(s.gy), refs(s.banished), s.mz.map(place), s.emz.map(place), s.st.map(place), place(s.field), s.tokens, ENUMS.indexOf(s.phase), s.turn, refs(s.facedown), refs(s.extraUp), refs(s.targeted)]
    // Lo que está como en una mesa recién repartida, del final para atrás, no viaja: el lector lo completa.
    while (rest.length > 0 && JSON.stringify(rest.at(-1)) === JSON.stringify(FRESH_MAT[rest.length - 1])) rest.pop()
    return [refs(s.deck), refs(s.extra), refs(s.hand), s.rival ? [refs(s.rival.hand), refs(s.rival.used)] : null, ...rest]
  }
  return { table: [[...copies].map(([code, count]) => (count === 1 ? code : [code, count])), others], codes: [...copies.keys()], ref, refs, mat, action }
}

/** `savedAt` en ms si vuelve igual; si no, el texto. */
export function compactTime(savedAt: string): number | string {
  const ms = Date.parse(savedAt)
  return ms >= 0 && new Date(ms).toISOString() === savedAt ? ms : savedAt
}
export const readCompactTime = (value: unknown): unknown => (typeof value === 'number' ? new Date(int(value, 0, 8.64e15)).toISOString() : value)

/** El sobre v2 (v3 con notas; v4 con el rival o la cadena), listo para JSON. */
export function compactEnvelope(combo: SavedCombo | SharedCombo) {
  const envelope = compactCombo(combo)
  return combo.sure ? { ...envelope, ...marksOf(combo.actions, combo.theirs?.steps.map(([, action]) => action)) } : envelope
}

function compactCombo({ name, deckName, savedAt, initial, actions, auto, notes, theirs, chain }: SavedCombo | SharedCombo) {
  const pairs = (map: Record<string, string> | undefined) => Object.entries(map ?? {})
  // La tabla lleva también lo del rival (sus ids y lo que se vio: `pairs`, las claves también) y las cartas de la cadena.
  const pack = compactWriter([initial, actions, theirs ? [theirs.initial, pairs(theirs.reveal), theirs.steps.map(([, play, shown]) => [play, pairs(shown)])] : [], (chain ?? []).flatMap((item) => (item.link?.code ? [`card-${item.link.code}-1`] : []))])
  const c = [name, deckName, compactTime(savedAt), pack.table, pack.mat(initial), actions.map(pack.action)]
  const withNotes = notes && Object.keys(notes).length > 0
  if (theirs || chain?.length) {
    const flat = (map: Record<string, string> | undefined) => pairs(map).flatMap(([opaque, realId]) => [pack.ref(opaque), pack.ref(realId)])
    const rival = theirs ? [pack.mat(theirs.initial), flat(theirs.reveal), theirs.steps.map(([at, play]) => [at, ...pack.action(play)]), theirs.steps.flatMap(([, , shown], n) => (shown ? [[n, ...flat(shown)]] : []))] : null
    return { app: APP, kind: 'combo', v: DUEL_VERSION, c: [...c, auto ? true : null, withNotes ? notes : null, rival, chain?.length ? chain.map((item) => chainTuple(item, pack.ref)) : null] }
  }
  if (withNotes) return { app: APP, kind: 'combo', v: NOTES_VERSION, c: [...c, auto ? true : null, notes] }
  return { app: APP, kind: 'combo', v: COMPACT_VERSION, c: [...c, ...(auto ? [true] : [])] }
}

const list = (value: unknown, max: number): unknown[] => (Array.isArray(value) && value.length <= max ? value : fail())
const at = <T>(items: readonly T[], value: unknown): T => items[int(value, 0, items.length - 1)]!

/** La tabla de ids, con su tope (un `[passcode, 99]` repetido no la infla), y sus passcodes en orden. */
function readTable(value: unknown): { table: string[]; codes: number[] } {
  const [cards, others] = list(value, 2)
  const table: string[] = []
  const codes: number[] = []
  for (const entry of list(cards, MAX_TABLE)) {
    const [code, count = 1] = typeof entry === 'number' ? [entry] : list(entry, 2)
    const copies = int(count, 1, MAX_COPIES)
    if (table.length + copies > MAX_TABLE) fail()
    const passcode = int(code, 0, 999_999_999_999)
    codes.push(passcode)
    for (let n = 1; n <= copies; n++) table.push(`card-${passcode}-${n}`)
  }
  table.push(...list(others, MAX_TABLE - table.length).map(id))
  return { table, codes }
}

/** Lo inverso de `compactWriter`: con la tabla, una mesa y una jugada vuelven a la forma de v1 (lanza si no se puede), que quien llama valida con su lector de siempre. */
export function compactReader(rawTable: unknown) {
  const { table, codes } = readTable(rawTable)
  const ref = (n: unknown) => at(table, n)
  const refs = (items: unknown) => list(items, MAX_PILE).map(ref)
  const place = (card: unknown) => {
    if (card === null) return null
    const [cardId, pos, counters, materials] = list(card, 4)
    return { id: ref(cardId), pos: at(ENUMS, pos), counters, materials: refs(materials) }
  }
  const unpack = (raw: unknown, nested = false): Record<string, unknown> => {
    const [type, ...values] = list(raw, 9)
    const kind = at(TYPES, type)
    // Una jugada no trae más valores que sus campos.
    if (values.length > FIELDS[kind].length) fail()
    const action: Record<string, unknown> = { type: kind }
    FIELDS[kind].forEach((field, n) => {
      const v = values[n]
      if (v === null || v === undefined) return
      action[keyOf(field)] =
        field[0] === '#' ? ref(v) : field[0] === '*' ? refs(v) : field[0] === '@' ? at(ENUMS, v) : field === 'actions' ? (nested ? fail() : list(v, MAX_BATCH).map((part) => unpack(part, true))) : v
    })
    return action
  }
  const mat = (rawMat: unknown) => {
    const [deck, extra, hand, rival, ...rest] = list(rawMat, 16)
    const [gy, banished, mz, emz, st, field, tokens, phase, turn, facedown, extraUp, targeted] = FRESH_MAT.map((fresh, n) => (rest[n] === undefined ? fresh : rest[n]))
    const [rivalHand, rivalUsed] = rival === null ? [] : list(rival, 2)
    return {
      deck: refs(deck),
      extra: refs(extra),
      hand: refs(hand),
      gy: refs(gy),
      banished: refs(banished),
      mz: list(mz, 5).map(place),
      emz: list(emz, 2).map(place),
      st: list(st, 5).map(place),
      field: place(field),
      tokens,
      phase: at(ENUMS, phase),
      turn,
      facedown: refs(facedown),
      extraUp: refs(extraUp),
      targeted: refs(targeted),
      ...(rival === null ? {} : { rival: { hand: refs(rivalHand), used: refs(rivalUsed) } }),
    }
  }
  return { codes, ref, refs, mat, action: (raw: unknown) => unpack(raw) }
}

/**
 * La forma v1 de un combo v2, v3 o v4 (lanza si no se puede armar); `readCombo` la valida entera. v3 trae las notas (y `auto`, `true` o `null`); v2, a lo sumo `auto`; v4, además,
 * el rival (`[mesa, reveladas, jugadas como [at, ...la del combo], reveladas por jugada]`, como el replay de un duelo) y la cadena (`chainTuple`), cada uno o `null`.
 */
function expandCompact(value: unknown, v: number, marks: unknown, extra: unknown): unknown {
  const [name, deckName, savedAt, rawTable, rawMat, rawActions, auto, notes, rawTheirs, rawChain, ...rest] = list(value, v === DUEL_VERSION ? 10 : v === NOTES_VERSION ? 8 : 7)
  if ((v >= NOTES_VERSION && notes === undefined) || (v === DUEL_VERSION && rawChain === undefined) || rest.length > 0) fail()
  const read = compactReader(rawTable)
  const pairs = (flat: unknown, max: number) => {
    const items = list(flat, max * 2).map(read.ref)
    return items.length % 2 === 0 ? Object.fromEntries(items.flatMap((item, n) => (n % 2 === 0 ? [[item, items[n + 1]!]] : []))) : fail()
  }
  let theirs: unknown
  let theirActions: unknown[] = []
  if (rawTheirs !== null && rawTheirs !== undefined) {
    const [mat, shown, plays, reveals, ...more] = list(rawTheirs, 4)
    if (more.length > 0) fail()
    const steps: unknown[][] = list(plays, MAX_ACTIONS).map((item) => {
      const [at, ...play] = list(item, 10)
      return [at, read.action(play)]
    })
    for (const item of list(reveals, MAX_ACTIONS)) {
      const [n, ...flat] = list(item, 121)
      steps[int(n, 0, steps.length - 1)]!.push(pairs(flat, 60))
    }
    theirs = { initial: read.mat(mat), reveal: pairs(shown, MAX_REVEAL), steps }
    theirActions = steps.map((step) => step[1])
  }
  const actions = list(rawActions, MAX_ACTIONS).map(read.action)
  if (marks !== undefined || extra !== undefined) applyMarks(marks, extra, actions, theirActions)
  return {
    name,
    deckName,
    savedAt: readCompactTime(savedAt),
    initial: read.mat(rawMat),
    names: {},
    actions,
    sure: marks === undefined ? undefined : true,
    auto: v >= NOTES_VERSION && auto === null ? undefined : auto,
    notes: v === DUEL_VERSION && notes === null ? undefined : notes,
    theirs,
    chain: rawChain === null || rawChain === undefined ? undefined : list(rawChain, MAX_COMBO_CHAIN).map((item) => chainOfTuple(item, read.ref)),
  }
}

function readCompact(value: unknown, v: number, marks: unknown, extra: unknown): SharedCombo | null {
  try {
    return readCombo(expandCompact(value, v, marks, extra))
  } catch {
    return null
  }
}

/**
 * Las marcas de lo grabado (combo y replay), en dos claves al lado de los datos, cada una con los índices en orden de las jugadas que la llevan (sólo las de primer nivel: el núcleo no
 * las pone dentro de un lote):
 * - `m: [sacrificios, más]`: `tribute` (`move` o `place`) y `more` (`place` por Péndulo); las listas vacías del final no van (`[]`: seguras, sin marcas).
 * - `x: { d?, rt?, rm?, rd? }`: `destroyed` (`move`) y, en un combo, las del rival (`theirs.steps`): `tribute`, `more` y `destroyed`. Sólo las claves con algo; sin ninguna, no va.
 * **Regla:** una marca nueva nunca se suma a una lista que un lector publicado valida con tope (el de TI-315 rechaza `m` con más de 2 listas; uno de TI-324 escribió una tercera, las
 * destruidas, que todavía se lee); va en una clave propia de `x`, que un lector ignora si no la conoce (de `x` se leen sólo las claves conocidas, y cada una se valida entera).
 */
export function marksOf(actions: readonly MatAction[], theirs: readonly MatAction[] = []): { m: number[][]; x?: Record<string, number[]> } {
  const where = (items: readonly MatAction[], test: (item: MatAction) => boolean) => items.flatMap((item, n) => (test(item) ? [n] : []))
  const tribute = (item: MatAction) => (item.type === 'move' || item.type === 'place') && item.tribute === true
  const more = (item: MatAction) => item.type === 'place' && item.more === true
  const destroyed = (item: MatAction) => item.type === 'move' && item.destroyed === true
  const m = [where(actions, tribute), where(actions, more)]
  while (m.length > 0 && m.at(-1)!.length === 0) m.pop()
  const x = Object.fromEntries(Object.entries({ d: where(actions, destroyed), rt: where(theirs, tribute), rm: where(theirs, more), rd: where(theirs, destroyed) }).filter(([, list]) => list.length > 0))
  return Object.keys(x).length > 0 ? { m, x } : { m }
}

/**
 * Lo inverso de `marksOf`: pone las marcas en las jugadas de la forma larga, que después se validan enteras. `x` sin `m` no vale; `m` con tres listas (los enlaces de TI-324: la
 * tercera, las destruidas) se sigue leyendo, pero no junto con `x.d`. Lanza si un índice no es de una jugada que exista, en orden, y que acepte la marca.
 */
export function applyMarks(value: unknown, extra: unknown, actions: readonly unknown[], theirs: readonly unknown[] = []): void {
  const [tributes, more, destroyed] = list(value, 3)
  const x = extra === undefined ? {} : rec(extra)
  if (destroyed !== undefined && x.d !== undefined) fail()
  const mark = (items: readonly unknown[], indices: unknown, key: 'tribute' | 'more' | 'destroyed', types: readonly string[]) => {
    let last = -1
    for (const raw of indices === undefined ? [] : list(indices, items.length)) {
      last = int(raw, last + 1, items.length - 1)
      const action = rec(items[last])
      if (!types.includes(action.type as string)) fail()
      action[key] = true
    }
  }
  for (const [items, t, p, d] of [[actions, tributes, more, destroyed ?? x.d], [theirs, x.rt, x.rm, x.rd]] as const) {
    mark(items, t, 'tribute', ['move', 'place'])
    mark(items, p, 'more', ['place'])
    mark(items, d, 'destroyed', ['move'])
  }
}

/** Lo mismo para otro sobre (el replay de un duelo): una mesa y una jugada se validan igual. Cada lector lanza (`TypeError`) y quien llama lo ataja. */
export { action as readMatAction, chain as readChain, clean as withoutUndefined, fail as invalid, id as readId, int as readInt, oneOf as readOneOf, rec as readRecord, reveal as readReveal, state as readMatState, str as readText, yes as readYes }
export const SHARE_APP = APP

// ── En el navegador: compartir y bajar ──

const touchDevice = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'tooLong' | 'failed'

/**
 * Comparte el enlace del combo: en el celular, con la hoja de compartir del sistema; si no, lo copia. Un combo que no entra en un enlace (`MAX_LINK_LENGTH`): `tooLong` (quien
 * llama ofrece el video).
 */
export async function shareComboLink(combo: SavedCombo | SharedCombo): Promise<ShareOutcome> {
  return shareLink(buildComboLink(location.origin, location.pathname, await encodeComboPayload(combo)), combo.name)
}

/** Lo mismo con cualquier enlace (el de un replay). Uno que no entra en lo que pasan los chats: `tooLong` (se manda como video). */
export async function shareLink(link: string, title: string): Promise<ShareOutcome> {
  const share = async (data: ShareData): Promise<ShareOutcome | null> => {
    try {
      await navigator.share(data)
      return 'shared'
    } catch (error) {
      return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : null
    }
  }

  if (link.length > MAX_LINK_LENGTH) return 'tooLong'

  const shared = touchDevice() && typeof navigator.share === 'function' ? await share({ title, url: link }) : null
  if (shared) return shared

  try {
    await navigator.clipboard.writeText(link)
    return 'copied'
  } catch {
    return 'failed'
  }
}
