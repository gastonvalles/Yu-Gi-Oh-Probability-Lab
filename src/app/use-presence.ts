import { animate } from 'motion/mini'
import { createContext, createElement, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type RefCallback } from 'react'

import { bezier, EASE_OUT, EASE_OUT_BACK, EASE_SNAP, prefersReducedMotion } from './motion'

/**
 * Lo que se cierra también sale (2026-10-21; Gastón: «animaciones y transiciones suaves y fluidas»): un menú, una hoja, un cajón o un diálogo sigue montado mientras hace
 * la inversa de su entrada y recién después se desmonta, como `CardOverlay.close`. Mientras sale es `inert` y no ataja toques (el siguiente cae en lo de abajo), y lo que
 * se ata a «abierto» (el foco, Escape, el bloqueo del scroll) ya se soltó: el foco vuelve enseguida, sin esperar la salida.
 * Entra y sale con `animate` de `motion/mini` (2026-12-11, Motion 2/5): la entrada la pone `enter(…)` en el `ref` del elemento, no una clase `animate-…`.
 */

/** Lo que dura una salida (`--duracion-salida` de index.css): sale más rápido que como entró (160–220 ms). */
export const EXIT_MS = 150
/** Si la salida no avisa que terminó (la pestaña quedó atrás), se desmonta igual a su duración más este margen. */
const NET_MS = 100
/** Las duraciones de las entradas (`--duracion-rapida` y `--duracion-entrada` de index.css): un menú, y un modal, una hoja o un cajón. */
export const QUICK_MS = 160
export const ENTER_MS = 220

/**
 * Cada entrada: de dónde arranca (`from`, que es también adonde vuelve al salir), cuánto dura y con qué curva. `entrada` es `--ease-entrada` (se pasa un poco; con «Efectos:
 * Livianos», `EASE_SNAP`); lo que se apoya en un borde no se pasa (`snap`). Con `fade`, la opacidad llega a 1 en ese tramo del total y el resto se queda (lo que crece o sube).
 */
export const ENTRIES = {
  'dialog-enter': { from: { opacity: 0, transform: 'scale(0.9)' }, ms: ENTER_MS, ease: 'entrada', fade: 0.3 },
  'menu-in': { from: { opacity: 0, transform: 'scale(0.85)' }, ms: QUICK_MS, ease: 'entrada', fade: 0.3 },
  'sheet-in': { from: { opacity: 0, transform: 'translateY(1.5rem)' }, ms: ENTER_MS, ease: 'entrada', fade: 0.3 },
  'sheet-up': { from: { transform: 'translateY(100%)' }, ms: ENTER_MS, ease: 'snap' },
  'side-drawer': { from: { transform: 'translateX(100%)' }, ms: ENTER_MS, ease: 'snap' },
  'nav-drawer': { from: { transform: 'translateX(-100%)' }, ms: ENTER_MS, ease: 'snap' },
  'nav-scrim': { from: { opacity: 0 }, ms: 200, ease: 'out' },
} as const satisfies Record<string, { from: Frame; ms: number; ease: 'entrada' | 'snap' | 'out'; fade?: number }>

export type EntryName = keyof typeof ENTRIES
type Frame = Readonly<Partial<Record<'opacity' | 'transform', string | number>>>

/** La salida de cada entrada, por su nombre: su primer cuadro. `pop` todavía entra con su `@keyframes` de `index.css` (lo vigila `use-presence.test.tsx`). Lo que no está acá no se anima al salir. */
export const EXITS: Readonly<Record<string, Frame>> = {
  ...Object.fromEntries(Object.entries(ENTRIES).map(([name, { from }]) => [name, from])),
  pop: { opacity: 0, transform: 'scale(0.7)' },
}

/** Lo que vale cada propiedad quieta (al terminar de entrar, o de donde arranca la salida). */
export const REST = { opacity: 1, transform: 'none' } as const

/** Sin la Web Animations API (jsdom), no se anima: entra y sale de golpe, como antes (y las pruebas no cambian). */
const canAnimate = (element: Element) => typeof element.animate === 'function'

/** Sin la Web Animations API o con el movimiento reducido no hay salida: se desmonta enseguida, como antes. */
function canExit(): boolean {
  return typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function' && !prefersReducedMotion()
}

type Running = ReturnType<typeof animate>

/** El nombre de la entrada de cada elemento que entró con `enter`, y la que todavía corre (si sale a mitad de entrar, sale desde donde va). */
const entered = new WeakMap<Element, EntryName>()
const entering = new WeakMap<Element, Running>()

/** Una curva por nombre (la de entrada se lee en el momento: «Efectos: Livianos» la cambia). */
function curve(ease: 'entrada' | 'snap' | 'out') {
  if (ease === 'out') return bezier(EASE_OUT)
  return bezier(ease === 'snap' || document.documentElement.dataset.effects === 'lite' ? EASE_SNAP : EASE_OUT_BACK)
}

/** «`sheet-up sm:dialog-enter`»: la primera, y desde 40 rem (el `sm` de Tailwind) la marcada con `sm:`. */
function resolve(spec: string): EntryName {
  const [base, ...rest] = spec.split(' ')
  const wide = rest.find((token) => token.startsWith('sm:'))?.slice(3)

  return (wide && window.matchMedia?.('(min-width: 40rem)').matches ? wide : base) as EntryName
}

/** Al terminar, la propiedad vuelve a su hoja de estilo (`motion` la deja en línea con su último cuadro): como una animación de CSS sin relleno. */
export function release(element: HTMLElement | SVGElement, properties: Iterable<string>) {
  for (const property of properties) element.style.removeProperty(property)
}

/**
 * Entra con `motion`. Con el movimiento reducido, un fundido corto (`QUICK_MS`). Si ya entraba otra vez, `motion` corta la anterior. Lo usa `enter`; a mano, lo que vuelve a
 * aparecer sin montarse de nuevo (una hoja que estaba `hidden`: con CSS, volver a mostrarse le repetía la entrada).
 */
export function startEnter(element: HTMLElement, spec: string) {
  const name = resolve(spec)
  const entry = ENTRIES[name]

  entered.set(element, name)
  if (!canAnimate(element)) return
  const reduced = prefersReducedMotion()
  const from: Frame = reduced ? { opacity: 0 } : entry.from
  const ms = reduced ? QUICK_MS : entry.ms
  const ease = reduced ? bezier(EASE_OUT) : curve(entry.ease)
  const fade = !reduced && 'fade' in entry ? entry.fade : undefined
  const running = animate(
    element,
    Object.fromEntries(Object.entries(from).map(([property, value]) => [property, property === 'opacity' && fade ? [value, 1, 1] : [value, REST[property as keyof Frame]]])),
    {
      duration: ms / 1000,
      ease,
      // La opacidad llega en el primer tramo y se queda (como el 30 % de los `@keyframes` de antes): la curva va en ese tramo, no en el total.
      ...(fade ? { opacity: { duration: ms / 1000, ease: [ease, 'linear'], times: [0, fade, 1] } } : {}),
    },
  )

  entering.set(element, running)
  void running.finished.then(() => {
    if (entering.get(element) !== running) return
    entering.delete(element)
    release(element, Object.keys(from))
  })
}

const enterRefs = new Map<string, RefCallback<HTMLElement>>()

/**
 * El `ref` que hace entrar a un elemento al montarse: `ref={enter('dialog-enter')}` o, si cambia con el ancho, `enter('sheet-up sm:dialog-enter')`. El mismo nombre da el
 * mismo `ref` (React no lo vuelve a llamar en cada dibujo). Lo que ya tiene su propio `ref` usa `useEnter`.
 */
export function enter(spec: string): RefCallback<HTMLElement> {
  let ref = enterRefs.get(spec)

  if (!ref) {
    ref = (element) => {
      if (element && !entered.has(element)) startEnter(element, spec)
    }
    enterRefs.set(spec, ref)
  }
  return ref
}

/**
 * `enter` para un elemento que ya tiene su `ref` (un `useRef` o una función; dos, si hace falta): devuelve uno solo que hace todo. Entra una vez por elemento: si el `ref`
 * de afuera cambia en cada dibujo (una función nueva), React lo vuelve a llamar con el mismo nodo y eso no es volver a entrar (se cortaría la vuelta de una salida).
 */
export function useEnter<T extends HTMLElement>(spec: string, ref: Ref<T> | undefined, also?: Ref<T>): RefCallback<T> {
  return useCallback(
    (element: T | null) => {
      for (const each of [ref, also]) {
        if (typeof each === 'function') each(element)
        else if (each) each.current = element
      }
      enter(spec)(element)
    },
    [spec, ref, also],
  )
}

/** Abierto, `view`; al cerrarse (si hay salida), el último `view` abierto —quieto: no se vuelve a dibujar con lo que ya no está— mientras `leaving`, hasta `stop()`. */
function useKept<T>(open: boolean, view: T) {
  const [state, setState] = useState({ open, leaving: false })
  const kept = useRef(view)

  if (state.open !== open) {
    setState({ open, leaving: !open && canExit() })
  }

  useLayoutEffect(() => {
    if (open) kept.current = view
  })

  const stop = useCallback(() => setState((current) => (current.leaving ? { ...current, leaving: false } : current)), [])
  const leaving = state.leaving && !open

  return { shown: open ? view : leaving ? kept.current : null, leaving, stop }
}

/**
 * Arranca la salida de cada raíz y de sus hijos directos (ahí van el velo y el panel) y devuelve cómo volver atrás si se abre de nuevo mientras sale. La entrada de cada uno
 * es la de su `enter`, o la que avisó su `animationstart` (lo que todavía entra con CSS): leer el estilo computado al cerrar obligaba a recalcular el de toda la página en la
 * tarea del toque o de Escape (100–160 ms en un celular). Sólo lo que lleva una animación (`animate-…`) y no la avisó (se cerró antes de que arrancara, o en jsdom) lee el estilo.
 * La salida arranca de su cuadro quieto (`REST`), sin leer el estilo; si todavía entraba, `motion` la corta y sale desde donde iba.
 */
function startExit(roots: ReadonlyArray<HTMLElement | null | undefined>, cssEntered: WeakMap<Element, string>, done: () => void): () => void {
  const elements = roots.filter((root): root is HTMLElement => root instanceof HTMLElement)
  const running = elements.flatMap((root) => [root, ...Array.from(root.children)]).flatMap((element) => {
    const name = entered.get(element) ?? cssEntered.get(element) ?? (element.getAttribute('class')?.includes('animate-') ? getComputedStyle(element).animationName : undefined)
    const frame = name === undefined ? undefined : EXITS[name]

    if (!frame || !(element instanceof HTMLElement || element instanceof SVGElement)) return []
    const midway = entering.has(element)
    const animation = animate(
      element,
      Object.fromEntries(Object.entries(frame).map(([property, value]) => [property, midway ? [null, value] : [REST[property as keyof Frame], value]])),
      { duration: EXIT_MS / 1000, ease: bezier(EASE_OUT) },
    )

    entering.delete(element)
    return [{ element, properties: Object.keys(frame), animation }]
  })

  if (running.length === 0) {
    done()
    return () => {}
  }

  const mark = (leaving: boolean) => {
    for (const element of elements) {
      element.inert = leaving
      element.style.pointerEvents = leaving ? 'none' : ''
      element.toggleAttribute('data-leaving', leaving)
    }
  }
  let over = false
  const end = () => {
    if (over) return
    over = true
    done()
  }
  const net = window.setTimeout(end, EXIT_MS + NET_MS)

  mark(true)
  void Promise.all(running.map(({ animation }) => animation.finished)).then(end, () => {})

  return () => {
    window.clearTimeout(net)
    over = true
    // Se volvió a abrir mientras salía (o justo al terminar, antes de que React lo desmonte: si no, quedaba inerte y en su último cuadro, invisible): vuelve desde
    // donde iba hasta quieto, sin parpadeo y sin montar otro. Si en cambio se desmonta, esto le pasa a nodos que ya no están.
    mark(false)
    for (const { element, properties } of running) {
      // Sin la Web Animations API (al desmontarse en las pruebas, que la sacan) no vuelve: se está yendo.
      if (canAnimate(element)) void animate(element, Object.fromEntries(properties.map((property) => [property, [null, REST[property as keyof Frame]]])), { duration: EXIT_MS / 1000, ease: bezier(EASE_OUT) }).finished.then(() => release(element, properties))
    }
  }
}

/**
 * Lo que se cierra sigue montado mientras sale. `open` dice si está abierto; `view`, lo que dibuja abierto (el portal); `roots`, las raíces de ese dibujo: cada una y sus
 * hijos directos salen con la inversa de su entrada (`EXITS`, en `EXIT_MS` con `EASE_OUT`, con `motion`). Devuelve lo que hay que dibujar: `view`, el último `view` abierto mientras
 * sale, o `null`. Se desmonta cuando termina la salida o, como red, a su duración más un margen.
 */
export function usePresence<T>(open: boolean, view: T, roots: () => ReadonlyArray<HTMLElement | null | undefined>): T | null {
  const { shown, leaving, stop } = useKept(open, view)
  const cssEntered = useRef(new WeakMap<Element, string>())
  const leave = useEffectEvent(() => startExit(roots(), cssEntered.current, stop))
  const listen = useEffectEvent(() => {
    const elements = roots().filter((root): root is HTMLElement => root instanceof HTMLElement)
    // El nombre de la entrada de CSS de cada raíz y de lo de adentro (el evento sube), sin leer estilos: es el que la salida da vuelta.
    const record = (event: AnimationEvent) => {
      if (event.target instanceof Element) cssEntered.current.set(event.target, event.animationName)
    }

    elements.forEach((element) => element.addEventListener('animationstart', record))
    return () => elements.forEach((element) => element.removeEventListener('animationstart', record))
  })

  useLayoutEffect(() => (open ? listen() : undefined), [open])
  useLayoutEffect(() => (leaving ? leave() : undefined), [leaving])

  return shown
}

const Leaving = createContext(false)

/** Adentro de un `Presence`: si lo que se dibuja ya se cerró y está saliendo (lo que se ata a «abierto», como el foco o Escape, se suelta). */
export function useLeaving(): boolean {
  return useContext(Leaving)
}

/**
 * Para lo que su padre monta sólo mientras está abierto (`{abierto ? <CardSheet …/> : null}`), que desde adentro no puede salir: al cerrarse conserva el último hijo
 * (con `useLeaving()` en true) hasta la duración de la salida más el margen. Si se vuelve a abrir mientras tanto, vuelve el mismo hijo (no se monta otro).
 */
export function Presence({ children }: { children?: ReactNode }) {
  const { shown, leaving, stop } = useKept(children !== null && children !== undefined && children !== false, children)

  useEffect(() => {
    if (!leaving) return
    const net = window.setTimeout(stop, EXIT_MS + NET_MS)

    return () => window.clearTimeout(net)
  }, [leaving, stop])

  return createElement(Leaving.Provider, { value: leaving }, shown)
}
