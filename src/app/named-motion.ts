import { EASE_OUT_BACK, EASE_SNAP, prefersReducedMotion } from './motion'
import { NAMED, type Named } from './named-frames'
import { nativeOf, playFrames, type Playing } from './play-frames'

/**
 * El motor de las animaciones con nombre (2026-12-11, Motion 5/5; los cuadros, en `app/named-frames.ts`): lo que antes animaba CSS con `animate-<nombre>` ahora lo corre
 * `motion` cuando un elemento lleva la clase `anim-<nombre>`. Las variantes de Tailwind van adelante, como antes: `motion-safe:` y `motion-reduce:` (el movimiento reducido),
 * `fx-lite:` («Efectos: Livianos»), `data-[clave=valor]:`, `hover:`, y `before:`/`after:` (la capa `::before`/`::after`). Si varias clases valen a la vez para la misma
 * capa, gana la de más variantes (la más específica) y, a igualdad, la última; `anim-none` no corre nada. `anim-stagger` en un contenedor hace entrar a sus hijos uno tras
 * otro (`stagger-in`, 70 ms entre cada uno, o los de su `data-anim-step`, hasta el 12.º). Los tiempos de un elemento se cambian con `data-anim-delay` y `data-anim-ms` (en ms).
 *
 * Un observador del documento ve los elementos que entran, los que salen y los cambios de clase y de los atributos de las variantes, en el mismo cuadro en que React
 * escribe (antes de pintar), así que arranca cuando arrancaba la de CSS: al aparecer la clase o el elemento (un elemento que se mueve de lugar arranca de nuevo, como en CSS).
 * Al irse la clase se corta y la propiedad vuelve a lo que tenía. Ojo: al terminar, `motion` escribe el último cuadro en el `style` y se vuelve a lo que había al arrancar;
 * no va en un elemento al que React le cambia esa misma propiedad en `style` mientras corre.
 */

type Slot = '' | '::before' | '::after'

interface Running {
  name: string
  playing: Playing
  /** Lo que tenía el `style` del elemento al arrancar, para volver al cortarse. */
  restore: () => void
}

/** Los atributos que leen las variantes `data-[…]:`, `data-…:` y `not-data-[…]:` (un test verifica que estén todos los que se usan). */
export const WATCHED_DATA = [
  'data-glow',
  'data-pulse',
  'data-fx',
  'data-foil',
  'data-dragging',
  'data-visible',
  'data-holding',
  'data-drag-armed',
  'data-targeted',
  'data-flash',
  'data-flash-kind',
  'data-pointed',
  'data-attack-target',
  'data-shine',
  'data-anim-delay',
  'data-anim-ms',
] as const

/**
 * Lo que anima por lo que el elemento es, no por una clase (antes, reglas de `index.css` y `foil.css` que animaban a quien coincidiera): los aros de las cartas (`fx-ring`:
 * la marcada como objetivo respira dos veces, la que se activa, revela o declara se enciende y se expande, lo señalado y lo que se puede atacar), la luz que gira y el
 * reflejo del marco (`fx-frame`), el rombo de elegir zona (`mat-pick-diamond`) y el foil de las rarezas. Con movimiento reducido, nada. A igual peso gana la última; una
 * clase `anim-…` del elemento gana siempre.
 */
const FLASHING = ['activate', 'reveal', 'declare'].map((kind) => `.fx-ring[data-flash="true"][data-flash-kind="${kind}"]`).join(', ')
export const RULES: ReadonlyArray<{ match: string; slot: Slot; name: string }> = [
  { match: '.fx-ring[data-targeted="true"]', slot: '::after', name: 'fx-ring-breathe' },
  { match: FLASHING, slot: '::after', name: 'fx-halo-glow' },
  { match: FLASHING, slot: '::before', name: 'fx-halo-wave' },
  { match: '[data-pointed="true"]', slot: '::after', name: 'fx-point-pulse' },
  { match: '[data-attack-target="true"]', slot: '::after', name: 'fx-ring-breathe' },
  { match: '.fx-frame > [data-fx="orbit"]', slot: '::before', name: 'fx-orbit' },
  { match: '.fx-frame[data-shine="true"]', slot: '::after', name: 'fx-shine' },
  { match: '.mat-pick-diamond', slot: '', name: 'mat-diamond' },
  { match: '.rarity-foil', slot: '', name: 'foil-drift' },
  { match: '[data-foil="starlight"] > .rf-detail', slot: '', name: 'foil-twinkle' },
  { match: '[data-foil="starlight"] > .rf-sparkle', slot: '', name: 'foil-twinkle-reverse' },
]
const RULED = RULES.map(({ match }) => match).join(', ')

const running = new WeakMap<Element, Map<Slot, Running>>()
const ours = new WeakSet<Animation>()

/** Si la animación es de una clase `anim-…` (lo que antes era una animación de CSS): quien espera a que una carta llegue no la espera. */
export const isNamedAnimation = (animation: Animation): boolean => ours.has(animation)
const hovered = new WeakSet<Element>()
const staggering = new WeakSet<Element>()
const STAGGER_STEP_MS = 70
const STAGGER_LAST = 11

/** La animación con nombre que corre ahora en el elemento (no en sus capas), si hay: la salida de `usePresence` sale al revés de esa. */
export const namedOn = (element: Element): string | undefined => running.get(element)?.get('')?.name

const isLite = () => document.documentElement.getAttribute('data-effects') === 'lite'

interface Token {
  name: string
  slot: Slot
  weight: number
  ok: (element: Element) => boolean
}

const tokens = new Map<string, Token | null>()

/** Las partes de una clase de Tailwind (`variante:…:utilidad`), sin cortar los `:` de adentro de corchetes o paréntesis (`[@media(hover:hover)]:`). */
export function partsOf(className: string): string[] {
  const parts: string[] = []
  let depth = 0
  let from = 0

  for (let at = 0; at < className.length; at += 1) {
    const char = className[at]

    if (char === '[' || char === '(') depth += 1
    else if (char === ']' || char === ')') depth -= 1
    else if (char === ':' && depth === 0) {
      parts.push(className.slice(from, at))
      from = at + 1
    }
  }
  return [...parts, className.slice(from)]
}

/** Si el motor entiende la variante (una que no entiende nunca se cumple: la animación no corre). Lo vigila `named-motion.test.ts` con todas las clases del código. */
export const isKnownVariant = (variant: string): boolean =>
  ['before', 'after', 'motion-safe', 'motion-reduce', 'fx-lite', 'hover'].includes(variant) ||
  /^(not-)?data-(\[[\w-]+=[\w-]+\]|[\w-]+)$/.test(variant) ||
  /^min-\[\d+px\]$/.test(variant) ||
  /^\[@media.+\]$/.test(variant)

/** Lee una clase `variante:…:anim-…` (`null` si no es de las de acá). */
function tokenOf(className: string): Token | null {
  const known = tokens.get(className)
  if (known !== undefined) return known
  const parts = partsOf(className)
  const raw = parts.pop()!
  // `!` (al principio o al final) es el «important» de Tailwind: gana sobre las otras de la misma capa.
  const important = raw.startsWith('!') || raw.endsWith('!')
  const last = raw.replace(/^!|!$/g, '')
  let token: Token | null = null

  if (last.startsWith('anim-')) {
    let slot: Slot = ''
    const checks: Array<(element: Element) => boolean> = []

    for (const variant of parts) {
      const negated = variant.startsWith('not-')
      const own = negated ? variant.slice('not-'.length) : variant
      const data = /^data-\[([\w-]+)=([\w-]+)\]$/.exec(own)
      const flag = /^data-([\w-]+)$/.exec(own)
      const min = /^min-\[(\d+px)\]$/.exec(variant)?.[1]
      // `min-[1101px]:` y `[@media(hover:hover)_and_(pointer:fine)]:`: una consulta de pantalla.
      const media = min ? `(min-width: ${min})` : /^\[@media(.+)\]$/.exec(variant)?.[1]?.replaceAll('_', ' ')

      if (data || flag) {
        const test = data ? (element: Element) => element.getAttribute(`data-${data[1]}`) === data[2] : (element: Element) => element.hasAttribute(`data-${flag![1]}`)

        checks.push(negated ? (element) => !test(element) : test)
      } else if (media) checks.push(() => typeof window.matchMedia === 'function' && window.matchMedia(media).matches)
      else if (variant === 'before' || variant === 'after') slot = `::${variant}`
      else if (variant === 'motion-safe') checks.push(() => !prefersReducedMotion())
      else if (variant === 'motion-reduce') checks.push(() => prefersReducedMotion())
      else if (variant === 'fx-lite') checks.push(isLite)
      else if (variant === 'hover') checks.push((element) => element.matches(':hover'))
      else checks.push(() => false)
    }
    token = { name: last.slice('anim-'.length), slot, weight: checks.length + (important ? 100 : 0), ok: (element) => checks.every((check) => check(element)) }
  }
  tokens.set(className, token)
  return token
}

const hasAnim = (element: Element) => (element.getAttribute('class') ?? '').includes('anim-')

/** Lo que tiene que correr en cada capa del elemento según sus clases de ahora (`none`: nada). */
function wanted(element: Element): Map<Slot, { name: string; weight: number }> {
  const out = new Map<Slot, { name: string; weight: number }>()
  const parent = element.parentElement

  // El hijo de un `anim-stagger` entra con su turno, salvo que una clase propia diga otra cosa.
  if (parent && hasAnim(parent) && wanted(parent).get('')?.name === 'stagger' && !prefersReducedMotion()) out.set('', { name: 'stagger-in', weight: -1 })
  if (!prefersReducedMotion() && element.matches(RULED)) for (const rule of RULES) if (element.matches(rule.match)) out.set(rule.slot, { name: rule.name, weight: 0 })
  for (const className of Array.from(element.classList)) {
    const token = tokenOf(className)

    if (!token || !token.ok(element)) continue
    if (token.weight >= (out.get(token.slot)?.weight ?? -Infinity)) out.set(token.slot, { name: token.name, weight: token.weight })
    if (className.includes('hover:') && !hovered.has(element)) {
      hovered.add(element)
      element.addEventListener('pointerenter', () => sync(element))
      element.addEventListener('pointerleave', () => sync(element))
    }
  }
  return out
}

const resolveEasing = (easing: string) => (easing === 'entrada' ? (isLite() ? EASE_SNAP : EASE_OUT_BACK) : easing)

function start(element: Element, slot: Slot, name: string): Running | null {
  let named: Named | undefined = NAMED[name]

  if (!named) return null
  if (named.reduced && prefersReducedMotion()) named = named.reduced
  const style = slot ? undefined : (element as Partial<HTMLElement>).style
  const properties = [...new Set(named.frames.flatMap(Object.keys))].filter((key) => key !== 'offset' && key !== 'easing')
  const kebab = (property: string) => property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
  const before = properties.map((property) => style?.getPropertyValue(kebab(property)) ?? '')
  const keeps = named.fill === 'forwards' || named.fill === 'both'
  const ownDelay = slot ? null : element.getAttribute('data-anim-delay')
  const ownMs = slot ? null : element.getAttribute('data-anim-ms')
  const index = name === 'stagger-in' && element.parentElement ? Array.from(element.parentElement.children).indexOf(element) : -1
  const step = Number(element.parentElement?.getAttribute('data-anim-step') ?? STAGGER_STEP_MS)
  const delay = ownDelay !== null ? Number(ownDelay) : index > 0 && index <= STAGGER_LAST ? index * step : (named.delay ?? 0)
  const playing = playFrames(element, named.frames, ownMs !== null ? Number(ownMs) : named.ms, {
    easing: resolveEasing(named.easing),
    perSegment: true,
    delay,
    iterations: named.iterations ?? 1,
    alternate: named.alternate,
    pseudoElement: slot || undefined,
    ...((named.fill === 'backwards' || named.fill === 'both') && { fill: 'backwards' as const }),
    ...(keeps && { back: () => null }),
  })

  for (const each of nativeOf(playing)) ours.add(each)
  // Lo que termina avisa `animationend`, como una animación de CSS (el botón flotante apaga su latido; la mascota, su caída).
  if (Number.isFinite(named.iterations ?? 1))
    void playing.finished.then(
      () => element.isConnected && element.dispatchEvent(typeof AnimationEvent === 'function' ? new AnimationEvent('animationend', { bubbles: true, animationName: name, pseudoElement: slot }) : Object.assign(new Event('animationend', { bubbles: true }), { animationName: name, pseudoElement: slot })),
      () => {},
    )

  return {
    name,
    playing,
    restore: () => properties.forEach((property, at) => style?.setProperty(kebab(property), before[at]!)),
  }
}

function stop(element: Element, slot: Slot) {
  const slots = running.get(element)
  const current = slots?.get(slot)

  if (!current) return
  current.playing.cancel()
  current.restore()
  slots!.delete(slot)
}

/** Pone al día las animaciones del elemento con sus clases: corta las que ya no van y arranca las nuevas. */
export function sync(element: Element) {
  const want = wanted(element)
  const slots = running.get(element) ?? new Map<Slot, Running>()

  for (const slot of [...slots.keys()]) if (want.get(slot)?.name !== slots.get(slot)!.name) stop(element, slot)
  for (const [slot, { name }] of want) {
    if (name === 'none' || name === 'stagger' || slots.has(slot)) continue
    const started = start(element, slot, name)

    if (started) slots.set(slot, started)
  }
  if (slots.size > 0) running.set(element, slots)
  else running.delete(element)
  // El contenedor de una tanda: sus hijos entran (o se cortan) con él.
  const staggers = want.get('')?.name === 'stagger'

  if (staggers || staggering.has(element)) for (const child of Array.from(element.children)) sync(child)
  if (staggers) staggering.add(element)
  else staggering.delete(element)
}

const SELECTOR = `[class*="anim-"], [class*="anim-stagger"] > *, ${RULED}`
const withAnim = (root: Element) => [...(root.matches(SELECTOR) ? [root] : []), ...Array.from(root.querySelectorAll(SELECTOR))]

function forget(root: Element) {
  for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
    const slots = running.get(element)

    if (slots) for (const slot of [...slots.keys()]) stop(element, slot)
  }
}

/** Arranca el motor sobre el documento (una vez, en `main.tsx`). Devuelve cómo pararlo (las pruebas). */
export function startNamedMotion(root: Element = document.documentElement): () => void {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'childList') {
        record.removedNodes.forEach((node) => {
          if (node instanceof Element && !node.isConnected) forget(node)
        })
        record.addedNodes.forEach((node) => {
          if (node instanceof Element) withAnim(node).forEach(sync)
        })
      } else if (record.attributeName === 'data-effects') all()
      else if (record.attributeName?.startsWith('data-anim-') && record.target instanceof Element) {
        // Otro retraso u otra duración: arranca de nuevo con los suyos.
        stop(record.target, '')
        sync(record.target)
      }
      else if (record.target instanceof Element && (record.attributeName !== 'class' || hasAnim(record.target) || (record.oldValue ?? '').includes('anim-') || running.has(record.target) || record.target.matches(RULED)))
        sync(record.target)
    }
  })
  const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  const all = () => withAnim(root).forEach(sync)

  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'data-effects', ...WATCHED_DATA] })
  media?.addEventListener?.('change', all)
  all()
  return () => {
    observer.disconnect()
    media?.removeEventListener?.('change', all)
    forget(root)
  }
}
