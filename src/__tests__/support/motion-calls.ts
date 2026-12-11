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
