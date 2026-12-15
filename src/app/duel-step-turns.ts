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
  /** Es la primera jugada tuya de un turno que empezó después del anterior (o del turno en que arrancó la sesión: un duelo retomado no vuelve a contar el suyo). */
  head: boolean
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
  let mine: Clock = initial.mine
  let theirs: Clock = initial.theirs
  let m = 0
  let r = 0
  let last = mine.turn + theirs.turn - 1
  const turns = new Map<MatAction, StepTurn>()

  for (const who of order) {
    const action = who === 'mine' ? mineActions[m++] : theirsActs[r++]?.action

    if (!action) continue
    if (who === 'theirs') {
      theirs = tick(theirs, action)
      continue
    }
    mine = tick(mine, action)
    // Tus turnos más los del rival; el 1 es del asiento 0.
    const turn = mine.turn + theirs.turn - 1
    const yours = turn % 2 === (seat === 0 ? 1 : 0)

    turns.set(action, { turn, mine: yours, phase: (yours ? mine : theirs).phase, head: turn !== last })
    last = turn
  }

  return turns
}

/** Si dos pasos cuentan el mismo turno (la mesa y la lista de pasos no se redibujan si no cambia lo que dicen). `head` sale de los turnos de las jugadas de antes: si ésos son iguales, también. */
export const sameStepTurn = (a: StepTurn | undefined, b: StepTurn | undefined) => a === b || (!!a && !!b && a.turn === b.turn && a.mine === b.mine && a.phase === b.phase)

/** Lo que la lista de pasos muestra de cada jugada en un duelo: la frase, si hace de cabecera (empieza un turno o cambia la fase) y su turno (`undefined`: el de tu mesa, como en la práctica). */
export interface DuelStepFrames {
  labels: string[]
  dividers: boolean[]
  turns: Array<StepTurn | undefined>
}

/**
 * Las frases de tus pasos (`labels`, de `describeMatSteps`) con el turno del duelo: el paso con que empieza un turno lo dice con su número y su dueño. El del rival es el de tu mesa
 * que vuelve a la Draw Phase («Turno 2: turno de tu rival»); el tuyo, tu robo («Turno 3: Draw Phase, robás …») o tu primera fase. Las dos son cabeceras. Lo demás queda igual.
 */
export function duelStepFrames(initial: MatState, actions: readonly MatAction[], labels: readonly string[], turns: ReadonlyMap<MatAction, StepTurn>, nameOf: (id: string) => string): DuelStepFrames {
  const frames: DuelStepFrames = { labels: [], dividers: [], turns: [] }
  let state = initial

  actions.forEach((action, index) => {
    const at = turns.get(action)
    let label = labels[index] ?? ''
    let divider = action.type === 'phase'

    if (at?.head) {
      const phase = PHASES.find((entry) => entry.id === at.phase)?.name ?? at.phase

      if (action.type === 'phase') label = at.mine ? t('practice.step.newTurn', { turn: at.turn, phase }) : t('practice.step.rivalTurn', { turn: at.turn })
      if (at.mine && action.type === 'draw') {
        const top = action.ids ? action.ids[0] : state.deck[0]

        label = (action.ids?.length ?? action.count) === 1 && top ? t('practice.step.newTurnDraw', { turn: at.turn, phase, card: nameOf(top) }) : t('practice.step.newTurn', { turn: at.turn, phase })
        divider = true
      }
    }
    frames.labels.push(label)
    frames.dividers.push(divider)
    frames.turns.push(at)
    state = matReducer(state, action)
  })

  return frames
}
