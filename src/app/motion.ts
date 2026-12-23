/** Duración del reparto por carta y límite para las demás animaciones de la interfaz. */
export const UI_ANIMATION_MS = 240

/**
 * Las tres curvas del movimiento para la Web Animations API (`animate(…, { easing })`), que no resuelve `var(…)`: espejan `--ease-out`, `--ease-in-out` y
 * `--ease-snap` de `index.css` (un test lo verifica). La palabra `ease-out` de esa API es otra curva, no la del proyecto.
 */
/** Lo que entra o se queda: desacelera (también el default de las transiciones de Tailwind). */
export const EASE_OUT = 'cubic-bezier(0.2, 0, 0, 1)'
/**
 * Lo que viaja de un lugar a otro de la pantalla (los vuelos de las cartas, el barajado, la espada del ataque): arranca suave y llega suave. Con `EASE_OUT` la
 * carta hacía la mitad del camino en el primer quinto del vuelo y se arrastraba el resto; con ésta (medido), la mitad cae al 40 % y el pico de velocidad baja de
 * 4 a 2,8 veces la velocidad media.
 */
export const EASE_IN_OUT = 'cubic-bezier(0.4, 0, 0.2, 1)'
/** Lo que arranca ya en movimiento y se asienta (pops, lo que suelta un gesto, estallidos, la moneda, las medallas). */
export const EASE_SNAP = 'cubic-bezier(0.25, 1, 0.5, 1)'
/** Lo que entra entero y se pasa un poco (`--ease-out-back`, la de `--ease-entrada`): un modal, un menú, lo que sube 1,5 rem. */
export const EASE_OUT_BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)'
/** El golpe («puñetazo», medido en Master Duel; `PUNCH` de `field-impact.ts`): llega al pico en un par de cuadros y después se asienta con `EASE_ASENTAR`. */
export const EASE_GOLPE = 'cubic-bezier(0.1, 0.9, 0.3, 1)'
export const EASE_ASENTAR = 'cubic-bezier(0.3, 0, 0.7, 1)'
/** El anillo de la llegada al campo (Master Duel): el 80 % del camino en los primeros 144 ms y el resto, lento (`ARRIVAL` de `field-impact.ts`). */
export const EASE_LLEGADA = 'cubic-bezier(0.15, 0.85, 0.35, 1)'
/** La carta del Extra Deck que cae grande al campo (Master Duel: de ×2 a ×1,15 en 567 ms y a ×1 en 750; `summon-entrance.ts`). */
export const EASE_REVELAR = 'cubic-bezier(0.2, 0.6, 0.3, 1)'
/** La gravedad de la moneda y del dado (`--ease-gravedad-subida` y `--ease-gravedad-caida`): frena al subir y acelera al caer. */
export const EASE_GRAVEDAD_SUBIDA = 'cubic-bezier(0.2, 0.7, 0.4, 1)'
export const EASE_GRAVEDAD_CAIDA = 'cubic-bezier(0.6, 0, 0.8, 0.5)'
/** Los bucles que respiran (un latido, un brillo que va y viene): la curva simétrica que era la palabra `ease-in-out` de CSS. */
export const EASE_RESPIRAR = 'cubic-bezier(0.42, 0, 0.58, 1)'
/** `EASE_OUT` al revés (lo que sale por donde entró: la mitad final de una entrada dada vuelta). */
export const EASE_OUT_MIRROR = 'cubic-bezier(1, 0, 0.8, 1)'

/**
 * La curva de un `cubic-bezier(x1, y1, x2, y2)` como función: dado el tiempo recorrido (0 a 1), devuelve cuánto del camino va hecho, como en una transición.
 * Busca el punto de la curva cuyo `x` es ese tiempo (bisección: el `x` crece con el tiempo) y devuelve su `y`.
 */
export function bezierEase(curve: string): (time: number) => number {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = curve.match(/-?[\d.]+/g)?.map(Number) ?? []
  const at = (p1: number, p2: number, t: number) => 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3

  return (time) => {
    if (time <= 0) {
      return 0
    }

    if (time >= 1) {
      return 1
    }

    let low = 0
    let high = 1

    for (let step = 0; step < 30; step++) {
      const middle = (low + high) / 2

      if (at(x1, x2, middle) < time) {
        low = middle
      } else {
        high = middle
      }
    }

    return at(y1, y2, (low + high) / 2)
  }
}

/** Una curva (`EASE_*`) como la pide `animate` de `motion/mini` (`docs/movimiento.md`): los cuatro números del `cubic-bezier`; la cadena la toma por nombre de curva. */
export function bezier(curve: string): [number, number, number, number] {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = curve.match(/-?[\d.]+/g)?.map(Number) ?? []

  return [x1, y1, x2, y2]
}

/** `EASE_SNAP` en JS: el número que cuenta un anillo va con la misma curva que su arco (la transición CSS). */
export const easeSnap = bezierEase(EASE_SNAP)
/** `EASE_IN_OUT` en JS: dónde va una carta en pleno vuelo, sin medirla (la que se fue de la mesa a mitad de camino sale de ahí). */
export const easeInOut = bezierEase(EASE_IN_OUT)

const movesTransform = (animation: Animation) => (animation.effect as KeyframeEffect | null)?.getKeyframes?.().some((frame) => 'transform' in frame) ?? false
/** Las animaciones de `motion` que hacen de transición (la carta de la mesa que se acuesta o se para: `useTableCard`): para quien anima encima cuentan como una transición de CSS. */
const settling = new WeakSet<Animation>()
export const asTransition = (animation: Animation) => settling.add(animation)
const isTransition = (animation: Animation) => settling.has(animation) || (typeof CSSTransition === 'function' && animation instanceof CSSTransition)

/** Las animaciones de un elemento (ninguna donde no se puede preguntar). Quien anima varias cartas las lee todas primero y después escribe: `getAnimations` recalcula el estilo si algo cambió. */
export const animationsOf = (element: Element): Animation[] => element.getAnimations?.() ?? []

/**
 * La transición de `transform` que corre en el elemento, si hay. Una animación que la tapa (sale de su fin: `ownTransform`) la puede cancelar: dos animaciones de `transform` en un
 * elemento no van juntas en la GPU (Chromium saca a la otra: «incompatible»). `animations`: las suyas, si ya se leyeron (en una sola fase de lectura).
 */
export const transformTransition = (element: Element, animations: readonly Animation[] = animationsOf(element)) => animations.find((animation) => isTransition(animation) && movesTransform(animation))

/**
 * ¿Vuela? Otra animación (no su transición) ya mueve la `transform` del elemento (un vuelo entre zonas): `motion` no suma animaciones, así que lo que la gire espera a que
 * aterrice; llevarle delante la base de este momento la dejaría clavada donde estaba.
 */
export function flying(element: Element, animations: readonly Animation[] = animationsOf(element)): boolean {
  return animations.some((animation) => movesTransform(animation) && !isTransition(animation))
}

/**
 * La `transform` de un elemento lista para ir delante de otras funciones en los cuadros de una animación en `replace`, que la GPU compone sola (`''` si no tiene). Si su
 * transición corre (la carta que se acuesta, la mano que se abre al robar), la de adonde va: una animación de `transform` tapa la transición (medido en Edge: también
 * sumándose con `add`), así que la carta ya se veía en su lugar.
 */
export function ownTransform(element: Element, animations: readonly Animation[] = animationsOf(element)): string {
  const transition = transformTransition(element, animations)
  const base = transition ? String((transition.effect as KeyframeEffect).getKeyframes().at(-1)?.transform ?? 'none') : getComputedStyle(element).transform

  return !base || base === 'none' ? '' : `${base} `
}

/** ¿Pidió la persona reducir el movimiento? Se consulta en el momento (no se guarda). */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}
