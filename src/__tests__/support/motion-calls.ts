import { DECK_SHUFFLE_MS, HAND_SHUFFLE_MS } from '../../app/shuffle-fx'

/**
 * Lo que `motion` (`animate` de `motion/mini`, Motion 3/5) le pide a `element.animate` para barajar una carta: su `transform` con todos los cuadros, sus momentos (`offset`) y la
 * curva de cada tramo (`easing`), por propiedad, y la duración del barajado en ms. Ya no lleva un id: se lo reconoce por la duración (la de la mano o la del mazo).
 */
export function isShuffle(frames: unknown, options?: number | KeyframeAnimationOptions): boolean {
  const duration = Math.round(Number(typeof options === 'object' ? options.duration : options))

  return typeof frames === 'object' && frames !== null && 'transform' in frames && (duration === HAND_SHUFFLE_MS || duration === DECK_SHUFFLE_MS)
}

/** Los cuadros que pidió `motion` (una lista por propiedad) como una lista de cuadros (`Keyframe[]`), para leerlos como antes. */
export function framesOf(indexed: unknown): Keyframe[] {
  const { offset, easing, ...properties } = indexed as Record<string, unknown[]>
  const [first = []] = Object.values(properties)

  return first.map((_, index) => ({
    ...Object.fromEntries(Object.entries(properties).map(([name, list]) => [name, list[index]])),
    ...(offset ? { offset: offset[index] } : {}),
    ...(Array.isArray(easing) ? { easing: easing[index] } : {}),
  }) as Keyframe)
}

/** Una animación de mentira como las de la Web Animations API, lo que `motion` necesita de ella: corre (`running`) hasta que se la corta. */
export function fakeAnimation(cancel: () => void = () => {}): Animation {
  const animation = { playState: 'running', currentTime: 0, startTime: 0, onfinish: null, finished: new Promise(() => {}), play() {}, pause() {}, finish() {}, commitStyles() {} }

  return Object.assign(animation, {
    cancel: () => {
      animation.playState = 'idle'
      cancel()
    },
  }) as unknown as Animation
}

/**
 * Lo que se le pidió a un `element.animate` mockeado, como una animación por pedido de `motion`: las llamadas seguidas con las mismas opciones (una por propiedad) se
 * juntan (si animan otra propiedad); sus cuadros, como `Keyframe[]` (sin `offset` ni `easing` si `bare`), y sus opciones.
 */
export function playsOf(calls: readonly unknown[][], { bare = false } = {}): { frames: Keyframe[]; options: KeyframeAnimationOptions }[] {
  const plays: { frames: Keyframe[]; options: KeyframeAnimationOptions; key: string }[] = []

  for (const [indexed, options = {}] of calls) {
    const key = JSON.stringify(options)
    const frames = framesOf(indexed).map((frame) => {
      if (!bare) return frame
      const { offset: _offset, easing: _easing, ...rest } = frame

      return rest as Keyframe
    })
    const last = plays.at(-1)

    const fresh = Object.keys(frames[0] ?? {}).every((name) => name === 'offset' || name === 'easing' || !(name in (last?.frames[0] ?? {})))

    if (last?.key === key && fresh && last.frames.length === frames.length) last.frames = last.frames.map((frame, index) => ({ ...frame, ...frames[index] }))
    else plays.push({ frames, options: options as KeyframeAnimationOptions, key })
  }

  return plays.map(({ frames, options }) => ({ frames, options }))
}

/** Una animación como la pedía `element.animate`: el elemento, sus cuadros (`Keyframe[]`) y sus opciones (en ms; la curva, si no es `linear`). */
export interface WaapiCall {
  el: Element
  frames: Keyframe[]
  options: KeyframeAnimationOptions & { duration: number; delay: number }
}

interface Track {
  offsets: number[]
  values: unknown[]
  easings: unknown[]
}

const tracks = new WeakMap<WaapiCall, { key: string; properties: Record<string, Track> }>()
const ms = (value: unknown) => Math.round(Number(value ?? 0) * 1000) / 1000

/** Los cuadros de las propiedades de una animación, juntos como los pedía `element.animate`: un cuadro por momento, sin el `offset` de los extremos ni la curva `linear`. */
function rebuild(properties: Record<string, Track>): Keyframe[] {
  const tracks = Object.entries(properties)
  // Un salto (dos cuadros con el mismo `offset`) queda en dos cuadros: cada offset, tantas veces como lo repite la propiedad que más lo repite.
  const repeats = (track: Track, offset: number) => track.offsets.filter((each) => each === offset).length
  const at = [...new Set(tracks.flatMap(([, { offsets }]) => offsets))]
    .sort((a, b) => a - b)
    .flatMap((offset) => Array.from({ length: Math.max(...tracks.map(([, track]) => repeats(track, offset))) }, (_, nth) => ({ offset, nth })))

  return at.map(({ offset, nth }, index) => {
    const frame: Keyframe = {}
    let easing: unknown

    for (const [name, track] of tracks) {
      const first = track.offsets.indexOf(offset)

      if (first < 0) continue
      const own = first + Math.min(nth, repeats(track, offset) - 1)
      frame[name] = track.values[own] as string | number
      easing ??= track.easings[own]
    }
    if (!((index === 0 && offset === 0) || (index === at.length - 1 && offset === 1))) frame.offset = offset
    if (typeof easing === 'string' && easing !== 'linear') frame.easing = easing

    return frame
  })
}

/**
 * Anota en `calls` lo que `motion` le pidió a `element.animate` (una llamada por propiedad), juntado como lo pedía antes `element.animate`: las propiedades seguidas del mismo
 * elemento con las mismas opciones son una animación. Para los tests escritos contra la Web Animations API.
 */
export function pushWaapi(calls: WaapiCall[], el: Element, indexed: unknown, raw: number | KeyframeAnimationOptions = {}): WaapiCall {
  const options = typeof raw === 'number' ? { duration: raw } : raw
  const { offset, easing, composite: _composite, ...properties } = (indexed ?? {}) as Record<string, unknown>
  const key = JSON.stringify(options)
  const last = calls.at(-1)
  const merged = last && last.el === el && tracks.get(last)?.key === key && Object.keys(properties).every((name) => !(name in tracks.get(last)!.properties))
  const call: WaapiCall = merged
    ? last
    : {
        el,
        frames: [],
        options: {
          duration: ms(options.duration),
          delay: ms(options.delay),
          ...(options.easing && options.easing !== 'linear' ? { easing: options.easing } : {}),
          ...(options.iterations !== undefined && options.iterations !== 1 ? { iterations: options.iterations } : {}),
        },
      }
  const own = tracks.get(call) ?? { key, properties: {} }

  for (const [name, list] of Object.entries(properties)) {
    const values = ([] as unknown[]).concat(list)
    const offsets = Array.isArray(offset) ? (offset as number[]) : values.map((_, index) => (values.length === 1 ? 1 : index / (values.length - 1)))

    own.properties[name] = { values, offsets, easings: Array.isArray(easing) ? easing : [] }
  }
  tracks.set(call, own)
  call.frames = rebuild(own.properties)
  if (!merged) calls.push(call)

  return call
}
