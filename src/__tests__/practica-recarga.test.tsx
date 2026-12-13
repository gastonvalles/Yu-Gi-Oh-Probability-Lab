// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setAutoPref } from '../app/auto-prefs'
import type { MatAction, MatState } from '../app/practice-mat'
import { PRACTICE_SESSION_KEY, peekPracticeSession } from '../app/practice-session-store'
import type { MatSession } from '../app/use-mat-session'
import { DeckModeScreen } from '../components/deck-mode/DeckModeScreen'
import { deckState, fillerCards, fortyCardMain, storeWith } from './support/deck-fixtures'

// La práctica de «Jugar solo» (la mesa manual) sobrevive a recargar: se monta la app en `#practice`, se juega, se desmonta (la pestaña que se recarga o que el celular
// descartó) y se vuelve a montar con lo mismo en el navegador. La mesa va de mentira (lo que dibuja lo prueban `practice-*`): acá importa qué partida recibe.
vi.mock('../components/deck-mode/lazy-steps', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../components/deck-mode/lazy-steps')>()),
  LazyPracticeSection: ({ session, state, onDispatch, onNewHand, onSeek }: { session: MatSession; state: MatState; onDispatch: (action: MatAction) => void; onNewHand: () => void; onSeek: (step: number) => void }) => (
    <>
      <p>mesa manual</p>
      <p data-testid="mano">{state.hand.join(' ')}</p>
      <p data-testid="campo">{state.mz.map((placed) => placed?.id ?? '-').join(' ')}</p>
      <p data-testid="paso">{`${session.cursor}/${session.actions.length}`}</p>
      <button type="button" onClick={() => onDispatch({ type: 'draw', count: 1 })}>
        robar
      </button>
      <button type="button" onClick={() => onDispatch({ type: 'place', id: state.hand[0]!, zone: 'mz', index: 2, pos: 'atk', how: 'normal' })}>
        invocar
      </button>
      <button type="button" onClick={() => onSeek(session.cursor - 1)}>
        atrás
      </button>
      <button type="button" onClick={onNewHand}>
        nueva mano
      </button>
    </>
  ),
  preloadHeavySteps: () => {},
}))
vi.mock('../components/auto/AutoSoloScreen', () => ({
  AutoSoloScreen: ({ onManual }: { onManual?: (game: null) => void }) => (
    <>
      <p>mesa automática</p>
      <button type="button" onClick={() => onManual?.(null)}>
        seguir en manual
      </button>
    </>
  ),
}))

beforeEach(() => {
  setAutoPref('duel', false)
  localStorage.clear()
  window.scrollTo = () => {}
  HTMLElement.prototype.scrollTo = () => {}
  window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '#')
})

/** Abre la app en `hash` con el deck de siempre (o `main`); «recargar» es desmontar y llamarla otra vez. */
const app = (hash: string, main = fortyCardMain()) => {
  window.history.replaceState(null, '', hash)

  return render(
    <Provider store={storeWith(deckState({ main }))}>
      <DeckModeScreen />
    </Provider>,
  )
}
const reload = (hash = '#practice', main?: ReturnType<typeof fortyCardMain>) => {
  cleanup()
  return app(hash, main)
}
const table = () => ({ mano: screen.getByTestId('mano').textContent, campo: screen.getByTestId('campo').textContent, paso: screen.getByTestId('paso').textContent })

describe('la práctica de Jugar solo, al recargar', () => {
  it('vuelve con la misma mano, el mismo campo y el mismo paso (también parado atrás)', async () => {
    app('#practice')
    await screen.findByText('mesa manual')
    fireEvent.click(screen.getByRole('button', { name: 'robar' }))
    fireEvent.click(screen.getByRole('button', { name: 'invocar' }))
    fireEvent.click(screen.getByRole('button', { name: 'robar' }))
    const before = table()
    expect(before.paso).toBe('3/3')
    expect(before.campo).not.toBe('- - - - -')

    reload()
    await screen.findByText('mesa manual')
    expect(table()).toEqual(before)

    // Retomada, se sigue jugando y se guarda igual; un paso atrás también vuelve como estaba.
    fireEvent.click(screen.getByRole('button', { name: 'atrás' }))
    const back = table()
    expect(back.paso).toBe('2/3')
    reload()
    await screen.findByText('mesa manual')
    expect(table()).toEqual(back)
  })

  it('una mano recién repartida, sin jugadas, también vuelve igual; «Nueva mano» guarda la nueva', async () => {
    app('#practice')
    await screen.findByText('mesa manual')
    const dealt = table()
    expect(dealt.paso).toBe('0/0')

    reload()
    await screen.findByText('mesa manual')
    expect(table()).toEqual(dealt)

    fireEvent.click(screen.getByRole('button', { name: 'robar' }))
    fireEvent.click(screen.getByRole('button', { name: 'nueva mano' }))
    expect(table().paso).toBe('0/0')
    expect(peekPracticeSession()?.session.actions).toEqual([])
  })

  it('con otro deck no se retoma: se reparte una mano nueva y se guarda la de ese deck', async () => {
    app('#practice')
    await screen.findByText('mesa manual')
    fireEvent.click(screen.getByRole('button', { name: 'robar' }))
    const saved = peekPracticeSession()!

    reload('#practice', [...fortyCardMain().slice(0, 39), ...fillerCards(1, 500)])
    await screen.findByText('mesa manual')
    expect(table().paso).toBe('0/0')
    expect(peekPracticeSession()?.deckKey).not.toBe(saved.deckKey)
  })

  it('lo guardado ilegible no rompe: se reparte como siempre', async () => {
    localStorage.setItem(PRACTICE_SESSION_KEY, '{"v":1,')
    app('#practice')
    await screen.findByText('mesa manual')

    expect(table().paso).toBe('0/0')
    expect(peekPracticeSession()?.v).toBe(1)
  })

  it('con el automático prendido, la que siguió en la mesa manual («Seguir en modo manual») vuelve a la manual, no al automático', async () => {
    vi.stubGlobal('Worker', class {})
    setAutoPref('duel', true)
    app('#practice')
    fireEvent.click(await screen.findByRole('button', { name: 'seguir en manual' }))
    await screen.findByText('mesa manual')
    fireEvent.click(screen.getByRole('button', { name: 'robar' }))
    const before = table()

    reload()
    expect(await screen.findByText('mesa manual')).toBeInTheDocument()
    expect(screen.queryByText('mesa automática')).toBeNull()
    expect(table()).toEqual(before)

    expect(peekPracticeSession()?.manual).toBe(true)

    // Al volver a Solo se olvida, como antes: recargar en la mesa abre la del interruptor (con la práctica guardada detrás).
    act(() => {
      window.history.replaceState(null, '', '#solo')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(peekPracticeSession()?.manual).toBeUndefined()
    reload()
    expect(await screen.findByText('mesa automática')).toBeInTheDocument()
  })
})
