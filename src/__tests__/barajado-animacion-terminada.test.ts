// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'

import { shuffleHand } from '../app/shuffle-fx'

// Gastón: «se traba el duelo» (contra el bot de Angelechy, al pasarle el turno). `getAnimations()` sigue devolviendo la animación que ya terminó y se quedó con su `fill`, y su
// `finished` ya está resuelto: el barajado la esperaba como si todavía estuviera llegando, se volvía a llamar en cada microtarea y la página se colgaba sin soltar el hilo.

const original = { animate: Element.prototype.animate, getAnimations: Element.prototype.getAnimations }

afterEach(() => {
  Object.assign(Element.prototype, original)
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

it('una animación ya terminada de la carta no se espera: el barajado arranca y no se vuelve a llamar sin parar', async () => {
  const card = document.createElement('div')

  document.body.append(card)
  const finished = { playState: 'finished', finished: Promise.resolve(), effect: { getComputedTiming: () => ({ endTime: 500 }) } }
  const reads = vi.fn(() => [finished as unknown as Animation])
  const animate = vi.fn(() => ({ playState: 'running', currentTime: 0, onfinish: null, cancel() {}, pause() {} }) as unknown as Animation)

  Element.prototype.getAnimations = reads
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate

  shuffleHand([card])
  // Unas cuantas vueltas de microtareas: con el bucle, `getAnimations` se leería sin fin.
  for (let tick = 0; tick < 50; tick++) await Promise.resolve()

  expect(reads.mock.calls.length, 'lecturas de las animaciones de la carta').toBeLessThanOrEqual(2)
  expect(animate, 'el barajado arrancó').toHaveBeenCalled()
})
