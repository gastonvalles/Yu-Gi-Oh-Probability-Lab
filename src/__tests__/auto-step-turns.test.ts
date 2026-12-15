import { duelStepFrames, stepTurns } from '../app/duel-step-turns'
import { createMatState, describeMatSteps, type MatAction, type MatPhase } from '../app/practice-mat'

// Duelos automáticos · el turno de cada paso de tu lista (#66): con las dos mesas, como en el duelo. Tu mesa cuenta sólo tus turnos: sin esto el turno del bot salía como
// «Turno 2: Draw Phase», tu turno siguiente también como el 2 y lo que pasaba en el turno del bot quedaba bajo tu turno y tu fase.

const to = (phase: MatPhase, skipDraw?: true): MatAction => ({ type: 'phase', phase, ...(skipDraw ? { skipDraw } : {}) })
const names: Record<string, string> = { 'card-1-1': 'Ash Blossom', 'card-2-1': 'Called by the Grave', 'card-3-1': 'Maxx C' }
const nameOf = (id: string) => names[id] ?? id

describe('auto · el turno de cada paso', () => {
  it('con un turno del bot en el medio: cada turno tiene su número y su dueño, y lo que hiciste en el turno del bot queda en su turno y su fase', () => {
    // Vas primero (asiento 0): tu mano y, arriba del deck, lo que robás en tu turno 3.
    const mine = createMatState(['card-1-1', 'card-2-1', 'card-3-1'], [], 2)
    const theirs = createMatState([], [], 0)
    const ash: MatAction = { type: 'move', id: 'card-1-1', to: 'gy' }
    const myDraw: MatAction = { type: 'draw', count: 1, ids: ['card-3-1'] }
    // Turno 1 (tuyo): SP, M1, End y pasa el turno. Turno 2 (del bot): SP, M1 (ahí usás Ash), End y pasa. Turno 3 (tuyo): robás y SP.
    const mineActions = [to('standby'), to('main1'), to('end'), to('draw', true), ash, myDraw, to('standby')]
    const theirsActs = [to('standby'), to('main1'), to('end'), to('draw', true)].map((action) => ({ action }))
    const order = ['mine', 'mine', 'mine', 'mine', 'theirs', 'theirs', 'mine', 'theirs', 'theirs', 'mine', 'mine'] as const

    const turns = stepTurns({ mine, theirs }, mineActions, theirsActs, order, 0)

    expect(mineActions.map((action) => turns.get(action))).toEqual([
      { turn: 1, mine: true, phase: 'standby', head: false },
      { turn: 1, mine: true, phase: 'main1', head: false },
      { turn: 1, mine: true, phase: 'end', head: false },
      { turn: 2, mine: false, phase: 'draw', head: true },
      { turn: 2, mine: false, phase: 'main1', head: false },
      { turn: 3, mine: true, phase: 'draw', head: true },
      { turn: 3, mine: true, phase: 'standby', head: false },
    ])

    const frames = duelStepFrames(mine, mineActions, describeMatSteps(mine, mineActions, nameOf), turns, nameOf)

    expect(frames.labels).toEqual([
      'Pasás a la Standby Phase',
      'Pasás a la Main Phase 1',
      'Pasás a la End Phase',
      // Antes: «Turno 2: Draw Phase», como si fuera tu turno.
      'Turno 2: turno de tu rival',
      frames.labels[4],
      // Antes: «Robás Maxx C», bajo el «Turno 2» de tu mesa.
      'Turno 3: Draw Phase, robás Maxx C',
      'Pasás a la Standby Phase',
    ])
    // El turno nuevo es cabecera, también el tuyo que empieza robando.
    expect(frames.dividers).toEqual([true, true, true, true, false, true, true])
  })

  it('vas segundo: el primer turno es del bot y el tuyo es el 2', () => {
    const mine = createMatState(['card-1-1', 'card-2-1', 'card-3-1'], [], 2)
    const theirs = createMatState([], [], 0)
    const ash: MatAction = { type: 'move', id: 'card-1-1', to: 'gy' }
    const myDraw: MatAction = { type: 'draw', count: 1, ids: ['card-3-1'] }
    const mineActions = [ash, myDraw]
    const theirsActs = [to('standby'), to('main1'), to('end'), to('draw', true)].map((action) => ({ action }))
    const order = ['theirs', 'theirs', 'mine', 'theirs', 'theirs', 'mine'] as const

    const turns = stepTurns({ mine, theirs }, mineActions, theirsActs, order, 1)

    expect(mineActions.map((action) => turns.get(action))).toEqual([
      { turn: 1, mine: false, phase: 'main1', head: false },
      { turn: 2, mine: true, phase: 'draw', head: true },
    ])
    expect(duelStepFrames(mine, mineActions, describeMatSteps(mine, mineActions, nameOf), turns, nameOf).labels[1]).toBe('Turno 2: Draw Phase, robás Maxx C')
  })

  it('un duelo retomado en el turno 5 no vuelve a contar ese turno como nuevo: su primera fase es un paso más', () => {
    const mine = { ...createMatState(['card-1-1', 'card-2-1', 'card-3-1'], [], 2), turn: 3 }
    const theirs = { ...createMatState([], [], 0), turn: 3 }
    const mineActions = [to('standby'), to('main1')]
    const turns = stepTurns({ mine, theirs }, mineActions, [], ['mine', 'mine'], 0)
    const frames = duelStepFrames(mine, mineActions, describeMatSteps(mine, mineActions, nameOf), turns, nameOf)

    expect(mineActions.map((action) => turns.get(action)?.turn)).toEqual([5, 5])
    expect(frames.labels).toEqual(['Pasás a la Standby Phase', 'Pasás a la Main Phase 1'])
  })

  it('un combo cargado (jugadas que no son del duelo) se cuenta como en la práctica', () => {
    const mine = createMatState(['card-1-1', 'card-2-1', 'card-3-1'], [], 2)
    const actions = [to('standby'), to('end'), to('draw')]
    const labels = describeMatSteps(mine, actions, nameOf)
    const frames = duelStepFrames(mine, actions, labels, new Map(), nameOf)

    expect(frames.labels).toEqual(labels)
    expect(frames.dividers).toEqual([true, true, true])
    expect(frames.turns).toEqual([undefined, undefined, undefined])
  })
})
