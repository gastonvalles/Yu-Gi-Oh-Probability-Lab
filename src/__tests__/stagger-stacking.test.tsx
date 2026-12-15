// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { NAMED } from '../app/named-frames'
import { StepHero } from '../components/StepHero'

afterEach(cleanup)

describe('los globos de ayuda no quedan debajo del bloque que sigue', () => {
  it('el escalonado de las entradas no deja una animación con relleno al final: una animación que sigue aplicada deja a cada bloque como una capa propia y tapa los globos del anterior', () => {
    // Cada hijo de un `anim-stagger` entra con `stagger-in` (`named-motion.ts`): con relleno hacia atrás (espera en su primer cuadro) y no hacia adelante.
    expect(NAMED['stagger-in']).toMatchObject({ ms: 380, fill: 'backwards' })
  })

  it('el encabezado de cada vista (donde vive el globo de la ayuda) va por encima de los bloques que le siguen', () => {
    render(<StepHero title="Banlists" icon="tag" subtitle="Las listas" help="Qué es esto" />)

    expect(screen.getByRole('banner')).toHaveClass('relative', 'z-20')
  })
})
