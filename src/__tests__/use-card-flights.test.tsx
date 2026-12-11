/** @vitest-environment jsdom */
import { configureStore } from '@reduxjs/toolkit'
import { act, render } from '@testing-library/react'
import { useRef, type CSSProperties } from 'react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMatState, matReducer, type MatAction, type MatState } from '../app/practice-mat'
import { DuelTable } from '../components/duel/DuelTable'
import { EASE_IN_OUT, easeInOut } from '../app/motion'
import { DUST_MS, LIFT_FADE_MS, LIFT_PX, liftAt, liftPathFrames, liftTiltFrames } from '../app/card-lift'
import { FLIGHT_MS, FLIGHT_STAGGER_MS, LANDING_AT, PILE_POP, cardPose, flightMs, poseIn, seatBox, tiltedOffset, useCardFlights, type Plane } from '../app/use-card-flights'
import { css, expectClose } from './support/css-value'
import { fakeAnimation, pushWaapi, type WaapiCall } from './support/motion-calls'

interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** Dónde mide el navegador cada carta (por `data-card-id`): el test lo mueve a mano, como lo mueven un vuelo o una transición. */
const boxes = new Map<string, Box>()
/** Los vuelos que arrancó el hook: la carta y el primer cuadro (desde dónde sale). */
let flights: Array<{ card: string | undefined; from: string }> = []
/** Los fantasmas que vuelan hasta una pila (una carta que se fue del campo): a dónde llegan. */
let ghostLandings: string[] = []
/** Todo lo que se animó: el elemento, sus cuadros, sus opciones y la animación que devolvió (para avisar que terminó o se cortó). */
let calls: Array<{ element: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; animation: Animation; waapi?: WaapiCall }> = []
let waapi: WaapiCall[] = []
/** Si las animaciones quedan en el aire (corriendo) en vez de no hacer nada: para ver qué pasa con un vuelo a medias cuando llega otra jugada. */
let inAir = false

/**
 * Con qué nombre se mide cada elemento: la carta propia o del rival por su id, las pilas propias como `mine-<pila>`, las del rival como `rival-<pila>` y
 * cualquier otro por su `data-box`.
 */
const keyOf = (element: HTMLElement) =>
  element.dataset.cardId ?? element.dataset.rivalCardId ?? element.dataset.box ?? (element.dataset.rivalDrop ? `rival-${element.dataset.rivalDrop}` : element.dataset.drop ? `mine-${element.dataset.drop}` : '')

const original = {
  getBoundingClientRect: HTMLElement.prototype.getBoundingClientRect,
  animate: Element.prototype.animate,
  getAnimations: Element.prototype.getAnimations,
  matchMedia: window.matchMedia,
}

const CARD = { width: 80, height: 116 }
const at = (left: number, top: number): Box => ({ left, top, ...CARD })
const centerOf = (box: Box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 })

/** Desde dónde salió la carta en su último vuelo: el centro donde quedó más el desplazamiento del primer cuadro. */
function flightOrigin(card: string) {
  const flight = flights.filter((entry) => entry.card === card).at(-1)
  const [dx, dy] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(flight?.from ?? '')?.slice(1).map(Number) ?? [NaN, NaN]
  const to = centerOf(boxes.get(card)!)

  return { x: to.x + dx!, y: to.y + dy! }
}

beforeEach(() => {
  vi.useFakeTimers()
  boxes.clear()
  flights = []
  ghostLandings = []
  calls = []
  waapi = []
  inAir = false
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const box = boxes.get(keyOf(this)) ?? { left: 0, top: 0, width: 0, height: 0 }

    return { ...box, right: box.left + box.width, bottom: box.top + box.height, x: box.left, y: box.top, toJSON: () => ({}) }
  }
  Element.prototype.getAnimations = () => []
  Element.prototype.animate = function (this: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) {
    if (this instanceof HTMLElement && (this.dataset.cardId ?? this.dataset.rivalCardId) && Array.isArray(keyframes)) flights.push({ card: this.dataset.cardId ?? this.dataset.rivalCardId, from: String(keyframes[0]?.transform ?? '') })
    if (this instanceof HTMLElement && 'flightGhost' in this.dataset && Array.isArray(keyframes) && keyframes[0]?.transform !== undefined && (typeof options !== 'object' || options.composite !== 'add')) ghostLandings.push(String(keyframes.at(-1)?.transform ?? ''))
    // Con `inAir`, cada animación queda corriendo a la mitad (de un vuelo) hasta que se corta.
    const animation = (
      inAir
        ? {
            playState: 'running' as AnimationPlayState,
            startTime: (1000 + calls.length) as number | null,
            currentTime: (FLIGHT_MS / 2) as number | null,
            cancel(this: { playState: AnimationPlayState; currentTime: number | null; startTime: number | null }) {
              this.playState = 'idle'
              this.currentTime = null
              this.startTime = null
              ;(this as unknown as Animation).oncancel?.({} as AnimationPlaybackEvent)
            },
          }
        : {}
    ) as Animation
    if (Array.isArray(keyframes)) calls.push({ element: this, keyframes, options: typeof options === 'object' ? options : {}, animation })
    else {
      // Lo que ya anima `motion` (una animación por propiedad): se anota junto, como lo pedía `element.animate`.
      const call = pushWaapi(waapi, this, keyframes, options)
      const found = calls.find((entry) => entry.waapi === call)

      if (found) found.keyframes = call.frames
      else calls.push({ element: this, keyframes: call.frames, options: call.options, animation, waapi: call })
      return inAir ? animation : fakeAnimation()
    }

    return animation
  }
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  HTMLElement.prototype.getBoundingClientRect = original.getBoundingClientRect
  Element.prototype.animate = original.animate
  Element.prototype.getAnimations = original.getAnimations
  window.matchMedia = original.matchMedia
  // Los fantasmas se quitan solos al terminar su vuelo, que acá nunca corre.
  document.querySelectorAll('[data-flight-ghost]').forEach((ghost) => ghost.remove())
})

/** La mesa mínima: las cartas de la mano y las de la zona de Mágicas y Trampas, cada una con su `data-card-id`. */
function Mat({ state, tilt }: { state: MatState; tilt?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)

  useCardFlights(ref, state, () => null, 'fijo')

  const zones = state.st.map((placed, index) => (
    <div key={index} data-drop={`st:${index}`}>
      {placed ? <div data-card-id={placed.id} style={tilt ? { width: '80px', height: '116px', transformOrigin: '40px 58px' } : undefined} /> : null}
    </div>
  ))

  return (
    <div ref={ref}>
      <div data-drop="hand">
        {state.hand.map((id) => (
          <div key={id} data-card-id={id} />
        ))}
      </div>
      {tilt ? (
        <div data-tilted="" data-box="campo" style={tilt}>
          {zones}
        </div>
      ) : (
        zones
      )}
    </div>
  )
}

/** La mesa del rival: su mano, su cementerio y las cartas de su campo, con las marcas del rival. */
function RivalMat({ state }: { state: MatState }) {
  const ref = useRef<HTMLDivElement>(null)

  useCardFlights(ref, state, () => null, 'fijo', 'theirs')

  return (
    <div ref={ref}>
      <div data-rival-drop="hand" />
      <div data-rival-drop="gy" />
      {state.mz.map((placed, index) => (placed ? <div key={index} data-rival-card-id={placed.id} /> : null))}
    </div>
  )
}

describe('de dónde sale la carta grande del centro (`cardPose`)', () => {
  it('de su carta a la vista; si no se ve, de la copia que vuela o de su pila; las del rival, de cabeza, y las de su mano, del medio de sus dorsos', () => {
    // a en la zona de monstruo 1, b en la mano, c y d en el deck.
    const state = matReducer(createMatState(['a', 'b', 'c', 'd'], [], 2), { type: 'place', id: 'a', zone: 'mz', index: 0, pos: 'atk', how: 'normal' })
    const root = document.createElement('div')

    root.innerHTML = '<div data-card-id="a"></div><div data-drop="deck"></div><div data-rival-card-id="a"></div><div data-rival-drop="hand"><div role="img"><span data-box="dorso"></span></div></div><div data-flight-ghost="d" data-box="copia"></div>'
    document.body.append(root)
    boxes.set('a', at(100, 200))
    boxes.set('mine-deck', at(600, 400))
    boxes.set('rival-hand', { left: 300, top: 0, width: 200, height: 120 })
    boxes.set('dorso', { left: 300, top: 10, width: 60, height: 88 })
    boxes.set('copia', at(20, 30))

    expect(cardPose(root, state, 'a', 'mine')).toEqual({ x: 140, y: 258, width: 80, height: 116, angle: 0 })
    expect(cardPose(root, state, 'c', 'mine')).toEqual({ x: 640, y: 458, width: 80, height: 116, angle: 0 })
    expect(cardPose(root, state, 'd', 'mine')).toEqual({ x: 60, y: 88, width: 80, height: 116, angle: 0 })
    expect(cardPose(root, state, 'a', 'theirs')).toMatchObject({ x: 140, y: 258, angle: 180 })
    const hand = cardPose(root, state, 'b', 'theirs')!

    expect(hand).toMatchObject({ x: 400, y: 60, angle: 180 })
    expect(hand.width).toBeCloseTo(60, 6)
    expect(hand.height).toBeCloseTo(88, 6)
    // La copia que vuela ya viaja de cabeza: no se le suma otra media vuelta.
    expect(cardPose(root, state, 'd', 'theirs')?.angle).toBe(0)
    expect(cardPose(root, state, 'zz', 'mine')).toBeNull()
    expect(cardPose(null, state, 'a', 'mine')).toBeNull()
    root.remove()
  })

  it('una carta girada se mide sin su giro: de costado, el rectángulo que la encierra se da vuelta; un poco girada (el abanico), es más chica que él', () => {
    const sideways = poseIn({ left: 0, top: 0, width: 116, height: 80 }, 90)

    expect(sideways.width).toBeCloseTo(80, 6)
    expect(sideways.height).toBeCloseTo(116, 6)
    expect(sideways).toMatchObject({ x: 58, y: 40, angle: 90 })

    const radians = (4.4 * Math.PI) / 180
    const fan = poseIn({ left: 0, top: 0, width: 80 * Math.cos(radians) + 116 * Math.sin(radians), height: 80 * Math.sin(radians) + 116 * Math.cos(radians) }, -4.4)

    expect(fan.width).toBeCloseTo(80, 6)
    expect(fan.height).toBeCloseTo(116, 6)
    // A 45° no se puede despejar: queda el rectángulo.
    expect(poseIn({ left: 0, top: 0, width: 140, height: 140 }, 45)).toMatchObject({ width: 140, height: 140 })
  })
})

describe('de dónde sale una carta en el campo inclinado (`tiltedOffset`, con la matriz del campo y sin medir)', () => {
  /** El campo en 3D como lo arma el CSS: `perspective()` + `rotateX` (con su zoom), con el origen en el borde de abajo, en (500, 800) de la pantalla. */
  const field = (tilt: number, perspective: number, zoom: number): Plane => {
    const rad = (tilt * Math.PI) / 180

    return { matrix: { transformPoint: ({ x = 0, y = 0 }: DOMPointInit = {}) => ({ x: zoom * x, y: zoom * y * Math.cos(rad), z: 0, w: 1 - (y * Math.sin(rad)) / perspective }) as DOMPoint }, origin: { x: 500, y: 800 } }
  }
  /** Lo que mediría `getBoundingClientRect` de la carta (sus esquinas desde su centro) con su centro en `at` del plano: el rectángulo que encierra sus esquinas inclinadas. */
  const measured = (plane: Plane, corners: Array<{ x: number; y: number }>, at: { x: number; y: number }): Box => {
    const points = corners.map(({ x, y }) => plane.matrix.transformPoint({ x: at.x + x, y: at.y + y })).map(({ x, y, w }) => ({ x: plane.origin.x + x / w, y: plane.origin.y + y / w }))
    const left = Math.min(...points.map(({ x }) => x))
    const top = Math.min(...points.map(({ y }) => y))

    return { left, top, width: Math.max(...points.map(({ x }) => x)) - left, height: Math.max(...points.map(({ y }) => y)) - top }
  }
  const upright = [{ x: -40, y: -58 }, { x: 40, y: -58 }, { x: 40, y: 58 }, { x: -40, y: 58 }]
  // De costado (en defensa): el mismo rectángulo girado 90°.
  const sideways = upright.map(({ x, y }) => ({ x: -y, y: x }))

  it.each([
    { tilt: 26, perspective: 900, zoom: 1, corners: upright, at: { x: -120, y: -300 } },
    { tilt: 30, perspective: 1100, zoom: 1.2, corners: upright, at: { x: 90, y: -520 } },
    { tilt: 14, perspective: 900, zoom: 1, corners: sideways, at: { x: 0, y: -180 } },
  ])('a $tilt° el primer cuadro deja la carta centrada donde estaba (en la mano, sin inclinar) y de su tamaño', ({ tilt, perspective, zoom, corners, at: where }) => {
    const plane = field(tilt, perspective, zoom)
    const to = measured(plane, corners, where)
    const from = at(300, 760)
    const [dx, dy, scale] = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\) scale\(([\d.e-]+)\)/.exec(tiltedOffset(plane, corners, from, to))!.slice(1).map(Number)
    const seen = measured(plane, corners, { x: where.x + dx!, y: where.y + dy! })

    // Donde la mediría el navegador con ese desplazamiento: centrada en la carta de la mano (lo que buscaba la prueba con medidas, a menos de 1 px).
    expect(centerOf(seen).x).toBeCloseTo(centerOf(from).x, 1)
    expect(centerOf(seen).y).toBeCloseTo(centerOf(from).y, 1)
    expect(scale).toBeCloseTo(Math.min(3, Math.max(0.3, Math.max(from.width, from.height) / Math.max(seen.width, seen.height))), 4)
  })
})

describe('las cartas del rival vuelan como las propias', () => {
  it('una carta suya que sale del campo viaja hasta su cementerio', () => {
    const start = matReducer(createMatState(['a', 'b', 'c'], [], 3), { type: 'place', id: 'a', zone: 'mz', index: 0, pos: 'atk', how: 'normal' })
    boxes.set('a', at(100, 100))
    boxes.set('rival-gy', at(500, 100))
    const { rerender } = render(<RivalMat state={start} />)
    expect(ghostLandings).toHaveLength(0)

    rerender(<RivalMat state={matReducer(start, { type: 'move', id: 'a', to: 'gy' })} />)

    expect(document.querySelectorAll('[data-flight-ghost]')).toHaveLength(1)
    // Aterriza en el centro de su cementerio (el fantasma no tiene tamaño en jsdom, así que se centra sumando la mitad de la pila).
    expect(ghostLandings).toHaveLength(1)
    expect(ghostLandings[0]).toContain('translate(540px, 158px)')
    // Viaja de cabeza: así se ve su carta en su campo y en su pila.
    expect(ghostLandings[0]).toContain('rotate(180deg)')
  })

  it('una carta suya que baja de la mano al campo sale de su mano', () => {
    const start = createMatState(['a', 'b', 'c'], [], 3)
    boxes.set('rival-hand', at(300, 20))
    const { rerender } = render(<RivalMat state={start} />)

    boxes.set('b', at(600, 150))
    rerender(<RivalMat state={matReducer(start, { type: 'place', id: 'b', zone: 'mz', index: 2, pos: 'atk', how: 'normal' })} />)

    expect(flightOrigin('b')).toEqual(centerOf(at(300, 20)))
  })

  it('sin estado del rival todavía no hace nada', () => {
    function Empty() {
      const ref = useRef<HTMLDivElement>(null)

      useCardFlights(ref, null, () => null, 'fijo', 'theirs')

      return <div ref={ref} />
    }

    expect(() => render(<Empty />)).not.toThrow()
    expect(flights).toHaveLength(0)
  })
})

describe('de dónde sale volando una carta que se juega desde la mano', () => {
  it('una carta robada sale de la mano, no del mazo: la medida de cuando todavía volaba desde el mazo se renueva al quedar quieta', () => {
    const start = createMatState(['a', 'b', 'c', 'd'], [], 2)
    boxes.set('a', at(100, 600))
    boxes.set('b', at(200, 600))
    const { rerender } = render(<Mat state={start} />)

    // Se roba: la carta nueva se mide en pleno vuelo desde el mazo (arriba a la derecha, chica).
    const drawn = matReducer(start, { type: 'draw', count: 1 })
    boxes.set('c', { left: 900, top: 300, width: 20, height: 30 })
    rerender(<Mat state={drawn} />)

    // Aterriza en la mano y todo queda quieto.
    boxes.set('c', at(300, 600))
    act(() => {
      vi.advanceTimersByTime(FLIGHT_MS + 200)
    })

    // Se activa desde la mano: aparece en la zona de Mágicas y Trampas.
    boxes.set('c', at(500, 350))
    rerender(<Mat state={matReducer(drawn, { type: 'place', id: 'c', zone: 'st', index: 2, pos: 'atk' })} />)

    expect(flightOrigin('c')).toEqual(centerOf(at(300, 600)))
  })

  it('las vecinas de una carta jugada se corren con una transición: la próxima jugada sale de donde quedaron, no de donde estaban', () => {
    const start = createMatState(['a', 'b', 'c', 'd'], [], 3)
    boxes.set('a', at(100, 600))
    boxes.set('b', at(200, 600))
    boxes.set('c', at(300, 600))
    const { rerender } = render(<Mat state={start} />)

    // Se juega la primera: las otras dos se miden al arrancar su transición, todavía en el lugar de antes.
    const first = matReducer(start, { type: 'place', id: 'a', zone: 'st', index: 0, pos: 'atk' })
    boxes.set('a', at(400, 350))
    rerender(<Mat state={first} />)

    // La mano se reacomodó: b pasó a donde estaba a, y c a donde estaba b.
    boxes.set('b', at(100, 600))
    boxes.set('c', at(200, 600))
    act(() => {
      vi.advanceTimersByTime(FLIGHT_MS + 200)
    })

    boxes.set('b', at(530, 350))
    rerender(<Mat state={matReducer(first, { type: 'place', id: 'b', zone: 'st', index: 1, pos: 'atk' })} />)

    expect(flightOrigin('b')).toEqual(centerOf(at(100, 600)))
  })
})

describe('la carta que sale de tu mano al campo vuela por encima de sus vecinas (el campo es su propio contexto de apilado y la mano se pinta encima)', () => {
  const offsets = { width: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'), height: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight') }

  beforeEach(() => {
    // El tamaño de layout de cada carta: el de su caja.
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return boxes.get(keyOf(this))?.width ?? 0 } })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return boxes.get(keyOf(this))?.height ?? 0 } })
  })

  afterEach(() => {
    for (const [name, descriptor] of [['offsetWidth', offsets.width], ['offsetHeight', offsets.height]] as const) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor)
      else Reflect.deleteProperty(HTMLElement.prototype, name)
    }
  })

  /** La mano de cuatro (a, b, c, d) y la del medio, c, colocada en la zona 3 de Mágicas y Trampas. */
  function playFromHand() {
    const start = createMatState(['a', 'b', 'c', 'd'], [], 4)
    ;['a', 'b', 'c', 'd'].forEach((id, index) => boxes.set(id, at(100 + index * 60, 600)))
    const view = render(<Mat state={start} />)

    boxes.set('c', at(500, 350))
    view.rerender(<Mat state={matReducer(start, { type: 'place', id: 'c', zone: 'st', index: 2, pos: 'set' })} />)

    return view
  }
  const flightOf = (element: Element) => calls.find((call) => call.element === element && call.keyframes[0]?.transform !== undefined)
  const hiddenOf = (element: Element) => calls.find((call) => call.element === element && call.keyframes[0]?.opacity === 0)

  it('vuela una copia en la capa de los fantasmas con el mismo vuelo, y la carta queda transparente y sin atajar el puntero hasta que toca su zona', () => {
    const { container } = playFromHand()
    const holder = document.querySelector<HTMLElement>('[data-flight-ghost="c"]')
    const card = container.querySelector<HTMLElement>('[data-drop="st:2"] [data-card-id="c"]')!

    // En la capa de los fantasmas de la mesa (z 110: encima del campo y de la mano, debajo de las cartas grandes del centro), sin toques, foco ni lectura.
    expect(holder?.parentElement).toBe(container.firstElementChild)
    expect(holder?.className).toContain('z-110')
    expect(holder?.className).toContain('pointer-events-none')
    expect(holder?.getAttribute('aria-hidden')).toBe('true')
    expect(holder?.hasAttribute('inert')).toBe(true)
    // La copia, sin la marca de la carta (la mesa no la mide ni la toma por ella), justo donde está la carta.
    const copy = holder!.firstElementChild as HTMLElement
    expect(copy.hasAttribute('data-card-id')).toBe(false)
    expect([copy.style.left, copy.style.top, copy.style.width, copy.style.height]).toEqual(['500px', '350px', '80px', '116px'])
    // El mismo vuelo que la carta (los mismos cuadros y el mismo reloj): sale de donde estaba en la mano.
    expect(flightOf(copy)!.keyframes).toBe(flightOf(card)!.keyframes)
    expect(flightOf(copy)!.options).toMatchObject({ duration: FLIGHT_MS, easing: EASE_IN_OUT })
    expect(flightOrigin('c')).toEqual(centerOf(at(220, 600)))
    // La carta, transparente (sólo `opacity`: así va en el compositor) y sin atajar el puntero (por su estilo: no se eleva bajo el mouse) hasta que toca su zona.
    expect(hiddenOf(card)!.keyframes).toEqual([{ opacity: 0 }, { opacity: 0 }])
    expect(hiddenOf(card)!.options).toEqual({ duration: Math.round(FLIGHT_MS * LANDING_AT) })
    expect(card.style.pointerEvents).toBe('none')
    ;(hiddenOf(card)!.animation.onfinish as () => void)()
    expect(card.style.pointerEvents).toBe('')
  })

  it('cuando la carta toca su zona la copia se va; si otra jugada corta el vuelo, también', () => {
    const first = playFromHand()
    const card = () => document.querySelector('[data-drop="st:2"] [data-card-id="c"]')!

    ;(hiddenOf(card())!.animation.onfinish as () => void)()
    expect(document.querySelector('[data-flight-ghost]')).toBeNull()
    first.unmount()

    calls = []
    playFromHand()
    expect(document.querySelector('[data-flight-ghost="c"]')).not.toBeNull()
    ;(hiddenOf(card())!.animation.oncancel as () => void)()
    expect(document.querySelector('[data-flight-ghost]')).toBeNull()
  })

  it('otra jugada con el vuelo a medias no lo corta: la carta que sigue yendo al mismo lugar sigue donde iba (el mismo vuelo, el mismo reloj) y su copia sigue volando', () => {
    inAir = true
    const start = createMatState(['a', 'b', 'c', 'd'], [], 4)
    ;['a', 'b', 'c', 'd'].forEach((id, index) => boxes.set(id, at(100 + index * 60, 600)))
    const view = render(<Mat state={start} />)
    const placed = matReducer(start, { type: 'place', id: 'c', zone: 'st', index: 2, pos: 'set' })
    boxes.set('c', at(500, 350))
    view.rerender(<Mat state={placed} />)
    const card = document.querySelector<HTMLElement>('[data-card-id="c"]')!
    const first = flightOf(card)!
    const { startTime } = first.animation

    // Otra jugada 220 ms después (el paso del duelo automático): se coloca otra carta, c no se mueve.
    boxes.set('a', at(400, 350))
    view.rerender(<Mat state={matReducer(placed, { type: 'place', id: 'a', zone: 'st', index: 0, pos: 'set' })} />)

    const again = calls.filter((call) => call.element === card && call.keyframes[0]?.transform !== undefined)
    expect(again).toHaveLength(2)
    expect(again[1]!.keyframes).toBe(first.keyframes)
    expect(again[1]!.options).toBe(first.options)
    expect(again[1]!.animation.startTime).toBe(startTime)
    expect(first.animation.playState).toBe('idle')
    // Su transparencia y su copia, intactas.
    expect(hiddenOf(card)!.animation.playState).toBe('running')
    expect(document.querySelector('[data-flight-ghost="c"]')).not.toBeNull()
  })

  it('la carta que se va de la mesa en pleno vuelo sale de donde se veía (no de su zona) y su copia se va', () => {
    inAir = true
    const start = createMatState(['a', 'b', 'c', 'd'], [], 4)
    ;['a', 'b', 'c', 'd'].forEach((id, index) => boxes.set(id, at(100 + index * 60, 600)))
    const view = render(<Mat state={start} />)
    const placed = matReducer(start, { type: 'place', id: 'c', zone: 'st', index: 2, pos: 'set' })
    boxes.set('c', at(500, 350))
    view.rerender(<Mat state={placed} />)

    view.rerender(<Mat state={matReducer(placed, { type: 'move', id: 'c', to: 'gy' })} />)

    // A la mitad del reloj (el vuelo dura FLIGHT_MS), con la curva del vuelo: entre la mano (220, 600) y la zona (500, 350).
    const done = easeInOut(0.5)
    const [x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(ghosts()[0]!.from)!.slice(1).map(Number)
    expectClose(x!, 220 + 280 * done, 6)
    expectClose(y!, 600 - 250 * done, 6)
    // La copia que volaba a la zona se fue: queda sólo el fantasma que sale de ahí.
    expect([...document.querySelectorAll('[data-flight-ghost="c"]')]).toEqual([ghosts()[0]!.element])
  })

  it('lo que no sale de tu mano vuela como siempre, sin copia (de una zona a otra), y con el movimiento reducido no vuela nada', () => {
    const placed = matReducer(createMatState(['a', 'b', 'c', 'd'], [], 4), { type: 'place', id: 'c', zone: 'st', index: 0, pos: 'atk' })
    boxes.set('c', at(400, 350))
    const first = render(<Mat state={placed} />)

    boxes.set('c', at(530, 350))
    first.rerender(<Mat state={matReducer(placed, { type: 'place', id: 'c', zone: 'st', index: 1, pos: 'atk' })} />)
    expect(document.querySelector('[data-flight-ghost]')).toBeNull()
    expect(flightOrigin('c')).toEqual(centerOf(at(400, 350)))
    expect(hiddenOf(document.querySelector('[data-card-id="c"]')!)).toBeUndefined()
    first.unmount()

    calls = []
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
    playFromHand()
    expect(document.querySelector('[data-flight-ghost]')).toBeNull()
    expect(calls).toHaveLength(0)
  })

  // Una sola fase de lectura (Gastón, 2026-10-27: el toque lento en el celular): escribirle al campo `transform: none` para medir y devolvérselo recalculaba estilos dos veces.
  it('en la vista 3D la copia sale del plano del campo sin escribirle nada y el origen de la capa se mide una sola vez', () => {
    // El campo a la mitad de tamaño desde su origen (300, 400): en la pantalla, (400, 700). La carta, de 80 × 116 y con el centro en (−100, −200) del plano: se ve de 40 × 58 en (350, 600).
    vi.stubGlobal('DOMMatrixReadOnly', class {
      transformPoint({ x = 0, y = 0 }: DOMPointInit = {}) {
        return { x: x / 2, y: y / 2, z: 0, w: 1 }
      }
    })
    const probes: string[] = []
    const measure = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      if (this.className.includes('fixed left-0 top-0')) probes.push('origen')
      return measure.call(this)
    }
    const tilt = { transform: 'scale(0.5)', transformOrigin: '300px 400px' }
    const start = createMatState(['a', 'b', 'c', 'd'], [], 4)
    ;['a', 'b', 'c', 'd'].forEach((id, index) => boxes.set(id, at(100 + index * 60, 800)))
    boxes.set('campo', { left: 250, top: 500, width: 300, height: 200 })
    const view = render(<Mat state={start} tilt={tilt} />)

    boxes.set('c', { left: 330, top: 571, width: 40, height: 58 })
    probes.length = 0
    view.rerender(<Mat state={matReducer(start, { type: 'place', id: 'c', zone: 'st', index: 2, pos: 'set' })} tilt={tilt} />)

    const field = view.container.querySelector<HTMLElement>('[data-tilted]')!
    const holder = document.querySelector<HTMLElement>('[data-flight-ghost="c"]')!
    const copy = holder.firstElementChild as HTMLElement
    expect([field.style.transform, field.style.transformOrigin]).toEqual(['scale(0.5)', '300px 400px'])
    // La capa de la copia es el campo sin inclinar (su caja, en (100, 300)) con la inclinación del campo, y la copia está donde la carta en él.
    expect([holder.style.transform, holder.style.transformOrigin]).toEqual(['translate(100px, 300px) scale(0.5)', '300px 400px'])
    expect([copy.style.left, copy.style.top, copy.style.width, copy.style.height]).toEqual(['160px', '142px', '80px', '116px'])
    expect(probes).toEqual(['origen'])
  })
})

/** `CardArt` (en la mesa del duelo) lee el formato del deck del store: uno mínimo. */
const WATCH_STORE = configureStore({ reducer: { settings: (state = { handSize: 5, deckFormat: 'unlimited' as const }) => state } })

/** El arte de una carta de la mesa de pilas: su id es su número de YGOPRODeck. */
const ygoArt = (id: string) => `https://images.ygoprodeck.com/images/cards/${id}.jpg`

/** La mesa con sus pilas (`data-drop`) y las cartas de las zonas de monstruo: las cartas de las pilas no tienen elemento propio. */
function PileMat({ state }: { state: MatState }) {
  const ref = useRef<HTMLDivElement>(null)

  useCardFlights(ref, state, ygoArt, 'fijo')

  return (
    <div ref={ref}>
      {/* Cada pila muestra su carta de arriba (con su imagen, que `CardArt` deja transparente hasta que carga) y su contador, como en la mesa. */}
      {(['deck', 'extra', 'gy', 'banished'] as const).map((pile) => (
        <div key={pile} data-drop={pile}>
          <span>
            {state[pile].at(-1) ?? '-'}
            {state[pile].length > 0 ? <img alt="" loading="lazy" style={{ opacity: 0 }} /> : null}
          </span>
          <b>{state[pile].length}</b>
        </div>
      ))}
      {state.mz.map((placed, index) => (
        <div key={index} data-drop={`mz:${index}`}>
          {placed ? <div data-card-id={placed.id} /> : null}
        </div>
      ))}
    </div>
  )
}

/** La mesa del rival con su mano de dorsos (una fila de cartas sin id), su cementerio y su campo. */
function RivalPiles({ state }: { state: MatState }) {
  const ref = useRef<HTMLDivElement>(null)

  useCardFlights(ref, state, () => null, 'fijo', 'theirs')

  return (
    <div ref={ref}>
      <div data-rival-drop="hand">
        <div role="img">
          <span data-box="rival-hand-card" />
        </div>
      </div>
      <div data-rival-drop="gy" />
      {state.mz.map((placed, index) => (placed ? <div key={index} data-rival-card-id={placed.id} /> : null))}
    </div>
  )
}

/** La mano del rival como la dibuja `TheirHand`: un dorso por carta (`data-their-card`, sin id), cada uno medido como `back-<lugar>`; su deck, para que salgan de ahí. */
function RivalFan({ state, dealing = false }: { state: MatState; dealing?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)

  useCardFlights(ref, state, () => null, 'fijo', 'theirs')

  return (
    <div ref={ref}>
      <div data-rival-drop="hand" {...(dealing ? { 'data-dealing': '' } : {})}>
        <div role="img">
          {state.hand.map((_, index) => (
            <span key={index} data-their-card="" data-box={`back-${index}`} />
          ))}
        </div>
      </div>
      <div data-rival-drop="deck" />
    </div>
  )
}

/** Los fantasmas, en el orden en que salieron: de dónde, a dónde, cuánto esperan y su elemento. */
const ghosts = () =>
  calls
    .filter(({ element, keyframes, options }) => element instanceof HTMLElement && 'flightGhost' in element.dataset && keyframes[0]?.transform !== undefined && options.composite !== 'add')
    .map(({ element, keyframes, options }) => ({ element: element as HTMLElement, from: String(keyframes[0]?.transform), to: String(keyframes.at(-1)?.transform), delay: options.delay ?? 0, duration: Number(options.duration), easing: options.easing }))
/** Cómo cambia el dorso de un fantasma en el camino (de qué opacidad a cuál); null si no cambia. El dorso va en la carta de adentro del fantasma. */
const backFade = (ghost: HTMLElement) => {
  const fade = calls.find(({ element }) => element.parentElement?.parentElement === ghost && element.tagName === 'SPAN')

  return fade ? [fade.keyframes[0]?.opacity, fade.keyframes.at(-1)?.opacity] : null
}
/** Los golpes de color (`impact`) que dio cada lugar: su elemento y cuándo. */
const impacts = (element: Element) => calls.filter((call) => call.element.parentElement === element && 'flightHold' in (call.element as HTMLElement).dataset && call.keyframes[0]?.transform !== undefined)
/** El color del marco de un golpe: la sombra ya dibujada en su capa. */
const ringColor = (call: { element: Element }) => css((call.element as HTMLElement).style.boxShadow)

// Mano: 101 y 102. Deck: 103 a 112 (el tope, 103). Extra: 901 (un Xyz).
const DECK = ['101', '102', '103', '104', '105', '106', '107', '108', '109', '110', '111', '112']
const fresh = () => createMatState(DECK, ['901'], 2)
const play = (state: MatState, ...actions: MatAction[]) => actions.reduce(matReducer, state)

describe('las cartas que van de una pila a otra vuelan (no tienen elemento propio)', () => {
  const offsets = { width: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'), height: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight') }

  beforeEach(() => {
    // El tamaño de layout de cada elemento medido: el de su caja.
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return boxes.get(keyOf(this))?.width ?? 0 } })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return boxes.get(keyOf(this))?.height ?? 0 } })
    boxes.set('mine-deck', at(700, 500))
    boxes.set('mine-extra', at(20, 500))
    boxes.set('mine-gy', at(700, 350))
    boxes.set('mine-banished', at(700, 200))
  })

  afterEach(() => {
    for (const [name, descriptor] of [['offsetWidth', offsets.width], ['offsetHeight', offsets.height]] as const) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor)
      else Reflect.deleteProperty(HTMLElement.prototype, name)
    }
  })

  const gy = () => document.querySelector<HTMLElement>('[data-drop="gy"]')!

  it('del deck al cementerio: sale del deck de dorso, se da vuelta en el camino y el cementerio da su golpe violeta', () => {
    const start = fresh()
    const { rerender } = render(<PileMat state={start} />)

    rerender(<PileMat state={play(start, { type: 'mill', count: 1 })} />)

    expect(ghosts()).toHaveLength(1)
    const [ghost] = ghosts()
    expect(ghost!.from).toBe('translate(700px, 500px)')
    expect(ghost!.to).toBe('translate(700px, 350px) scale(1)')
    expect(ghost!.delay).toBe(0)
    // La cara por el proxy de imágenes (no la de YGOPRODeck directa) y el dorso encima, que se va a mitad de camino.
    expect(ghost!.element.querySelector('img')?.getAttribute('src')).toBe('/api/card-image/cards/103.jpg')
    expect(backFade(ghost!.element)).toEqual([1, 0])
    expect(impacts(gy())).toHaveLength(1)
    expect(ringColor(impacts(gy())[0]!)).toContain('192 132 252')
    // Todo en el compositor: el marco (ya dibujado) sólo cambia su opacidad y su escala, y la pila sólo su brillo y su `scale`, sin sumarse a nada.
    expect(impacts(gy())[0]!.keyframes.every((frame) => Object.keys(frame).every((key) => ['opacity', 'transform', 'offset'].includes(key)))).toBe(true)
    const own = calls.filter(({ element }) => element === gy())
    expect(own.flatMap(({ keyframes }) => keyframes.flatMap((frame) => Object.keys(frame))).filter((key) => key !== 'offset').sort()).toEqual(['filter', 'filter', 'filter', 'scale', 'scale', 'scale'])
    expect(own.every(({ options }) => options.composite === undefined)).toBe(true)
  })

  it('del cementerio al destierro: viaja de cara (no hay dorso que dar vuelta) y el destierro da su golpe ámbar', () => {
    const milled = play(fresh(), { type: 'mill', count: 1 })
    const { rerender } = render(<PileMat state={milled} />)

    rerender(<PileMat state={play(milled, { type: 'move', id: '103', to: 'banished' })} />)

    const [ghost] = ghosts()
    expect(ghosts()).toHaveLength(1)
    expect(ghost!.from).toBe('translate(700px, 350px)')
    expect(ghost!.to).toBe('translate(700px, 200px) scale(1)')
    expect(ghost!.element.querySelector('span')).toBeNull()
    expect(ringColor(impacts(document.querySelector('[data-drop="banished"]')!)[0]!)).toContain('251 191 36')
  })

  it('desterrar desde el campo: la onda ámbar de 7 cartas sale de su casilla cuando despega; mandarla al cementerio, no (destruida o no, eso no se sabe por la mesa)', () => {
    const placed = play(fresh(), { type: 'place', id: '101', zone: 'mz', index: 0, pos: 'atk' })
    boxes.set('101', at(300, 300))
    const leaves = () => [...document.querySelectorAll<HTMLElement>('[data-fx="leave"]')]
    const { rerender } = render(<PileMat state={placed} />)

    rerender(<PileMat state={play(placed, { type: 'move', id: '101', to: 'gy' })} />)
    expect(leaves()).toHaveLength(0)

    rerender(<PileMat state={placed} />)
    rerender(<PileMat state={play(placed, { type: 'move', id: '101', to: 'banished' })} />)
    expect(leaves()).toHaveLength(1)
    expect(css(leaves()[0]!.style.translate)).toBe(css('340px 358px'))
    expect(leaves()[0]!.style.getPropertyValue('--fx-rgb')).toContain('251 191 36')
    const wave = calls.find(({ element }) => element.parentElement === leaves()[0])!
    expect(parseFloat((wave.element as HTMLElement).style.width)).toBe(7 * 80)
    expect(wave.options).toMatchObject({ duration: 500, delay: 0 })
    expect(wave.keyframes.flatMap((frame) => Object.keys(frame)).every((key) => ['scale', 'opacity', 'offset'].includes(key))).toBe(true)
    for (const leave of leaves()) leave.remove()
  })

  it('la pila que suelta una carta rebota corto (1 → 1,1 → 1 en 80 ms, sólo `scale`); la que la recibe, no con ese rebote', () => {
    const start = fresh()
    const deck = () => document.querySelector<HTMLElement>('[data-drop="deck"]')!
    const pops = (element: Element) => calls.filter((call) => call.element === element && call.options.duration === PILE_POP.ms)
    const { rerender } = render(<PileMat state={start} />)

    rerender(<PileMat state={play(start, { type: 'mill', count: 1 })} />)
    expect(pops(deck())).toHaveLength(1)
    expect(pops(deck())[0]!.keyframes).toEqual([{ scale: '1' }, { scale: '1.1', offset: 0.5 }, { scale: '1' }])
    expect(pops(gy())).toHaveLength(0)

    rerender(<PileMat state={play(start, { type: 'mill', count: 1 }, { type: 'move', id: '103', to: 'banished' })} />)
    expect(pops(gy())).toHaveLength(1)
  })

  it('del Extra al cementerio: sale del Extra de dorso y llega de cara', () => {
    const start = fresh()
    const { rerender } = render(<PileMat state={start} />)

    rerender(<PileMat state={play(start, { type: 'move', id: '901', to: 'gy' })} />)

    const [ghost] = ghosts()
    expect(ghost!.from).toBe('translate(20px, 500px)')
    expect(ghost!.to).toBe('translate(700px, 350px) scale(1)')
    expect(backFade(ghost!.element)).toEqual([1, 0])
  })

  /** Un Xyz (901) en la zona 3 con 101 y 102 de materiales. */
  const withXyz = () =>
    play(
      fresh(),
      { type: 'place', id: '101', zone: 'mz', index: 0, pos: 'atk' },
      { type: 'place', id: '102', zone: 'mz', index: 1, pos: 'atk' },
      { type: 'summon', id: '901', how: 'xyz', materials: ['101', '102'], zone: 'mz', index: 2, pos: 'atk' },
    )

  it('un material que se desprende sale de debajo de su Xyz, de dorso, hasta el cementerio', () => {
    const xyz = withXyz()
    boxes.set('901', at(400, 300))
    const { rerender } = render(<PileMat state={xyz} />)

    rerender(<PileMat state={play(xyz, { type: 'move', id: '101', to: 'gy' })} />)

    const [ghost] = ghosts()
    expect(ghosts()).toHaveLength(1)
    expect(ghost!.from).toBe('translate(400px, 300px)')
    expect(ghost!.to).toBe('translate(700px, 350px) scale(1)')
    expect(backFade(ghost!.element)).toEqual([1, 0])
  })

  it('varias cartas de una jugada salen escalonadas, en el orden en que quedan en la pila, y la pila da un solo golpe', () => {
    const xyz = withXyz()
    boxes.set('901', at(400, 300))
    const { rerender } = render(<PileMat state={xyz} />)

    // El Xyz se va al cementerio y sus materiales con él: primero los materiales (quedan debajo) y al final el Xyz, la carta de arriba.
    rerender(<PileMat state={play(xyz, { type: 'move', id: '901', to: 'gy' })} />)

    expect(ghosts().map((ghost) => ghost.delay)).toEqual([0, FLIGHT_STAGGER_MS, 2 * FLIGHT_STAGGER_MS])
    expect(ghosts().map((ghost) => ghost.element.querySelector('img')?.getAttribute('src'))).toEqual(['101', '102', '901'].map((id) => `/api/card-image/cards/${id}.jpg`))
    // Los materiales salen de donde estaba el Xyz (ya no está en la mesa).
    expect(ghosts().every((ghost) => ghost.from === 'translate(400px, 300px)')).toBe(true)
    expect(impacts(gy())).toHaveLength(1)
    // El golpe, cuando la primera toca el cementerio (del Xyz, en 440, 358, al cementerio, en 740, 408).
    expect(impacts(gy())[0]!.options.delay).toBe(Math.round(flightMs(Math.hypot(300, 50)) * LANDING_AT))
  })

  it('las que salen de lugares distintos (los materiales de una Invocación Xyz) no se tapan: salen juntas, como siempre', () => {
    const field = play(fresh(), { type: 'place', id: '101', zone: 'mz', index: 0, pos: 'atk' }, { type: 'place', id: '102', zone: 'mz', index: 1, pos: 'atk' })
    boxes.set('101', at(200, 300))
    boxes.set('102', at(300, 300))
    const { rerender } = render(<PileMat state={field} />)

    boxes.set('901', at(400, 300))
    rerender(<PileMat state={play(field, { type: 'summon', id: '901', how: 'xyz', materials: ['101', '102'], zone: 'mz', index: 2, pos: 'atk' })} />)

    expect(ghosts().map((ghost) => [ghost.from, ghost.to, ghost.delay])).toEqual([
      ['translate(200px, 300px)', 'translate(400px, 300px) scale(1)', 0],
      ['translate(300px, 300px)', 'translate(400px, 300px) scale(1)', 0],
    ])
  })

  it('mandar tres del deck sale de a una; un cambio de muchas cartas a la vez (otra mano, un salto de pasos) no hace volar las pilas', () => {
    const start = fresh()
    const first = render(<PileMat state={start} />)

    first.rerender(<PileMat state={play(start, { type: 'mill', count: 3 })} />)
    expect(ghosts().map((ghost) => [ghost.from, ghost.delay])).toEqual([0, 1, 2].map((index) => ['translate(700px, 500px)', index * FLIGHT_STAGGER_MS]))
    first.unmount()

    // Más de quince de una pila a otra de una vez ya no es una jugada.
    calls = []
    const many = createMatState(Array.from({ length: 20 }, (_, index) => String(200 + index)), [], 2)
    const second = render(<PileMat state={many} />)
    second.rerender(<PileMat state={play(many, { type: 'mill', count: 16 })} />)
    expect(ghosts()).toHaveLength(0)
  })

  it('un lote de diez (Pot of Desires: el deck entero al destierro boca abajo) vuela entero, escalonado hasta la 8.ª', () => {
    const start = fresh()
    const { rerender } = render(<PileMat state={start} />)

    rerender(<PileMat state={play(start, { type: 'batch', actions: start.deck.map((id): MatAction => ({ type: 'move', id, to: 'banished', faceDown: true })) })} />)

    expect(ghosts()).toHaveLength(10)
    expect(ghosts().map((ghost) => ghost.delay)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 7, 7].map((index) => index * FLIGHT_STAGGER_MS))
    expect(ghosts().every((ghost) => ghost.from === 'translate(700px, 500px)' && ghost.to === 'translate(700px, 200px) scale(1)')).toBe(true)
    // El destierro da un solo golpe.
    expect(impacts(document.querySelector('[data-drop="banished"]')!)).toHaveLength(1)
  })

  it('un salto corto dura menos que uno largo: del deck al cementerio de al lado, 300 ms; del Extra al cementerio, cruzando la mesa, lo más (FLIGHT_MS)', () => {
    const start = fresh()
    const first = render(<PileMat state={start} />)

    first.rerender(<PileMat state={play(start, { type: 'mill', count: 1 })} />)
    expect(ghosts().map((ghost) => ghost.duration)).toEqual([flightMs(150)])
    expect(flightMs(150)).toBe(300)
    first.unmount()

    calls = []
    const second = render(<PileMat state={start} />)
    second.rerender(<PileMat state={play(start, { type: 'move', id: '901', to: 'gy' })} />)
    expect(ghosts().map((ghost) => ghost.duration)).toEqual([FLIGHT_MS])
  })

  it('el giro y el cambio de cara van con el vuelo (la misma duración, la misma espera y la misma curva): de canto justo a mitad de camino', () => {
    const start = fresh()
    const { rerender } = render(<PileMat state={start} />)

    rerender(<PileMat state={play(start, { type: 'mill', count: 1 })} />)

    const [ghost] = ghosts()
    const inner = ghost!.element.firstElementChild!
    // El giro en 3D va en la carta de adentro, que lleva la caja (fondo, sombra, recorte) y gira sola; afuera, el vuelo. Ninguna se suma a otra (`add`): las dos van en el compositor.
    const turn = calls.find(({ element, keyframes }) => element === inner && String(keyframes[0]?.transform).includes('rotateY'))
    const face = calls.find(({ element }) => element.parentElement === inner && element.tagName === 'SPAN')
    expect(inner.className).toContain('bg-input')
    expect(ghost!.element.className).not.toContain('bg-input')
    expect(turn!.options.composite).toBeUndefined()
    expect(ghost!.easing).toBe(EASE_IN_OUT)

    for (const call of [turn, face]) {
      expect(call!.options).toMatchObject({ duration: ghost!.duration, delay: ghost!.delay, easing: EASE_IN_OUT })
      // De canto (90°) y el cambio de cara en la mitad del camino, que es la mitad de la curva del vuelo.
      expect(call!.keyframes.filter((frame) => frame.offset === 0.5)).toHaveLength(2)
    }
  })

  it('la pila no se adelanta: muestra su carta de arriba y su contador de antes hasta que la carta llega, y ahí da el golpe', () => {
    const milled = play(fresh(), { type: 'mill', count: 1 })
    const { rerender } = render(<PileMat state={milled} />)

    rerender(<PileMat state={play(milled, { type: 'mill', count: 1 })} />)

    const touch = Math.round(flightMs(150) * LANDING_AT)
    const hold = gy().querySelector<HTMLElement>('[data-flight-hold][inert]')
    // La copia de lo que mostraba (el 103 arriba, 1 carta), encima y sin tocarse ni leerse; lo nuevo (el 104, 2 cartas) queda escondido hasta que la carta llega.
    expect(hold?.textContent).toBe('1031')
    expect(hold?.getAttribute('aria-hidden')).toBe('true')
    expect(hold?.hasAttribute('inert')).toBe(true)
    expect(hold?.className).toContain('pointer-events-none')
    // Su imagen se ve aunque la de la mesa todavía estuviera cargando, y se pide ya.
    expect(hold?.querySelector('img')?.style.opacity).toBe('1')
    expect(hold?.querySelector('img')?.loading).toBe('eager')
    const hidden = calls.filter(({ element, keyframes }) => element.parentElement === gy() && keyframes[0]?.opacity === 0)
    expect(hidden.map(({ element }) => element.textContent)).toEqual(['104', '2'])
    expect(hidden.every(({ options }) => options.duration === touch)).toBe(true)
    // El golpe, cuando la toca; el fantasma se funde con ella desde ese momento.
    expect(impacts(gy())[0]!.options.delay).toBe(touch)
    const fade = calls.find(({ element, keyframes }) => element === ghosts()[0]!.element && keyframes[0]?.opacity === 1 && keyframes[0]?.transform === undefined)
    expect(fade!.options.delay).toBe(touch)
  })

  it('varias a la misma pila: la pila se pone al día cuando llega la última y los fantasmas se funden juntos con ella', () => {
    const start = fresh()
    const { rerender } = render(<PileMat state={start} />)

    rerender(<PileMat state={play(start, { type: 'mill', count: 3 })} />)

    const first = Math.round(flightMs(150) * LANDING_AT)
    const last = 2 * FLIGHT_STAGGER_MS + first
    const fades = calls.filter(({ element, keyframes }) => 'flightGhost' in (element as HTMLElement).dataset && keyframes[0]?.opacity === 1 && keyframes[0]?.transform === undefined)
    expect(fades.map(({ options }) => options.delay)).toEqual([last, last, last])
    expect(calls.filter(({ element, keyframes }) => element.parentElement === gy() && keyframes[0]?.opacity === 0).every(({ options }) => options.duration === last)).toBe(true)
    // El golpe, con la primera.
    expect(impacts(gy())[0]!.options.delay).toBe(first)
  })

  it('otra jugada con la carta todavía en el aire: la pila que no toca la sigue esperando; la que cambia con ella muestra ya lo suyo', () => {
    const start = fresh()
    const { rerender } = render(<PileMat state={start} />)
    const milled = play(start, { type: 'mill', count: 1 })

    rerender(<PileMat state={milled} />)
    expect(gy().querySelector('[data-flight-hold][inert]')).not.toBeNull()

    // Robar no toca el cementerio: sigue mostrando lo de antes hasta que llegue su carta.
    const drawn = play(milled, { type: 'draw', count: 1 })
    rerender(<PileMat state={drawn} />)
    expect(gy().querySelectorAll('[data-flight-hold][inert]')).toHaveLength(1)

    // Otra al cementerio: la espera de antes se suelta y la nueva muestra lo que había antes de esta jugada (el 103, 1 carta).
    rerender(<PileMat state={play(drawn, { type: 'mill', count: 1 })} />)
    expect([...gy().querySelectorAll('[data-flight-hold][inert]')].map((hold) => hold.textContent)).toEqual(['1031'])
  })

  it('barajar el deck (cerrar su visor) no mide ninguna carta ni hace volar nada; cambiar otra zona después, sí', () => {
    // Con una carta en el campo, que una jugada mediría.
    const start = play(fresh(), { type: 'place', id: '101', zone: 'mz', index: 0, pos: 'atk' })
    boxes.set('101', at(200, 300))
    const { rerender } = render(<PileMat state={start} />)
    const measure = HTMLElement.prototype.getBoundingClientRect
    let measured = 0
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      measured += 1

      return measure.call(this)
    }

    // Un estado nuevo entero, como lo rearma la mesa en cada jugada (`replayMat`): nada conserva su referencia.
    const shuffled = structuredClone(play(start, { type: 'shuffle', seed: 7 }))
    expect(shuffled.deck).not.toEqual(start.deck)
    rerender(<PileMat state={shuffled} />)
    expect(measured).toBe(0)
    expect(calls).toHaveLength(0)

    // La jugada siguiente parte del deck barajado: la carta que sale es la de arriba de ahora.
    rerender(<PileMat state={play(shuffled, { type: 'mill', count: 1 })} />)
    expect(measured).toBeGreaterThan(0)
    expect(ghosts().map((ghost) => ghost.element.querySelector('img')?.getAttribute('src'))).toEqual([`/api/card-image/cards/${shuffled.deck[0]}.jpg`])
  })

  it('el fantasma vuela dentro de la mesa, debajo de las cartas grandes del centro (z 110 < 120), y no ataja el puntero ni se lee', () => {
    const start = fresh()
    const { container, rerender } = render(<PileMat state={start} />)

    rerender(<PileMat state={play(start, { type: 'mill', count: 1 })} />)

    const ghost = document.querySelector<HTMLElement>('[data-flight-ghost]')
    expect(ghost?.parentElement).toBe(container.firstElementChild)
    expect(ghost?.className).toContain('z-110')
    expect(ghost?.className).toContain('pointer-events-none')
    expect(ghost?.getAttribute('aria-hidden')).toBe('true')
  })

  it('con el movimiento reducido no vuela nada y las pilas cambian de una', () => {
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
    const start = fresh()
    const { rerender } = render(<PileMat state={start} />)

    rerender(<PileMat state={play(start, { type: 'mill', count: 1 })} />)

    expect(ghosts()).toHaveLength(0)
    expect(document.querySelector('[data-flight-hold]')).toBeNull()
    expect(gy().textContent).toBe('1031')
  })

  it('quien mira un duelo también ve volar las cartas: las del de abajo por las marcas propias de la mesa del duelo y las del de arriba por las del rival', () => {
    // Así lo arma la pantalla de quien mira (`WatchFlights`): un vuelo por jugador sobre la misma mesa.
    function Watch({ bottom, top }: { bottom: MatState; top: MatState }) {
      const ref = useRef<HTMLDivElement>(null)

      useCardFlights(ref, bottom, ygoArt, 'watch')
      useCardFlights(ref, top, () => null, 'watch', 'theirs')

      return (
        <Provider store={WATCH_STORE}>
          <div ref={ref}>
            <DuelTable mine={{ state: bottom, artOf: ygoArt }} theirs={{ state: top, artOf: () => null, handCount: top.hand.length }} />
          </div>
        </Provider>
      )
    }
    boxes.set('rival-deck', at(20, 20))
    boxes.set('rival-gy', at(20, 170))
    const bottom = fresh()
    const top = createMatState(['c1', 'c2', 'c3', 'c4'], [], 2)
    const { rerender } = render(<Watch bottom={bottom} top={top} />)

    rerender(<Watch bottom={play(bottom, { type: 'mill', count: 1 })} top={play(top, { type: 'mill', count: 1 })} />)

    expect(ghosts().map((ghost) => [ghost.from, ghost.to])).toEqual([
      ['translate(700px, 500px)', 'translate(700px, 350px) scale(1)'],
      ['translate(20px, 20px) rotate(180deg)', 'translate(20px, 170px) scale(1) rotate(180deg)'],
    ])
  })

  it('de la mano del rival a su cementerio: sale del medio de su mano, de dorso y de cabeza', () => {
    boxes.set('rival-hand', { left: 300, top: 20, width: 240, height: 110 })
    boxes.set('rival-hand-card', { left: 390, top: 25, width: 60, height: 88 })
    boxes.set('rival-gy', at(500, 100))
    const start = createMatState(['c1', 'c2', 'c3', 'c4'], [], 3)
    const { rerender } = render(<RivalPiles state={start} />)

    rerender(<RivalPiles state={play(start, { type: 'move', id: 'c2', to: 'gy' })} />)

    const [ghost] = ghosts()
    expect(ghosts()).toHaveLength(1)
    // Del tamaño de la pila a la que va, centrado en la mano (420, 75).
    expect(ghost!.from).toBe('translate(380px, 17px) rotate(180deg)')
    expect(ghost!.to).toBe('translate(500px, 100px) scale(1) rotate(180deg)')
    // No se sabe qué carta es: dorso todo el camino, sin darse vuelta.
    expect(ghost!.element.querySelector('img')).toBeNull()
    expect(backFade(ghost!.element)).toBeNull()
  })

  it('una carta del rival que vuelve a su mano llega del tamaño de una carta de la mano, no del de toda la mano', () => {
    boxes.set('rival-hand', { left: 300, top: 20, width: 240, height: 110 })
    boxes.set('rival-hand-card', { left: 390, top: 25, width: 60, height: 88 })
    boxes.set('a', at(100, 300))
    const start = play(createMatState(['a', 'b', 'c'], [], 3), { type: 'place', id: 'a', zone: 'mz', index: 0, pos: 'atk' })
    const { rerender } = render(<RivalPiles state={start} />)

    rerender(<RivalPiles state={play(start, { type: 'move', id: 'a', to: 'hand' })} />)

    expect(ghosts().map((ghost) => ghost.to)).toEqual(['translate(380px, 17px) scale(0.75) rotate(180deg)'])
  })

  // Gastón, 2026-12-10: «las que salen desde el mazo hacen la animación y terminan superponiéndose a esas 5 que tiene en la mano». La mano ya dibujaba los dorsos nuevos y
  // los fantasmas llegaban todos a su medio, encima de ellos (medido en la app: 5 fantasmas apilados en el mismo punto).
  /** La mano del rival en una fila: el dorso `index` a 50 px del anterior, de 60 × 88, y su deck a la izquierda. */
  const fan = (count: number) => {
    boxes.set('rival-hand', { left: 300, top: 20, width: 240, height: 110 })
    boxes.set('rival-deck', { left: 20, top: 200, width: 60, height: 88 })
    for (let index = 0; index < count; index++) boxes.set(`back-${index}`, { left: 300 + index * 50, top: 30, width: 60, height: 88 })
  }
  const backs = () => [...document.querySelectorAll<HTMLElement>('[data-their-card]')]
  /** Cuánto se esconde cada dorso (la duración de su opacidad en 0) o null si se ve. */
  const hidden = (element: Element) => {
    const call = calls.find((entry) => entry.element === element && entry.keyframes.length === 2 && entry.keyframes.every((frame) => frame.opacity === 0))

    return call ? Number(call.options.duration) : null
  }
  /** Cuándo se funde cada fantasma con su lugar. */
  const fadeOf = (ghost: HTMLElement) => calls.find((entry) => entry.element === ghost && entry.keyframes[0]?.opacity === 1 && entry.keyframes.at(-1)?.opacity === 0 && entry.keyframes[0]?.transform === undefined)?.options.delay

  it('el reparto del rival: cada carta llega a su dorso del abanico (no al medio de la mano), y ese dorso no se ve hasta que lo toca', () => {
    fan(5)
    const start = createMatState(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], [], 0)
    const { rerender } = render(<RivalFan state={start} />)

    rerender(<RivalFan state={play(start, { type: 'draw', count: 5 })} />)

    const flown = ghosts()
    // Un fantasma por carta, cada uno al centro de su dorso (330 + 50 × lugar, 74), del tamaño del dorso (el del deck: escala 1) y de cabeza como las cartas del rival.
    expect(flown.map((ghost) => ghost.to)).toEqual([0, 1, 2, 3, 4].map((index) => `translate(${300 + index * 50}px, 30px) scale(1) rotate(180deg)`))
    // Escalonados (salen del mismo deck) y cada dorso escondido hasta que su fantasma lo toca: ahí se ve y el fantasma se funde con él (no espera a los otros).
    expect(flown.map((ghost) => ghost.delay)).toEqual([0, 1, 2, 3, 4].map((index) => index * FLIGHT_STAGGER_MS))
    const touches = flown.map((ghost) => ghost.delay + Math.round(ghost.duration * LANDING_AT))
    expect(backs().map(hidden)).toEqual(touches)
    expect(flown.map((ghost) => fadeOf(ghost.element))).toEqual(touches)
  })

  it('una carta que se suma a una mano con dorsos (una búsqueda) llega al último, el nuevo: los que ya se veían ni se esconden ni se tapan', () => {
    fan(4)
    const start = createMatState(['c1', 'c2', 'c3', 'c4', 'c5', 'c6'], [], 3)
    const { rerender } = render(<RivalFan state={start} />)

    rerender(<RivalFan state={play(start, { type: 'draw', count: 1 })} />)

    expect(ghosts().map((ghost) => ghost.to)).toEqual(['translate(450px, 30px) scale(1) rotate(180deg)'])
    expect(backs().map((back) => hidden(back) !== null)).toEqual([false, false, false, true])
  })

  it('a una mano que se está repartiendo (`data-dealing`: la trae ella del mazo, de a una) no vuela ningún fantasma', () => {
    fan(5)
    const start = createMatState(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], [], 0)
    const { rerender } = render(<RivalFan state={start} dealing />)

    rerender(<RivalFan state={play(start, { type: 'draw', count: 5 })} dealing />)

    expect(ghosts()).toHaveLength(0)
    expect(backs().map(hidden)).toEqual([null, null, null, null, null])
  })

  it('la caja a la que llega: centrada en la carta que se ve (girada en el abanico) y de su tamaño de layout por la escala de la mano', () => {
    // Una carta de 62 × 90 girada mide más de lo que es: el fantasma no llega más grande.
    expect(seatBox({ left: 100, top: 50, width: 68, height: 94 }, 62, 90, 1)).toEqual({ left: 103, top: 52, width: 62, height: 90 })
    // La mano enderezada con una escala (vista 3D): del tamaño que se ve.
    expect(seatBox({ left: 0, top: 0, width: 50, height: 50 }, 40, 60, 0.5)).toEqual({ left: 15, top: 10, width: 20, height: 30 })
    // Sin tamaño de layout (todavía sin dibujar), el de lo que se ve.
    expect(seatBox({ left: 10, top: 10, width: 60, height: 88 }, 0, 0, 1)).toEqual({ left: 10, top: 10, width: 60, height: 88 })
  })
})

describe('la jugada de una sola carta a la vista que cruza la mesa vuela en 3D (`card-lift.ts`)', () => {
  const offsets = { width: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'), height: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight') }
  const COMPOSITOR = new Set(['offset', 'transform', 'translate', 'scale', 'rotate', 'opacity'])

  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return boxes.get(keyOf(this))?.width ?? 0 } })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return boxes.get(keyOf(this))?.height ?? 0 } })
    boxes.set('mine-deck', at(700, 500))
    boxes.set('mine-extra', at(20, 500))
    boxes.set('mine-gy', at(700, 350))
    boxes.set('mine-banished', at(100, 100))
  })

  afterEach(() => {
    for (const [name, descriptor] of [['offsetWidth', offsets.width], ['offsetHeight', offsets.height]] as const) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor)
      else Reflect.deleteProperty(HTMLElement.prototype, name)
    }
  })

  const lifted = () => [...document.querySelectorAll<HTMLElement>('[data-flight-lift]')]
  const dustOf = () => [...document.querySelectorAll<HTMLElement>('[data-flight-dust]')]
  /** Lo que anima un elemento (su camino, su inclinación, su capa), sin su transparencia mientras vuela la copia. */
  const callOf = (element: Element | null | undefined) => calls.find((call) => call.element === element && (call.keyframes[0]?.transform !== undefined || call.keyframes[0]?.translate !== undefined))
  const hiddenOf = (element: Element) => calls.find((call) => call.element === element && call.keyframes[0]?.opacity === 0)

  /** De la mano de cuatro (a, b, c, d), la c a la zona 3 de Mágicas y Trampas: de (260, 658) a (540, 408). */
  function summon(pos: 'atk' | 'set' = 'atk', before?: (root: HTMLElement) => void) {
    const start = createMatState(['a', 'b', 'c', 'd'], [], 4)
    ;['a', 'b', 'c', 'd'].forEach((id, index) => boxes.set(id, at(100 + index * 60, 600)))
    const view = render(<Mat state={start} />)
    const placed = matReducer(start, { type: 'place', id: 'c', zone: 'st', index: 2, pos })

    before?.(view.container.firstElementChild as HTMLElement)
    boxes.set('c', at(500, 350))
    view.rerender(<Mat state={placed} />)

    return { view, placed, card: view.container.querySelector<HTMLElement>('[data-card-id="c"]')! }
  }

  it('de la mano a una zona, boca arriba: la copia hace el camino que sube y se aplasta, se inclina con su brillo y su sombra, y al tocar sale el polvo; la carta hace el mismo camino', () => {
    const { card } = summon()
    const holder = document.querySelector<HTMLElement>('[data-flight-ghost="c"]')!
    const path = holder.firstElementChild as HTMLElement
    const [shadow, copy] = [...path.children] as HTMLElement[]
    const gloss = copy!.lastElementChild as HTMLElement

    expect(lifted()).toEqual([holder])
    // Lo de afuera ocupa el lugar de la carta y hace el camino desde la mano; la carta, transparente, el mismo (con su transformación detrás) y con el mismo reloj.
    expect([path.style.left, path.style.top, path.style.width, path.style.height]).toEqual(['500px', '350px', '80px', '116px'])
    expect(callOf(path)!.keyframes).toEqual(liftPathFrames({ x: -280, y: 250, scale: 1 }))
    expect(callOf(path)!.options).toEqual({ id: 'mat-flight', duration: FLIGHT_MS })
    expect(callOf(card)!.keyframes.map(({ offset }) => offset)).toEqual(callOf(path)!.keyframes.map(({ offset }) => offset))
    expect(String(callOf(card)!.keyframes[0]!.transform)).toMatch(/^translate\(-280px, 250px\) scale\(1\)/)
    expect(callOf(card)!.options).toBe(callOf(path)!.options)
    // La copia se inclina (adentro, sola), el brillo la cruza recortado por ella y la sombra va debajo.
    expect([copy!.style.left, copy!.style.top, copy!.style.transform]).toEqual(['0px', '0px', 'none'])
    expect(callOf(copy)!.keyframes).toEqual(liftTiltFrames(true, ''))
    expect(gloss.className).toContain('rotate-12')
    expect(callOf(gloss)!.options).toBe(callOf(path)!.options)
    expect(callOf(shadow)!.options).toBe(callOf(path)!.options)
    // El polvo, del pie de la carta, cuando toca su casilla.
    const [puffs] = dustOf()
    expect(puffs!.style.transform).toBe('translate(540px, 466px)')
    expect([...puffs!.children].map((dot) => callOf(dot)!.options)).toEqual(Array.from({ length: 5 }, () => ({ duration: DUST_MS, delay: Math.round(FLIGHT_MS * LANDING_AT), easing: expect.any(String) })))
    // Nueve nodos más que hoy (lo que hace el camino, la sombra, el brillo y el polvo con sus cinco partículas), todo en el compositor y sin sumarse.
    expect(holder.querySelectorAll('*').length - card.querySelectorAll('*').length - 1 + puffs!.querySelectorAll('*').length + 1).toBe(9)
    for (const { keyframes, options } of calls) {
      expect(keyframes.flatMap((frame) => Object.keys(frame)).filter((key) => !COMPOSITOR.has(key))).toEqual([])
      expect(options.composite).toBeUndefined()
    }
    // Cuando toca su zona, la copia se va y la carta queda a la vista; el polvo sigue.
    ;(hiddenOf(card)!.animation.onfinish as () => void)()
    expect(lifted()).toEqual([])
    expect(dustOf()).toHaveLength(1)
  })

  it('en la vista 3D la copia no se inclina hacia atrás (el campo ya lo está): sólo gira de costado y en el plano', () => {
    vi.stubGlobal('DOMMatrixReadOnly', class {
      transformPoint({ x = 0, y = 0 }: DOMPointInit = {}) {
        return { x: x / 2, y: y / 2, z: 0, w: 1 }
      }
    })
    const tilt = { transform: 'scale(0.5)', transformOrigin: '300px 400px' }
    const start = createMatState(['a', 'b', 'c', 'd'], [], 4)
    ;['a', 'b', 'c', 'd'].forEach((id, index) => boxes.set(id, at(100 + index * 60, 800)))
    boxes.set('campo', { left: 250, top: 500, width: 300, height: 200 })
    const view = render(<Mat state={start} tilt={tilt} />)

    boxes.set('c', { left: 330, top: 571, width: 40, height: 58 })
    view.rerender(<Mat state={matReducer(start, { type: 'place', id: 'c', zone: 'st', index: 2, pos: 'atk' })} tilt={tilt} />)

    const holder = document.querySelector<HTMLElement>('[data-flight-ghost="c"]')!
    const copy = holder.firstElementChild!.lastElementChild
    expect(holder.style.transform).toBe('translate(100px, 300px) scale(0.5)')
    expect(lifted()).toEqual([holder])
    expect(callOf(copy)!.keyframes).toEqual(liftTiltFrames(false, ''))
  })

  it('una sola carta de cara del cementerio al destierro, cruzando la mesa: el fantasma vuela en 3D con el mismo reloj, y la pila da su golpe y se pone al día cuando la toca', () => {
    const milled = play(fresh(), { type: 'mill', count: 1 })
    const { rerender } = render(<PileMat state={milled} />)

    rerender(<PileMat state={play(milled, { type: 'move', id: '103', to: 'banished' })} />)

    const [ghost] = ghosts()
    const duration = flightMs(Math.hypot(600, 250))
    const touch = Math.round(duration * LANDING_AT)
    expect(ghost!.element.hasAttribute('data-flight-lift')).toBe(true)
    expect(callOf(ghost!.element)!.keyframes).toEqual(liftPathFrames({ x: 700, y: 350, scale: 1 }, { x: 100, y: 100, scale: 1 }, LIFT_PX, ''))
    expect(callOf(ghost!.element)!.options).toEqual({ duration, delay: 0, fill: 'both' })
    expect(callOf(ghost!.element.querySelector('.bg-input'))!.keyframes).toEqual(liftTiltFrames(true, ''))
    expect(dustOf()[0]!.style.transform).toBe('translate(140px, 216px)')
    expect(impacts(document.querySelector('[data-drop="banished"]')!)[0]!.options.delay).toBe(touch)
  })

  it('no vuelan en 3D: colocar boca abajo, el salto a la casilla vecina, la que sale de dorso del deck, un lote, ni la que llega con dos en el aire', () => {
    // Boca abajo: la copia de siempre, sin subir.
    summon('set').view.unmount()
    expect(lifted()).toEqual([])
    expect(dustOf()).toEqual([])

    // A la casilla de al lado (130 px, menos de 1,5 cartas).
    const placed = matReducer(createMatState(['a', 'b', 'c', 'd'], [], 4), { type: 'place', id: 'c', zone: 'st', index: 0, pos: 'atk' })
    boxes.set('c', at(400, 350))
    const hop = render(<Mat state={placed} />)
    boxes.set('c', at(530, 350))
    hop.rerender(<Mat state={matReducer(placed, { type: 'place', id: 'c', zone: 'st', index: 1, pos: 'atk' })} />)
    expect(lifted()).toEqual([])
    hop.unmount()

    // Del deck, de dorso; y dos de cara del cementerio al destierro en una jugada.
    const start = play(fresh(), { type: 'mill', count: 2 })
    const piles = render(<PileMat state={start} />)
    piles.rerender(<PileMat state={play(start, { type: 'mill', count: 1 })} />)
    expect(lifted()).toEqual([])
    piles.rerender(<PileMat state={play(start, { type: 'mill', count: 1 }, { type: 'batch', actions: ['103', '104'].map((id): MatAction => ({ type: 'move', id, to: 'banished' })) })} />)
    expect(ghosts().length).toBeGreaterThanOrEqual(3)
    expect(lifted()).toEqual([])
    piles.unmount()

    // Con dos en el aire, la tercera vuela derecha.
    const crowd = (root: HTMLElement) => {
      for (let index = 0; index < 2; index += 1) {
        const marker = document.createElement('div')
        marker.dataset.flightLift = ''
        root.append(marker)
      }
    }
    summon('atk', crowd)
    expect(lifted()).toHaveLength(2)
    expect(document.querySelector('[data-flight-ghost="c"]')?.hasAttribute('data-flight-lift')).toBe(false)
  })

  it('retomar: con el vuelo en 3D a medias, otra jugada que no la mueve lo retoma igual; si se la lleva, sale de donde se veía (más arriba) y su copia y su polvo se van', () => {
    inAir = true
    const { view, placed, card } = summon()
    const first = callOf(card)!
    const { startTime } = first.animation

    boxes.set('a', at(400, 350))
    const next = matReducer(placed, { type: 'place', id: 'a', zone: 'st', index: 0, pos: 'set' })
    view.rerender(<Mat state={next} />)
    const again = calls.filter((call) => call.element === card && call.keyframes[0]?.transform !== undefined)
    expect(again).toHaveLength(2)
    expect(again[1]!.keyframes).toBe(first.keyframes)
    expect(again[1]!.animation.startTime).toBe(startTime)
    expect(document.querySelector('[data-flight-ghost="c"]')?.hasAttribute('data-flight-lift')).toBe(true)

    view.rerender(<Mat state={matReducer(next, { type: 'move', id: 'c', to: 'gy' })} />)

    // A la mitad del reloj, con los números de sus cuadros: entre la mano (220, 600) y la zona (500, 350), `LIFT_PX` por la parábola más arriba.
    const { done, lift } = liftAt(0.5)
    const [x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(ghosts().at(-1)!.from)!.slice(1).map(Number)
    expectClose(x!, 220 + 280 * done, 6)
    expectClose(y!, 600 - 250 * done - LIFT_PX * lift, 6)
    expect(document.querySelector('[data-flight-lift]')).toBeNull()
    expect(dustOf()).toEqual([])
  })

  it('con movimiento reducido no vuela nada: la carta que hubiera volado en 3D aparece con un fundido corto; boca abajo, de una', () => {
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
    const { view, card } = summon()

    expect(calls.map(({ element, keyframes, options }) => [element, keyframes, options.duration])).toEqual([[card, [{ opacity: 0 }, { opacity: 1 }], LIFT_FADE_MS]])
    expect(document.querySelector('[data-flight-ghost]')).toBeNull()
    view.unmount()

    calls = []
    summon('set')
    expect(calls).toHaveLength(0)
  })
})
