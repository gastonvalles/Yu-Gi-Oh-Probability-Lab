import { Children, Fragment, isValidElement, useEffect, useId, type ReactNode } from 'react'

import type { SpectatorEnd } from '../../app/duel-spectator'
import type { Duelist } from '../../app/life-calculator'
import { t } from '../../i18n'
import { Button } from '../ui/Button'
import { cx } from '../ui/cx'
import { CloseButton } from '../ui/IconButton'
import { DuelMedal, type MedalTone } from './DuelMedal'

/** Cuánto dura el cartel de inicio en pantalla: lo justo para leerlo; no tapa la mesa (no recibe toques) ni espera a nadie. */
export const TURN_BANNER_MS = 2800

/**
 * El cartel del comienzo del duelo, en el medio de la pantalla y para los dos: una placa cuadrada con el 1 (violeta) o el 2 (lavanda) y, debajo, en una caja
 * con el borde del mismo color, si vas primero o segundo y qué sigue. Se va solo a los pocos segundos. Plano: sin degradados ni brillos.
 */
export function TurnOrderBanner({ first, rival, onDone }: { first: boolean; rival: string; onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, TURN_BANNER_MS)

    return () => window.clearTimeout(id)
  }, [onDone])

  const tone: MedalTone = first ? 'first' : 'second'

  return (
    <div aria-live="polite" data-testid="turn-banner" data-turn={first ? 'first' : 'second'} className="pointer-events-none fixed inset-0 z-65 grid place-items-center">
      <span aria-hidden="true" className="absolute inset-0 anim-banner-veil bg-background/80 motion-reduce:anim-none" />
      <div className="relative grid justify-items-center gap-4 px-6 text-center">
        <DuelMedal tone={tone} numeral={first ? '1' : '2'} className="mt-2" />
        <h2 className={cx('m-0 anim-banner-rise border-2 bg-background px-4 py-1.5 text-balance text-lead font-extrabold text-foreground motion-reduce:anim-none', first ? 'border-primary' : 'border-accent')}>
          {first ? t('duel.turnOrder.first') : t('duel.turnOrder.second')}
        </h2>
        <p className="m-0 anim-banner-rise text-body text-muted motion-reduce:anim-none">{first ? t('duel.turnOrder.firstHint') : t('duel.turnOrder.secondHint', { name: rival })}</p>
      </div>
    </div>
  )
}

type ResultTone = 'win' | 'lose' | 'draw'

/** El color del resultado, lo único que resalta del cartel: lima si ganaste, rojo si perdiste, lavanda si empataron (los de la placa, `DuelMedal`). */
const RESULT_TEXT: Record<ResultTone, string> = { win: 'text-info', lose: 'text-danger-soft', draw: 'text-accent' }
const RESULT_WORD = { win: 'duel.result.word.win', lose: 'duel.result.word.lose', draw: 'duel.result.word.draw' } as const
/** Lo que tarda cada letra de «Derrota» o «Empate» en deslizarse (`anim-letter-slide`) y hasta cuándo puede llegar la última: los 600 ms en que llegan los botones. */
const LETTER_SLIDE_MS = 300
const RESULT_IN_MS = 600
/** Cuándo sube el porqué y cuándo los botones (`anim-result-rise`, 300 ms): los botones terminan a los `RESULT_IN_MS`. */
const REASON_DELAY_MS = 200
const BUTTONS_DELAY_MS = 300
/** Cuándo arranca la letra `at` de `count`: cada 50 ms, o más juntas si son muchas, para que la última llegue a tiempo. */
const letterDelay = (at: number, count: number) => at * Math.min(50, (RESULT_IN_MS - LETTER_SLIDE_MS) / Math.max(1, count - 1))

interface ResultHeroProps {
  tone: ResultTone
  /** Cómo terminó, para el lector de pantalla (el nombre del cartel): a la vista lo dice la palabra («Victoria»). */
  title: string
  /** Por qué, en una línea debajo de la palabra. */
  reason: string
  note?: string | null
  /** `alertdialog` en el automático solo (nadie más decide), `dialog` en un duelo con otro. */
  role?: 'dialog' | 'alertdialog'
  /** La ✕ de salir del duelo. */
  onLeave?: () => void
  /** En vez de salir, la ✕ esconde el cartel y deja el campo solo («Ver el campo»; quien lo monta ofrece cómo volver a abrirlo). */
  onHide?: () => void
  /** Las secundarias: botones chicos (`Button` `sm` `fullWidth`, ícono y una o dos palabras), en la misma grilla que la principal. */
  actions?: ReactNode
  /** La principal, la última de la grilla (`primary` `sm` `fullWidth`). */
  primary?: ReactNode
  /** Fuera de la mesa (quien mira): tapa la pantalla (`fixed`); si no, la columna de la mesa (la portada de `PracticeMat`). */
  fixed?: boolean
}

/**
 * El final del duelo (Gastón, 2026-11-12: «debo poder ver el campo, todo debe estar centrado al medio, mostrar la vida no es necesario»; referencia: el VICTORY de Master Duel): un solo
 * bloque al medio del campo, sin velo ni hoja, en una banda opaca de lado a lado (Gastón: «debe tener un fondo horizontal con la X arriba a la derecha»): el campo se ve arriba y abajo.
 * La palabra del resultado enorme («Victoria», «Derrota», «Empate»: itálica, en el color del resultado, con contorno y resplandor blancos, quietos; «Victoria» cae como un golpe y las otras entran letra por letra, sólo
 * `scale`/`opacity`), el porqué debajo, la ✕ en la esquina de arriba a la derecha de la banda y las acciones en botones chicos iguales, de un renglón cada uno: dos por fila en lo angosto
 * y todos en una desde 36 rem (si son impares, en lo angosto la última va de lado a lado). Sin vidas: las dicen las chapas de la mesa. Recto (`mat-square`). El nombre del cartel es `title` («¡Ganaste!»). Lo usan los jugadores (con sus botones) y quienes miran.
 */
export function ResultHero({ tone, title, reason, note, role = 'dialog', onLeave, onHide, actions, primary, fixed = false }: ResultHeroProps) {
  const titleId = useId()
  // Cada botón en su celda (un fragmento de secundarias se abre).
  const buttons = Children.toArray([actions, primary]).flatMap((node) => (isValidElement<{ children?: ReactNode }>(node) && node.type === Fragment ? Children.toArray(node.props.children) : [node]))
  const close = onHide ?? onLeave
  const closeLabel = onHide ? t('duel.result.hide') : t('duel.bar.leave')
  const word = t(RESULT_WORD[tone])
  const letters = Array.from(word)

  return (
    // En la mesa (no `fixed`) sólo el bloque ataja toques (`data-cover-pass`: la portada de `PracticeMat` los deja pasar): ⚙, Pasos y deshacer se siguen tocando con el final abierto.
    <div role={role} aria-modal={fixed ? 'true' : undefined} aria-labelledby={titleId} data-testid="result-hero" data-tone={tone} {...(fixed ? {} : { 'data-cover-pass': '' })} className={cx('mat-square inset-0 z-65 grid place-items-center overflow-x-clip', fixed ? 'fixed' : 'pointer-events-none absolute')}>
      <h2 id={titleId} className="sr-only">
        {title}
      </h2>
      <section data-result-block="" className="pointer-events-auto @container relative grid w-full justify-items-center gap-2 px-2 pb-4 pt-11 @min-[36rem]:pt-4 [@media(max-height:50rem)_and_(max-width:39.999rem)]:gap-1.5 [@media(max-height:50rem)_and_(max-width:39.999rem)]:pb-3 [@media(max-height:50rem)_and_(max-width:39.999rem)]:pt-3">
        {/* La banda: de lado a lado, opaca y recta (detrás del texto y los botones no se ve ninguna carta); arriba y abajo, el campo. Se abre desde el medio (`band-in`). */}
        <span aria-hidden="true" data-result-band="" className="absolute inset-0 anim-band-in border-y border-border-subtle bg-background/95 motion-reduce:anim-none" />
        {close ? <CloseButton size="lg" aria-label={closeLabel} title={closeLabel} className="absolute right-1 top-1 z-10" onClick={close} /> : null}
        {/* La palabra: su tamaño, por el ancho que tiene («Victoria» entra en un renglón desde 360 px). En un celular bajo (menos de 800 px de alto y de 640 de ancho: el iPhone con las barras de Safari, el SE), más chica y sin el
            aire de arriba para la ✕: así el bloque queda en menos de un tercio del alto y el campo se sigue viendo. La ✕ queda encima (`z-10`) y la palabra, que es sólo de adorno, no ataja toques. */}
        <div aria-hidden="true" data-result-word={tone} className="@container pointer-events-none relative grid w-full place-items-center">
          <p
            className={cx(
              'm-0 whitespace-nowrap text-display font-extrabold uppercase italic leading-none tracking-tight [paint-order:stroke_fill] [-webkit-text-stroke:0.1875rem_var(--color-foreground)] text-shadow-[0_0_1.5rem_rgb(255_255_255/0.45)] @min-[21rem]:text-hit @min-[28rem]:text-hit-lg [@media(max-height:50rem)_and_(max-width:39.999rem)]:text-display',
              // Con «Efectos: Livianos», crece de 1,5 a 1 en 300 ms (`result-grow`); si no, «Victoria» cae como un golpe y «Derrota» o «Empate» entran letra por letra (Master Duel, sin alargar). Todo con `motion`.
              tone === 'win' && 'anim-result-slam',
              'fx-lite:anim-result-grow motion-reduce:anim-none',
              RESULT_TEXT[tone],
            )}
          >
            {tone === 'win'
              ? word
              : letters.map((letter, at) => (
                  <span key={at} data-result-letter="" className="inline-block whitespace-pre anim-letter-slide fx-lite:anim-none motion-reduce:anim-none" data-anim-delay={letterDelay(at, letters.length)}>
                    {letter}
                  </span>
                ))}
          </p>
        </div>
        {/* El porqué. */}
        <div className="relative grid w-full justify-items-center gap-0.5 px-12 text-center anim-result-rise motion-reduce:anim-none" data-anim-delay={REASON_DELAY_MS}>
          <p role="status" className="m-0 max-w-md text-balance text-body font-semibold text-foreground">
            {reason}
          </p>
          {note ? <p className="m-0 text-micro text-muted">{note}</p> : null}
        </div>
        {/* Los botones, todos del mismo ancho y alto y en un renglón (`whitespace-nowrap`: las columnas toman el ancho del texto más largo; en lo más angosto, con menos aire a los costados para que «Watch the replay» entre a 360 px). */}
        {buttons.length > 0 ? (
          <div className="relative mt-1 grid w-fit max-w-full grid-cols-2 gap-2 whitespace-nowrap @max-[28rem]:[&_button]:px-3 anim-result-rise motion-reduce:anim-none @min-[36rem]:auto-cols-fr @min-[36rem]:grid-flow-col @min-[36rem]:grid-cols-none" data-anim-delay={BUTTONS_DELAY_MS}>
            {buttons.map((button, at) => (
              <div key={at} className={cx('grid', buttons.length % 2 === 1 && at === buttons.length - 1 && 'col-span-2 @min-[36rem]:col-span-1')}>
                {button}
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  )
}

/** Con el final escondido (su ✕), el campo queda solo y al medio, chico, «Ver el resultado» lo vuelve a abrir. */
export function ResultPeek({ onOpen }: { onOpen: () => void }) {
  return (
    <div data-cover-pass="" className="pointer-events-none absolute inset-0 z-65 grid place-items-center">
      <span className="pointer-events-auto">
        <Button variant="secondary" size="sm" icon="trophy" onClick={onOpen}>
          {t('duel.result.show')}
        </Button>
      </span>
    </div>
  )
}

/** Cuánto se ve el cartel del final antes de volver al inicio (y, en un Match que sigue, antes de seguir mirando). */
export const WATCH_RETURN_MS = 8000
export const WATCH_NEXT_MS = 5000

/**
 * El final de lo que se mira, para un espectador: la placa (lima para el ganador, lavanda si empataron) con quién ganó y por qué. Cuando se terminó todo (un duelo suelto, o el
 * Match) vuelve solo al inicio a los pocos segundos (o ya, con el botón); si es un duelo de un Match que sigue, el cartel se va y se sigue mirando.
 */
export function WatchResultBanner({ end, nameOf, onLeave, onClose }: { end: SpectatorEnd; nameOf: (player: Duelist) => string; onLeave: () => void; onClose: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(end.over ? onLeave : onClose, end.over ? WATCH_RETURN_MS : WATCH_NEXT_MS)

    return () => window.clearTimeout(id)
  }, [end.over, onLeave, onClose])

  const winner = end.matchWinner ?? end.winner
  const title = winner === null ? t('duel.watch.end.draw') : end.matchWinner !== null ? t('duel.watch.end.matchWinner', { name: nameOf(winner) }) : t('duel.watch.end.winner', { name: nameOf(winner) })
  const why = end.loser === null ? t('duel.watch.end.drawReason') : end.reason === 'conceded' ? t('duel.watch.end.conceded', { name: nameOf(end.loser) }) : end.reason === 'time' ? t('duel.watch.end.time', { name: nameOf(end.loser) }) : t('duel.watch.end.life', { name: nameOf(end.loser) })
  const score = end.match ? ` ${t('duel.watch.end.score', { a: end.wins[0], b: end.wins[1] })}${end.over ? '' : ` ${t('duel.watch.end.next')}`}` : ''

  return (
    <div data-testid="watch-result" className="contents">
      <ResultHero
        fixed
        tone={winner === null ? 'draw' : 'win'}
        title={title}
        // La palabra dice «Victoria»: quién ganó, en la línea de abajo.
        reason={`${winner === null ? '' : `${title}. `}${why}${score}`}
        {...(end.over ? { note: t('duel.watch.end.back') } : {})}
        {...(end.over
          ? {
              primary: (
                <Button variant="secondary" size="sm" icon="home" fullWidth onClick={onLeave}>
                  {t('duel.watch.end.backNow')}
                </Button>
              ),
            }
          : {})}
      />
    </div>
  )
}
