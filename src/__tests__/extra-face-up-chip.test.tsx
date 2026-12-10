// @vitest-environment jsdom
import { configureStore } from '@reduxjs/toolkit'
import { cleanup, render as renderBare, screen, type RenderResult } from '@testing-library/react'
import '@testing-library/jest-dom'
import type { ReactElement } from 'react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createMatState, type MatState } from '../app/practice-mat'
import { DuelTable, type DuelSideView } from '../components/duel/DuelTable'
import { Harness, INITIAL, render as renderMat } from './support/practice-mat-harness'

vi.mock('../ygoprodeck', () => ({ fetchCardsByIds: vi.fn(async () => []) }))

/**
 * El chip «N boca arriba» de la casilla del Extra (`PileBadge up`): con Monstruos de Péndulo boca arriba se ve el ojo y cuántos son, debajo del total, en la pila propia
 * (mesa de práctica y duelo) y en la del rival; sin ninguno, no hay chip. El chip es sólo para mirar: el texto lo sigue diciendo el nombre de la casilla.
 */
const store = configureStore({ reducer: { settings: (state = { handSize: 5, deckFormat: 'unlimited' as const }) => state } })
const render = (ui: ReactElement): RenderResult => renderBare(<Provider store={store}>{ui}</Provider>)

const main = Array.from({ length: 12 }, (_, index) => `card-${1000 + index}-1`)
const extra = ['card-9001-1', 'card-9002-1', 'card-9003-1', 'card-9004-1']
const start = createMatState(main, extra, 5)
/** El Extra con las `n` últimas boca arriba (los Péndulos que llegaron al final). */
const withUp = (n: number): MatState => ({ ...start, extraUp: n > 0 ? extra.slice(-n) : [] })

const side = (state: MatState): DuelSideView => ({ state, artOf: (id) => `https://images.ygoprodeck.com/images/cards_small/${id.replace(/\D/g, '')}.jpg` })

const chipOf = (pile: Element | null) => pile?.querySelector('[data-pile-up]') ?? null

afterEach(() => {
  cleanup()
})

describe('el chip de los Péndulos boca arriba en la casilla del Extra', () => {
  it('en el duelo, sin boca arriba no hay chip y el nombre dice sólo el total, propio y del rival', () => {
    render(<DuelTable mine={side(withUp(0))} theirs={side(withUp(0))} />)

    for (const pile of [document.querySelector('[data-drop="extra"]'), document.querySelector('[data-rival-drop="extra"]')]) {
      expect(pile).toHaveAttribute('aria-label', 'Extra: 4')
      expect(chipOf(pile)).toBeNull()
    }
  })

  it('en el duelo, con 1 y con 3 boca arriba el chip lleva el número y el nombre sigue diciendo «N boca arriba», propio y del rival', () => {
    render(<DuelTable mine={side(withUp(1))} theirs={side(withUp(3))} />)

    const mine = document.querySelector('[data-drop="extra"]')
    const theirs = document.querySelector('[data-rival-drop="extra"]')
    expect(mine).toHaveAttribute('aria-label', 'Extra: 4, 1 boca arriba')
    expect(theirs).toHaveAttribute('aria-label', 'Extra: 4, 3 boca arriba')
    expect(chipOf(mine)).toHaveAttribute('data-pile-up', '1')
    expect(chipOf(mine)).toHaveTextContent(/^1$/)
    expect(chipOf(theirs)).toHaveAttribute('data-pile-up', '3')
    expect(chipOf(theirs)).toHaveTextContent(/^3$/)

    for (const chip of [chipOf(mine)!, chipOf(theirs)!]) {
      // Sólo para mirar (el lector de pantalla lo oye en el nombre de la casilla) y sin toques.
      expect(chip).toHaveAttribute('aria-hidden', 'true')
      expect(chip.closest('.pointer-events-none')).not.toBeNull()
      // La carta del rival gira; el chip no: no está adentro de nada girado.
      expect(chip.closest('.rotate-180')).toBeNull()
      // El ojo del set (`Icon`), no un SVG suelto ni otro dibujo.
      expect(chip.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }
    // El total sigue a la vista, aparte del chip.
    expect(mine?.textContent).toContain('4')
  })

  it('en la mesa de práctica, la pila propia muestra el chip con las boca arriba y lo saca sin ninguna', () => {
    const view = renderMat(<Harness initial={{ ...INITIAL, extraUp: ['card-7-1'] }} />)

    const pile = screen.getByRole('button', { name: 'Extra: 1, 1 boca arriba' })
    expect(chipOf(pile)).toHaveAttribute('data-pile-up', '1')

    view.unmount()
    renderMat(<Harness />)
    const plain = screen.getByRole('button', { name: 'Extra: 1' })
    expect(chipOf(plain)).toBeNull()
  })
})
