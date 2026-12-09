import type { BotCard, BotSide, BotView } from '../app/auto/bot/bot'
import { attackPlan, executorBot, exposes, lethalPlan, type Attacker, type Scene } from '../app/auto/bot/executors/executor'
import type { CardFacts } from '../app/auto/bot/turn'
import { LOCATION as L, type CoreAsk } from '../app/auto/protocol'

/** Cómo ataca el ejecutor de un mazo (`attackPlan` y las posiciones de la Main Phase), con mesas armadas a mano. Con el núcleo real: `auto-bot-sky.slow.test.ts`. */

const NORMAL = 0x11
const LINK = 0x4000021
const FACTS: Record<number, CardFacts> = {
  1: { type: NORMAL, attack: 2000, defense: 1000, level: 4 },
  2: { type: NORMAL, attack: 1500, defense: 1200, level: 4 },
  3: { type: NORMAL, attack: 1000, defense: 2500, level: 4 },
  4: { type: LINK, attack: 2000, defense: 0, level: 2 },
  5: { type: NORMAL, attack: 800, defense: 2000, level: 3 },
  6: { type: NORMAL, attack: 2500, defense: 2100, level: 4 },
}
const facts = (code: number) => FACTS[code]
const empty = (): BotSide => ({ hand: [], monsters: [null, null, null, null, null, null, null], spells: [null, null, null, null, null, null], grave: [], banished: [], extraFaceUp: [], extraFaceDown: 0, deckCount: 30 })
const card = (side: 'mine' | 'theirs', code: number, pos: 'atk' | 'def' | 'set' = 'atk'): BotCard => ({
  ref: { side, id: `${side}-${code}-${pos}` },
  code: side === 'theirs' && pos === 'set' ? 0 : code,
  place: null,
  pos,
  ...(side === 'theirs' && pos === 'set' ? {} : { stats: { attack: FACTS[code]!.attack, defense: FACTS[code]!.defense, level: FACTS[code]!.level } }),
})
/** El bot en el asiento 1, en su Main Phase 1 del turno 3, con `lp` tus vidas y `mine` las suyas. */
function scene(yours: (BotCard | null)[], own: (BotCard | null)[] = [], lp = 8000, mine = 8000): Scene {
  const them = empty()
  const me = empty()

  yours.forEach((item, i) => (them.monsters[i] = item))
  own.forEach((item, i) => (me.monsters[i] = item))
  const view: BotView = { seat: 1, me, them, lp: { me: mine, them: lp }, turn: 3, turnPlayer: 'me', phase: 4, chain: [], limits: { me: [], them: [] }, history: [] }

  return { view, facts, done: new Set(), current: null }
}
const atk = (code: number, direct = false): Attacker => ({ code, atk: FACTS[code]!.attack, direct })

describe('cómo ataca el ejecutor (attackPlan)', () => {
  it('sin monstruos tuyos, directo con el más fuerte', () => {
    expect(attackPlan(scene([]), [atk(2), atk(1)])).toEqual({ i: 1, target: null, kind: 'direct' })
  })

  it('contra uno boca arriba que destruye, con el más débil que alcanza (el fuerte queda para atacar directo)', () => {
    expect(attackPlan(scene([card('theirs', 3)]), [atk(1), atk(2)])).toEqual({ i: 1, target: 0, kind: 'safe' })
    // En defensa cuenta su DEF: 2500 no lo pasa nadie.
    expect(attackPlan(scene([card('theirs', 3, 'def')]), [atk(1), atk(2)])).toBeNull()
  })

  it('contra uno boca abajo, a ciegas con el más fuerte (desde 1000 de ATK); con menos, no', () => {
    expect(attackPlan(scene([card('theirs', 3, 'set')]), [atk(2), atk(1)])).toEqual({ i: 1, target: 0, kind: 'blind' })
    expect(attackPlan(scene([card('theirs', 3, 'set')]), [atk(5)])).toBeNull()
    // Lo que destruye seguro va antes que lo boca abajo.
    expect(attackPlan(scene([card('theirs', 3, 'set'), card('theirs', 5)]), [atk(1)])).toEqual({ i: 0, target: 1, kind: 'safe' })
  })

  it('el empate de ATK sólo si tu monstruo vale más (del Extra Deck) o si abre el letal', () => {
    // 2000 contra 2000 Normal, sin letal: no.
    expect(attackPlan(scene([card('theirs', 1)]), [atk(1), atk(2)])).toBeNull()
    // Tu Enlace de 2000 contra su Normal de 2000: sí.
    expect(attackPlan(scene([card('theirs', 4)]), [atk(1)])).toEqual({ i: 0, target: 0, kind: 'trade' })
    // Su Enlace no se cambia por tu Normal.
    expect(attackPlan(scene([card('theirs', 1)]), [atk(4)])).toBeNull()
    // Letal: tu único monstruo y con los 1500 que quedan te gana (te quedan 1500).
    expect(attackPlan(scene([card('theirs', 1)], [], 1500), [atk(1), atk(2)])).toEqual({ i: 0, target: 0, kind: 'trade' })
    expect(attackPlan(scene([card('theirs', 1)], [], 1600), [atk(1), atk(2)])).toBeNull()
  })

  it('el que puede atacar directo lo hace aunque tengas monstruos', () => {
    expect(attackPlan(scene([card('theirs', 3, 'set')]), [atk(1), atk(5, true)])).toEqual({ i: 1, target: null, kind: 'direct' })
  })
})

describe('letal (lethalPlan): si lo que ataca alcanza tus vidas, primero lo que limpia y después lo directo', () => {
  it('elige el reparto que deja más daño: 1500 rompe tu DEF de 1200 y 2000 entra directo (al revés serían 1500)', () => {
    expect(lethalPlan(scene([card('theirs', 2, 'def')], [], 2000), [atk(1), atk(2)])).toEqual({ i: 1, target: 0, kind: 'safe' })
    expect(lethalPlan(scene([card('theirs', 2, 'def')], [], 2100), [atk(1), atk(2)])).toBeNull()
  })

  it('lo boca abajo no se cuenta como limpio; sólo suma lo que ataca directo igual', () => {
    expect(lethalPlan(scene([card('theirs', 3, 'set')], [], 1000), [atk(1), atk(2)])).toBeNull()
    expect(lethalPlan(scene([card('theirs', 3, 'set')], [], 800), [atk(1), atk(5, true)])).toEqual({ i: 1, target: null, kind: 'direct' })
  })

  it('nunca un ataque que pierde su monstruo sin llevarse el tuyo', () => {
    expect(lethalPlan(scene([card('theirs', 1)], [], 100), [atk(2)])).toBeNull()
  })

  it('con letal en la mesa, el ejecutor va a la batalla antes que nada y dice por qué', () => {
    const bot = executorBot({ plays: [], chain: () => null, choose: () => null }, facts, () => ({ answer: { type: 'select_chain', index: null } }))
    const ask: CoreAsk = { type: 'select_idlecmd', player: 1, summons: [], special_summons: [], pos_changes: [], monster_sets: [], spell_sets: [], activates: [], to_bp: true, to_ep: true, shuffle: false }

    expect(bot(ask, scene([], [card('mine', 1)], 2000).view, { random: () => 0.5, level: 'normal' })).toMatchObject({ answer: { action: 6 }, rule: 'executor.lethal', reason: { key: 'auto.bot.reason.battle.lethal' } })
  })
})

describe('las posiciones en la Main Phase del ejecutor', () => {
  const bot = () => executorBot({ plays: [], chain: () => null, choose: () => null }, facts, () => ({ answer: { type: 'select_chain', index: null } }))
  const mine = (sequence: number, code: number) => ({ code, controller: 1 as const, location: L.MZONE, sequence })
  const idle = (pos_changes: ReturnType<typeof mine>[], to_bp: boolean): CoreAsk => ({ type: 'select_idlecmd', player: 1, summons: [], special_summons: [], pos_changes, monster_sets: [], spell_sets: [], activates: [], to_bp, to_ep: true, shuffle: false })
  const context = { random: () => 0.5, level: 'normal' as const }

  it('al terminar, a defensa lo que quedó en ataque y es más débil que un monstruo tuyo', () => {
    const s = scene([card('theirs', 1)], [card('mine', 2), card('mine', 5)])
    const main2 = { ...s.view, phase: 0x100 }

    expect(bot()(idle([mine(0, 2), mine(1, 5)], false), main2, context)).toMatchObject({ answer: { action: 2, index: 0 }, rule: 'executor.position.defense' })
    // Lo que no es más débil que nada tuyo se queda.
    expect(bot()(idle([mine(0, 1)], false), scene([card('theirs', 2)], [card('mine', 1)]).view, context)).toMatchObject({ answer: { action: 7 } })
  })

  it('antes de la Battle Phase, a ataque lo que está en defensa y ahora tiene un ataque que conviene; a ciegas, no', () => {
    expect(bot()(idle([mine(0, 1)], true), scene([card('theirs', 5)], [card('mine', 1, 'def')]).view, context)).toMatchObject({ answer: { action: 2, index: 0 }, rule: 'executor.position.attack' })
    expect(bot()(idle([mine(0, 1)], true), scene([card('theirs', 3, 'set')], [card('mine', 1, 'def')]).view, context)).toMatchObject({ answer: { action: 7 } })
  })

  it('en la Battle Phase ataca a ciegas lo boca abajo y elige esa casilla, con su propio motivo (no el de «destruyo sin perder»)', () => {
    const b = bot()
    const view = scene([null, card('theirs', 3, 'set')], [card('mine', 1)]).view
    const battle: CoreAsk = { type: 'select_battlecmd', player: 1, chains: [], attacks: [{ ...mine(0, 1), can_direct: false }], to_m2: true, to_ep: true }

    expect(b(battle, view, context)).toMatchObject({ answer: { action: 1, index: 0 }, rule: 'executor.attack' })
    const target: CoreAsk = { type: 'select_card', player: 1, can_cancel: false, min: 1, max: 1, selects: [{ code: 0, controller: 0, location: L.MZONE, sequence: 1, position: 8 }] }
    const decision = b(target, view, context)

    expect(decision).toMatchObject({ answer: { indices: [0] }, rule: 'executor.attack.blind', reason: { key: 'auto.bot.reason.battle.blind', cards: [1] } })
  })
})

describe('el contraataque: no ataca ni deja en ataque lo que lo pone al alcance de tus vidas sin necesidad', () => {
  const bot = () => executorBot({ plays: [], chain: () => null, choose: () => null }, facts, () => ({ answer: { type: 'select_chain', index: null } }))
  const mine = (sequence: number, code: number) => ({ code, controller: 1 as const, location: L.MZONE, sequence })
  const idle = (pos_changes: ReturnType<typeof mine>[], to_bp: boolean): CoreAsk => ({ type: 'select_idlecmd', player: 1, summons: [], special_summons: [], pos_changes, monster_sets: [], spell_sets: [], activates: [], to_bp, to_ep: true, shuffle: false })
  const context = { random: () => 0.5, level: 'normal' as const }
  // Tu boca abajo y tu 2500 contra su 2000: a ciegas, el suyo queda en ataque y tu 2500 le cobra 500; sin atacar, pasa a defensa y no le cobra nada.
  const blind = (lp: number) => scene([card('theirs', 3, 'set'), card('theirs', 6)], [card('mine', 1)], 8000, lp)

  it('sin riesgo, ataca como siempre; si el ataque lo deja al alcance (y sin atacar no), no', () => {
    expect(attackPlan(blind(8000), [{ ...atk(1), sequence: 0 }])).toEqual({ i: 0, target: 0, kind: 'blind' })
    expect(attackPlan(blind(500), [{ ...atk(1), sequence: 0 }])).toBeNull()
    expect(exposes(blind(500), { ...atk(1), sequence: 0 }, { target: 0, kind: 'blind' })).toBe(true)
    expect(exposes(blind(501), { ...atk(1), sequence: 0 }, { target: 0, kind: 'blind' })).toBe(false)
  })

  it('el ataque seguro que deja al suyo en ataque frente a uno más fuerte: con pocas vidas, no; si sin atacar ya le llegás, ataca igual', () => {
    // Su 1500 destruye tu 800; después tu 2500 le cobra 1000. Sin atacar: en defensa (1200), tu 2500 lo rompe y tu 800 entra directo (800).
    const safe = (lp: number) => scene([card('theirs', 5), card('theirs', 6)], [card('mine', 2)], 8000, lp)

    expect(attackPlan(safe(8000), [atk(2)])).toEqual({ i: 0, target: 0, kind: 'safe' })
    expect(attackPlan(safe(900), [atk(2)])).toBeNull()
    expect(attackPlan(safe(800), [atk(2)])).toEqual({ i: 0, target: 0, kind: 'safe' })
  })

  it('el empate que da el letal va igual, aunque lo deje sin nada', () => {
    expect(attackPlan(scene([card('theirs', 1)], [card('mine', 1), card('mine', 2)], 1500, 100), [atk(1), atk(2)])).toEqual({ i: 0, target: 0, kind: 'trade' })
  })

  it('en la Battle Phase deja el ataque y dice por qué; en la Main Phase, termina con ese motivo', () => {
    const view = blind(500).view
    const battle: CoreAsk = { type: 'select_battlecmd', player: 1, chains: [], attacks: [{ ...mine(0, 1), can_direct: false }], to_m2: true, to_ep: true }

    expect(bot()(battle, view, context)).toMatchObject({ answer: { action: 2 }, rule: 'executor.battle.end', reason: { key: 'auto.bot.reason.battle.exposed', cards: [1] } })
    expect(bot()(idle([], true), view, context)).toMatchObject({ answer: { action: 7 }, rule: 'executor.end.exposed', reason: { key: 'auto.bot.reason.end.exposed', cards: [1] } })
  })

  it('con tu contraataque llegándole, pasa a defensa lo que así frena más; sin riesgo, lo deja', () => {
    // Su 1000/2500 en ataque empata con tu 1000 y tu 800 entra directo; en defensa no lo rompe nadie.
    const guard = (lp: number) => scene([card('theirs', 3), card('theirs', 5)], [card('mine', 3)], 8000, lp).view
    const main2 = (lp: number) => ({ ...guard(lp), phase: 0x100 })

    expect(bot()(idle([mine(0, 3)], false), main2(800), context)).toMatchObject({ answer: { action: 2, index: 0 }, rule: 'executor.position.guard', reason: { key: 'auto.bot.reason.position.guard', cards: [3] } })
    expect(bot()(idle([mine(0, 3)], false), main2(801), context)).toMatchObject({ answer: { action: 7 } })
  })
})
