// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { riffleCenter, shuffleHand, shuffling } from '../app/shuffle-fx'
import { framesOf } from './support/motion-calls'

// Gastón: «a veces la animacion de barajado mueve toda la mano de forma rara». Pasaba cuando la mano cambiaba en pleno barajado (robar o buscar otra carta, jugar una, la pantalla que
// cambia): el barajado llevaba en sus cuadros el lugar viejo de cada carta, terminaba ahí y la mano entera saltaba de golpe a su lugar nuevo (medido a 369×800: hasta 49 px en un cuadro).

const original = { animate: Element.prototype.animate, getAnimations: Element.prototype.getAnimations }

afterEach(() => {
  vi.unstubAllGlobals()
  Object.assign(Element.prototype, original)
  document.body.innerHTML = ''
})

interface Made {
  card: Element
  frames: Keyframe[]
  cancelled: boolean
  animation: { currentTime: number; onfinish: (() => void) | null }
}

/**
 * La Web Animation de mentira que le pide `motion` (Motion 3/5) a cada carta: guarda sus cuadros, en qué momento va y si se cortó. `motion` no cambia los cuadros de una animación en
 * marcha: corta la vieja y arranca otra en el mismo momento. `live()`: las que corren, una por carta.
 */
function fakeAnimations() {
  const made: Made[] = []

  Element.prototype.animate = function (this: Element, frames: Keyframe[] | PropertyIndexedKeyframes | null) {
    const entry: Made = {
      card: this,
      frames: framesOf(frames),
      cancelled: false,
      animation: { currentTime: 0, onfinish: null },
    }
    const animation = Object.assign(entry.animation, {
      get playState() { return entry.cancelled ? 'idle' : 'running' },
      cancel: () => void (entry.cancelled = true),
      pause() {},
    })

    made.push(entry)
    return animation as unknown as Animation
  }
  Element.prototype.getAnimations = () => []

  return Object.assign(made, { live: () => made.filter((entry) => !entry.cancelled) })
}

function hand(transforms: string[]) {
  return transforms.map((transform) => {
    const card = document.createElement('div')

    card.style.transform = transform
    document.body.append(card)
    return card
  })
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('el barajado de la mano cuando la mano cambia a mitad', () => {
  it('cada carta termina en su lugar nuevo (0 px de diferencia), con el mismo barajado', async () => {
    const made = fakeAnimations()
    const cards = hand(['translate3d(0px, 30px, 0px) rotate(-4deg)', 'translate3d(60px, 28px, 0px) rotate(0deg)', 'translate3d(120px, 30px, 0px) rotate(4deg)'])

    shuffleHand(cards)
    expect(made).toHaveLength(3)
    // Va por la mitad del barajado.
    made.forEach((entry) => (entry.animation.currentTime = 400))

    // Entra una carta: React corre las tres a su lugar nuevo (más juntas) mientras se barajan.
    const next = ['translate3d(0px, 31px, 0px) rotate(-5deg)', 'translate3d(45px, 29px, 0px) rotate(-2deg)', 'translate3d(90px, 29px, 0px) rotate(2deg)']
    cards.forEach((card, index) => (card.style.transform = next[index]!))
    await settle()

    // Las tres de antes se cortaron y siguen otras tres, en el mismo momento del barajado.
    expect(made.filter((entry) => entry.cancelled)).toHaveLength(3)
    expect(made.live()).toHaveLength(3)
    made.live().forEach(({ card, frames, animation }, index) => {
      expect(card).toBe(cards[index])
      expect(Math.round(animation.currentTime)).toBe(400)
      // El último cuadro es su lugar nuevo, sin corrimiento: al terminar no salta.
      const now = cards[index]!.style.transform

      expect(now).not.toBe('')
      expect(frames.at(-1)!.transform).toBe(`translate(0px, 0px) ${now} rotate(0deg)`)
      expect(frames.every((frame) => String(frame.transform).includes(now))).toBe(true)
    })
  })

  it('al terminar, cada carta queda con la `transform` que React le escribió (la de ahora) y deja de barajarse', async () => {
    const made = fakeAnimations()
    const cards = hand(['translate3d(0px, 30px, 0px)', 'translate3d(60px, 30px, 0px)'])

    shuffleHand(cards)
    cards[0]!.style.transform = 'translate3d(10px, 30px, 0px)'
    await settle()
    expect(shuffling(cards)).toBe(true)

    // `motion` escribe el último cuadro y avisa: se vuelve a la de React.
    made.live().forEach(({ animation }) => animation.onfinish?.())

    expect(cards.map((card) => card.style.transform)).toEqual(['translate3d(10px, 30px, 0px)', 'translate3d(60px, 30px, 0px)'])
    expect(shuffling(cards)).toBe(false)
  })

  it('un segundo barajado mientras corre el primero no lo vuelve a empezar', () => {
    const made = fakeAnimations()
    const cards = hand(['translate3d(0px, 30px, 0px)', 'translate3d(60px, 30px, 0px)'])

    shuffleHand(cards)
    shuffleHand(cards)

    expect(made).toHaveLength(2)
    expect(made.every((entry) => !entry.cancelled)).toBe(true)
  })

  it('la carta que toma el dedo deja de barajarse, y la que ya se arrastra no se baraja', async () => {
    const made = fakeAnimations()
    const cards = hand(['translate3d(0px, 30px, 0px)', 'translate3d(60px, 30px, 0px)'])

    shuffleHand(cards)
    cards[1]!.dataset.state = 'dragging'
    await settle()
    expect(made.map((entry) => entry.cancelled)).toEqual([false, true])

    const fresh = fakeAnimations()
    const again = hand(['translate3d(0px, 30px, 0px)', 'translate3d(60px, 30px, 0px)'])
    again[0]!.dataset.state = 'dragging'
    shuffleHand(again)
    expect(fresh.map((entry) => entry.card)).toEqual([again[1]])
  })

  // Las reglas de Gastón (2026-12-10): quien baraja su mano lo hace en el lugar, alrededor del medio de la caja de su mano, aunque la mano cambie justo antes o en el medio. La pila quedaba
  // en el medio de la mano del arranque: con la mano achicada a mitad (la mesa que se acomoda), medido con el módulo real en Chromium, 34 px a la derecha y 48 abajo de su caja.
  it('la pila va al medio de la mano de ahora: si la mano cambia a mitad, todas las cartas se rehacen hacia el medio nuevo', async () => {
    // Un `DOMMatrix` que lee el primer `translate`: el lugar de cada carta en su mano.
    vi.stubGlobal('DOMMatrixReadOnly', class {
      a = 1
      b = 0
      e: number
      f: number
      constructor(text: string) {
        const [x, y] = /translate(?:3d)?\((-?[\d.]+)px, (-?[\d.]+)px/.exec(text)?.slice(1).map(Number) ?? [0, 0]
        this.e = x!
        this.f = y!
      }
    })
    const made = fakeAnimations()
    const cards = hand(['translate(0px, 4px)', 'translate(60px, 4px)', 'translate(120px, 4px)'])
    /** Dónde queda la pila (el golpe, `knock`: cada carta en su lugar más lo que la corre la pila) para cada carta. */
    const piles = () => made.live().map(({ frames }) => {
      const [dx, , x] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) translate\((-?[\d.]+)px/.exec(String(frames[7]!.transform))!.slice(1).map(Number)

      return Math.round(dx! + x!)
    })

    shuffleHand(cards)
    expect(piles()).toEqual([60, 60, 60])

    // La mano se achica (la mesa se acomodó, o entra una carta y se juntan): el medio pasa a 30.
    cards.forEach((card, index) => (card.style.transform = `translate(${index * 30}px, 4px)`))
    await settle()

    expect(piles()).toEqual([30, 30, 30])
  })

  it('el centro de la pila: el medio de los lugares de las cartas, corrido hacia donde se levantan los paquetes', () => {
    expect(riffleCenter([{ x: 0, y: 0 }, { x: 50, y: -4 }, { x: 100, y: 0 }], 1)).toEqual({ x: 50, y: 12 - 4 / 3 })
    expect(riffleCenter([{ x: 10, y: 0 }], -1)).toEqual({ x: 10, y: -12 })
  })
})
