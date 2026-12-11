import { act } from '@testing-library/react'
import { vi, type Mock } from 'vitest'

/**
 * La Web Animations API de mentira para lo que anima `motion` (`animate` de `motion/mini`): jsdom no la trae. `motion` pide una animación por propiedad
 * (`{ opacity: [0, 1] }`, `{ transform: [...] }`) y la da por terminada cuando la animación avisa `onfinish`; acá cada pedido se anota y `finish()` los termina.
 * Las propiedades que `motion` pide juntas para un mismo elemento se juntan en una sola llamada (`MotionCall`), como antes las pedía `element.animate`.
 */

/** Lo que vale cada propiedad quieta (`REST` de `app/use-presence.ts`): de ahí sale una salida y ahí termina una entrada. */
const isRest = (value: unknown) => value === 'none' || value === 1 || value === '1' || value === '' || value === null || value === undefined

export interface MotionCall {
  element: HTMLElement
  /** `enter`: termina quieto desde su primer cuadro; `exit`: sale desde quieto (o desde donde iba); `back`: vuelve a quieto desde donde iba (se reabrió mientras salía); `other`, lo demás. */
  kind: 'enter' | 'exit' | 'back' | 'other'
  /** Cada propiedad con sus cuadros, como los pidió `motion`. */
  properties: Record<string, unknown[]>
  /** Una salida: su último cuadro (el fotograma al que va). Lo demás: los cuadros, si todas las propiedades tienen los mismos. */
  keyframes: Keyframe[]
  options: { duration: number; easing: string; fill?: FillMode }
  /** `reverse`: cuántas veces volvió a quieto (se reabrió mientras salía). */
  animation: { reverse: Mock; cancel: Mock }
  finish: () => Promise<void>
  /** Mueve la animación a ese momento (ms): `0`, todavía sin arrancar; las de mentira arrancan ya en marcha, a 50 ms. */
  at: (ms: number) => void
}

interface Raw {
  element: HTMLElement
  name: string
  frames: unknown[]
  options: KeyframeAnimationOptions
  animation: { onfinish: (() => void) | null; cancel: Mock; currentTime: number }
  done: boolean
  resolve: () => void
}

function finishRaw(raw: Raw) {
  if (raw.done) return
  raw.done = true
  raw.animation.onfinish?.()
  raw.resolve()
}

/** `exit`: la última salida de ese elemento, si hubo: volver a quieto desde donde la dejó (o desde donde iba) es volver, no entrar. */
function classify(properties: Record<string, unknown[]>, exit?: MotionCall): MotionCall['kind'] {
  const [[name, frames] = ['', []]] = Object.entries(properties)
  const first = frames[0]
  const last = frames.at(-1)

  if (isRest(last)) return isRest(first) || (exit !== undefined && String(exit.properties[name]?.at(-1)) === String(first)) ? 'back' : 'enter'
  return isRest(first) ? 'exit' : 'other'
}

/** `calls`: las salidas; `entries`: las entradas; `all`: todo lo que se animó, en orden. `finish()` termina todo lo que corre. */
export function fakeMotion({ reduced = false }: { reduced?: boolean } = {}) {
  const raws: Raw[] = []
  const all: MotionCall[] = []
  const calls: MotionCall[] = []
  const entries: MotionCall[] = []
  let open: { call: MotionCall; raws: Raw[] } | null = null

  Element.prototype.animate = function (this: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) {
    const indexed = (keyframes ?? {}) as PropertyIndexedKeyframes
    const name = Object.keys(indexed).find((key) => key !== 'offset' && key !== 'easing' && key !== 'composite') ?? ''
    const frames = ([] as unknown[]).concat(indexed[name] ?? [])
    let resolve = () => {}
    const finished = new Promise<void>((done) => {
      resolve = done
    })
    // `finished` también, para lo que todavía llama a `element.animate` sin `motion`.
    const animation = { onfinish: null as (() => void) | null, finished, cancel: vi.fn(), play: vi.fn(), pause: vi.fn(), commitStyles: vi.fn(), finish: vi.fn(), playbackRate: 1, currentTime: 50, startTime: 0, playState: 'running' }
    const raw: Raw = { element: this as HTMLElement, name, frames, options: (options ?? {}) as KeyframeAnimationOptions, animation, done: false, resolve: () => resolve() }

    raws.push(raw)
    // Las propiedades de un mismo `animate` llegan seguidas y para el mismo elemento.
    if (open && open.call.element === this && !(name in open.call.properties)) {
      open.call.properties[name] = frames
      open.raws.push(raw)
      // La opacidad con `times` lleva su curva por cuadro (`linear` afuera): la curva de la llamada es la de la otra propiedad.
      if (open.call.options.easing === 'linear') open.call.options = { duration: Number(raw.options.duration), easing: String(raw.options.easing), fill: raw.options.fill }
    } else {
      const group: Raw[] = [raw]
      const call: MotionCall = {
        element: this as HTMLElement,
        kind: 'other',
        properties: { [name]: frames },
        keyframes: [],
        options: { duration: Number(raw.options.duration), easing: String(raw.options.easing), fill: raw.options.fill },
        animation: { reverse: vi.fn(), cancel: animation.cancel },
        finish: async () => act(async () => group.forEach(finishRaw)),
        at: (ms) => group.forEach(({ animation }) => (animation.currentTime = ms)),
      }

      open = { call, raws: group }
      all.push(call)
      queueMicrotask(() => {
        if (open?.call === call) open = null
      })
    }
    const call = open!.call

    call.kind = classify(call.properties, calls.findLast((exit) => exit.element === this && exit !== call))
    const values = Object.values(call.properties)
    const length = values[0]?.length ?? 0

    call.keyframes =
      call.kind === 'exit'
        ? [Object.fromEntries(Object.entries(call.properties).map(([property, list]) => [property, list.at(-1)])) as Keyframe]
        : values.every((list) => list.length === length)
          ? Array.from({ length }, (_, index) => Object.fromEntries(Object.entries(call.properties).map(([property, list]) => [property, list[index]])) as Keyframe)
          : []
    for (const list of [calls, entries]) {
      const at = list.indexOf(call)

      if (at >= 0) list.splice(at, 1)
    }
    if (call.kind === 'exit') calls.push(call)
    if (call.kind === 'enter') entries.push(call)
    if (call.kind === 'back' && Object.keys(call.properties).length === 1) {
      // Volver a quieto es la salida al revés: se anota en la salida de ese elemento.
      calls.findLast((exit) => exit.element === this)?.animation.reverse()
    }
    return animation as unknown as Animation
  }
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia

  const finishAll = () => raws.forEach(finishRaw)

  return { calls, entries, all, finish: async () => act(async () => finishAll()), resolve: finishAll }
}
