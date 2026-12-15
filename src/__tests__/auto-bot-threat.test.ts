import type { BotCard, BotSide, BotView, PublicEvent } from '../app/auto/bot/bot'
import { ranked, threatOf, type Scene } from '../app/auto/bot/executors/executor'
import type { CardFacts } from '../app/auto/bot/turn'
import { LOCATION as L } from '../app/auto/protocol'

/** A qué carta tuya apunta el ejecutor de un mazo cuando te saca una (`threatOf`, con `ranked`), con mesas armadas a mano. */

const VANILLA = 1
const SEARCHER = 2
const NEGATER = 3
const FIELD_ENGINE = 4
const FIELD_PLAIN = 5
const FACTS: Record<number, CardFacts> = {
  [VANILLA]: { type: 0x11, attack: 1800, defense: 1000, level: 4 },
  // Busca en el Deck (`Search`, 0x200).
  [SEARCHER]: { type: 0x21, attack: 1800, defense: 1000, level: 4, category: 0x200 },
  // Niega una activación (0x10000).
  [NEGATER]: { type: 0x21, attack: 1800, defense: 1000, level: 4, category: 0x10000 },
  // Una Continua que Invoca de modo Especial (0x100000).
  [FIELD_ENGINE]: { type: 0x20002, attack: 0, defense: 0, level: 0, category: 0x100000 },
  [FIELD_PLAIN]: { type: 0x20002, attack: 0, defense: 0, level: 0, category: 0x400 },
}
const facts = (code: number) => FACTS[code]
const empty = (): BotSide => ({ hand: [], monsters: [null, null, null, null, null, null, null], spells: [null, null, null, null, null, null], grave: [], banished: [], extraFaceUp: [], extraFaceDown: 0, deckCount: 30 })
const up = (code: number, location: number, sequence: number): BotCard => ({
  ref: { side: 'theirs', id: `${location}-${sequence}` },
  code,
  place: { controller: 0, location, sequence },
  pos: 'atk',
  ...(location === L.MZONE ? { stats: { attack: FACTS[code]!.attack, defense: FACTS[code]!.defense, level: FACTS[code]!.level } } : {}),
})
/** El bot en el asiento 1, en tu turno: tus monstruos y tus Mágicas boca arriba, y lo que ya activaste este turno. */
function scene(monsters: number[], spells: number[] = [], used: number[] = []): Scene {
  const them = empty()

  monsters.forEach((code, i) => (them.monsters[i] = up(code, L.MZONE, i)))
  spells.forEach((code, i) => (them.spells[i] = up(code, L.SZONE, i)))
  const history: PublicEvent[] = [{ kind: 'phase', side: 'them', phase: 'draw' }, ...used.map((code, i): PublicEvent => ({ kind: 'activate', side: 'them', code, link: i + 1 }))]
  const view: BotView = { seat: 1, me: empty(), them, lp: { me: 8000, them: 8000 }, turn: 2, turnPlayer: 'them', phase: 4, chain: [], limits: { me: [], them: [] }, history }

  return { view, facts, done: new Set(), current: null }
}
const at = (code: number, location: number, sequence: number) => ({ code, controller: 0 as const, location, sequence })
/** Los códigos de tu campo, del que más conviene sacarte al que menos. */
const order = (s: Scene, list: ReturnType<typeof at>[]) => ranked(list, (card) => threatOf(s, card)).map((i) => list[i]!.code)

describe('a qué carta tuya apunta el bot (threatOf)', () => {
  it('a igual ATK, lo que busca o niega antes que un vanilla; lo que activaste este turno, como un vanilla', () => {
    const list = [at(VANILLA, L.MZONE, 0), at(SEARCHER, L.MZONE, 1), at(NEGATER, L.MZONE, 2)]

    expect(order(scene([VANILLA, SEARCHER, NEGATER]), list)).toEqual([SEARCHER, NEGATER, VANILLA])
    // Ya buscó este turno: queda el que todavía puede negar.
    expect(order(scene([VANILLA, SEARCHER, NEGATER], [], [SEARCHER]), list)).toEqual([NEGATER, VANILLA, SEARCHER])
    expect(threatOf(scene([VANILLA, SEARCHER], [], [SEARCHER]), list[1]!)).toBe(threatOf(scene([VANILLA, SEARCHER]), list[0]!))
  })

  it('una Continua que sostiene tu jugada antes que otra boca arriba que no; usada este turno, igual que la otra', () => {
    const list = [at(FIELD_PLAIN, L.SZONE, 0), at(FIELD_ENGINE, L.SZONE, 1)]

    expect(order(scene([], [FIELD_PLAIN, FIELD_ENGINE]), list)).toEqual([FIELD_ENGINE, FIELD_PLAIN])
    expect(threatOf(scene([], [FIELD_PLAIN, FIELD_ENGINE], [FIELD_ENGINE]), list[1]!)).toBe(threatOf(scene([], [FIELD_PLAIN, FIELD_ENGINE]), list[0]!))
  })

  it('en su turno, lo que busca no suma (tu jugada no corre) y lo que niega sí', () => {
    const s = scene([VANILLA, SEARCHER, NEGATER])
    const own = { ...s, view: { ...s.view, turnPlayer: 'me' as const } }

    expect(threatOf(own, at(SEARCHER, L.MZONE, 1))).toBe(threatOf(own, at(VANILLA, L.MZONE, 0)))
    expect(threatOf(own, at(NEGATER, L.MZONE, 2))).toBeGreaterThan(threatOf(own, at(VANILLA, L.MZONE, 0)))
  })

  it('lo de un turno anterior no cuenta como usado (el historial, desde tu Draw Phase)', () => {
    const s = scene([VANILLA, SEARCHER])
    const before: PublicEvent[] = [{ kind: 'activate', side: 'them', code: SEARCHER, link: 1 }, ...s.view.history]

    expect(threatOf({ ...s, view: { ...s.view, history: before } }, at(SEARCHER, L.MZONE, 1))).toBe(threatOf(s, at(SEARCHER, L.MZONE, 1)))
  })
})
