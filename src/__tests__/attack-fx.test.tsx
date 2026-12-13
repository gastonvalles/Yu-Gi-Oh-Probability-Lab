// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import '@testing-library/jest-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AttackFx, AttackTrail, ChevronTrail, measureStrike, sacudir, trailOf, type Strike } from '../components/probability/AttackFx'
import { EASE_IN_OUT, EASE_OUT } from '../app/motion'
import { css } from './support/css-value'
import { fakeAnimation, playsOf } from './support/motion-calls'

/** jsdom no tiene layout (todo mide 0): cada elemento dice dónde está. */
function place(element: Element, left: number, top: number, width: number, height: number) {
  element.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect
}

/** Una mesa: el atacante (centro en 50,50), una carta del rival y las dos barras de vida, cada una con su caja. */
function table() {
  document.body.innerHTML = `
    <section id="mesa">
      <div data-lp="theirs"></div>
      <div data-rival-card-id="c7"></div>
      <div data-card-id="card-1-1"></div>
      <div data-lp="mine"></div>
    </section>`

  const mesa = document.getElementById('mesa')!
  const at = (selector: string, left: number, top: number, width: number, height: number) => place(mesa.querySelector(selector)!, left, top, width, height)
  place(mesa, 0, 100, 400, 600)
  at('[data-card-id="card-1-1"]', 0, 0, 100, 100)
  at('[data-rival-card-id="c7"]', 30, 40, 100, 100)
  at('[data-lp="theirs"]', 150, -30, 100, 20)
  at('[data-lp="mine"]', 150, 480, 100, 20)

  return mesa
}

const strike = (overrides: Partial<Strike> = {}): Strike => ({ key: 1, ax: 50, ay: 60, bx: 250, by: 60, len: 200, ang: 0, attacker: document.createElement('div'), target: null, ...overrides })

// jsdom no trae `matchMedia`: lo que un test le ponga se saca al terminar.
const originalMatchMedia = window.matchMedia

beforeEach(() => {
  document.body.innerHTML = ''
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.matchMedia = originalMatchMedia
  cleanup()
})

/** El navegador sabe sumar animaciones (`composite`): el atacante y el objetivo reciben sus animaciones, mockeadas. */
function withAnimations() {
  vi.stubGlobal('KeyframeEffect', class { get composite() { return 'replace' } })
  const cancel = vi.fn()
  const attackerCancel = vi.fn()
  const target = document.body.appendChild(document.createElement('div'))
  const attacker = document.body.appendChild(document.createElement('div'))
  target.animate = vi.fn(() => fakeAnimation(cancel))
  attacker.animate = vi.fn(() => fakeAnimation(attackerCancel))

  return { target, cancel, attacker, attackerCancel }
}

describe('measureStrike', () => {
  it('con objetivo mide del centro del atacante al centro del objetivo: el largo y el ángulo en radianes', () => {
    const mesa = table()
    const hit = measureStrike({ from: '[data-card-id="card-1-1"]', to: '[data-rival-card-id="c7"]', bounds: mesa })

    // Del (50, 50) al (80, 90): 30 a la derecha y 40 hacia abajo.
    expect(hit).toMatchObject({ ax: 50, ay: 50, bx: 80, by: 90, len: 50 })
    expect(hit!.ang).toBeCloseTo(Math.atan2(40, 30))
    expect(hit!.target).toBe(mesa.querySelector('[data-rival-card-id="c7"]'))
    // El atacante es la carta que ataca: la que pone el cuerpo.
    expect(hit!.attacker).toBe(mesa.querySelector('[data-card-id="card-1-1"]'))
    expect(typeof hit!.key).toBe('number')

    // Hacia arriba el ángulo es negativo.
    place(mesa.querySelector('[data-rival-card-id="c7"]')!, 0, -150, 100, 100)
    expect(measureStrike({ from: '[data-card-id="card-1-1"]', to: '[data-rival-card-id="c7"]', bounds: mesa })!.ang).toBeCloseTo(-Math.PI / 2)
  })

  it('el ataque directo va a la barra de vida del rival (o a la propia, si el que ataca es el rival)', () => {
    const mesa = table()
    const theirs = measureStrike({ from: '[data-card-id="card-1-1"]', direct: 'theirs', bounds: mesa })

    expect(theirs).toMatchObject({ bx: 200, by: -20 })
    expect(theirs!.len).toBeCloseTo(Math.hypot(150, 70))
    expect(theirs!.target).toBe(mesa.querySelector('[data-lp="theirs"]'))

    const mine = measureStrike({ from: '[data-card-id="card-1-1"]', direct: 'mine', bounds: mesa })
    expect(mine).toMatchObject({ bx: 200, by: 490 })
    expect(mine!.target).toBe(mesa.querySelector('[data-lp="mine"]'))
  })

  it('el directo sin barra de vida (la práctica) cae sobre el borde de la mesa, a la misma altura horizontal que el atacante', () => {
    const mesa = table()
    mesa.querySelectorAll('[data-lp]').forEach((tile) => tile.remove())

    // La mesa va de y = 100 a y = 700; el atacante está en x = 50.
    expect(measureStrike({ from: '[data-card-id="card-1-1"]', direct: 'theirs', bounds: mesa })).toMatchObject({ bx: 50, by: 100, len: 50, target: null })
    expect(measureStrike({ from: '[data-card-id="card-1-1"]', direct: 'mine', bounds: mesa })).toMatchObject({ bx: 50, by: 700, len: 650, target: null })
    // Sin `direct` ataca el jugador: va hacia arriba.
    expect(measureStrike({ from: '[data-card-id="card-1-1"]', bounds: mesa })!.by).toBe(100)
  })

  it('sin el atacante en pantalla (o sin la carta atacada, o con un id que no es un selector) no hay ataque que dibujar', () => {
    const mesa = table()

    expect(measureStrike({ from: '[data-card-id="no-esta"]', bounds: mesa })).toBeNull()
    expect(measureStrike({ from: '[data-card-id="card-1-1"]', to: '[data-rival-card-id="c99"]', bounds: mesa })).toBeNull()
    // Los ids del rival llegan por la red: uno con comillas no puede romper nada.
    expect(measureStrike({ from: '[data-rival-card-id="c7"]', to: '[data-card-id="a"]b"]', bounds: mesa })).toBeNull()
    expect(measureStrike({ from: '[data-rival-card-id="x"]y"]', bounds: mesa })).toBeNull()
  })

  it('sólo busca dentro de la mesa que se le da: otra mesa en la misma página no se cruza', () => {
    const mesa = table()
    const otra = document.body.appendChild(document.createElement('section'))
    otra.innerHTML = '<div data-card-id="solo-de-la-otra"></div>'

    expect(measureStrike({ from: '[data-card-id="solo-de-la-otra"]', bounds: mesa })).toBeNull()
    expect(measureStrike({ from: '[data-card-id="solo-de-la-otra"]', bounds: otra })).not.toBeNull()
  })
})

describe('AttackFx', () => {
  it('dibuja el rayo, la espada y el impacto (la onda, el destello y seis chispas) en un portal sobre toda la pantalla, sin que se pueda tocar', () => {
    const { container } = render(<AttackFx strike={strike({ ax: 40, ay: 70, bx: 300, by: 90, len: 260.8, ang: 0.0767 })} onDone={() => {}} />)

    // No se dibuja donde se lo monta: va en el `body`.
    expect(container.querySelector('[data-fx="strike"]')).toBeNull()
    const fx = document.querySelector('[data-fx="strike"]') as HTMLElement
    expect(fx).toHaveAttribute('aria-hidden', 'true')
    expect(fx.parentElement).toBe(document.body)
    expect(fx).toHaveClass('pointer-events-none', 'fixed', 'inset-0')
    expect(fx.style.getPropertyValue('--fx-rgb')).toBe('255 74 94')

    // El rayo y la espada salen del atacante, girados hacia el objetivo, y miden lo que hay hasta él.
    const origin = fx.querySelector('.animate-fx-beam')!.parentElement as HTMLElement
    expect(origin.style.left).toBe('40px')
    expect(origin.style.top).toBe('70px')
    expect(origin.style.transform).toBe('rotate(0.0767rad)')
    expect(origin.style.getPropertyValue('--len')).toBe('260.8px')
    expect(origin.querySelector('svg.animate-fx-blade')).not.toBeNull()

    // El impacto está en el objetivo y espera a que la espada llegue.
    const impact = fx.querySelector('.animate-fx-shock')!.parentElement as HTMLElement
    expect(impact.style.left).toBe('300px')
    expect(impact.style.top).toBe('90px')
    expect(impact.querySelectorAll('.animate-fx-flash')).toHaveLength(1)
    expect(impact.querySelectorAll('.animate-fx-spark')).toHaveLength(6)

    for (const part of impact.querySelectorAll<HTMLElement>('.animate-fx-flash, .animate-fx-shock, .animate-fx-spark')) {
      expect(part.style.animationDelay).toBe('300ms')
      expect(part).toHaveClass('opacity-0')
    }

    // Cada chispa sale para un lado distinto, y con reducir el movimiento ninguna pieza se ve.
    const aims = [...impact.querySelectorAll<HTMLElement>('.animate-fx-spark')].map((spark) => `${spark.style.getPropertyValue('--dx')} ${spark.style.getPropertyValue('--dy')}`)
    expect(new Set(aims).size).toBe(6)

    for (const part of fx.querySelectorAll('.animate-fx-beam, .animate-fx-blade, .animate-fx-flash, .animate-fx-shock, .animate-fx-spark')) {
      expect(part).toHaveClass('motion-reduce:hidden')
    }
  })

  it('se va solo pasado el impacto: avisa una sola vez, aunque quien lo muestra cambie de función en cada dibujo', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const first = vi.fn()
    const second = vi.fn()
    const view = render(<AttackFx strike={strike()} onDone={first} />)

    act(() => {
      vi.advanceTimersByTime(600)
    })
    // Con otra función a mitad de camino el reloj no arranca de nuevo, y se llama a la última.
    view.rerender(<AttackFx strike={strike()} onDone={second} />)
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(second).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)

    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('al desmontarse no avisa', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const done = vi.fn()
    const view = render(<AttackFx strike={strike()} onDone={done} />)

    view.unmount()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(done).not.toHaveBeenCalled()
    expect(document.querySelector('[data-fx="strike"]')).toBeNull()
  })

  describe('la sacudida del objetivo', () => {
    it('se suma a lo que ya tenga la carta, espera al impacto y se corta si el ataque se va antes', () => {
      const { target, cancel, attacker } = withAnimations()
      const view = render(<AttackFx strike={strike({ target, attacker })} onDone={() => {}} />)

      expect(target.animate).toHaveBeenCalledTimes(1)
      const [{ frames, options }] = playsOf(vi.mocked(target.animate).mock.calls)
      expect(frames).toHaveLength(5)
      // Espera al impacto (300 ms) y a la pausa del golpe (50 ms).
      expect(options).toMatchObject({ duration: 360, delay: 350, easing: EASE_OUT })

      view.unmount()
      expect(cancel).toHaveBeenCalledTimes(1)
    })

    it('sin objetivo en pantalla no se sacude nada', () => {
      const { target, attacker } = withAnimations()

      render(<AttackFx strike={strike({ target: null, attacker })} onDone={() => {}} />)
      expect(target.animate).not.toHaveBeenCalled()
    })

    it('sin la Web Animations API (jsdom) no se sacude ni se adelanta nada, y no se rompe', () => {
      const target = document.body.appendChild(document.createElement('div'))
      const attacker = document.body.appendChild(document.createElement('div'))

      expect(() => render(<AttackFx strike={strike({ target, attacker })} onDone={() => {}} />)).not.toThrow()
      expect(sacudir(target, 'life')).toBeNull()
    })

    it('va en `translate` y sin sumarse (la GPU la compone): parte de lo que ya tiene la casilla y, de costado, se sacude a lo largo de su lado', () => {
      const { target } = withAnimations()

      expect(sacudir(target, 'life')).not.toBeNull()
      expect(playsOf(vi.mocked(target.animate).mock.calls, { bare: true })[0]!.frames).toEqual([{ translate: '0px 0px' }, { translate: '-5px 2px' }, { translate: '5px -2px' }, { translate: '-3px 0px' }, { translate: '0px 0px' }])

      // Una carta de costado (`rotate(90deg)`) que además se levanta 2 px (pasar el mouse): el empujón gira con ella y se suma a lo suyo, como cuando se sumaba a su `transform`.
      vi.stubGlobal('getComputedStyle', () => ({ transform: 'matrix(0, 1, -1, 0, 0, 0)', translate: '0px -2px' }))
      vi.stubGlobal('DOMMatrixReadOnly', class { a = 0; b = 1; c = -1; d = 0 })
      sacudir(target, 'life')
      expect(playsOf(vi.mocked(target.animate).mock.calls, { bare: true })[1]!.frames).toEqual([{ translate: '0px -2px' }, { translate: '-2px -7px' }, { translate: '2px 3px' }, { translate: '0px -5px' }, { translate: '0px -2px' }])
    })

    it('pidiendo menos movimiento no se sacude nada', () => {
      const { target, attacker } = withAnimations()

      window.matchMedia = ((query: string) => ({ matches: query.includes('reduce') })) as typeof window.matchMedia
      render(<AttackFx strike={strike({ target, attacker })} onDone={() => {}} />)
      expect(target.animate).not.toHaveBeenCalled()
    })
  })

  describe('el atacante embiste', () => {
    it('se adelanta hasta 28 px, se queda clavado la pausa del golpe y vuelve, con la curva de ida y vuelta; al desmontarse se corta', () => {
      const { attacker, attackerCancel } = withAnimations()
      const view = render(<AttackFx strike={strike({ attacker, len: 200, ang: 0 })} onDone={() => {}} />)

      expect(attacker.animate).toHaveBeenCalledTimes(1)
      const [{ frames, options }] = playsOf(vi.mocked(attacker.animate).mock.calls)
      expect(options).toMatchObject({ duration: 650 })
      // 18 % de 200 px son 36: el tope de 28 px manda. Llega a la espada al impacto (300 ms), se queda quieto 50 ms (el hitstop) y vuelve a 0.
      expect(frames).toEqual([
        { translate: '0px 0px', offset: 0, easing: EASE_IN_OUT },
        { translate: '28px 0px', offset: 300 / 650, easing: 'linear' },
        { translate: '28px 0px', offset: 350 / 650, easing: EASE_IN_OUT },
        { translate: '0px 0px', offset: 1, easing: 'linear' },
      ])

      view.unmount()
      expect(attackerCancel).toHaveBeenCalledTimes(1)
    })

    it('con un ataque corto avanza el 18 % del camino, y en la dirección del ataque (en pantalla, hacia abajo acá)', () => {
      const { attacker } = withAnimations()

      render(<AttackFx strike={strike({ attacker, len: 50, ang: Math.PI / 2 })} onDone={() => {}} />)
      const [{ frames }] = playsOf(vi.mocked(attacker.animate).mock.calls)
      // 18 % de 50 px son 9 px; el ángulo de π/2 los manda hacia abajo (+y), y el coseno casi cero no deja basura en x.
      expect(frames).toContainEqual(expect.objectContaining({ translate: '0px 9px', offset: 300 / 650 }))
    })

    it('pidiendo menos movimiento el atacante no se mueve', () => {
      const { attacker } = withAnimations()

      window.matchMedia = ((query: string) => ({ matches: query.includes('reduce') })) as typeof window.matchMedia
      render(<AttackFx strike={strike({ attacker, len: 200 })} onDone={() => {}} />)
      expect(attacker.animate).not.toHaveBeenCalled()
    })
  })

  describe('la carta atacada que sale del campo se parte en dos', () => {
    /** jsdom no tiene `CSS.escape` ni cuadros: se los da el test, y cada cuadro se corre a mano. */
    function frames() {
      const queue: FrameRequestCallback[] = []
      vi.stubGlobal('CSS', { escape: (value: string) => value })
      vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => queue.push(callback))
      vi.stubGlobal('cancelAnimationFrame', () => {})

      return () => act(() => queue.splice(0).forEach((callback) => callback(performance.now())))
    }

    it('si su carta se va de la página durante el ataque, dos mitades (sólo transform/opacity) salen de donde estaba, cada una con una copia de la carta sin sus marcas; su fantasma no se ve; y el ataque espera a que terminen', () => {
      const tick = frames()
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const done = vi.fn()
      const target = document.body.appendChild(document.createElement('div'))
      target.setAttribute('data-rival-card-id', 'c7')
      target.innerHTML = '<img src="https://example.invalid/c7.jpg">'
      place(target, 30, 40, 57, 83)
      const ghost = document.body.appendChild(document.createElement('div'))
      ghost.dataset.flightGhost = 'c7'
      ghost.animate = vi.fn(() => fakeAnimation())

      render(<AttackFx strike={strike({ target })} onDone={done} />)
      tick()
      expect(document.querySelector('[data-fx="split"]')).toBeNull()

      act(() => vi.advanceTimersByTime(800))
      target.remove()
      tick()
      const split = document.querySelector<HTMLElement>('[data-fx="split"]')!
      expect(split.style).toMatchObject({ left: '30px', top: '40px', width: '57px', height: '83px' })
      const halves = [...split.children]
      expect(halves[0]).toHaveClass('animate-card-split-a', 'motion-reduce:hidden')
      expect(halves[1]).toHaveClass('animate-card-split-b', 'motion-reduce:hidden')
      for (const half of halves) {
        expect(half.querySelector('img')).toHaveAttribute('src', 'https://example.invalid/c7.jpg')
        expect(half.querySelector('[data-rival-card-id]')).toBeNull()
        expect(half.firstElementChild).toHaveAttribute('aria-hidden', 'true')
      }
      expect(halves[0]!.firstElementChild).not.toBe(halves[1]!.firstElementChild)
      // La de verdad no se buscaría por su copia: no hay otra con su id en la página.
      expect(document.querySelector('[data-rival-card-id="c7"]')).toBeNull()
      const [hidden] = playsOf(vi.mocked(ghost.animate).mock.calls, { bare: true })
      expect(hidden).toMatchObject({ frames: [{ opacity: 0 }, { opacity: 0 }], options: { duration: 520 } })

      // Partida a los 800 ms: el ataque se queda hasta que las mitades terminan (520 ms), no a los 1050.
      act(() => vi.advanceTimersByTime(300))
      expect(done).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(250))
      expect(done).toHaveBeenCalledTimes(1)
    })

    it('si la carta sigue (o vuelve a estar con su id), las vidas de un directo o el movimiento reducido: nada se parte', () => {
      const tick = frames()
      const target = document.body.appendChild(document.createElement('div'))
      target.setAttribute('data-card-id', 'card-1-1')
      const view = render(<AttackFx strike={strike({ target })} onDone={() => {}} />)

      tick()
      // Otra carta con el mismo id (la mesa se redibujó): no salió del campo.
      target.remove()
      document.body.appendChild(document.createElement('div')).setAttribute('data-card-id', 'card-1-1')
      tick()
      expect(document.querySelector('[data-fx="split"]')).toBeNull()
      view.unmount()

      const lives = document.body.appendChild(document.createElement('div'))
      lives.setAttribute('data-lp', 'theirs')
      render(<AttackFx strike={strike({ target: lives })} onDone={() => {}} />)
      lives.remove()
      tick()
      expect(document.querySelector('[data-fx="split"]')).toBeNull()
    })
  })

  describe('sacudir: nunca dos sacudidas a la vez en la misma casilla', () => {
    it('una pérdida de vidas no se suma a la sacudida de un ataque que ya corre en esa casilla', () => {
      const { target } = withAnimations()

      expect(sacudir(target, 'strike', 300)).not.toBeNull()
      expect(sacudir(target, 'life')).toBeNull()
      expect(target.animate).toHaveBeenCalledTimes(1)
    })

    it('un ataque corta la sacudida de unas vidas que corra en la casilla y pone la suya, con su espera', () => {
      const { target, cancel } = withAnimations()

      expect(sacudir(target, 'life')).not.toBeNull()
      expect(sacudir(target, 'strike', 300)).not.toBeNull()
      expect(cancel).toHaveBeenCalledTimes(1)
      expect(playsOf(vi.mocked(target.animate).mock.calls)[1]!.options).toMatchObject({ duration: 360, delay: 300, easing: EASE_OUT })
    })

    it('una pérdida de vidas sobre una casilla quieta se sacude sola, sin espera', () => {
      const { target } = withAnimations()

      expect(sacudir(target, 'life')).not.toBeNull()
      expect(playsOf(vi.mocked(target.animate).mock.calls)[0]!.options).toMatchObject({ duration: 360, delay: 0, easing: EASE_OUT })
    })

    it('con movimiento reducido no se sacude nada, ni la de un ataque ni la de unas vidas', () => {
      const { target } = withAnimations()

      window.matchMedia = ((query: string) => ({ matches: query.includes('reduce') })) as typeof window.matchMedia
      expect(sacudir(target, 'life')).toBeNull()
      expect(sacudir(target, 'strike', 300)).toBeNull()
      expect(target.animate).not.toHaveBeenCalled()
    })
  })
})

describe('la estela del ataque', () => {
  it('sale del borde del atacante (el 42 % de su alto) y entra un poco en el objetivo; sin camino, no hay estela', () => {
    const attacker = document.createElement('div')
    const target = document.createElement('div')

    place(attacker, 0, 0, 48, 70)
    place(target, 0, 0, 48, 70)
    const trail = trailOf(strike({ ax: 24, ay: 335, bx: 24, by: 35, len: 300, ang: -Math.PI / 2, attacker, target }))!

    expect(trail.x).toBeCloseTo(24)
    expect(trail.y).toBeCloseTo(335 - 29.4)
    expect(trail.len).toBeCloseTo(300 - 38.5)
    expect(trail.ang).toBeCloseTo(-Math.PI / 2)
    expect(trailOf(strike({ len: 40, attacker, target }))).toBeNull()

    // A las vidas (un directo) llega hasta su borde: no tapa el número.
    const lives = document.createElement('div')
    lives.setAttribute('data-lp', 'mine')
    place(lives, 0, 0, 80, 40)
    expect(trailOf(strike({ ax: 24, ay: 335, bx: 24, by: 35, len: 300, ang: -Math.PI / 2, attacker, target: lives }))!.len).toBeCloseTo(300 - 29.4 - 20)
  })

  it('es un renglón de chevrones (un solo fondo) girado hacia el objetivo, que sólo anima `translate` y queda quieto con el movimiento reducido o `still`', () => {
    const { container, rerender } = render(<ChevronTrail x={10} y={20} len={150} ang={0.5} />)
    const box = container.querySelector('[data-fx="trail"]') as HTMLElement

    expect(box).toHaveAttribute('aria-hidden', 'true')
    expect(box).toHaveClass('pointer-events-none', 'overflow-hidden', 'origin-left')
    expect(box.style.left).toBe('10px')
    expect(box.style.top).toBe('20px')
    expect(box.style.width).toBe('150px')
    expect(box.style.transform).toBe('rotate(0.5rad)')
    // Dos nodos, mida lo que mida: el renglón es el fondo de uno.
    expect(box.querySelectorAll('*')).toHaveLength(1)
    const run = box.firstElementChild as HTMLElement
    expect(run).toHaveClass('animate-chevrons', 'motion-reduce:animate-none')
    expect(run.style.backgroundImage).toContain('data:image/svg+xml')
    // El rojo del ataque, el mismo del rayo.
    expect(decodeURIComponent(run.style.backgroundImage)).toContain('rgb(255 74 94)')

    rerender(<ChevronTrail x={10} y={20} len={150} ang={0.5} still />)
    expect(container.querySelector('[data-fx="trail"] > span')).toHaveClass('animate-none')
    expect(container.querySelector('[data-fx="trail"] > span')).not.toHaveClass('animate-chevrons')
  })

  it('`AttackTrail` la mide en la mesa y la dibuja en su capa, debajo de la pregunta del medio; si falta el objetivo, nada; se vuelve a medir si la ventana cambia de tamaño', async () => {
    const mesa = table()
    const boundsRef = { current: mesa }
    const trailTo = (to: string) => <AttackTrail from='[data-card-id="card-1-1"]' to={to} boundsRef={boundsRef} />
    const { container, rerender } = render(trailTo('[data-rival-card-id="c7"]'))

    // Casi encimados: no hay camino.
    expect(document.body.querySelector('[data-fx="trail"]')).toBeNull()

    // La mesa cambia y el objetivo queda lejos, abajo: la estela aparece al volver a medir, girada hacia él.
    place(mesa.querySelector('[data-rival-card-id="c7"]')!, 0, 400, 100, 100)
    await act(async () => {
      window.dispatchEvent(new Event('resize'))
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    const trail = document.body.querySelector('[data-fx="trail"]') as HTMLElement

    expect(trail).not.toBeNull()
    // En la capa de la mesa (no en un portal): la pregunta del medio (`z-[130]`) le queda encima.
    expect(container.contains(trail)).toBe(true)
    expect(trail.parentElement).toHaveClass('pointer-events-none', 'absolute', 'inset-0', 'z-[125]')
    expect(css(trail.style.transform)).toBe(css(`rotate(${Math.PI / 2}rad)`))
    // Medida desde la capa: si la capa empieza más abajo, la estela sube lo mismo.
    const top = parseFloat(trail.style.top)
    place(trail.parentElement!, 0, 40, 400, 600)
    await act(async () => {
      window.dispatchEvent(new Event('resize'))
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    expect(parseFloat((document.body.querySelector('[data-fx="trail"]') as HTMLElement).style.top)).toBeCloseTo(top - 40)
    rerender(trailTo('[data-rival-card-id="nadie"]'))
    expect(document.body.querySelector('[data-fx="trail"]')).toBeNull()
  })
})
