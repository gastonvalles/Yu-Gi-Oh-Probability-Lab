/** @vitest-environment jsdom */
import { configureStore } from '@reduxjs/toolkit'
import { cleanup, render as renderBare } from '@testing-library/react'
import '@testing-library/jest-dom'
import type { ReactElement } from 'react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { EASE_IN_OUT } from '../app/motion'
import type { CardPose } from '../app/use-card-flights'
import { SPOTLIGHT_TRAVEL_MS, Spotlight } from '../components/probability/MatFx'
import { fakeAnimation, pushWaapi, type WaapiCall } from './support/motion-calls'

// La carta grande del centro sale de su carta en la mesa: jsdom no anima ni mide, así que un `animate` falso anota cada animación (las de `motion`, una por propiedad, juntas) y cada
// elemento mide lo que se le pide.
const original = { animate: Element.prototype.animate, getBoundingClientRect: HTMLElement.prototype.getBoundingClientRect, matchMedia: window.matchMedia }
let calls: Array<{ element: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; waapi: WaapiCall }> = []
let waapi: WaapiCall[] = []

/** El recuadro de la carta grande (400 × 800) y dónde termina la carta, al centro (200 × 292, con su centro en 200, 400). */
const BOUNDS = { left: 0, top: 0, width: 400, height: 800 }
const END = { left: 100, top: 254, width: 200, height: 292 }
/** La fila del medio del campo (la Zona Extra), a 300 px del borde de arriba de la mesa. */
const MIDDLE_ROW = { left: 0, top: 300, width: 400, height: 57 }
const box = (rect: { left: number; top: number; width: number; height: number }) => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) }) as DOMRect
const reduced = (on: boolean) => ((query: string) => ({ matches: on && query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia

beforeEach(() => {
  calls = []
  waapi = []
  Element.prototype.animate = function (this: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) {
    const call = pushWaapi(waapi, this, keyframes, options)
    const found = calls.find((entry) => entry.waapi === call)

    if (found) found.keyframes = call.frames
    else calls.push({ element: this, keyframes: call.frames, options: call.options, waapi: call })
    return fakeAnimation()
  }
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    return box(this.hasAttribute('data-activation') ? BOUNDS : this.hasAttribute('data-stage-card') ? END : this.dataset.drop === 'emz:0' ? MIDDLE_ROW : { left: 0, top: 0, width: 0, height: 0 })
  }
  window.matchMedia = reduced(false)
})

afterEach(() => {
  cleanup()
  Element.prototype.animate = original.animate
  HTMLElement.prototype.getBoundingClientRect = original.getBoundingClientRect
  window.matchMedia = original.matchMedia
})

// La carta lleva su insignia de la banlist (lee el formato del mazo).
const STORE = configureStore({ reducer: { settings: (state = { handSize: 5, deckFormat: 'unlimited' as const }) => state } })
const render = (ui: ReactElement) => renderBare(<Provider store={STORE}>{ui}</Provider>)

const CARD = { id: 'c1', name: 'Carta 1', art: null }
/** La carta en la mesa: abajo a la izquierda, de 50 × 73 (un cuarto de la grande). */
const ON_MAT: CardPose = { x: 50, y: 700, width: 50, height: 73, angle: 0 }
const travels = () => calls.filter(({ keyframes }) => keyframes[0]?.transform !== undefined)
const root = () => document.querySelector<HTMLElement>('[data-activation]')!

describe('la carta grande sale de su carta', () => {
  it('viaja desde donde se ve en la mesa (su centro, su tamaño) hasta el centro, en 320 ms y con la curva de lo que viaja; el CSS ya no la hace entrar', () => {
    render(<Spotlight kind="activate" cards={[CARD]} caption="Activás el efecto de Carta 1" origin={() => ON_MAT} />)

    expect(travels()).toHaveLength(1)
    const [travel] = travels()
    expect(travel!.element.getAttribute('data-stage-card')).toBe('c1')
    expect(travel!.keyframes[0]!.transform).toBe('translate(-150px, 300px) rotate(0deg) scale(0.25, 0.25)')
    expect(travel!.keyframes[1]!.transform).toBe('translate(0px, 0px) rotate(0deg) scale(1, 1)')
    expect(travel!.options).toMatchObject({ duration: SPOTLIGHT_TRAVEL_MS, easing: EASE_IN_OUT })
    expect(SPOTLIGHT_TRAVEL_MS).toBe(320)
    // La entrada del CSS (al 55 % y transparente) se apaga, y el cartel aparece en la segunda mitad del viaje.
    expect(root().style.getPropertyValue('--stage-entered')).toBe('1')
    const caption = calls.find(({ element }) => element.textContent === 'Activás el efecto de Carta 1')
    expect(caption!.options).toMatchObject({ delay: SPOTLIGHT_TRAVEL_MS / 2, duration: SPOTLIGHT_TRAVEL_MS / 2 })
  })

  it('la del rival sale de cabeza y se endereza en el camino; una de costado, por el lado más corto', () => {
    render(<Spotlight kind="activate" cards={[CARD, { id: 'c2', name: 'Carta 2', art: null }]} caption={null} origin={(id) => ({ ...ON_MAT, angle: id === 'c1' ? 180 : 270 })} />)

    expect(travels().map(({ keyframes }) => /rotate\(([-\d.]+)deg\)/.exec(String(keyframes[0]!.transform))?.[1])).toEqual(['-180', '-90'])
  })

  it('sin origen (la carta ya no está en la mesa, o queda fuera de la vista) aparece en el centro como siempre: no viaja y el CSS la hace entrar', () => {
    const { unmount } = render(<Spotlight kind="reveal" cards={[CARD]} caption={null} origin={() => null} />)

    expect(calls).toHaveLength(0)
    expect(root().style.getPropertyValue('--stage-entered')).toBe('')
    unmount()

    render(<Spotlight kind="reveal" cards={[CARD]} caption={null} origin={() => ({ ...ON_MAT, y: 900 })} />)
    render(<Spotlight kind="reveal" cards={[CARD]} caption={null} />)
    expect(calls).toHaveLength(0)
  })

  // Una sola fase de lectura (Gastón, 2026-10-27: tirones en el celular): la entrada ya sacada y todas las cartas medidas antes de esconder o animar ninguna; con dos, medir la segunda después de animar la primera recalculaba toda la capa.
  it('mide todas las cartas con la entrada ya sacada y antes de escribir nada', () => {
    const measure = HTMLElement.prototype.getBoundingClientRect
    const log: string[] = []
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      if (this.hasAttribute('data-stage-card')) log.push(`measure:${this.dataset.stageCard}:${root().style.getPropertyValue('--stage-entered')}:${this.style.visibility}`)
      return measure.call(this)
    }
    const animate = Element.prototype.animate
    Element.prototype.animate = function (this: Element, keyframes, options) {
      log.push('animate')
      return animate.call(this, keyframes, options)
    }

    try {
      render(<Spotlight kind="gy" cards={[CARD, { id: 'c2', name: 'Carta 2', art: null }]} caption={null} origin={() => ON_MAT} />)
    } finally {
      Element.prototype.animate = animate
    }

    expect(log.filter((entry) => entry.startsWith('measure'))).toEqual(['measure:c1:1:', 'measure:c2:1:'])
    expect(log.indexOf('animate')).toBe(2)
    expect(travels()).toHaveLength(2)
  })

  it('con movimiento reducido no se anima nada: la carta está en el centro, como hoy', () => {
    window.matchMedia = reduced(true)

    render(<Spotlight kind="activate" cards={[CARD]} caption="Activás" origin={() => ON_MAT} />)

    expect(calls).toHaveLength(0)
    expect(root().style.getPropertyValue('--stage-entered')).toBe('')
  })
})

describe('con el efecto escrito, en el celular la carta grande va arriba de la fila del medio (TI-172: la cadena siempre a la vista)', () => {
  it('su caja termina donde empieza la fila del medio (`--stage-room`, sólo `max-sm:`), la carta mide 92 px y el efecto escrito, tres renglones al lado', () => {
    render(
      <div>
        <div data-drop="emz:0" />
        <Spotlight kind="activate" cards={[CARD]} caption="Activás" detail={{ lead: 'Cuando…', text: 'Efecto.' }} className="absolute inset-y-0 left-0 right-0" />
      </div>,
    )

    expect(root().style.getPropertyValue('--stage-room')).toBe('300px')
    expect(root()).toHaveClass('inset-y-0', 'max-sm:bottom-auto', 'max-sm:h-[var(--stage-room,100%)]', 'max-sm:items-end')
    expect(root().querySelector('figure')).toHaveClass('max-sm:max-w-23')
    expect(root().querySelector('p.max-sm\\:line-clamp-3')).toHaveTextContent('Efecto.')
  })

  it('sin campo (el catálogo) no hay medida: la caja es la mesa entera, como siempre', () => {
    render(<Spotlight kind="activate" cards={[CARD]} caption={null} />)

    expect(root().style.getPropertyValue('--stage-room')).toBe('')
  })
})

describe('la carta grande de la activación: grande y sin repetir lo que ya se lee (TI-221)', () => {
  const ART = { id: 'c1', name: 'Ash Blossom', art: 'https://images.example/ash.jpg' }

  it('sola, mide la mitad del recuadro (nunca menos del 38 %, como la de adelante de la cadena) y va al medio, sin tope de 92 px ni caja pegada a la fila del medio', () => {
    render(<Spotlight kind="activate" cards={[ART]} className="absolute inset-y-0 left-0 right-0" />)

    const width = /w-\[min\((\d+)cqw,13rem\)\]/.exec(root().querySelector('figure')!.className)
    expect(Number(width?.[1])).toBeGreaterThanOrEqual(38)
    expect(root().querySelector('figure')).not.toHaveClass('max-sm:max-w-23')
    expect(root().className).not.toContain('--stage-room')
  })

  it('con su imagen a la vista no lleva la placa con el nombre; sin imagen o de dorso con nombre, sí', () => {
    render(<Spotlight kind="activate" cards={[ART]} />)
    expect(root().querySelector('figcaption')).toBeNull()
    cleanup()

    render(<Spotlight kind="activate" cards={[{ ...ART, art: null }]} />)
    expect(root().querySelector('figcaption')).toHaveTextContent('Ash Blossom')
    cleanup()

    render(<Spotlight kind="activate" cards={[{ ...ART, back: true }]} />)
    expect(root().querySelector('figcaption')).toHaveTextContent('Ash Blossom')
  })

  it('el cartel de arriba es recto (no una píldora) y no sale donde no se le pasa texto', () => {
    render(<Spotlight kind="activate" cards={[ART]} caption="Ana activa una carta" />)
    const caption = root().querySelector('[data-stage-text]')
    expect(caption).toHaveTextContent('Ana activa una carta')
    expect(caption).not.toHaveClass('rounded-full')

    cleanup()
    render(<Spotlight kind="activate" cards={[ART]} />)
    expect(root().querySelector('[data-stage-text]')).toBeNull()
  })
})
