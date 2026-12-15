// @vitest-environment jsdom
import { act } from '@testing-library/react'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { NAMED } from '../app/named-frames'
import { isKnownVariant, namedOn, partsOf, RULES, startNamedMotion, WATCHED_DATA } from '../app/named-motion'
import { HOLD_PRESS } from '../components/probability/MatFx'
import { fakeMotion } from './support/fake-motion'

// Motion 5/5: lo que antes animaba CSS (`animate-…` y los `@keyframes` de index.css y foil.css) lo mueve `motion`. Cada clase `anim-…` del código tiene sus cuadros
// en `named-frames.ts`, el motor entiende todas sus variantes y mira los atributos que leen.
const SRC = path.resolve(__dirname, '..')
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name)

    if (name === '__tests__') return []
    return statSync(file).isDirectory() ? sources(file) : /\.tsx?$/.test(name) ? [file] : []
  })
const CLASSES = [...new Set(sources(SRC).flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/(?<![\w-])((?:[\w\-[\]=@():.&>*]+:)*)anim-([a-z0-9-]*[a-z0-9])(?![\w-])/g)].map(([whole]) => whole)))]

const original = { animate: Element.prototype.animate, matchMedia: window.matchMedia }
let stop = () => {}

afterEach(() => {
  stop()
  stop = () => {}
  document.body.replaceChildren()
  Element.prototype.animate = original.animate
  window.matchMedia = original.matchMedia
})

/** Agrega el elemento y deja correr al motor (un `MutationObserver`: después de la tarea). */
async function mount(html: string): Promise<HTMLElement> {
  const holder = document.createElement('div')

  holder.innerHTML = html
  const element = holder.firstElementChild as HTMLElement

  document.body.append(element)
  await act(async () => {})
  return element
}

describe('las animaciones con nombre (`anim-…`)', () => {
  it('cada clase del código tiene sus cuadros, y el motor entiende cada variante', () => {
    expect(CLASSES.length).toBeGreaterThan(50)
    for (const className of CLASSES) {
      const parts = partsOf(className)
      const name = parts.pop()!.slice('anim-'.length)

      expect(name in NAMED || name === 'none' || name === 'stagger', className).toBe(true)
      for (const variant of parts) expect(isKnownVariant(variant), `${className}: ${variant}`).toBe(true)
    }
    for (const { name } of RULES) expect(NAMED[name], name).toBeDefined()
  })

  it('el motor mira cada atributo que leen las variantes', () => {
    const read = CLASSES.flatMap((className) => [...className.matchAll(/data-(?:\[([\w-]+)=|([\w-]+):)/g)].map(([, inBrackets, flag]) => `data-${inBrackets ?? flag}`))
    const ruled = RULES.flatMap(({ match }) => [...match.matchAll(/\[(data-[\w-]+)[=\]]/g)].map(([, attribute]) => attribute))

    for (const attribute of new Set([...read, ...ruled])) expect(WATCHED_DATA, attribute).toContain(attribute)
  })

  it('arranca con la clase, con su duración y su espera propias, y al terminar avisa `animationend`, como CSS', async () => {
    const { all, finish } = fakeMotion()
    stop = startNamedMotion(document.body)
    const element = await mount('<span class="anim-pop" data-anim-ms="500"></span>')
    const ended: string[] = []

    expect(namedOn(element)).toBe('pop')
    expect(all.filter((call) => call.element === element).map(({ options }) => options.duration)).toEqual([500])
    element.addEventListener('animationend', (event) => ended.push((event as AnimationEvent).animationName ?? 'sin nombre'))
    await finish()
    expect(ended).toEqual(['pop'])
  })

  it('una clase con variantes corre sólo cuando se cumplen, y se corta cuando dejan de cumplirse', async () => {
    const { all } = fakeMotion()
    stop = startNamedMotion(document.body)
    const element = await mount('<span class="data-[glow=true]:anim-pulse"></span>')

    expect(namedOn(element)).toBeUndefined()
    element.setAttribute('data-glow', 'true')
    await act(async () => {})
    expect(namedOn(element)).toBe('pulse')
    const running = all.find((call) => call.element === element)!

    element.setAttribute('data-glow', 'false')
    await act(async () => {})
    expect(namedOn(element)).toBeUndefined()
    expect(running.animation.cancel).toHaveBeenCalled()
  })

  it('el `!` de Tailwind no es parte del nombre: mantener apretada una carta corre `hold-press` y gana sobre la otra de la capa', async () => {
    fakeMotion()
    stop = startNamedMotion(document.body)
    const element = await mount(`<div class="anim-pop ${HOLD_PRESS}"></div>`)

    expect(namedOn(element)).toBe('pop')
    element.setAttribute('data-holding', 'true')
    await act(async () => {})
    expect(namedOn(element)).toBe('hold-press')
  })

  it('con el movimiento reducido no corre lo que no lo pide (`motion-safe:` y las reglas de las cartas)', async () => {
    const { all } = fakeMotion({ reduced: true })
    stop = startNamedMotion(document.body)
    const element = await mount('<div class="motion-safe:anim-pop" data-pointed="true"></div>')

    expect(all.filter((call) => call.element === element)).toEqual([])
    expect(namedOn(element)).toBeUndefined()
  })

  it('los hijos de un `anim-stagger` entran escalonados, cada uno con su turno', async () => {
    fakeMotion()
    stop = startNamedMotion(document.body)
    const list = await mount('<ul class="anim-stagger" data-anim-step="40"><li></li><li></li><li></li></ul>')

    expect([...list.children].map((child) => namedOn(child))).toEqual(['stagger-in', 'stagger-in', 'stagger-in'])
  })
})
