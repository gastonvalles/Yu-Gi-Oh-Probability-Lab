// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { describe, expect, it } from 'vitest'

import { PlayerCard } from '../components/duel/DuelOpening'

// Card #26: en la sala, mientras gira, el dado salta hasta 4 rem por arriba de su lugar y tapaba «Listo». Lo de arriba de la tarjeta va encima del dado.
describe('la tarjeta de un jugador en la sala', () => {
  it('quién es, su nombre y «Listo» van por encima del dado (no quedan tapados cuando salta)', () => {
    render(
      <ul>
        <PlayerCard side="mine" caption="Vos" name="Gastón" ready>
          <span data-testid="dado" />
        </PlayerCard>
      </ul>,
    )
    const chip = document.querySelector('[data-ready-chip]')!
    for (const node of [screen.getByText('Vos'), screen.getByText('Gastón'), chip]) {
      expect(node).toHaveClass('relative', 'z-1')
    }
    // El dado viene después y sin capa propia: pasa por detrás.
    expect(chip.compareDocumentPosition(screen.getByTestId('dado')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
