import { t } from '../i18n'
import { matReducer, PHASES, type MatAction, type MatPhase, type MatState } from './practice-mat'
import type { Seat } from './auto/protocol'

/**
 * Duelos automáticos · el turno de cada paso. Tu mesa cuenta sólo tus turnos (`MatState.turn`), así que en la lista de pasos el turno del rival salía como «Turno 2: Draw
 * Phase» (era el paso de tu mesa que vuelve de la End Phase), tu turno siguiente también como el 2, y lo que pasaba en el turno del rival quedaba bajo tu turno y tu fase
 * (#66). Acá se cuenta con las dos mesas, como en el duelo (`duel-turn.ts`): cada jugada tuya sabe en qué turno del duelo pasó, de quién era y en qué fase iba. Puro.
 */

/** Dónde quedó una jugada tuya: el turno del duelo (el primero que juega es el 1), si era tuyo y la fase en que iba el duelo (la de quien tenía el turno). */
export interface StepTurn {
  turn: number
  mine: boolean
  phase: MatPhase
}

interface Clock {
  turn: number
  phase: MatPhase
}

/** Lo único de una mesa que cuenta para el turno: de la End Phase a la Draw Phase empieza otro turno (como `matReducer`). */
const tick = (clock: Clock, action: MatAction): Clock =>
  action.type === 'phase' && action.phase !== clock.phase ? { turn: clock.phase === 'end' && action.phase === 'draw' ? clock.turn + 1 : clock.turn, phase: action.phase } : clock

/**
 * El turno de cada jugada tuya (`mineActions`), recorriendo las dos mesas en el orden en que pasaron (`order`, como lo arma el adaptador). `seat` es tu asiento: el 0 empieza.
 * Se busca por la jugada misma (la mesa muestra las mismas jugadas, sin la de la mano de apertura): un combo cargado no está y se cuenta como en la práctica.
 */
export function stepTurns(
  initial: { mine: MatState; theirs: MatState },
  mineActions: readonly MatAction[],
  theirsActs: readonly { action: MatAction }[],
  order: readonly ('mine' | 'theirs')[],
  seat: Seat,
): Map<MatAction, StepTurn> {
  let mine: Clock = { turn: initial.mine.turn, phase: initial.mine.phase }
  let theirs: Clock = { turn: initial.theirs.turn, phase: initial.theirs.phase }
  let m = 0
  let r = 0
  const turns = new Map<MatAction, StepTurn>()
  const now = (): StepTurn => {
    const turn = mine.turn - 1 + (theirs.turn - 1) + 1
    const yours = ((turn - 1) % 2 === 0) === (seat === 0)

    return { turn, mine: yours, phase: yours ? mine.phase : theirs.phase }
  }
  const add = (action: MatAction) => {
    mine = tick(mine, action)
    turns.set(action, now())
  }

  for (const who of order) {
    if (who === 'mine') {
      const action = mineActions[m++]

      if (action) add(action)
    } else {
      const act = theirsActs[r++]

      if (act) theirs = tick(theirs, act.action)
    }
  }
  // Por las dudas, lo que `order` no alcanzó a contar va con la cuenta del final.
  for (; m < mineActions.length; m++) add(mineActions[m]!)

  return turns
}

/** Lo que la lista de pasos muestra de cada jugada en un duelo: la frase, si hace de cabecera (empieza un turno o cambia la fase) y su turno (`undefined`: el de tu mesa, como en la práctica). */
export interface DuelStepFrames {
  labels: string[]
  dividers: boolean[]
  turns: Array<StepTurn | undefined>
}

const phaseName = (phase: MatPhase) => PHASES.find((entry) => entry.id === phase)?.name ?? phase

/**
 * Las frases de tus pasos (`labels`, de `describeMatSteps`) con el turno del duelo: el paso con que empieza un turno lo dice con su número y su dueño. El del rival es el de tu mesa
 * que vuelve a la Draw Phase («Turno 2: turno de tu rival»); el tuyo, tu robo («Turno 3: Draw Phase, robás …») o tu primera fase. Las dos son cabeceras. Lo demás queda igual.
 */
export function duelStepFrames(initial: MatState, actions: readonly MatAction[], labels: readonly string[], turns: ReadonlyMap<MatAction, StepTurn>, nameOf: (id: string) => string): DuelStepFrames {
  const frames: DuelStepFrames = { labels: [], dividers: [], turns: [] }
  let state = initial
  let last = 1

  actions.forEach((action, index) => {
    const at = turns.get(action)
    let label = labels[index] ?? ''
    let divider = action.type === 'phase'

    if (at && at.turn !== last) {
      if (!at.mine && action.type === 'phase') label = t('practice.step.rivalTurn', { turn: at.turn })
      if (at.mine && action.type === 'phase') label = t('practice.step.newTurn', { turn: at.turn, phase: phaseName(action.phase) })
      if (at.mine && action.type === 'draw') {
        const top = action.ids ? action.ids[0] : state.deck[0]

        label = (action.ids?.length ?? action.count) === 1 && top ? t('practice.step.newTurnDraw', { turn: at.turn, phase: phaseName(at.phase), card: nameOf(top) }) : t('practice.step.newTurn', { turn: at.turn, phase: phaseName(at.phase) })
        divider = true
      }
    }
    if (at) last = at.turn
    frames.labels.push(label)
    frames.dividers.push(divider)
    frames.turns.push(at)
    state = matReducer(state, action)
  })

  return frames
}
