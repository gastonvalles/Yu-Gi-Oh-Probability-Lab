import { describe, expect, it } from 'vitest'

import { compactReader, compactWriter, readMatAction } from '../app/combo-share'
import { createDuel, PENDULUM_UP_CAP, type DuelTransport } from '../app/duel-session'
import { parseMessage } from '../app/duel-protocol'
import { mapActionIds, mapMatIds, publicIds } from '../app/mat-public'
import {
  activeScales,
  createMatState,
  describeMatAction,
  listBatchActions,
  listCardActions,
  matReducer,
  pendulumOnField,
  pileAction,
  replayMat,
  TOKEN_KIND,
  withoutPendulumUp,
  withPendulumUp,
  type MatAction,
  type MatCardKind,
  type MatState,
} from '../app/practice-mat'
import { createMemoryRoom } from './support/memory-room'

const MONSTER: MatCardKind = { monster: true, spell: false, trap: false, extra: false, effect: true, fieldSpell: false, pendulum: false, fusion: false, synchro: false, xyz: false, link: false, level: 4 }
const PENDULUM: MatCardKind = { ...MONSTER, pendulum: true }
const FUSION_PENDULUM: MatCardKind = { ...PENDULUM, extra: true, fusion: true }

const DECK = ['a1', 'p1', 'p2', 'b1', 'c1', 'd1', 'e1']
const EXTRA = ['x1', 'x2', 'x3']
const LINK: MatCardKind = { ...MONSTER, extra: true, link: true, level: null }
const XYZ: MatCardKind = { ...MONSTER, extra: true, xyz: true }
const KINDS: Record<string, MatCardKind> = { a1: MONSTER, p1: PENDULUM, p2: PENDULUM, b1: MONSTER, c1: MONSTER, d1: MONSTER, e1: MONSTER, x1: FUSION_PENDULUM, x2: LINK, x3: XYZ, 'f.c9': LINK }
const kindOf = (id: string) => KINDS[id] ?? TOKEN_KIND
const nameOf = (id: string) => id.toUpperCase()
const labels = (state: MatState, id: string) => listCardActions(state, id, kindOf, nameOf).map((item) => item.label)

const start = () => createMatState(DECK, EXTRA, 5)
const run = (actions: MatAction[], from = start()) => replayMat(from, actions)
const onField = (id = 'p1') => run([{ type: 'place', id, zone: 'mz', index: 0, pos: 'atk', how: 'normal' }])

describe('el Extra Deck con cartas boca arriba (Monstruos de Péndulo)', () => {
  it('una carta va al Extra boca arriba sólo si se la manda así; de lo contrario, boca abajo como siempre', () => {
    const up = matReducer(onField(), { type: 'move', id: 'p1', to: 'extra', faceUp: true })
    const down = matReducer(onField(), { type: 'move', id: 'p1', to: 'extra' })

    expect(up.extra).toEqual([...EXTRA, 'p1'])
    expect(up.extraUp).toEqual(['p1'])
    expect(up.mz[0]).toBeNull()
    expect(down.extra).toContain('p1')
    expect(down.extraUp).toEqual([])
    expect(start().extraUp).toEqual([])
  })

  it('al salir del Extra deja de estar boca arriba (invocada por Péndulo, a la mano, al cementerio…) y dar vuelta la carta la baja', () => {
    const up = run([{ type: 'move', id: 'p1', to: 'extra', faceUp: true }])

    for (const action of [
      { type: 'place', id: 'p1', zone: 'mz', index: 1, pos: 'atk', how: 'special' },
      { type: 'move', id: 'p1', to: 'hand' },
      { type: 'move', id: 'p1', to: 'gy' },
      { type: 'move', id: 'p1', to: 'banished' },
    ] as const) {
      const after = matReducer(up, action)

      expect(after.extra).not.toContain('p1')
      expect(after.extraUp).toEqual([])
    }

    // «Dar vuelta boca abajo»: vuelve a mandarla al Extra sin `faceUp`.
    const flipped = matReducer(up, { type: 'move', id: 'p1', to: 'extra' })

    expect(flipped.extra).toContain('p1')
    expect(flipped.extraUp).toEqual([])
  })

  it('varias boca arriba conviven (la última que llegó es la de arriba) y recuperar una carta propia puede dejarla boca arriba', () => {
    const two = run([
      { type: 'move', id: 'p1', to: 'extra', faceUp: true },
      { type: 'move', id: 'p2', to: 'extra', faceUp: true },
    ])

    expect(two.extraUp).toEqual(['p1', 'p2'])

    // Un monstruo mío que el rival tomó del cementerio y ya no está en mi mesa.
    const away = run([{ type: 'move', id: 'p1', to: 'gy' }, { type: 'give', id: 'p1' }])

    expect(matReducer(away, { type: 'regain', id: 'p1', to: 'extra', faceUp: true }).extraUp).toEqual(['p1'])
    expect(matReducer(away, { type: 'regain', id: 'p1', to: 'extra' }).extraUp).toEqual([])
  })

  it('el registro cuenta la Invocación de Péndulo como tal, no como Especial', () => {
    expect(describeMatAction(start(), { type: 'place', id: 'p1', zone: 'mz', index: 0, pos: 'atk', how: 'pendulum' }, nameOf)).toBe('Invocación de Péndulo de P1 en ataque')
    expect(describeMatAction(start(), { type: 'place', id: 'p1', zone: 'mz', index: 0, pos: 'def', how: 'pendulum' }, nameOf)).toBe('Invocación de Péndulo de P1 en defensa')
    expect(describeMatAction(start(), { type: 'place', id: 'p1', zone: 'mz', index: 0, pos: 'atk', how: 'special' }, nameOf)).toBe('Invocación Especial de P1 en ataque')
  })

  it('el registro lo cuenta: «va al Extra Deck boca arriba»', () => {
    expect(describeMatAction(start(), { type: 'move', id: 'p1', to: 'extra', faceUp: true }, nameOf)).toBe('P1 va al Extra Deck boca arriba')
    expect(describeMatAction(start(), { type: 'move', id: 'p1', to: 'extra' }, nameOf)).toBe('P1 vuelve al Extra Deck')
  })
})

describe('el menú de una carta con el Extra boca arriba', () => {
  it('un Monstruo de Péndulo ofrece «Al Extra Deck boca arriba» desde la mano, el cementerio y el destierro; uno común, no; y desde el campo su «Al cementerio» ya lo manda al Extra (regla de Péndulo)', () => {
    expect(labels(start(), 'p2')).toContain('Al Extra Deck boca arriba')
    expect(labels(run([{ type: 'move', id: 'p2', to: 'gy' }]), 'p2')).toContain('Al Extra Deck boca arriba')
    expect(labels(run([{ type: 'move', id: 'p2', to: 'banished' }]), 'p2')).toContain('Al Extra Deck boca arriba')
    expect(labels(onField('a1'), 'a1')).not.toContain('Al Extra Deck boca arriba')

    // Desde el campo no hay dos opciones que hagan lo mismo: «Al cementerio» dice a dónde va de verdad, y uno común sigue con el suyo.
    expect(labels(onField('p1'), 'p1')).toContain('Al cementerio (al Extra Deck)')
    expect(labels(onField('p1'), 'p1')).not.toContain('Al cementerio')
    expect(labels(onField('p1'), 'p1')).not.toContain('Al Extra Deck boca arriba')
    expect(labels(onField('a1'), 'a1')).toContain('Al cementerio')
    expect(listCardActions(onField('p1'), 'p1', kindOf, nameOf).find((item) => item.label === 'Al cementerio (al Extra Deck)')?.action).toEqual({ type: 'move', id: 'p1', to: 'extra', faceUp: true })
  })

  it('pendulumOnField y pileAction: un Péndulo en una zona de monstruo o de Péndulo que va al cementerio va al Extra boca arriba; en otro lugar, o a otra pila, no', () => {
    const scale = run([{ type: 'place', id: 'p1', zone: 'st', index: 0, pos: 'atk', how: 'scale' }])
    const middle = run([{ type: 'place', id: 'p1', zone: 'st', index: 2, pos: 'atk' }])
    const toExtra = { type: 'move', id: 'p1', to: 'extra', faceUp: true }

    expect(pendulumOnField(onField('p1'), 'p1', kindOf)).toBe(true)
    expect(pendulumOnField(scale, 'p1', kindOf)).toBe(true)
    // Una zona de Mágicas y Trampas del medio la trata como Mágica Continua; en la mano, el cementerio o un monstruo común, no.
    expect(pendulumOnField(middle, 'p1', kindOf)).toBe(false)
    expect(pendulumOnField(start(), 'p1', kindOf)).toBe(false)
    expect(pendulumOnField(onField('a1'), 'a1', kindOf)).toBe(false)

    expect(pileAction(onField('p1'), 'p1', 'gy', kindOf)).toEqual(toExtra)
    expect(pileAction(scale, 'p1', 'gy', kindOf)).toEqual(toExtra)
    expect(pileAction(middle, 'p1', 'gy', kindOf)).toEqual({ type: 'move', id: 'p1', to: 'gy' })
    expect(pileAction(start(), 'p1', 'gy', kindOf)).toEqual({ type: 'move', id: 'p1', to: 'gy' })
    expect(pileAction(onField('p1'), 'p1', 'banished', kindOf)).toEqual({ type: 'move', id: 'p1', to: 'banished' })
    expect(pileAction(onField('p1'), 'p1', 'hand', kindOf)).toEqual({ type: 'move', id: 'p1', to: 'hand' })
    expect(pileAction(onField('a1'), 'a1', 'gy', kindOf)).toEqual({ type: 'move', id: 'a1', to: 'gy' })

    // Y el resultado: boca arriba en el Extra, no en el cementerio.
    const after = matReducer(onField('p1'), pileAction(onField('p1'), 'p1', 'gy', kindOf))

    expect(after.gy).toEqual([])
    expect(after.extraUp).toEqual(['p1'])
  })

  it('un Péndulo nunca va boca abajo al Extra, de ningún lado ni por ninguna ruta (menú, material, arrastre, lote); uno que no es de Péndulo, boca abajo como siempre', () => {
    const fused = run([{ type: 'place', id: 'x1', zone: 'emz', index: 0, pos: 'atk', how: 'special' }])
    const link = run([{ type: 'place', id: 'x2', zone: 'emz', index: 0, pos: 'atk', how: 'special' }])
    const toExtraMoves = (state: MatState, id: string) =>
      listCardActions(state, id, kindOf, nameOf)
        .flatMap((item) => [item, ...(item.choices ?? [])])
        .flatMap((item) => (item.action.type === 'move' && item.action.to === 'extra' ? [item.action] : []))
    const material = run([
      { type: 'place', id: 'x3', zone: 'emz', index: 0, pos: 'atk', how: 'special' },
      { type: 'move', id: 'x1', to: 'gy' },
      { type: 'attach', id: 'x1', to: 'x3' },
    ])
    const pendulumPlaces: [MatState, string][] = [
      [fused, 'x1'],
      [run([{ type: 'move', id: 'x1', to: 'gy' }]), 'x1'],
      [run([{ type: 'move', id: 'x1', to: 'banished' }]), 'x1'],
      [material, 'x1'],
      [start(), 'p2'],
      [onField('p1'), 'p1'],
      [run([{ type: 'move', id: 'p2', to: 'gy' }]), 'p2'],
    ]

    // El Fusión de Péndulo del campo va al Extra sólo por «Al cementerio (al Extra Deck)», boca arriba.
    expect(labels(fused, 'x1')).toContain('Al cementerio (al Extra Deck)')
    expect(labels(fused, 'x1')).not.toContain('Al Extra Deck')
    for (const [state, id] of pendulumPlaces) {
      const moves = toExtraMoves(state, id)

      expect(moves.length).toBeGreaterThan(0)
      expect(moves.every((move) => move.type === 'move' && move.faceUp === true)).toBe(true)
      // Arrastrado al Extra (o a la mano o al deck, siendo del Extra), también boca arriba.
      expect(pileAction(state, id, 'extra', kindOf)).toEqual({ type: 'move', id, to: 'extra', faceUp: true })
    }
    expect(pileAction(fused, 'x1', 'hand', kindOf)).toEqual({ type: 'move', id: 'x1', to: 'extra', faceUp: true })
    // Un lote «al Extra» de varios Péndulos desde un visor, boca arriba.
    const both = run([{ type: 'move', id: 'p1', to: 'gy' }, { type: 'move', id: 'p2', to: 'gy' }])
    const lot = listBatchActions(both, ['p1', 'p2'], kindOf, nameOf).find((item) => item.label === 'Al Extra Deck boca arriba')

    expect(lot?.action).toEqual({ type: 'batch', actions: [{ type: 'move', id: 'p1', to: 'extra', faceUp: true }, { type: 'move', id: 'p2', to: 'extra', faceUp: true }] })

    // Uno que no es de Péndulo, boca abajo como siempre.
    expect(labels(link, 'x2')).toContain('Al Extra Deck')
    expect(labels(link, 'x2')).not.toContain('Al Extra Deck boca arriba')
    expect(toExtraMoves(link, 'x2').every((move) => move.type === 'move' && !move.faceUp)).toBe(true)
    expect(pileAction(link, 'x2', 'extra', kindOf)).toEqual({ type: 'move', id: 'x2', to: 'extra' })
  })

  it('una carta boca arriba en el Extra se invoca por Péndulo (sin materiales) y vuelve a la mano; no se «revela» ni se da vuelta boca abajo', () => {
    const up = run([{ type: 'place', id: 'a1', zone: 'mz', index: 0, pos: 'atk', how: 'normal' }, { type: 'move', id: 'p1', to: 'extra', faceUp: true }])
    const menu = labels(up, 'p1')

    expect(menu).toEqual(expect.arrayContaining(['Invocación de Péndulo', 'A la mano']))
    expect(menu).not.toContain('Dar vuelta boca abajo')
    expect(menu).not.toContain('Revelar')
    expect(menu).not.toContain('Invocación Especial')

    const summon = listCardActions(up, 'p1', kindOf, nameOf).find((item) => item.label === 'Invocación de Péndulo')!

    expect(summon.choices?.map((choice) => choice.action.type)).toEqual(['place', 'place'])
    // La jugada dice que es de Péndulo: así el registro la cuenta como tal. Una Invocación Especial de la mano sigue siendo Especial.
    expect(summon.choices?.map((choice) => choice.action.type === 'place' && choice.action.how)).toEqual(['pendulum', 'pendulum'])
    expect(listCardActions(up, 'b1', kindOf, nameOf).find((item) => item.label === 'Invocación Especial')?.choices?.map((choice) => choice.action.type === 'place' && choice.action.how)).toEqual(['special', 'special'])
    expect(summon.choices?.every((choice) => !choice.materials)).toBe(true)

    // Boca abajo en el Extra: lo de siempre (revelar; el Fusión pide materiales).
    const down = run([{ type: 'place', id: 'a1', zone: 'mz', index: 0, pos: 'atk', how: 'normal' }])

    expect(labels(down, 'x1')).toContain('Revelar')
    expect(labels(down, 'x1')).not.toContain('Invocación de Péndulo')
    expect(listCardActions(down, 'x1', kindOf, nameOf).find((item) => item.label === 'Invocación Especial')?.choices?.every((choice) => choice.materials)).toBe(true)
  })
})

describe('los monstruos del Extra Deck (Fusión, Sincronía, Xyz, Enlace): reglas de la mesa manual', () => {
  const inSt = (id: string) => run([{ type: 'place', id, zone: 'st', index: 2, pos: 'atk' }])
  const inMz = (id: string) => run([{ type: 'place', id, zone: 'mz', index: 0, pos: 'atk', how: 'special' }])
  const actionOf = (state: MatState, id: string, label: string) => listCardActions(state, id, kindOf, nameOf).find((item) => item.label === label)?.action

  it('en la zona de Mágicas y Trampas (como Mágica de Equipo) no se ponen boca abajo; un monstruo del Main Deck sí', () => {
    expect(labels(inSt('x2'), 'x2')).not.toContain('Poner boca abajo')
    expect(labels(inSt('x3'), 'x3')).not.toContain('Poner boca abajo')
    expect(labels(inSt('x2'), 'x2')).toEqual(expect.arrayContaining(['Al cementerio', 'Al Extra Deck']))
    expect(labels(inSt('a1'), 'a1')).toContain('Poner boca abajo')
  })

  it('en una zona de monstruo: un Xyz cambia de posición y se pone boca abajo (Libro de la Luna); un Link, nunca', () => {
    expect(labels(inMz('x3'), 'x3')).toEqual(expect.arrayContaining(['Pasar a defensa', 'Poner boca abajo']))
    expect(labels(inMz('x2'), 'x2')).not.toContain('Pasar a defensa')
    expect(labels(inMz('x2'), 'x2')).not.toContain('Poner boca abajo')
  })

  it('no ofrecen «A la mano» ni «Al deck» desde el campo, el cementerio, el destierro, como material ni boca arriba en el Extra: «Al Extra Deck», boca abajo', () => {
    const material = run([
      { type: 'place', id: 'x3', zone: 'emz', index: 0, pos: 'atk', how: 'special' },
      { type: 'attach', id: 'x2', to: 'x3' },
      { type: 'move', id: 'a1', to: 'gy' },
      { type: 'attach', id: 'a1', to: 'x3' },
    ])
    const places = [
      [inMz('x3'), 'x3'],
      [inSt('x2'), 'x2'],
      [run([{ type: 'move', id: 'x3', to: 'gy' }]), 'x3'],
      [run([{ type: 'move', id: 'x2', to: 'banished' }]), 'x2'],
      [material, 'x2'],
    ] as const

    for (const [state, id] of places) {
      expect(labels(state, id)).not.toContain('A la mano')
      expect(labels(state, id)).not.toContain('Al deck')
      expect(actionOf(state, id, 'Al Extra Deck')).toEqual({ type: 'move', id, to: 'extra' })
    }

    // Un material del Main Deck sigue volviendo a la mano; un Péndulo del Main boca arriba en el Extra también, uno del Extra (Fusión de Péndulo) no.
    expect(labels(material, 'a1')).toContain('A la mano')
    expect(labels(run([{ type: 'move', id: 'p1', to: 'extra', faceUp: true }]), 'p1')).toContain('A la mano')
    expect(labels(run([{ type: 'place', id: 'x1', zone: 'mz', index: 0, pos: 'atk' }, { type: 'move', id: 'x1', to: 'extra', faceUp: true }]), 'x1')).not.toContain('A la mano')
  })

  it('arrastrado a la mano o al deck (`pileAction`) vuelve al Extra Deck boca abajo (uno de Péndulo, boca arriba); uno del Main, o a otra pila, va adonde se soltó', () => {
    const fused = inMz('x3')
    const toExtra = { type: 'move', id: 'x3', to: 'extra' }

    expect(pileAction(fused, 'x3', 'hand', kindOf)).toEqual(toExtra)
    expect(pileAction(fused, 'x3', 'deck', kindOf)).toEqual(toExtra)
    expect(pileAction(run([{ type: 'move', id: 'x2', to: 'gy' }]), 'x2', 'hand', kindOf)).toEqual({ type: 'move', id: 'x2', to: 'extra' })
    expect(pileAction(fused, 'x3', 'banished', kindOf)).toEqual({ type: 'move', id: 'x3', to: 'banished' })
    expect(pileAction(onField('p1'), 'p1', 'hand', kindOf)).toEqual({ type: 'move', id: 'p1', to: 'hand' })

    const after = matReducer(fused, pileAction(fused, 'x3', 'hand', kindOf))

    expect(after.hand).not.toContain('x3')
    expect(after.extra).toContain('x3')
    expect(after.extraUp).toEqual([])
    expect(describeMatAction(fused, toExtra as MatAction, nameOf)).toBe('X3 vuelve al Extra Deck')
  })

  it('uno del rival que controlo (`f.`) tampoco va a la mano: «Al Extra Deck» lo devuelve al Extra de su dueño', () => {
    const taken = matReducer(start(), { type: 'take', id: 'f.c9', zone: 'mz', index: 0, pos: 'atk' })

    expect(labels(taken, 'f.c9')).not.toContain('A la mano')
    expect(actionOf(taken, 'f.c9', 'Al Extra Deck')).toEqual({ type: 'move', id: 'f.c9', to: 'extra' })
  })
})

describe('la Invocación de Péndulo desde la mano, con dos escalas activas', () => {
  /** Dos escalas: un Monstruo de Péndulo boca arriba en la zona 0 y otro en la 4 de Mágicas y Trampas. */
  const twoScales = () =>
    run([
      { type: 'place', id: 'p1', zone: 'st', index: 0, pos: 'atk', how: 'scale' },
      { type: 'place', id: 'p2', zone: 'st', index: 4, pos: 'atk', how: 'scale' },
    ])
  const pendulumSummon = (state: MatState, id: string) => listCardActions(state, id, kindOf, nameOf).find((item) => item.label === 'Invocación de Péndulo')

  it('un monstruo de la mano la ofrece con dos escalas, junto a la Especial; la jugada es una invocación de Péndulo (`how: \'pendulum\'`)', () => {
    const state = twoScales()
    const summon = pendulumSummon(state, 'b1')

    expect(labels(state, 'b1')).toEqual(expect.arrayContaining(['Invocación Especial', 'Invocación de Péndulo']))
    expect(summon?.choices?.map((choice) => choice.action)).toEqual([
      { type: 'place', id: 'b1', zone: 'mz', index: 0, pos: 'atk', how: 'pendulum' },
      { type: 'place', id: 'b1', zone: 'mz', index: 0, pos: 'def', how: 'pendulum' },
    ])

    const attack = summon!.choices![0]!.action

    expect(matReducer(state, attack).mz[0]?.id).toBe('b1')
    expect(describeMatAction(state, attack, nameOf)).toBe('Invocación de Péndulo de B1 en ataque')
    // La Especial de la misma carta sigue siendo Especial.
    expect(listCardActions(state, 'b1', kindOf, nameOf).find((item) => item.label === 'Invocación Especial')?.choices?.map((choice) => choice.action.type === 'place' && choice.action.how)).toEqual(['special', 'special'])
  })

  it('no se ofrece con una sola escala, ni con una escala boca abajo, ni con un no-Péndulo o un Péndulo fuera de las zonas 0 y 4 de escala', () => {
    const one = run([{ type: 'place', id: 'p1', zone: 'st', index: 0, pos: 'atk', how: 'scale' }])
    const down = run([
      { type: 'place', id: 'p1', zone: 'st', index: 0, pos: 'set' },
      { type: 'place', id: 'p2', zone: 'st', index: 4, pos: 'atk', how: 'scale' },
    ])
    const notPendulum = run([
      { type: 'place', id: 'c1', zone: 'st', index: 0, pos: 'atk' },
      { type: 'place', id: 'p2', zone: 'st', index: 4, pos: 'atk', how: 'scale' },
    ])
    const middle = run([
      { type: 'place', id: 'p1', zone: 'st', index: 2, pos: 'atk' },
      { type: 'place', id: 'p2', zone: 'st', index: 4, pos: 'atk', how: 'scale' },
    ])

    for (const state of [one, down, notPendulum, middle]) {
      expect(labels(state, 'b1')).toContain('Invocación Especial')
      expect(labels(state, 'b1')).not.toContain('Invocación de Péndulo')
    }
  })

  it('no se ofrece para una ficha, ni para una carta del Extra Deck que está en la mano (un Fusión de Péndulo)', () => {
    const token = matReducer(twoScales(), { type: 'token', zone: 'mz', index: 0, pos: 'atk' })
    const inHand = matReducer(twoScales(), { type: 'move', id: 'x1', to: 'hand' })

    expect(labels(token, 'token-1')).not.toContain('Invocación de Péndulo')
    expect(labels(inHand, 'x1')).toContain('Invocación Especial')
    expect(labels(inHand, 'x1')).not.toContain('Invocación de Péndulo')
  })

  it('activeScales: sólo los Monstruos de Péndulo boca arriba en la zona 0 o la 4 de Mágicas y Trampas', () => {
    expect(activeScales(start(), kindOf)).toEqual([])
    expect(activeScales(twoScales(), kindOf)).toEqual([
      { index: 0, id: 'p1' },
      { index: 4, id: 'p2' },
    ])
    expect(activeScales(run([{ type: 'place', id: 'p1', zone: 'st', index: 0, pos: 'set' }]), kindOf)).toEqual([])
    expect(activeScales(run([{ type: 'place', id: 'c1', zone: 'st', index: 4, pos: 'atk' }]), kindOf)).toEqual([])
    expect(activeScales(run([{ type: 'place', id: 'p1', zone: 'st', index: 2, pos: 'atk' }]), kindOf)).toEqual([])
    expect(activeScales(run([{ type: 'place', id: 'p1', zone: 'mz', index: 0, pos: 'atk' }]), kindOf)).toEqual([])
    expect(activeScales(matReducer(start(), { type: 'token', zone: 'st', index: 0 }), kindOf)).toEqual([])
  })
})

describe('lo que viaja y lo que se guarda', () => {
  it('la jugada con `faceUp` y la mesa con `extraUp` se entienden por la red (una mesa de una versión anterior, sin `extraUp`, también)', () => {
    const wire = (action: unknown) => parseMessage(JSON.stringify({ t: 'act', n: 1, wire: { action, reveal: {} } }))

    expect(wire({ type: 'move', id: 'c1', to: 'extra', faceUp: true })).not.toBeNull()
    expect(wire({ type: 'regain', id: 'c1', to: 'extra', faceUp: true, auto: true })).not.toBeNull()
    expect(wire({ type: 'move', id: 'c1', to: 'extra', faceUp: 'sí' })).toBeNull()
    // La Invocación de Péndulo también (`how: 'pendulum'`).
    expect(wire({ type: 'place', id: 'c1', zone: 'mz', index: 0, pos: 'atk', how: 'pendulum' })).not.toBeNull()
    expect(wire({ type: 'place', id: 'c1', zone: 'mz', index: 0, pos: 'atk', how: 'raro' })).toBeNull()

    // Por la red las cartas van con ids opacos (`c1`…).
    const wireTable = createMatState(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], ['c8', 'c9'], 5)
    const table = (extra: Record<string, unknown>) => ({ ...wireTable, ...extra })
    const sync = (state: unknown) => parseMessage(JSON.stringify({ t: 'sync', n: 0, known: {}, lp: 8000, lifeN: 0, state }))
    const withUp = table({ extraUp: ['c9'] })
    const old = { ...table({}), extraUp: undefined }

    expect(sync(withUp)).not.toBeNull()
    expect(sync(old)).not.toBeNull()
    // Una carta boca arriba que no está en el Extra, o ids raros, no.
    expect(sync(table({ extraUp: ['c1'] }))).toBeNull()
    expect(sync(table({ extraUp: [{ id: 'c9' }] }))).toBeNull()
  })

  it('las cartas boca arriba del Extra son públicas (el rival las ve) y viajan con el id opaco como todo lo demás', () => {
    const up = run([{ type: 'move', id: 'p1', to: 'extra', faceUp: true }, { type: 'move', id: 'p2', to: 'extra' }])

    expect([...publicIds(up)].filter((id) => ['p1', 'p2', 'x1'].includes(id))).toEqual(['p1'])
    expect(mapMatIds(up, (id) => `opaque-${id}`).extraUp).toEqual(['opaque-p1'])
  })
})

describe('el duelo: el rival ve las cartas boca arriba de tu Extra Deck', () => {
  const settings = { lp: 8000, hand: 5, limitMin: 50, format: 'unlimited', match: false, siding: false } as const
  const hostTable = createMatState(['card-1000-1', 'card-1001-1', 'card-1002-1', 'card-1003-1', 'card-1004-1', 'card-1005-1', 'card-1006-1'], ['card-1900-1', 'card-1901-1'], 5)
  const guestTable = createMatState(['card-5000-1', 'card-5001-1', 'card-5002-1', 'card-5003-1', 'card-5004-1', 'card-5005-1', 'card-5006-1'], ['card-5900-1'], 5)

  function started() {
    const room = createMemoryRoom()
    const host = createDuel(room.join(), { role: 'host', name: 'Ana', sid: 'host-1', settings })
    const guest = createDuel(room.join(), { role: 'guest', name: 'Beto', sid: 'guest-1' })

    room.flush()
    host.start(hostTable)
    guest.start(guestTable)
    room.flush()

    return { room, host, guest }
  }

  it('Ana manda un Monstruo de Péndulo al Extra boca arriba: Beto lo ve (con su carta) y el resto del Extra sigue oculto; si lo invoca, deja de verse', () => {
    const { room, host, guest } = started()

    host.play({ type: 'place', id: 'card-1000-1', zone: 'mz', index: 0, pos: 'atk', how: 'normal' })
    host.play({ type: 'move', id: 'card-1000-1', to: 'extra', faceUp: true })
    room.flush()

    expect(host.getSnapshot().mine!.extraUp).toEqual(['card-1000-1'])

    const rival = guest.getSnapshot().theirs!
    const [shown] = rival.state.extraUp

    expect(rival.state.extraUp).toHaveLength(1)
    expect(rival.state.extra).toContain(shown)
    expect(rival.state.extra).toHaveLength(3)
    // Beto sabe cuál es (la ve), pero no las otras dos del Extra.
    expect(rival.known[shown!]).toBe('card-1000-1')
    expect(Object.keys(rival.known).filter((id) => rival.state.extra.includes(id))).toEqual([shown])

    host.play({ type: 'place', id: 'card-1000-1', zone: 'mz', index: 1, pos: 'def', how: 'special' })
    room.flush()
    expect(guest.getSnapshot().theirs!.state.extraUp).toEqual([])
    expect(guest.getSnapshot().theirs!.state.mz[1]).not.toBeNull()
  })

  it('al recargar la página (se vuelve a armar la mesa con las mismas jugadas) la carta sigue boca arriba', () => {
    const { room, host } = started()

    host.play({ type: 'move', id: 'card-1001-1', to: 'extra', faceUp: true })
    room.flush()

    const snapshot = host.getSnapshot()
    const restored = createDuel(createMemoryRoom().join(), {
      role: 'host',
      name: 'Ana',
      sid: 'host-2',
      settings,
      restore: { v: 1, role: 'host', initial: snapshot.initial!, actions: [...snapshot.actions], lp: 8000, timer: snapshot.life.timer, starter: snapshot.starter, savedAt: Date.now(), rival: 'Beto' },
    })

    expect(restored.getSnapshot().mine!.extraUp).toEqual(['card-1001-1'])
  })
})

describe('un Monstruo de Péndulo usado como Sacrificio o material va al Extra Deck boca arriba', () => {
  // P1 (Péndulo) en la zona 0 y B1 (común) en la 1; en la mano quedan A1, P2 y C1.
  const field = () => run([
    { type: 'place', id: 'p1', zone: 'mz', index: 0, pos: 'atk', how: 'normal' },
    { type: 'place', id: 'b1', zone: 'mz', index: 1, pos: 'set', how: 'normal' },
  ])
  const tribute: Extract<MatAction, { type: 'tribute' }> = { type: 'tribute', id: 'a1', tributes: ['p1', 'b1'], zone: 'mz', index: 2, pos: 'atk' }

  it('withPendulumUp: los Sacrificios y los materiales de Fusión, Sincronía y Enlace que son Péndulos propios en el campo; los de un Xyz no; sin ninguno, la jugada va sin `up`', () => {
    expect(withPendulumUp(field(), tribute, kindOf)).toEqual({ ...tribute, up: ['p1'] })

    for (const how of ['fusion', 'synchro', 'link'] as const) {
      expect(withPendulumUp(field(), { type: 'summon', id: 'x2', how, materials: ['p1', 'b1'], zone: 'emz', index: 0, pos: 'atk' }, kindOf).up).toEqual(['p1'])
    }

    expect(withPendulumUp(field(), { type: 'summon', id: 'x3', how: 'xyz', materials: ['p1', 'b1'], zone: 'emz', index: 0, pos: 'atk' }, kindOf)).not.toHaveProperty('up')
    expect(withPendulumUp(field(), { ...tribute, tributes: ['b1'] }, kindOf)).not.toHaveProperty('up')
    // Un `up` viejo no queda colgado: se vuelve a decidir.
    expect(withPendulumUp(field(), { ...tribute, tributes: ['b1'], up: ['p1'] }, kindOf)).not.toHaveProperty('up')
    // Una ficha y una carta del rival que controlo no son mías: no van a mi Extra (la del rival vuelve a su dueño, `mat-control.ts`).
    const mixed = run([{ type: 'token', zone: 'mz', index: 3 }, { type: 'take', id: 'f.c9', zone: 'mz', index: 4, pos: 'atk' }], field())

    expect(withPendulumUp(mixed, { type: 'summon', id: 'x2', how: 'link', materials: ['p1', 'token-1', 'f.c9'], zone: 'emz', index: 0, pos: 'atk' }, (id) => (id === 'f.c9' || id.startsWith('token') ? PENDULUM : kindOf(id))).up).toEqual(['p1'])
  })

  it('Invocación por Sacrificio: el Péndulo va al Extra boca arriba y el común al cementerio; sin `up` (una jugada de antes), los dos al cementerio, como siempre', () => {
    const after = matReducer(field(), { ...tribute, up: ['p1'] })

    expect(after.mz[2]?.id).toBe('a1')
    expect(after.extra).toEqual([...EXTRA, 'p1'])
    expect(after.extraUp).toEqual(['p1'])
    expect(after.gy).toEqual(['b1'])

    const old = matReducer(field(), tribute)

    expect(old.gy).toEqual(['p1', 'b1'])
    expect(old.extraUp).toEqual([])
    expect(old.mz[2]?.id).toBe('a1')
  })

  it('Fusión, Sincronía y Enlace: los materiales de Péndulo al Extra boca arriba y los demás al cementerio; un Xyz los deja debajo aunque traiga `up`', () => {
    for (const how of ['fusion', 'synchro', 'link'] as const) {
      const after = matReducer(field(), { type: 'summon', id: 'x2', how, materials: ['p1', 'b1'], zone: 'emz', index: 0, pos: 'atk', up: ['p1'] })

      expect(after.emz[0]?.id).toBe('x2')
      expect(after.extra).toEqual(['x1', 'x3', 'p1'])
      expect(after.extraUp).toEqual(['p1'])
      expect(after.gy).toEqual(['b1'])
    }

    const xyz = matReducer(field(), { type: 'summon', id: 'x3', how: 'xyz', materials: ['p1', 'b1'], zone: 'emz', index: 0, pos: 'atk', up: ['p1'] })

    expect(xyz.emz[0]).toEqual({ id: 'x3', pos: 'atk', counters: 0, materials: ['p1', 'b1'] })
    expect(xyz.extraUp).toEqual([])
    expect(xyz.gy).toEqual([])
  })

  it('withoutPendulumUp le saca el `up` (para un rival de antes); a lo demás no lo toca', () => {
    expect(withoutPendulumUp({ ...tribute, up: ['p1'] })).toEqual(tribute)
    expect(withoutPendulumUp(tribute)).toBe(tribute)
    const move: MatAction = { type: 'move', id: 'p1', to: 'extra', faceUp: true }
    expect(withoutPendulumUp(move)).toBe(move)
  })

  it('viaja por la red con ids opacos, se guarda y se comparte: el `up` no se pierde', () => {
    const wire = (action: unknown) => parseMessage(JSON.stringify({ t: 'act', n: 1, wire: { action, reveal: {} } }))

    expect(wire({ type: 'tribute', id: 'c1', tributes: ['c2', 'c3'], zone: 'mz', index: 0, pos: 'atk', up: ['c2'] })).not.toBeNull()
    expect(wire({ type: 'summon', id: 'c9', how: 'link', materials: ['c2', 'c3'], zone: 'emz', index: 0, pos: 'atk', up: ['c2'] })).not.toBeNull()
    expect(wire({ type: 'tribute', id: 'c1', tributes: ['c2'], zone: 'mz', index: 0, pos: 'atk', up: ['card-1-1'] })).toBeNull()
    expect(wire({ type: 'summon', id: 'c9', how: 'link', materials: ['c2'], zone: 'emz', index: 0, pos: 'atk', up: 'c2' })).toBeNull()

    const summon: MatAction = { type: 'summon', id: 'x2', how: 'link', materials: ['p1', 'b1'], zone: 'emz', index: 0, pos: 'atk', up: ['p1'] }

    expect(mapActionIds(summon, (id) => `o-${id}`)).toEqual({ ...summon, id: 'o-x2', materials: ['o-p1', 'o-b1'], up: ['o-p1'] })
    expect(mapActionIds(tribute, (id) => `o-${id}`)).not.toHaveProperty('up')

    // La partida guardada y el combo compartido (con ids de carta de verdad).
    const real = (id: string) => `card-${id.charCodeAt(0)}${id.slice(1)}-1`

    for (const action of [summon, { ...tribute, up: ['p1'] }, tribute].map((played) => mapActionIds(played as MatAction, real))) {
      expect(readMatAction(JSON.parse(JSON.stringify(action)))).toEqual(action)
      const writer = compactWriter([action])
      expect(compactReader(writer.table).action(writer.action(action))).toEqual(action)
    }
  })
})

describe('el duelo: un Péndulo usado como Sacrificio va al Extra boca arriba en las dos mesas', () => {
  const settings = { lp: 8000, hand: 5, limitMin: 50, format: 'unlimited', match: false, siding: false } as const
  const hostTable = createMatState(['card-1000-1', 'card-1001-1', 'card-1002-1', 'card-1003-1', 'card-1004-1', 'card-1005-1', 'card-1006-1'], ['card-1900-1'], 5)
  const guestTable = createMatState(['card-5000-1', 'card-5001-1', 'card-5002-1', 'card-5003-1', 'card-5004-1', 'card-5005-1', 'card-5006-1'], ['card-5900-1'], 5)
  const [pendulum, common, boss] = ['card-1000-1', 'card-1001-1', 'card-1002-1']

  /** Un cliente de antes: no anuncia las capacidades ni las lee del rival. */
  const withoutCaps = (text: string) => {
    const message = JSON.parse(text) as Record<string, unknown>
    if (message.t !== 'hello') return text
    delete message.caps
    return JSON.stringify(message)
  }
  const old = (end: ReturnType<ReturnType<typeof createMemoryRoom>['join']>): DuelTransport => ({
    send: (text) => end.send(withoutCaps(text)),
    onMessage: (listener) => end.onMessage((text) => listener(withoutCaps(text))),
    onPeer: (listener) => end.onPeer(listener),
    onWatchers: (listener) => end.onWatchers(listener),
    close: () => end.close(),
  })

  function sacrificed(guestOld: boolean) {
    const room = createMemoryRoom()
    const host = createDuel(room.join(), { role: 'host', name: 'Ana', sid: 'host-1', settings })
    const guestEnd = room.join()
    const guest = createDuel(guestOld ? old(guestEnd) : guestEnd, { role: 'guest', name: 'Beto', sid: 'guest-1' })

    room.flush()
    host.start(hostTable)
    guest.start(guestTable)
    room.flush()
    host.play({ type: 'place', id: pendulum, zone: 'mz', index: 0, pos: 'atk', how: 'normal' })
    host.play({ type: 'place', id: common, zone: 'mz', index: 1, pos: 'atk', how: 'special' })
    host.play({ type: 'tribute', id: boss, tributes: [pendulum, common], zone: 'mz', index: 2, pos: 'atk', up: [pendulum] })
    room.flush()

    const acts = room.sent.map((text) => parseMessage(text)).filter((message) => message?.t === 'act' && message.wire.action.type === 'tribute')

    return { host, guest, acts }
  }

  it('los dos nuevos: Ana lo ve boca arriba en su Extra y Beto también (sabe cuál es); el común, en el cementerio', () => {
    const { host, guest, acts } = sacrificed(false)
    const mine = host.getSnapshot().mine!
    const rival = guest.getSnapshot().theirs!

    expect(host.getSnapshot().peerCaps).toContain(PENDULUM_UP_CAP)
    expect(mine.extraUp).toEqual([pendulum])
    expect(mine.gy).toEqual([common])
    expect(acts).toHaveLength(1)
    expect(rival.state.extraUp).toHaveLength(1)
    expect(rival.known[rival.state.extraUp[0]!]).toBe(pendulum)
    expect(rival.state.gy.map((id) => rival.known[id])).toEqual([common])
    expect(rival.state.mz[2]).not.toBeNull()
  })

  it('con un rival de antes la jugada va sin `up`: el Péndulo va al cementerio en las dos mesas, como siempre (no se desfasan)', () => {
    const { host, guest, acts } = sacrificed(true)
    const mine = host.getSnapshot().mine!
    const rival = guest.getSnapshot().theirs!

    expect(host.getSnapshot().peerCaps).toEqual([])
    expect(mine.extraUp).toEqual([])
    expect(mine.gy).toEqual([pendulum, common])
    expect(acts).toHaveLength(1)
    expect(acts[0]?.t === 'act' && acts[0].wire.action).not.toHaveProperty('up')
    expect(rival.state.extraUp).toEqual([])
    expect(rival.state.gy.map((id) => rival.known[id])).toEqual([pendulum, common])
  })
})
