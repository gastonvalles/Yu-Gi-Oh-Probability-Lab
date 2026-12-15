import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { EASE_IN_OUT, EASE_OUT, prefersReducedMotion } from '../../app/motion'
import { playFrames, type PlayOptions } from '../../app/play-frames'
import { PHASES, type MatPhase } from '../../app/practice-mat'
import { t } from '../../i18n'
import { cx } from '../ui/cx'
import type { PlayerSide } from './player-color'

/**
 * Una fase que empieza: cuál y de quién. Cambiar `key` la vuelve a anunciar. `turn`: empieza otro turno (nunca el primero del duelo) y `side` es quien empieza a jugar. `settle`: puede durar menos
 * que su banda (tu End Phase en un duelo, que el pase suele seguir enseguida): espera `PHASE_BAND_SETTLE_MS` antes de entrar y, si en ese rato pasa el turno, no entra.
 */
export interface PhaseCue {
  key: number
  phase: MatPhase
  side: PlayerSide
  turn?: boolean
  settle?: boolean
}

/** Lo que se queda la banda (ya entró) antes de salir, y lo que dura todo con la salida: entra en 200 ms, el nombre llega 100 ms después y sale en otros 200. */
export const PHASE_BAND_HOLD_MS = 600
export const PHASE_BAND_MS = 850
/** «Cambio de turno», con más peso: entra en 250 ms, la frase llega 100 ms después, se queda hasta los 1000 y sale en otros 250. Después, la banda de la fase. */
export const TURN_BAND_HOLD_MS = 1000
export const TURN_BAND_MS = 1250
/**
 * Lo que espera, quieta, tu End Phase en un duelo antes de entrar (el pase llega ~250 ms después): entra si dura este rato sin que llegue otra. Las demás no esperan: quien las manda les da su
 * tiempo (el automático cuenta un turno que pasa solo con cada cartel leído, `quietWait` de `use-auto-asks.tsx`); las jugadas, sí la esperan (`onIdle`).
 */
export const PHASE_BAND_SETTLE_MS = 400

/**
 * Los colores de la casa por dueño (los de las chapas de vidas, nada de rojo ni azul): la tuya violeta con el texto claro, la del rival lima con el texto oscuro (AA de sobra: 5,6:1 y 13:1). Los
 * extremos se desvanecen, así la banda no corta el campo con un borde.
 */
const BAND: Record<PlayerSide, string> = {
  mine: 'bg-[linear-gradient(90deg,transparent,var(--color-primary)_14%,var(--color-primary)_86%,transparent)] text-primary-foreground',
  theirs: 'bg-[linear-gradient(90deg,transparent,var(--color-info)_14%,var(--color-info)_86%,transparent)] text-info-foreground',
}
const BOX = 'flex h-full items-center justify-center'
const TEXT = 'truncate px-[14%] text-title font-extrabold uppercase italic leading-none tracking-wide max-[359px]:text-lead min-[1101px]:text-stat'
/** 52 px en el celular y 64 en escritorio; la del turno, una vez y media. */
const HEIGHT = 'h-13 min-[1101px]:h-16'
const TURN_HEIGHT = 'h-20 min-[1101px]:h-24'
const TURN_TEXT = 'whitespace-nowrap text-stat font-extrabold uppercase italic leading-none tracking-tighter text-shadow-lg text-shadow-white/35 max-[389px]:text-title min-[1101px]:text-display'
/** El contorno luminoso de la banda del turno: una línea clara arriba y otra abajo, quietas (se mueven con la banda). */
const EDGE = 'absolute inset-x-0 h-0.5 bg-linear-to-r from-transparent via-white/85 to-transparent'

const nameOf = (phase: MatPhase) => PHASES.find((entry) => entry.id === phase)?.name ?? phase

/**
 * Se anima con `motion` (2026-12-15; Gastón: nada de CSS pelado): `playFrames`, sólo `translate` y `opacity`. Las clases dicen cómo queda quieta (afuera, al salir): al terminar cada animación lo
 * que se ve ya es lo de su hoja. Sin la Web Animations API (jsdom) no se anima y manda el reloj; con movimiento reducido, sólo la opacidad.
 */
const REST = { opacity: 1, translate: 'none' }
const side = (left: boolean, size: string) => `${left ? '-' : ''}${size} 0`

function play(element: Element | null, frames: Keyframe[], ms: number, options?: PlayOptions) {
  if (element && typeof element.animate === 'function') playFrames(element, prefersReducedMotion() ? frames.map(({ opacity }) => ({ opacity })) : frames, ms, options)
}

/** Lo que llega un instante (100 ms) después de la banda, corrido `nudge` hacia el lado de donde vino. */
function Arrive({ fromLeft, ms, nudge, className, children }: { fromLeft: boolean; ms: number; nudge: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => play(ref.current, [{ opacity: 0, translate: side(fromLeft, nudge) }, REST], ms, { delay: 100, easing: EASE_OUT, fill: 'backwards' }), [fromLeft, ms, nudge])

  return (
    <span ref={ref} className={className}>
      {children}
    </span>
  )
}

/**
 * La banda: entra desde su lado al montarse y, con `leaving`, sale por el otro; `onGone`, cuando terminó de salir. Si deja de salir a mitad (llegó otra fase), vuelve a quieta desde donde iba: la
 * animación nueva corta la salida, que ya no avisa.
 */
function Band({ fromLeft, leaving, ms, onGone, className, children }: { fromLeft: boolean; leaving: boolean; ms: number; onGone: () => void; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const left = useRef(false)
  const gone = useEffectEvent(onGone)

  useLayoutEffect(() => play(ref.current, [{ opacity: 0, translate: side(fromLeft, '100%') }, REST], ms, { easing: EASE_OUT }), [fromLeft, ms])
  useLayoutEffect(() => {
    if (leaving) play(ref.current, [REST, { opacity: 0, translate: side(!fromLeft, '100%') }], ms, { easing: EASE_IN_OUT, done: () => gone() })
    else if (left.current) play(ref.current, [REST], ms, { easing: EASE_OUT })
    left.current = leaving
  }, [leaving, fromLeft, ms])

  return (
    <div ref={ref} className={cx(className, leaving && cx('opacity-0', fromLeft ? 'motion-safe:translate-x-full' : 'motion-safe:-translate-x-full'))}>
      {children}
    </div>
  )
}

function TurnFace({ fromLeft }: { fromLeft: boolean }) {
  return (
    <>
      <span className={cx(EDGE, 'top-0')} />
      <span className={cx(EDGE, 'bottom-0')} />
      <Arrive fromLeft={fromLeft} ms={250} nudge="3rem" className={TURN_TEXT}>
        {t('duel.phase.turnChange')}
      </Arrive>
    </>
  )
}

const idOf = (cue: PhaseCue | null) => (cue ? `${cue.key}:${cue.side}:${cue.phase}` : null)
const LAYER = 'pointer-events-none absolute inset-0 z-30 my-auto overflow-hidden'
const PLACE = { gridRow: 'p2', gridColumn: '1 / -1' }

/**
 * El cartel de una fase nueva, como en Master Duel pero con los colores de la casa: una banda que cruza el campo de borde a borde sobre la fila del medio (la del botón de fase), entra desde el costado
 * de quien juega (la tuya desde la izquierda, la del rival desde la derecha), el nombre llega un instante después, se queda y sale por el otro lado: 850 ms en total. Si llega otra fase mientras se ve, la
 * misma banda cambia de texto y vuelve a contar (no se apilan ni vuelve a entrar); si cambia de dueño, entra la del otro. Un turno nuevo (`turn`) entra antes con «Cambio de turno», más alta y del color
 * de quien empieza (1250 ms), y después, una detrás de la otra, la banda de la fase más nueva (la Draw Phase, o la que ya llegó mientras tanto). Tu End Phase en un duelo (`settle`) espera
 * `PHASE_BAND_SETTLE_MS`: si pasa el turno, no sale. Se ubica sola en la fila `p2` de la grilla del campo (va adentro de él, debajo de la cadena y de las preguntas, que son otra capa), no ataja
 * toques y lleva su propio reloj, así que quien la monta puede sacar `cue` cuando quiera. Con movimiento reducido, sólo aparece y se va. Sólo `translate` y `opacity`, con `motion`.
 * `onIdle`: ya no hay cartel en curso (ni a la vista ni tu End Phase esperando para entrar) con este `cue`; se vuelve a llamar con otro `cue` u otro `onIdle`. El automático no deja
 * jugar hasta oírlo del aviso de ahora.
 */
export function PhaseBand({ cue, hold = false, onIdle }: { cue: PhaseCue | null; hold?: boolean; onIdle?: () => void }) {
  const [shown, setShown] = useState<PhaseCue | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [turn, setTurn] = useState<PhaseCue | null>(null)
  const [turnLeaving, setTurnLeaving] = useState(false)
  // La fase que espera quieta (`PHASE_BAND_SETTLE_MS`): tu End Phase en un duelo (`settle`).
  const [pending, setPending] = useState<PhaseCue | null>(null)
  const [last, setLast] = useState<string | null>(null)
  const id = idOf(cue)

  // Una fase nueva se toma en el mismo dibujo (el patrón de React para seguir una prop): con un efecto, se vería un cuadro la anterior. Que `cue` se vaya no la saca: tiene su reloj.
  if (id !== last) {
    setLast(id)
    if (cue?.turn) {
      setTurn(cue)
      setTurnLeaving(false)
      // Detrás de «Cambio de turno», la fase más nueva (la Draw Phase si no llegó otra); la End Phase que esperaba no sale: no llegaba a leerse.
      setShown(cue)
      setLeaving(false)
      setPending(null)
    } else if (cue?.settle) {
      setPending(cue)
    } else if (cue) {
      setShown(cue)
      setLeaving(false)
      setPending(null)
    }
  }

  // La que espera entra cuando pasa su rato sin que llegue otra y sin «Cambio de turno» delante: si hay una banda tuya a la vista, cambia de texto.
  useEffect(() => {
    if (!pending || turn) return
    const settle = window.setTimeout(() => {
      setShown(pending)
      setLeaving(false)
      setPending(null)
    }, PHASE_BAND_SETTLE_MS)

    return () => window.clearTimeout(settle)
  }, [pending, turn])

  useEffect(() => {
    if (!turn) return
    const leave = window.setTimeout(() => setTurnLeaving(true), TURN_BAND_HOLD_MS)

    return () => window.clearTimeout(leave)
  }, [turn])

  // La salida avisa al terminar (`onGone`); el reloj es sólo la red, y cuenta desde que empieza a salir: si el hilo principal se atrasa (al cambiar de turno, cuando la mesa se redibuja), los dos
  // plazos ya no pasan juntos y la banda no se va sin salida.
  useEffect(() => {
    if (!turnLeaving) return
    const gone = window.setTimeout(() => setTurn(null), TURN_BAND_MS - TURN_BAND_HOLD_MS)

    return () => window.clearTimeout(gone)
  }, [turnLeaving])

  // La de la fase cuenta desde que se ve: mientras está la del turno, espera (y se queda con la más nueva).
  const waiting = turn !== null
  useEffect(() => {
    if (!shown || waiting) return
    const leave = window.setTimeout(() => setLeaving(true), PHASE_BAND_HOLD_MS)

    return () => window.clearTimeout(leave)
  }, [shown, waiting])

  useEffect(() => {
    if (!leaving) return
    const gone = window.setTimeout(() => setShown(null), PHASE_BAND_MS - PHASE_BAND_HOLD_MS)

    return () => window.clearTimeout(gone)
  }, [leaving])

  // Antes de pintar: quien espera a la banda no ve ni un cuadro sin ella.
  const busy = turn !== null || shown !== null || pending !== null
  useLayoutEffect(() => {
    if (!busy) onIdle?.()
  }, [busy, cue, onIdle])

  // Mientras una carta grande ocupa el centro (`hold`), la banda espera montada e invisible (se funde; no se corta ni vuelve a entrar desde cero al soltarse), y su reloj sigue.
  const layer = useRef<HTMLDivElement>(null)
  const held = useRef(hold)
  useLayoutEffect(() => {
    if (held.current === hold) return
    held.current = hold
    if (!prefersReducedMotion()) play(layer.current, [{ opacity: hold ? 1 : 0 }, { opacity: hold ? 0 : 1 }], 200, { easing: EASE_OUT })
  }, [hold])
  const layerClass = cx(LAYER, hold && 'opacity-0')

  if (turn) {
    const fromLeft = turn.side === 'mine'

    return (
      <div ref={layer} aria-hidden="true" data-fx="banner" data-turn="" data-side={turn.side} className={cx(layerClass, TURN_HEIGHT)} style={PLACE}>
        <Band key={turn.key} fromLeft={fromLeft} leaving={turnLeaving} ms={250} onGone={() => setTurn(null)} className={cx(BOX, 'relative', BAND[turn.side])}>
          <TurnFace fromLeft={fromLeft} />
        </Band>
      </div>
    )
  }
  if (!shown) return null
  const fromLeft = shown.side === 'mine'

  return (
    <div ref={layer} aria-hidden="true" data-fx="banner" data-side={shown.side} className={cx(layerClass, HEIGHT)} style={PLACE}>
      <Band key={shown.side} fromLeft={fromLeft} leaving={leaving} ms={200} onGone={() => setShown(null)} className={cx(BOX, BAND[shown.side])}>
        <Arrive key={shown.key} fromLeft={fromLeft} ms={200} nudge="2rem" className={TEXT}>
          {nameOf(shown.phase)}
        </Arrive>
      </Band>
    </div>
  )
}
