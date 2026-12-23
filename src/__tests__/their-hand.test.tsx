// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TheirHand } from '../components/duel/DuelTable'
import { THEIR_HAND, THEIR_HAND_CARDS, TheirHandSize } from '../components/duel/their-hand'
import { computeHandLayout } from '../app/practice-hand-layout'
import { HAND_TURN_FADE_MS, HAND_TURN_MS } from '../app/hand-reveal'
import { EASE_IN_OUT, UI_ANIMATION_MS } from '../app/motion'
import { fakeAnimation, pushWaapi, type WaapiCall } from './support/motion-calls'
import { RivalHandStrip } from '../components/probability/RivalHandStrip'
import { readFileSync } from 'node:fs'
import { configureStore } from '@reduxjs/toolkit'
import type { ReactNode } from 'react'
import { Provider } from 'react-redux'

function viewport(desktop: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: desktop, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const cardsOf = () => [...screen.getByRole('img').querySelectorAll<HTMLElement>(':scope > span')]

describe('la mano del rival', () => {
  // El barajado a la vista (shuffleHand) busca las cartas por su marca, no por el rol del abanico: con la mano tocable (boca arriba, role group) también se baraja.
  it('cada carta lleva su marca para el barajado, de dorso (img) o boca arriba y tocable (group)', () => {
    viewport(true)
    const { unmount } = render(<TheirHand count={3} />)

    expect(screen.getByRole('img')).toBeInTheDocument()
    expect(document.querySelectorAll(THEIR_HAND_CARDS)).toHaveLength(3)
    unmount()
    const store = configureStore({ reducer: { settings: (state = { handSize: 5, deckFormat: 'unlimited' as const }) => state } })

    render(<TheirHand count={2} cards={[{ name: 'Ash Blossom', art: null }, null]} onCard={() => {}} />, { wrapper: ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider> })
    expect(screen.queryByRole('img', { name: /Mano del rival|rival/ })).toBeNull()
    expect(screen.getByRole('group')).toBeInTheDocument()
    expect(document.querySelectorAll(THEIR_HAND_CARDS)).toHaveLength(2)
  })

  it('son los dorsos que tiene, en abanico y encimados, con el tamaño de la mano de escritorio', () => {
    viewport(true)
    render(<TheirHand count={5} />)

    const cards = cardsOf()

    expect(cards).toHaveLength(5)
    expect(screen.getByRole('img')).toHaveAccessibleName(/5/)
    // Cerca del tamaño de la nuestra (que mide hasta 100 px), pero más chica: 68 px de ancho, con su alto de carta.
    expect(cards[0]).toHaveStyle({ width: `${THEIR_HAND.desktop.cardWidth}px` })
    // El abanico es el espejo del nuestro (Gastón, 2026-11-12: «un espejo exacto de nuestra mano»): el centro es lo más cercano al campo y las puntas suben, abiertas hacia el rival.
    const lift = (card: HTMLElement) => -Number.parseFloat(/translate\([^,]+,\s*(-?[\d.]+)px\)/.exec(card.style.transform)?.[1] ?? '0')
    const angle = (card: HTMLElement) => Number.parseFloat(/rotate\((-?[\d.]+)deg\)/.exec(card.style.transform)?.[1] ?? '0')

    expect(lift(cards[2]!)).toBeCloseTo(0)
    expect(lift(cards[0]!)).toBeGreaterThan(lift(cards[1]!))
    expect(lift(cards[1]!)).toBeGreaterThan(lift(cards[2]!))
    expect(lift(cards[0]!)).toBeCloseTo(lift(cards[4]!))
    expect(lift(cards[1]!)).toBeCloseTo(lift(cards[3]!))
    // Espejado: la de la izquierda gira como la de la derecha de tu mano (y al revés), y el centro queda derecho.
    expect(angle(cards[0]!)).toBeGreaterThan(0)
    expect(angle(cards[4]!)).toBeLessThan(0)
    expect(angle(cards[2]!)).toBeCloseTo(0)
  })

  it('en el celular es un poco más chica, y nunca se dibujan más de 12 dorsos', () => {
    viewport(false)
    render(<TheirHand count={20} />)

    const cards = cardsOf()

    expect(cards).toHaveLength(12)
    expect(cards[0]).toHaveStyle({ width: `${THEIR_HAND.mobile.cardWidth}px` })
    expect(THEIR_HAND.mobile.cardWidth).toBeLessThan(THEIR_HAND.desktop.cardWidth)
  })

  it('en el duelo del celular la mesa le da su tamaño (`TheirHandSize`): tu mano a 0,8, con la caja del ancho de su abanico', () => {
    viewport(false)
    const { container } = render(
      <TheirHandSize value={{ cardWidth: 72, maxWidth: 305.6, room: 113 }}>
        <TheirHand count={5} />
      </TheirHandSize>,
    )

    expect(cardsOf()[0]).toHaveStyle({ width: `${computeHandLayout(305.6, 5, 72, 5).cardWidth}px` })
    expect(container.firstElementChild).toHaveStyle({ width: '305.6px', height: '113px' })
  })

  it('con el celular acostado va en abanico vertical en su columna: derechas, de arriba abajo, en la caja del alto que le da la mesa', () => {
    viewport(false)
    const { container } = render(
      <TheirHandSize value={{ cardWidth: 48, maxWidth: 76, room: 0, vertical: 224 }}>
        <TheirHand count={5} />
      </TheirHandSize>,
    )
    const poses = cardsOf().map((card) => /translate\((-?[\d.]+)px(?:, (-?[\d.]+)px)?\) rotate\((-?[\d.]+)deg\)/.exec(card.style.transform)!.slice(1).map((value) => Number(value ?? 0)))

    expect(container.firstElementChild).toHaveStyle({ width: '76px', height: '224px' })
    expect(container.firstElementChild).toHaveAttribute('data-axis', 'vertical')
    expect(cardsOf()[0]).toHaveStyle({ width: '48px' })
    expect(poses.every(([x, , angle]) => x === 14 && angle === 0)).toBe(true)
    expect(poses.every(([, y], index) => index === 0 || y! > poses[index - 1]![1]!)).toBe(true)
    expect(poses[0]![1]).toBeGreaterThanOrEqual(0)
    expect(poses.at(-1)![1]! + (48 * 614) / 421).toBeLessThanOrEqual(224 + 1e-6)
  })

  it('sin cartas no dibuja nada pero conserva su lugar (la mesa no se mueve cuando roba)', () => {
    viewport(true)
    const { container } = render(<TheirHand count={0} />)

    expect(cardsOf()).toHaveLength(0)
    expect((container.firstElementChild as HTMLElement).style.height).toBe(`${THEIR_HAND.desktop.room}px`)
  })

  // Gastón (2026-10-25): «las cartas de la mano del oponente en muchas ocasiones se ve aplastada, no debería pasar literalmente nunca». Un solo lado manda el tamaño y el otro
  // sale de la proporción de la carta (`aspect-[421/614]`): nunca un ancho y un alto fijos a la vez (la vista 3D la endereza `flatTransform`: flat-quad.test.ts).
  it('cada carta de una mano (la del rival, de dorso o boca arriba, la franja de handtraps y la tuya) tiene un solo lado fijo y el otro sale de la proporción', () => {
    viewport(true)
    render(<TheirHand count={3} />)
    // El arte de las cartas lee el formato del store.
    const store = configureStore({ reducer: { settings: (state = { handSize: 5, deckFormat: 'unlimited' as const }) => state } })
    const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>

    render(<TheirHand count={2} cards={[{ name: 'Ash Blossom', art: null }, { name: 'Effect Veiler', art: null }]} />, { wrapper })
    render(<RivalHandStrip cards={[{ id: 'a', name: 'Ash Blossom', art: null, usedAt: null }]} onOpen={() => {}} />, { wrapper })

    const cards = [...document.querySelectorAll<HTMLElement>('[data-rival-drop="hand"] > div > span, [data-rival-strip] button')]

    expect(cards).toHaveLength(6)
    for (const card of cards) {
      expect(card.className).toContain('aspect-[421/614]')
      expect(card.style.height).toBe('')
    }
    // La tuya: el ancho por el estilo y el alto por la clase.
    const hand = readFileSync('src/components/probability/PracticeHand.tsx', 'utf8')

    expect(hand).toMatch(/const HAND_CARD = \[[^\]]*aspect-\[421\/614\]/)
    expect(hand).not.toMatch(/height: layout\.cardHeight,/)
  })

  // Con `motion` (2026-12-16; nada de CSS pelado): cada dorso que ya estaba viaja de su lugar de antes al de ahora, con el tiempo de la mesa y la curva de lo que viaja.
  describe('al entrar o salir una carta, cada dorso se reacomoda', () => {
    const native = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')
    const media = (reduced: boolean) =>
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') ? reduced : true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }))
    const spy = () => {
      const waapi: WaapiCall[] = []

      vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(function (this: HTMLElement, frames, options) {
        pushWaapi(waapi, this, frames, options)
        return fakeAnimation()
      })
      return waapi
    }

    beforeEach(() => {
      if (!native) HTMLElement.prototype.animate = (() => undefined) as never
    })
    afterEach(() => {
      vi.restoreAllMocks()
      if (!native) delete (HTMLElement.prototype as Partial<HTMLElement>).animate
    })

    // jsdom deja el `style` a su manera (redondea, saca los ceros): los cuadros se pasan por un `style` para compararlos.
    const asStyle = (transform: unknown) => {
      const probe = document.createElement('div')

      probe.style.transform = String(transform)
      return probe.style.transform
    }

    it('de su lugar de antes al de ahora, con motion y sin transición de CSS', () => {
      media(false)
      const { rerender } = render(<TheirHand count={3} />)
      const before = cardsOf().map((card) => card.style.transform)
      const waapi = spy()

      rerender(<TheirHand count={2} />)
      const after = cardsOf().map((card) => card.style.transform)

      expect(waapi).toHaveLength(2)
      waapi.forEach((call, index) => {
        expect(call.el).toBe(cardsOf()[index])
        expect(call.frames.map((frame) => asStyle(frame.transform))).toEqual([before[index], after[index]])
        expect(call.options).toMatchObject({ duration: UI_ANIMATION_MS, easing: EASE_IN_OUT })
      })
      for (const card of cardsOf()) expect(card.className).not.toMatch(/transition/)
    })

    it('con movimiento reducido, de un golpe', () => {
      media(true)
      const { rerender } = render(<TheirHand count={3} />)
      const waapi = spy()

      rerender(<TheirHand count={4} />)
      expect(waapi).toHaveLength(0)
    })
  })

  // Animar el ancho de la caja rehacía el layout y la volvía a enderezar en la vista 3D (4 medidas) en cada cuadro: centrada (encima del campo), la caja mide siempre lo mismo y el
  // abanico se corre adentro, con la `transform` de cada dorso. En pantalla quedan donde quedaban: el abanico, centrado.
  it('centrada, la caja no cambia de ancho al robar o jugar: el abanico se corre adentro y queda en el mismo lugar que antes', () => {
    viewport(false)
    const { cardWidth, maxWidth } = THEIR_HAND.mobile
    const x = (card: HTMLElement) => Number.parseFloat(/translate\((-?[\d.]+)px/.exec(card.style.transform)?.[1] ?? 'NaN')
    const { container, rerender } = render(<TheirHand count={3} pointed />)
    const box = container.firstElementChild as HTMLElement

    for (const count of [3, 6, 1]) {
      rerender(<TheirHand count={count} pointed />)
      const layout = computeHandLayout(maxWidth, count, cardWidth, 5)
      const span = layout.cardWidth + layout.step * (count - 1)

      expect(box.style.width).toBe(`${maxWidth}px`)
      expect(box.className).not.toContain('transition:width')
      cardsOf().forEach((card, index) => expect(x(card)).toBeCloseTo(layout.startX + index * layout.step))
      // El aro de lo que se señala, la mira y el botón de marcarla van del ancho del abanico, como la caja de antes.
      const ring = box.querySelector<HTMLElement>('[data-pointed="true"]')!
      expect(Number.parseFloat(ring.style.left)).toBeCloseTo(layout.startX)
      expect(Number.parseFloat(ring.style.width)).toBeCloseTo(span)
    }
  })

  it('arrimada a la izquierda (en una grilla) mide su abanico y las cartas salen de su borde', () => {
    viewport(false)
    const { cardWidth, maxWidth } = THEIR_HAND.mobile
    const { container } = render(<TheirHand count={4} align="start" />)
    const layout = computeHandLayout(maxWidth, 4, cardWidth, 5)

    expect(Number.parseFloat((container.firstElementChild as HTMLElement).style.width)).toBeCloseTo(layout.cardWidth + layout.step * 3)
    expect(cardsOf()[0]!.style.transform).toMatch(/^translate\(0px,/)
  })
  // Revelar de la mano (`app/hand-reveal.ts`): la carta gira en su lugar, sin carta grande ni visor. Encima va la cara que se va (que gira hasta quedar de canto) y debajo la que llega
  // (que se abre del otro lado), en el mismo reloj y con una sola curva; varias, una tras otra (80 ms). Con movimiento reducido, un fundido de 150 ms. Su lugar en el abanico no se toca.
  describe('lo que se revela gira en su lugar', () => {
    const store = configureStore({ reducer: { settings: (state = { handSize: 5, deckFormat: 'unlimited' as const }) => state } })
    const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>
    const ash = { name: 'Ash Blossom', art: null, public: true }
    const nibiru = { name: 'Nibiru', art: null, public: true }
    const media = (reduced: boolean) =>
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') ? reduced : true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }))
    const animate = () => {
      // `motion` pide una animación por propiedad: se juntan las de cada capa, como una sola de la Web Animations API.
      const waapi: WaapiCall[] = []

      vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(function (this: HTMLElement, frames, options) {
        pushWaapi(waapi, this, frames, options)
        return fakeAnimation()
      })
      return () => waapi.map((call) => ({ layer: call.el.hasAttribute('data-turn-over') ? 'over' : call.el.hasAttribute('data-turn-main') ? 'main' : 'other', frames: call.frames, options: call.options }))
    }

    // jsdom no trae la Web Animations API: se pone una para espiarla y se saca al terminar.
    const native = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')

    beforeEach(() => {
      if (!native) HTMLElement.prototype.animate = (() => undefined) as never
    })
    afterEach(() => {
      vi.restoreAllMocks()
      if (!native) delete (HTMLElement.prototype as Partial<HTMLElement>).animate
    })

    it('hacia la cara: el dorso se va de canto y la cara se abre, escalonadas de izquierda a derecha; la carta no se mueve de su lugar', () => {
      media(false)
      const plays = animate()

      render(<TheirHand count={4} cards={[null, ash, null, nibiru]} onCard={() => {}} turn={{ key: 1, to: 'up', indices: [1, 3] }} />, { wrapper })
      const calls = plays()
      const turned = [...document.querySelectorAll<HTMLElement>(THEIR_HAND_CARDS)].map((card) => card.querySelector('[data-turn-over]')?.getAttribute('data-turn') ?? null)

      expect(turned).toEqual([null, 'up', null, 'up'])
      expect(calls.map(({ layer, options }) => [layer, options.delay])).toEqual([['over', 0], ['main', 0], ['over', 80], ['main', 80]])
      for (const { frames, options } of calls) {
        expect(options).toMatchObject({ duration: HAND_TURN_MS, easing: EASE_IN_OUT })
        // Sólo `transform` y `opacity`, con la perspectiva en cada cuadro; pasa por el canto en la mitad.
        for (const frame of frames) expect(Object.keys(frame).filter((key) => key !== 'offset').sort()).toEqual(['opacity', 'transform'])
        expect(frames.filter((frame) => frame.offset === 0.5)).toHaveLength(2)
      }
      expect(calls[0]!.frames.map((frame) => frame.transform)).toEqual(['perspective(700px) rotateY(0deg)', 'perspective(700px) rotateY(90deg)', 'perspective(700px) rotateY(90deg)', 'perspective(700px) rotateY(90deg)'])
      expect(calls[1]!.frames.at(-1)).toEqual({ transform: 'perspective(700px) rotateY(0deg)', opacity: 1 })
      // Encima, el dorso que se va; debajo, la cara (que se toca).
      const second = document.querySelectorAll<HTMLElement>(THEIR_HAND_CARDS)[1]!
      // (Sin arte, la cara son sus iniciales.)
      expect(second.querySelector('[data-turn-over]')!.textContent).toBe('')
      expect(second.querySelector('[data-turn-main]')!.textContent).toBe('AB')
      expect(screen.getByRole('button', { name: 'Ash Blossom' })).toBeInTheDocument()
    })

    it('hacia el dorso: la cara que se va va encima y la carta ya es de dorso (sin aro ni toque); con la misma clave no vuelve a girar', () => {
      media(false)
      const calls = animate()
      const { rerender } = render(<TheirHand count={3} cards={[null, ash, null]} onCard={() => {}} turn={{ key: 1, to: 'down', indices: [1] }} />, { wrapper })
      const card = document.querySelectorAll<HTMLElement>(THEIR_HAND_CARDS)[1]!

      expect(card.querySelector('[data-turn-over]')).toHaveAttribute('data-turn', 'down')
      expect(card.querySelector('[data-turn-over]')!.textContent).toBe('AB')
      expect(card.querySelector('[data-turn-main]')!.textContent).toBe('')
      expect(card.querySelector('[data-public]')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Ash Blossom' })).toBeNull()
      expect(calls()).toHaveLength(2)
      // La mano cambia en el medio (otra carta adelante): el giro no se repite (el abanico sí se reacomoda, pero eso mueve la carta, no sus capas).
      rerender(<TheirHand count={4} cards={[null, null, ash, null]} onCard={() => {}} turn={{ key: 1, to: 'down', indices: [2] }} />)
      expect(calls().filter(({ layer }) => layer !== 'other')).toHaveLength(2)
    })

    it('con movimiento reducido, un fundido de 150 ms de la cara que se va, todas juntas', () => {
      media(true)
      const plays = animate()

      render(<TheirHand count={3} cards={[ash, nibiru, null]} onCard={() => {}} turn={{ key: 2, to: 'up', indices: [0, 1] }} />, { wrapper })
      const calls = plays()
      expect(calls.map(({ layer }) => layer)).toEqual(['over', 'over'])
      for (const { frames, options } of calls) {
        expect(frames).toEqual([{ opacity: 1 }, { opacity: 0 }])
        expect(options).toMatchObject({ duration: HAND_TURN_FADE_MS })
        expect(options.delay ?? 0).toBe(0)
      }
    })

    it('con la mano tocable para marcarla, mientras hay cartas a la vista el botón de marcar queda debajo y los dorsos le dejan pasar el toque', () => {
      media(false)
      render(<TheirHand count={3} cards={[null, ash, null]} onCard={() => {}} onMark={() => {}} />, { wrapper })
      const [back, shown] = document.querySelectorAll<HTMLElement>(THEIR_HAND_CARDS)

      expect(back!.className).toContain('pointer-events-none')
      expect(shown!.className).toContain('pointer-events-auto')
      expect(screen.getByRole('button', { name: /: marcar$/ }).parentElement!.className).toContain('z-6')
    })
  })
})
