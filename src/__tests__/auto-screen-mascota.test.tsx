// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { resetMascotChoiceForTests, resetMascotForTests } from '../app/mascot'
import { Mascot } from '../components/mascot/Mascot'
import { renderAuto } from './support/auto-screen-harness'

// «Jugar solo automático» y la mascota flotante: hasta 1100 px tu chapa de vidas va abajo a la izquierda, justo donde arranca la mascota, así que ahí espera afuera (como en el
// duelo por enlace). En escritorio las vidas van en las esquinas del campo y la mascota sigue flotando.

beforeEach(() => {
  // La mascota saluda sola la primera vez: acá ya la saludaron (el arnés limpia el almacenamiento antes).
  localStorage.setItem('ygo-lab:mascot-greeted', '1')
  resetMascotChoiceForTests()
  resetMascotForTests()
})

const floating = () => screen.queryByRole('button', { name: /^Saludar a/ })

describe('auto-screen · la mascota', () => {
  it('en el celular no tapa tus vidas: mientras dura el duelo espera afuera, y al salir vuelve a flotar', () => {
    render(<Mascot />)
    expect(floating()).toBeInTheDocument()

    renderAuto()
    expect(floating()).not.toBeInTheDocument()

    cleanup()
    render(<Mascot />)
    expect(floating()).toBeInTheDocument()
  })

  it('en escritorio sigue flotando (tus vidas van en la esquina del campo)', () => {
    const media = window.matchMedia

    window.matchMedia = ((query: string) => ({ ...media(query), matches: query.includes('reduce') || query === '(min-width: 1101px)' })) as typeof window.matchMedia
    render(<Mascot />)
    renderAuto()
    expect(floating()).toBeInTheDocument()
  })
})
