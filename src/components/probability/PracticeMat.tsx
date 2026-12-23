import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { parseDerivedCardId } from '../../app/calculator-state'
import { frameKindOf } from '../../app/card-frame'
import { isRivalId, rivalCardOf } from '../../app/handtraps'
import { matEffects, type LandingTone, type MatEffects, type ShowcaseKind, type SpotlightKind } from '../../app/mat-effects'
import { opaqueOfForeign } from '../../app/mat-control'
import { SUPPORT_PLACE, asksHow, inMenuBlocks, menuPlaceOf, type MenuPlace } from '../../app/mat-menu-order'
import { isOpaqueId } from '../../app/mat-public'
import { EASE_IN_OUT, EASE_OUT, UI_ANIMATION_MS } from '../../app/motion'
import { useTween, type Tween } from '../../app/use-tween'
import { useTableCard } from '../../app/use-table-card'
import { DROP_MS, dropFrames } from '../../app/card-weight'
import {
  activeScales,
  allMatIds,
  type AttackTarget,
  banishItem,
  cardKindOf,
  describeMatSteps,
  type ControlOffer,
  fieldCards,
  freeTargets,
  holdAction,
  isForeignId,
  isToken,
  listBatchActions,
  listCardActions,
  listDropActions,
  locateCard,
  matReducer,
  monstersOnField,
  monsterZones,
  PHASES,
  pileAction,
  placedAt,
  playType,
  randomSeed,
  replayMat,
  TOKEN_KIND,
  withPendulumUp,
  type MatAction,
  type MatCardKind,
  type MatMenuItem,
  type MatPhase,
  type MatPile,
  type MatSpot,
  type MatState,
  type MatTarget,
  type Placed,
} from '../../app/practice-mat'
import { growHand, handFloor, handInset, mergeHandOrder } from '../../app/practice-hand-layout'
import { animationsOf, flying, ownTransform } from '../../app/motion'
import { playFrames, type Playing } from '../../app/play-frames'
import { comboBranches, comboCardIds, createSavedCombo, normalizeNote, readSavedCombos, renameSavedCombo, setComboNote, stepBranchesOf, writeSavedCombos, type ComboExtras, type SavedCombo } from '../../app/saved-combos'
import { shareComboLink, toSavedCombo, type SharedCombo, type ShareResult } from '../../app/combo-share'
import { DESKTOP_AUTO_CHROME_REM, DuelRailsContext, RAILS_CHROME_REM, RAILS_SIDE_RESERVE_PX, fieldZoom, matSpot, railsFit } from '../../app/duel-rails'
import type { Activity, Marks } from '../../app/duel-protocol'
import type { AutoLink, PickStat } from '../../app/auto/ask-ui'
import type { TallyView } from '../../app/auto/tally'
import type { AutoCardSheetProps } from '../auto/AutoPanel'
import { NO_FIELD_STATS, fieldStatsOf, printedStat } from '../../app/field-stats'
import { whyNotResume } from '../../app/auto/resume'
import { duelStepFrames, sameStepTurn, type StepTurn } from '../../app/duel-step-turns'
import { playSfx } from '../../app/sfx'
import { setDuelFullscreen } from '../../app/duel-fullscreen'
import { shuffleDeck, shuffleHand, shuffling } from '../../app/shuffle-fx'
import { FIRST_DEAL_MS, NEXT_DEAL_MS } from '../../app/deal-flight'
import { FLIGHT_MS, LANDING_AT, cardPose, useCardFlights } from '../../app/use-card-flights'
import { activateAt, arrivals, impactOn, leaveAt, sacrificeAt, shakeOf, spellTrapOf, type ArrivalTone } from '../../app/field-impact'
import { burstReplaces, playSummonArt, summonArtFits, summonArtOn } from '../../app/summon-art'
import { PENDULUM_HOLD_MS, arrivalToneOf, entranceAllowed, entranceOf, landingToneOf, playEntrance, playPendulum, surePendulum, type Scene, type SummonCard } from '../../app/summon-entrance'
import { useMatView } from '../../app/mat-view'
import { useMatPanels } from '../../app/mat-panels'
import { useElementFits } from '../../app/use-element-width'
import { DESKTOP_DECK_BUILDER_MEDIA_QUERY, DUEL_DETAIL_DOCK_MEDIA_QUERY, PHONE_LANDSCAPE_MEDIA_QUERY, useMediaQuery } from '../../app/use-media-query'
import { useSafeSides } from '../../app/use-safe-sides'
import { useEscapeKey } from '../../app/use-overlay'
import { Presence } from '../../app/use-presence'
import { showToastMessage } from '../../app/use-toast-message'
import type { CardTextHighlight } from '../../app/card-text'
import { cardEffectMapLoaded, getCardEffectFacts, loadCardEffectMap, loadCardEffects } from '../../app/card-effect-data'
import { LIMIT_FACTS, activationFacts, cardEffects, countableEffects, effectChoices, effectKey, limitKey, spellTrapActivation, type Activation } from '../../app/mat-assistant'
import { repeatedTurnRule } from '../../app/turn-rules'
import { describeRange, matPendulumRange, pendulumCandidates, pendulumLevel, rangeFit } from '../../app/pendulum-range'
import { usePracticeSounds } from '../../app/use-practice-sounds'
import { useWakeLock } from '../../app/use-wake-lock'
import { useMatDrag, type MatDragSource, type MatDropTarget } from '../../app/use-mat-drag'
import type { MatSession } from '../../app/use-mat-session'
import { t } from '../../i18n'
import type { ApiCardReference, GlowKind, PatternKind } from '../../types'
import { fetchCardsByIds } from '../../ygoprodeck'
import { CardArt } from '../CardArt'
import { CardDetailOverlay } from '../card-detail/CardDetailOverlay'
import { DuelMascot } from '../mascot/Mascot'
import { Button } from '../ui/Button'
import { ConfirmDialog } from './ConfirmDialog'
import { SheetHost } from '../ui/BottomSheet'
import { cx } from '../ui/cx'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { Modal } from '../ui/Modal'
import { ResizeHandle } from '../ui/ResizeHandle'
import { AttackFx, AttackTrail, measureStrike, type Strike, type StrikeSpec } from './AttackFx'
import { CardSheet } from './CardSheet'
import { AskWhy } from '../duel/AskWhy'
import { PhaseBand, type PhaseCue } from '../duel/PhaseBand'
import { artOfDrawId } from '../duel/duel-art'
import { THEIR_HAND, THEIR_HAND_CARDS, TheirHandSize } from '../duel/their-hand'
import { LANDSCAPE_SEAT, PHONE_DUEL_BAR, PHONE_DUEL_BOTTOM, landscapeDuelLayout, matDuelLayout, phoneFieldStyle } from './compact-field'
import { stepTone } from './step-tone'
import { CardBack, CardMenu, LayerBackContext, NoPlays, PILE_TITLES, PileStripContext, PileViewer, PileYieldContext, PlayTag, SaveComboDialog, type MenuItem } from './MatDialogs'
import { FieldArt, fieldArtSrc, MatScene, PickMarks } from './MatArena'
import { PhaseRow } from './PhaseRow'
import { MAT_BAR_ROW, MatBarActions, MatExitButton, MatReplayContext, MatRulesContext, MatSaveContext, MatSideContext } from './MatBarActions'
import { RulesPill, type RulesSummary } from './RulesPill'
import { ShellMenuButton } from '../shell/ShellMenu'
import { AttackMark, CARD_HOVER, ChainBadge, DUEL_GLOW, FX_CARD, FxFrame, HOLD_PRESS, LandingBurst, MATERIAL_MARK, SPOTLIGHT_TONE, landingDelay, SolveGlow, Spotlight, SpotlightSwap, StatTag, TallyChip, TargetMark, VOIDED_ART, chainLinkLabel, fxVars, pickStatLabel, statLabel, tallyLabel } from './MatFx'
import { cardIdOfDrawId } from './practice'
import { PracticeHand, type HandCardData } from './PracticeHand'
import { PendulumPicker, type PendulumPickCard } from './PendulumPicker'
import { PracticeMatPanel, SharedComboBar } from './PracticeMatPanel'
import { useComboScene } from './combo-scene'
import { ReplayVideoDialog } from '../replays/ReplayVideo'
import { createPanelSteps } from './panel-steps'
import { ReplayBar, ReplayTimeline, ReplayTransport, type ReplayMark, type ReplaySpeed } from './ReplayBar'
import { RivalHandStrip } from './RivalHandStrip'
import { UndoChip, useUndoPlay, type UndoPlay } from './UndoChip'
import { PILE_TOP, PileStack } from './PileStack'
import { MaterialCount, MaterialStack } from './MaterialStack'
import { CARD_BACK, CARD_BACK_URL, DECK_LAYERS, FX_RGB, glowFrame } from './practice-styles'
import { glowOf, pileGlowOf, pileLinksOf, type ChainBadgeData, type ChainMedal } from '../../app/card-glow'

export interface MatCard {
  name: string
  apiCard: ApiCardReference | null
  /** Imagen propia, para lo que no es una carta del deck (la ficha). */
  art?: string
}

/**
 * El duelo por enlace en la mesa: el campo del rival (dos filas espejadas arriba del propio, con sus áreas `t…`), lo que va arriba de todo
 * (la barra con los puntos de vida y la mano del rival) y la carta del rival que ocupa una Zona Extra compartida. En un duelo no hay mano nueva
 * ni combos guardados, y la mascota no se sienta en el campo. Lo arma la pantalla del duelo: la mesa no sabe nada de la red.
 */
/** El aire entre el campo y la mano (`gap-2`) y el que la mano deja sobre sus cartas (`TOP_ROOM` de `PracticeHand`): la mano sube la primera distancia y queda separada del campo por la segunda. */
export const MAT_GAP = 8
const HAND_TOP_ROOM = 8
/** Escritorio: cuánto se separa del campo la mano del rival (arriba). Las manos nunca tapan el campo (Gastón, 2026-10-19: «ya no quiero que las cartas tapen la mesa nunca»). */
export const DESKTOP_HAND_GAP = 8
/**
 * El duelo automático desde 1101 px (sin laterales): la mano del rival sube al medio de la barra, que está vacío (la flecha a la izquierda; los íconos y el turno a la derecha), y su chapa queda
 * junto a sus íconos. Con eso, la casilla de ~100 px a 1440 × 900 entra sin scroll.
 */
const DESKTOP_AUTO_RISE = 58
/**
 * Su casilla crece con el alto que queda (sin línea bajo el campo): lo que deja el alto sin la barra, la mano del rival (menos lo que sube), tu mano (`DESKTOP_AUTO_HAND`) y la fila de abajo
 * (24,95 rem), y nunca más de lo que entra a lo ancho de la columna del medio (`cqw` de su caja, `@container`: con el detalle y los pasos a los costados no queda mucho).
 */
const DESKTOP_AUTO_CELL = `max(3rem, min(12rem, calc((100dvh - ${DESKTOP_AUTO_CHROME_REM}rem) / 5), calc((100cqw - 3rem) / 6.3714)))`
/** Y su mano: un poco más chica que la de los otros duelos de escritorio (100 px), para que la casilla crezca; es su presupuesto de alto, y crece sólo con lo que sobra debajo (`growHand`). */
export const DESKTOP_AUTO_HAND = 80
/** Celular: cuánto se separan las manos del campo (la del rival sube, la tuya baja) sin moverlo: se corren con `transform` y `margin` de un elemento absoluto, que no cambian el alto de lo que se centra. */
const MOBILE_HAND_GAP = 14
/** Acostado, el aire de arriba y abajo de las columnas de los costados (el de `landscapeDuelLayout`). */
const SIDE_EDGE = 8
/**
 * Repasando un combo con el replay partido (celular sin fila de abajo): tu mano al 72 %, desde su borde de arriba y 10 px más cerca del campo, entera arriba de los botones (48 px). Es una
 * transformación: no cambia el alto del grupo que se centra, así que el campo no se mueve al entrar ni al salir del repaso. Medido a 360 × 640–430 × 932: las cartas terminan 4–6 px arriba de los botones.
 */
const REVIEW_HAND: CSSProperties = { transform: 'translateY(4px) scale(0.72)', transformOrigin: '50% 0' }
/** Con el replay partido, el campo y tu mano suben lo que mide la línea de tiempo (44 px, pegada a los botones: sus pastillas ya llevan aire): ella pasó de arriba (debajo del aviso) a abajo, debajo de los botones. También es una transformación. */
const REVIEW_LIFT = '-translate-y-11'

const onResize = (listener: () => void) => {
  window.addEventListener('resize', listener)
  return () => window.removeEventListener('resize', listener)
}
const screenSize = () => `${window.innerWidth}x${window.innerHeight}`

/** Lo menos que mide de alto una carta del cartel de la pregunta (`--prompt-art`): antes que cortarla se achica hasta acá (con menos lugar que eso, recién ahí su cuerpo se desplaza). */
const PROMPT_ART_MIN_PX = 32

export interface DuelMatLink {
  /** Las áreas de la grilla con los dos campos. */
  areas: string
  /** Las casillas del rival (zonas, pilas y su Banish en el medio), ya con su `gridArea`. */
  opponent: ReactNode
  /** La carta del rival que ocupa, vista desde acá, la Zona Extra `index` (0 = izquierda); null si no hay. */
  sharedZone: (index: number) => ReactNode
  /** Arriba del campo: la barra del duelo (y, en escritorio, la mano del rival, en el centro de su fila). */
  header: ReactNode
  /** La mano del rival en el celular: pegada arriba del campo (no en la barra), así las dos se quedan juntas cuando sobra alto. */
  rivalHand?: ReactNode
  /** Los monstruos del rival en el campo (con el id que él les dio) y dónde están: a cuáles se puede atacar. */
  attackTargets: ReadonlyArray<{ id: string; zone: 'mz' | 'emz'; index: number; faceDown: boolean }>
  /** id que dio el rival → carta real, de lo que ya mostró: así se nombra a quien se ataca. */
  foreignKnown: Readonly<Record<string, string>>
  /** Lo propio del duelo que va abajo, en la fila de tus vidas (los diálogos de la moneda, el dado y los juegos). */
  tools: ReactNode
  /** Lo que el + ofrece además de la ficha y los contadores en un duelo (la moneda, el dado y los juegos): cada uno abre lo suyo. */
  plusItems?: ReadonlyArray<{ label: string; onSelect: () => void }>
  life: ReactNode
  /** Escritorio sin laterales: las vidas del rival en la esquina de arriba a la derecha del campo, encima de su borde y al costado de su mano (lámina 07). En el celular van en la barra (`header`). */
  corner?: ReactNode
  /**
   * Escritorio: la botonera redonda (`AutoDock`), abajo a la derecha, en la fila de abajo de la mano; con ella, tus vidas (`life`) van a la izquierda de esa fila, en la esquina opuesta a las del
   * rival (como en Master Duel).
   */
  dock?: ReactNode
  /** El cartel de lo que el rival avanzó (una fase suya, o que empieza tu turno); cambiar `key` lo vuelve a mostrar. */
  notice?: { key: number; phase: MatPhase; who?: string; label?: string }
  /** El texto del cartel cuando terminás tu turno (volvés de la End Phase a la Draw Phase) y pasa al rival ("Turno de Ana"). */
  rivalTurnLabel: string
  /** La fase del duelo, igual para los dos (la de quien tiene el turno), y si el turno es tuyo: sólo quien tiene el turno cambia de fase. */
  phase: MatPhase
  myTurn: boolean
  /**
   * Lo que el rival acaba de hacer y se avisa (su ataque): un cartel arriba con `caption` y la espada de su monstruo (`attackerId`, el id que él le dio) a tu carta
   * (`targetId`, tu id real) o, sin `targetId`, a tu barra de vida; cambiar `key` lo vuelve a mostrar.
   */
  announcement?: { key: number; caption: string; attackerId: string; targetId?: string }
  /**
   * Lo que el rival acaba de hacer y se anima (activar, mostrar, declarar o marcar una carta, invocar, mandar cartas al cementerio, al destierro, a la mano o al deck…), como en un combo
   * guardado: las cartas (con el id que él les dio y su arte, o de dorso si no las mostró) grandes en el centro y `caption` arriba, que dice qué pasó. Cambiar `key` lo vuelve a mostrar.
   */
  rivalEffect?: { key: number; kind: SpotlightKind | ShowcaseKind; /** Sólo va al registro: no se dibuja en el centro (el cementerio y el destierro). */ quiet?: true; cards: ReadonlyArray<{ id: string; art: string | null; name?: string }>; flip?: boolean; caption: string; /** Lo mismo sin el nombre de la carta (quién y qué hizo): lo que se dice arriba de la carta grande cuando su imagen ya la muestra. */ brief?: string; linger?: boolean; /** La carta que el rival sumó a su mano sin robar (su id real): el detalle de la izquierda se queda en ella hasta que se toque otra. */ peekId?: string; /** El efecto que activó, si eligió uno entre varios: cuándo se activa («Efecto 2 · When…») y qué hace, **textual**, para que quien tiene que decidir si responde lo lea. */ detail?: { lead: string; text: string } }
  /** Lo que el rival marcó como objetivo de mi lado (con mis ids reales): sus cartas y pilas enteras, la mano incluida, llevan la mira igual que lo que marqué yo. */
  marksOnMine?: Marks
  /** Mis cartas con las que podés hacer algo ahora (activar, invocar, colocar un monstruo, atacar, responder, elegir): brillan en celeste (`can` de `app/card-glow.ts`), y la pila que tenga una adentro, también. */
  respond?: ReadonlySet<string>
  /** Las cartas de mi mano con un efecto que se puede activar ahora (también en `respond`): su borde brilla en amarillo (`ready` de `app/card-glow.ts`). */
  ready?: ReadonlySet<string>
  /** Mis monstruos que pueden atacar ahora (también en `respond`): llevan la espada (`AttackMark`). */
  attack?: ReadonlySet<string>
  /** Mi monstruo que ataca mientras elijo a quién (duelo automático): el aro rojo (`aim`) y, con el mouse sobre un objetivo, la estela hasta él (`AttackTrail`). */
  aim?: string
  /** El ataque del rival mientras le puedo responder (duelo automático): la estela de su monstruo (`attackerId`, su id) a mi carta (`targetId`) o, sin ella, a mis vidas. */
  rivalAim?: { attackerId: string; targetId?: string }
  /** Mis cartas cuyo efecto se está activando o resolviendo (los eslabones de la cadena, paso a paso): brillan en ámbar (`act`), y la pila que tenga una adentro, también. */
  act?: ReadonlySet<string>
  /** Mis cartas cuyo eslabón se está resolviendo ahora (`solvingOf`, #70): su luz ámbar crece (`SolveGlow`) y las otras de `act` esperan con el aro quieto. */
  solving?: ReadonlySet<string>
  /** Mis cartas que están en la cadena a la vista, con sus eslabones (`linksOf` de `app/card-glow.ts`): llevan la insignia «CL1», «CL2»… en la carta o en la pila donde estén ahora. */
  links?: ReadonlyMap<string, ChainBadgeData>
  /** Los medallones de la cadena al resolver, por lugar (`medalsOf`: `mz:0`, `st:2`, `field`, `gy`, `deck`, `hand`…): van donde se activó cada eslabón, aunque la carta se haya ido. */
  medals?: ReadonlyMap<string, readonly ChainMedal[]>
  /** Lo que hay que contestar ahora (la pregunta del rival de pasar de fase): va en el medio de la mesa, centrado en su columna y encima del campo, sin fondo que la tape ni empujar nada. */
  prompt?: ReactNode
  /** La cadena en grande (duelo automático: `ChainStage`), en todos los anchos una capa centrada sobre el campo (en escritorio, sobre la columna del medio) que deja pasar los toques. */
  chain?: ReactNode
  /** Lo de la línea en el celular (`DuelLine`): un aviso o un pedido del rival, que flota debajo de la barra (sobre la mano del rival) sólo mientras está. Sin nada, no se pasa. */
  line?: ReactNode
  /** Lo que se está señalando de mi lado (el rival, o yo): una carta mía o una pila; late un rato. */
  pointed?: { card?: string; pile?: MatPile } | null
  /** Señalar una carta mía a la vista en el campo (se ve en las dos pantallas un rato; no es una jugada). */
  point?: (id: string) => void
  /** La mesa del rival (con ids opacos) y el arte de lo que mostró: sus cartas vuelan de un lugar a otro (al cementerio, a la mano, al campo…) como las propias. */
  rivalFlights?: { state: MatState; artOf: (id: string) => string | null; action?: MatAction }
  /** Cuenta las veces que el rival tocó su deck o sumó una carta a su mano: cada vez que sube, su deck y su mano se barajan a la vista. */
  rivalShuffle?: number
  /** Cuenta las veces que un efecto barajó tu mano (duelo automático): cada vez que sube, tu mano se baraja a la vista (no es una jugada: ni Pasos ni replay). */
  handShuffle?: number
  /** Lo mismo con la mano del rival: sólo el gesto, sin su deck ni el orden nuevo. */
  rivalHandShuffle?: number
  /** Pedí volver atrás la última jugada de la mesa y espero que el rival la permita: Deshacer queda apagado hasta que conteste. */
  undoPending?: boolean
  /** Hay una jugada que deshacer: la última de la mesa, sea mía o del rival (sin esto, vale la cuenta de mis jugadas). */
  undoAvailable?: boolean
  /** La última jugada de la mesa cambió de manos un monstruo (la otra mesa ya la completó): no se deshace. */
  undoBlocked?: boolean
  /**
   * Los duelos hasta 1100 px, celular y tableta (sin efecto en escritorio): la chapa del rival va en la barra (`header`) y tu fila de abajo lleva tu chapa a la izquierda; no hay `corner`. Deshacer, «Pasos y combos» y `dock` van abajo a la
   * derecha (`matDuelLayout` mide la mesa) y lo que falta elegir, sobre el borde de abajo de tu mano; el replay se parte (la línea de tiempo arriba, `MatReplayContext`; los botones abajo).
   */
  scoreInHeader?: boolean
  /** «Jugar solo automático»: tu última activación, mientras se puede deshacer y dura su aviso (`UndoChip`, en la fila de abajo; tocarlo es `onUndo`). */
  undoPlay?: UndoPlay | null
  /** A quién se le puede dar el control de un monstruo y si tiene dónde ponerlo. */
  control?: ControlOffer
  /** En qué turno del duelo van los dos juntos (`duelTurnNumber`): con él el asistente sabe si una activación es del mismo turno. Sin duelo, el turno de la mesa. */
  turnNumber?: number
  /** Qué Zonas Extra ocupa el rival, cada una por su número (la 0 suya es la 1 de acá): una que ocupa él no se puede usar, ni la otra si ya hay un monstruo propio en una. */
  rivalEmz: readonly boolean[]
  /** Una capa que tapa toda la mesa (el duelo en pausa): nada de lo de abajo se toca mientras está. */
  cover?: ReactNode
  /** Un panel fijo a la derecha de la mesa, sólo en escritorio (el chat): la mesa le deja 20rem (o lo que se le dé arrastrando su borde, como al de los pasos de la práctica). */
  aside?: ReactNode
  /**
   * «Jugar solo automático»: el panel de la práctica, «Pasos | Combos» (la cinta del núcleo, guardar y repasar combos, las salidas de la mano), a la derecha en escritorio
   * y en una hoja en el celular, que se abre con su botón abajo a la derecha (donde va el chat en el duelo por enlace). Sin esto (el duelo por enlace), no hay pasos ni combos.
   */
  steps?: boolean
  /** Los duelos automáticos: en qué turno del duelo (y de quién) pasó cada jugada tuya (`stepTurns`); la lista de pasos numera los turnos con las dos mesas, no sólo con la tuya. */
  stepTurns?: ReadonlyMap<MatAction, StepTurn>
  /** Un panel fijo a la izquierda de la mesa, sólo en pantallas anchas (`DUEL_DETAIL_DOCK_MEDIA_QUERY`: el detalle de la carta que se tocó): la mesa le deja 20rem (o lo que se le dé arrastrando su borde) y no se mueve cuando cambia. */
  detail?: ReactNode
  /** Se hizo click en una carta tuya (de la mano, del campo o de un visor de pila): `detail` la muestra y queda fija hasta un click afuera o en otra carta. */
  onPeek?: (peek: { name: string; card: ApiCardReference | null }) => void
  /** Se pasó el mouse por una carta tuya (de la mano o del campo): `detail` la muestra mientras no haya otra fija por un click. */
  onHover?: (peek: { name: string; card: ApiCardReference | null }) => void
  /** Lo mismo con una carta del rival a la vista (su id opaco, el que él le dio): de ahí sale lo que muestra `detail` si él la mostró. */
  onRivalHover?: (id: string) => void
  /** Se está eligiendo un efecto en el menú (pasar el mouse por una opción): el pedazo del texto de esa carta que `detail` tiene que resaltar; `null` al irse o al cerrar el menú. */
  onHighlight?: (highlight: CardTextHighlight | null) => void
  /** Lo que estoy haciendo y el rival tiene que ver (mirar mi deck, mi Extra Deck, mi cementerio o lo desterrado; elegir cómo jugar una carta); `null` si nada. Se llama sólo cuando cambia. */
  onActivity?: (activity: Activity | null) => void
  /** Hay un cartel de fase o de «Cambio de turno» en curso (`PhaseBand`), antes de pintar y cada vez que cambia: el automático no deja jugar ni pregunta mientras tanto. */
  onBanding?: (busy: boolean) => void
  /** Hay una entrada larga en curso (una Invocación del Extra Deck o Ritual, `summon-entrance.ts`): nada sigue hasta que termina, ni las fases. */
  onEntering?: (busy: boolean) => void
  /** La mesa se monta sobre una partida ya contada (volver a ella): la mano con la que arranca ya estaba repartida y no se baraja ni se reparte; una mano nueva después, sí. */
  dealt?: boolean
  /** El visor de las pilas del rival (`rivalViewer`) está abierto: el de la mesa se cierra, porque los dos van en el mismo lugar. */
  rivalViewing?: boolean
  /** El reloj de turnos: en la fila del medio, a la izquierda de la Zona Extra (la casilla `p1`). */
  clock?: ReactNode
  /** Duelo automático (#71): lo que se dibuja encima de las casillas, con su `gridArea` (las zonas anuladas y las fichas de los equipos, `FieldMarks`). */
  marks?: ReactNode
  /** Duelo automático: las restricciones que rigen sobre vos (un chip que muestra sus textos), en la casilla `p3`, a la derecha del botón de las fases. */
  limits?: ReactNode
  /** El duelo automático: las jugadas las decide el núcleo de reglas y la mesa sólo contesta sus preguntas (los menús, las casillas y las cartas que ofrece); nada se arrastra, se mantiene ni se despacha. */
  auto?: AutoLink
  /**
   * El duelo automático: su ficha de una carta (todas las jugadas, sin submenús; `AutoPanel`), en lugar de `CardSheet` y `CardMenu`, que siguen siendo los de la mesa manual. Las fases son `PhaseRow` en los dos. Los
   * trae la pantalla del automático: la mesa no importa sus piezas (el modo automático entra por `lazy`, `auto-isolation.test.ts`).
   */
  menus?: { Card: ComponentType<AutoCardSheetProps> }
  /** El duelo automático tiene una pregunta abierta en un cartel de abajo (`AutoPanel`): en el celular gana ella, y la ficha y el visor de una pila ceden sin cerrarse. */
  asking?: boolean
  /** «Jugar solo automático»: lo que un combo guardado hasta el paso `count` suma del duelo (el campo del rival y la cadena, sólo si hacen falta: `comboExtrasFromAuto`). */
  comboExtras?: (count: number) => ComboExtras
}

interface PracticeMatProps {
  session: MatSession
  state: MatState
  /** Las cartas del deck actual por id de copia ("card-123-2"). */
  cardsById: ReadonlyMap<string, MatCard>
  deckName: string
  onDispatch: (action: MatAction) => void
  onUndo: () => void
  onSeek: (step: number) => void
  /** Cargar un combo guardado para repasarlo; `at`, parado en ese paso (el salto de una rama), si no, en la mano inicial. */
  onLoadCombo: (combo: SavedCombo, at?: number) => void
  onNewHand: () => void
  /** Volver a la pantalla de antes (Jugar): sin esto la práctica no tiene salida más que el menú. Sólo en la práctica (el duelo trae la suya en su barra). */
  onExit?: () => void
  /**
   * «Seguir en automático» (el ⋯ de la práctica, con la beta encendida): la mesa de ahora sigue contra el núcleo. Se ofrece apagado, con el porqué, fuera de un punto limpio
   * (`whyNotResume`); tocarlo pide confirmar (lo del turno en curso se reinicia). Sin esto, no se ofrece.
   */
  onAuto?: (state: MatState) => void
  /** Las salidas y problemas de la mano inicial (aparece cuando terminó de repartirse): en escritorio, abajo del panel lateral; en el celular, lo que abre la píldora de la barra (`RulesPill`). */
  footer?: ReactNode
  /** El resumen del `footer` que dice esa píldora; sin él, en el celular no hay píldora. */
  footerSummary?: RulesSummary | null
  /** Cartas (por id) que brillan: las que cumplen la salida o el problema tocado. */
  highlighted?: ReadonlySet<string>
  highlightKind?: PatternKind | null
  /** Mano sin salida: las cartas de la mano se ven grises. */
  muted?: boolean
  /** Es un duelo por enlace: el campo del rival arriba del propio. */
  duel?: DuelMatLink
  /** El detalle fijo a la izquierda de la mesa, sólo en pantallas anchas (`DUEL_DETAIL_DOCK_MEDIA_QUERY`), para la práctica: en un duelo lo trae `duel.detail`. */
  detail?: ReactNode
  /** Se hizo click en una carta de la mesa (de la práctica): `detail` la muestra y queda fija. En un duelo es `duel.onPeek`. */
  onPeek?: (peek: { name: string; card: ApiCardReference | null }) => void
  /** Se pasó el mouse por una carta de la mesa (de la práctica): `detail` la muestra mientras no haya otra fija. En un duelo es `duel.onHover`. */
  onHover?: (peek: { name: string; card: ApiCardReference | null }) => void
  /** El pedazo del texto que `detail` resalta mientras se elige un efecto (en la práctica; en un duelo es `duel.onHighlight`). */
  onHighlight?: (highlight: CardTextHighlight | null) => void
  /** En un duelo, el visor de las pilas del rival (lo maneja la pantalla del duelo): va en el mismo lugar que el de la mesa. */
  rivalViewer?: ReactNode
  /** Un combo abierto desde un enlace (`#combo=…`): la mesa lo repasa y arriba ofrece guardarlo (`onSaved`: ya está en la lista) o cerrarlo. Estable (`useMemo`): la mesa es `memo`. */
  shared?: { combo: SharedCombo; onSaved: () => void; onClose: () => void } | undefined
}

/** Fuentes de arrastre que no son cartas: el tope del deck y la ficha. */
const DECK_TOP = 'deck-top'
const NEW_TOKEN = 'new-token'

/** La ficha se dibuja con la "Sheep Token" de YGOPRODeck, del mismo lugar de donde vienen las imágenes de todas las cartas. */
const TOKEN_ART = 'https://images.ygoprodeck.com/images/cards_small/73915052.jpg'
// El nombre se arma al leerlo (no al cargar el módulo): así sale en el idioma activo.
const TOKEN_CARD: MatCard = { get name() { return t('practice.token.name') }, apiCard: null, art: TOKEN_ART }
const UNKNOWN_CARD: MatCard = { get name() { return t('practice.card.unknown') }, apiCard: null }
/** Cuántas veces se pide una carta que no es del deck antes de darla por perdida, y cuánto se espera entre una y otra. */
const FETCH_ATTEMPTS = 3
const FETCH_RETRY_MS = 4000
/** Una carta del rival que todavía no mostró (el objetivo de un ataque a un monstruo boca abajo). */
const RIVAL_MONSTER: MatCard = { get name() { return t('practice.attack.rivalMonster') }, apiCard: null }
const EMPTY_IDS: ReadonlySet<string> = new Set()

/**
 * El borde de una casilla vacía: una línea fina **blanca** (`field-line`, como el campo de referencia: Gastón, 2026-10-19) y **sin relleno**: la casilla es transparente y se ve el fondo de la mesa
 * (Gastón, 2026-11-10: «el fondo del campo transparente»). Todas las casillas son iguales —las tuyas, las del rival, las pilas y las Zonas Extra—: el dueño lo dice el color del conteo de una pila
 * (el número de una pila, `PileBadge`, es sólo un número) y el color queda para lo que pasa (elegir, soltar una carta).
 */
const CELL_LOOK = 'border border-solid border-field-line/50 min-[1101px]:border-field-line/55' // al 55 % en escritorio: 3:1 contra el punto más claro de su remolino (scripts/remolino/medir.mjs)
/** Las zonas del centro no se dibujan con el borde de su casilla cuadrada sino con las líneas de la carta (`ZoneLines`, como el tapete): el borde queda invisible (y se enciende al elegir o soltar una carta). */
const CELL_LOOK_MONSTER = 'border border-solid border-transparent'
const CELL_LOOK_SPELL = CELL_LOOK_MONSTER

/**
 * Lo que tiene toda casilla del campo o de una pila: su borde y velo (ver `CELL_LOOK`); se enciende con una carta arrastrada encima y se resalta cuando se está eligiendo.
 * La forma va aparte: ver `CELL`, `CELL_MONSTER` y `CELL_SPELL`. El borde y el resplandor se encienden de una (sin transición: el color de un borde y una sombra corren en el hilo
 * principal en cada cuadro, justo mientras se arrastra); el relleno sí se funde.
 */
const cellLook = (look: string = CELL_LOOK) => [
  'relative min-w-0 transition-[color,background-color] duration-150',
  look,
  // Con una carta arrastrada encima: borde parejo, relleno y resplandor **ámbar** (el color de lo que se toca: sobre el fondo violeta de la mesa, el violeta no se distinguía; Gastón, 2026-10-20).
  'data-[over=true]:border-solid data-[over=true]:border-info data-[over=true]:bg-none data-[over=true]:bg-info/22 data-[over=true]:shadow-[0_0_0_2px_rgb(var(--info-rgb)/0.6),0_0_24px_rgb(var(--info-rgb)/0.5),inset_0_0_18px_rgb(var(--info-rgb)/0.3)]',
  // Una zona que se puede elegir: relleno ámbar claro y, encima, las esquinas y el rombo de `PickMarks` (las marcas de un visor).
  'data-[pick=true]:cursor-pointer data-[pick=true]:border-solid data-[pick=true]:border-info/55 data-[pick=true]:bg-none data-[pick=true]:bg-info/14 data-[pick=true]:hover:bg-info/26',
  'data-[chosen=true]:bg-none data-[chosen=true]:bg-info/40',
].join(' ')

/**
 * La zona de campo y las pilas (las columnas de los costados): del tamaño justo de una carta, que nunca se acuesta. Son angostas (38 px en un celular chico): el área que se toca crece 4 px a cada lado
 * (`before`, justo hasta la casilla vecina, que está a 4 px) sin agrandar lo que se ve.
 */
// El duelo del celular (`phoneDuelLayout`, el campo lleva `data-phone`) cambia las medidas por variables que pone el campo: las casillas del centro con forma de carta (`--zone-aspect: auto`, el
// alto de la fila), las pilas del ancho de su columna y centradas en la fila, y la carta de adentro de `--field-card` × `--field-card-h`, centrada (`--field-card-top`). Sin ellas, como siempre.
export const CELL = `aspect-[421/614] max-sm:w-[var(--pile-width,68.57%)] max-sm:justify-self-center in-data-phone:w-[var(--pile-width,68.57%)] in-data-phone:justify-self-center [align-self:var(--pile-align,auto)] before:absolute before:-inset-1 ${cellLook()}`
/**
 * Las zonas del centro (monstruos, Mágicas y Trampas, Zonas Extra) son cuadradas, del lado largo de una carta: la carta entra parada (el alto de la casilla)
 * o acostada en defensa (el ancho de la casilla) con el mismo tamaño y sin salirse, así que dos cartas en defensa vecinas no se pisan ni se achican. En el duelo del celular tienen forma de carta y
 * la carta en defensa pisa hasta 11 px de cada vecina (Gastón, 2026-11-12: es el precio de cartas más grandes).
 */
export const CELL_MONSTER = `aspect-[var(--zone-aspect,1)] ${cellLook(CELL_LOOK_MONSTER)}`
/** Mágicas y Trampas (y las escalas de péndulo): la casilla es cuadrada para que quepa igual, pero su línea es la de la carta parada. */
export const CELL_SPELL = `aspect-[var(--zone-aspect,1)] ${cellLook(CELL_LOOK_SPELL)}`
/** La carta parada de una zona del centro: del alto de la casilla cuadrada (68,57 % de su ancho) o, en el duelo del celular, de `--field-card` y centrada en la fila. */
export const ZONE_CARD = 'absolute inset-x-0 top-[var(--field-card-top,0px)] mx-auto aspect-[421/614] w-[var(--field-card,68.57%)]'

/**
 * Las líneas de una zona del centro, como las del tapete (Gastón, 2026-10-19: «nos faltan las líneas del campo»): la carta **parada** (del alto de la casilla) y, en las de monstruos, la carta **acostada** (del ancho)
 * cruzadas en el medio, que juntas hacen la cruz de cada Main Monster Zone y de las Zonas Extra; las de Mágicas y Trampas, sólo la parada. Va adentro de la casilla, debajo de la carta, y no recibe toques.
 */
// Con `memo`: son doce por mesa y no cambian nunca; sin él se redibujaban en cada toque.
export const ZoneLines = memo(function ZoneLines({ kind }: { kind: 'monster' | 'spell' }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
      {/* En el duelo del celular, sólo la carta parada (la acostada se saldría de la casilla, que tiene forma de carta). */}
      <span className={cx(ZONE_CARD, 'border border-field-line/70', kind === 'spell' && 'bg-field-line/[0.05]')} />
      {kind === 'monster' ? <span className="absolute inset-x-0 top-1/2 h-[68.57%] -translate-y-1/2 border border-field-line/70 in-data-phone:hidden" /> : null}
    </span>
  )
})
/**
 * La mano del rival del simulador de handtraps en escritorio: una mano de verdad arriba del campo. El grupo de la franja y el campo define `--cell` para los dos, y la fila de la mano
 * entra en la cuenta: 1,094 casillas de carta más 1,75 rem de aire (su relleno, su margen y el hueco hasta el campo) sobre los 19,5 rem de lo que no es campo, así que el alto se
 * reparte entre 3,2 + 1,094 casillas; la casilla más chica baja de 8 a 5 rem (en una notebook de 720 px de alto con el menú abierto, con el piso de 8 rem la mano quedaba debajo del
 * borde). Las cartas (`--rival-card`) se llevan el alto que el campo no usa: 3/4 de la casilla cuando manda el alto, y más cuando la columna es angosta (el menú abierto y el detalle a
 * la izquierda dejan el campo chico a lo ancho), hasta el ancho de las cartas de tu mano (7,75 rem), con las cinco dentro de la columna y nunca menos de 3 rem.
 * En una tableta (640 a 1100 px) las cartas miden 3/4 de la casilla del campo (alto 0,75 casillas), entre las del celular (4,25 rem de alto) y 7,5 rem: la casilla es la de
 * `RIVAL_STRIP_FIELD`, la más chica entre lo que da el ancho, el alto con la franja del celular y el alto con la franja de 0,75 casillas.
 */
const RIVAL_STRIP_GROUP = 'sm:max-[1101px]:[--rival-card:max(2.914rem,min(5.143rem,calc(0.5143*min(calc((100cqw-1.5rem)/6.3714),calc((100dvh-25rem)/3),calc((100dvh-20.75rem)/3.75)))))] min-[1101px]:[--cell:max(5rem,min(calc((100cqw-3rem)/6.3714),calc((100dvh-21.25rem)/4.294),15rem))] min-[1101px]:[--rival-card:max(3rem,min(7.75rem,calc((100cqw-3rem)/5),calc((100dvh-21.25rem-3.2*min(var(--cell),calc((100cqw-3rem)/6.3714)))*0.6857)))]'

/**
 * El campo de la práctica con la mano del rival en el celular (la franja, 4,75 rem, y su aire, 0,75 rem): el campo se estira a lo ancho, así que lleva un tope de ancho que sale del alto
 * que le queda (24,5 rem de lo demás) para que tu mano siga entera a la vista: cinco columnas y cuatro filas en un celular en vertical, siete columnas (6,3714 casillas) y tres filas desde
 * 640 px (y ahí la franja crece con la casilla: con 0,75 casillas de franja, el alto se reparte entre 3,75 casillas y 20,75 rem). Con mucho alto el tope no llega al ancho y no cambia
 * nada. En el celular el tope nunca baja de 21,875 rem (350 px): las casillas del medio miden 52 px o más (la regla del celular); en un iPhone SE (375 × 667) el alto lo dejaba en 51,3 y tu mano
 * baja unos píxeles (la columna scrollea). En escritorio la casilla sale de `RIVAL_STRIP_GROUP` y el campo mide lo que sus casillas: cuando manda el alto, la placa no queda más ancha que la grilla y la vista 3D, al agrandarla hasta el ancho, no la saca de la columna. Sin el simulador la mesa no lleva nada de esto.
 */
const RIVAL_STRIP_FIELD = 'mx-auto max-[1101px]:w-full min-[1101px]:w-fit max-sm:max-w-[max(21.875rem,calc((100dvh-25.25rem)*1.25+1rem))] sm:max-[1101px]:max-w-[min(calc((100dvh-25rem)*2.1238+1.5rem),calc((100dvh-20.75rem)*1.699+1.5rem))]'

/** El ancho de una carta como parte de su alto (421 × 614 px): una carta parada en una casilla cuadrada mide ese tanto de ancho. */
const CARD_WIDTH_PER_HEIGHT = 421 / 614

/**
 * Carta en una zona del campo: arrastrable, sin menú de imagen ni selección (así el dedo no corta el arrastre). La posición y el tamaño los pone
 * `PlacedCard`. El brillo (salida verde / problema rojo), la atenuación, el destello y la marca de objetivo llegan por data-attributes.
 */
const MAT_CARD = [
  'block cursor-grab touch-none select-none overflow-hidden bg-input outline-none',
  '[-webkit-touch-callout:none] [-webkit-user-select:none] [&>*]:pointer-events-none [&_img]:[-webkit-user-drag:none]',
  '[--card-shadow:0_6px_14px_rgba(0,0,0,0.45),0_0_0_1px_rgb(var(--foreground-rgb)/0.1)]',
  // La sombra sale de `--card-shadow`: así el borde blanco de pasar el mouse y los aros de color se suman sin pisarse.
  '[box-shadow:var(--card-shadow)]',
  // Al cambiar de posición se acuesta (o se para) y al pasar el mouse se eleva, con `motion` (`useTableCard`); atenuada, se oscurece de a poco (`useTween`).
  CARD_HOVER,
  // La carta del menú, y la soltada que espera que se elija cómo sale, se levanta con peso (`card-weight.ts`: crece un 15 %); al jugarse cae (`DROP_FRAMES`).
  'data-[selected=true]:-translate-y-1 data-[selected=true]:scale-115',
  'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info',
  'data-[dragging=true]:pointer-events-none data-[dragging=true]:opacity-30',
  // En el duelo automático no se arrastra (`still`): sólo se toca.
  'data-[still=true]:cursor-pointer',
  'data-[dim=true]:brightness-[0.42] data-[dim=true]:saturate-[0.6]',
  'motion-safe:data-[glow=true]:anim-card-glow data-[glow=true]:[--glow-rgb:var(--accent-rgb)] data-[glow-kind=problem]:[--glow-rgb:var(--danger-rgb)]',
  'data-[glow=true]:shadow-[0_6px_14px_rgba(0,0,0,0.45),0_0_0_3px_rgb(var(--glow-rgb)),0_0_30px_5px_rgb(var(--glow-rgb)/0.7)]',
  // Activar, mostrar, declarar y marcar como objetivo: el aro de afuera (el marco de adentro y la mira son hijos de la carta).
  FX_CARD,
  // Mantenida apretada (en la práctica, un monstruo que cambia de posición): se hunde mientras se espera.
  HOLD_PRESS,
  'motion-reduce:anim-none',
].join(' ')

/** Lo que cambia de a poco al atenuarse una carta de la mesa (`data-dim`). */
const DIM_FILTER = ['filter'] as const

/** Duración del destaque de una carta: lo que dura la carta grande en el centro de la pantalla (y el aro en su lugar). */
const ACTIVATE_MS = 950
/** Cuánto se queda el destello de una invocación (con lo que espera a que la carta aterrice) y el cartel de una fase. */
const LANDING_MS = 1300
const BANNER_MS = 1100
/** Lo que el lector de pantalla oye de un cambio de fase o de turno en un duelo (el `status` del botón de fase): quién, si no es tuya, y la fase (o «Turno de Ana»). */
const phaseSaid = (notice: { phase: MatPhase; who?: string; label?: string } | null) => (notice ? [notice.who, notice.label ?? PHASES.find((entry) => entry.id === notice.phase)?.name ?? notice.phase].filter(Boolean).join(' · ') : '')
/** Cuánto se queda el marco de la mano cuando recibe una carta. */
const HAND_FLASH_MS = 900

/**
 * Dar vuelta una carta (boca abajo ↔ boca arriba), en 3D: gira hasta quedar de canto y se abre del otro lado. Todo el giro va con una sola curva
 * (`EASE_IN_OUT`, en la llamada, de punta a punta): así pasa por el canto a velocidad y no se queda ahí (con una curva por mitad frenaba en el canto,
 * unos 115 ms de «rayita»). Sin pisar la `transform` de la carta: sus cuadros la llevan delante (su rotación de costado; si se acuesta o se para, la de cómo queda:
 * `ownTransform`), en `replace`, que la GPU compone sola; si vuela entre zonas, gira al llegar.
 */
const FLIP_TURNS = ['0deg', '90deg', '-90deg', '0deg']
const flipFrames = (turn: (angle: string) => Keyframe) => FLIP_TURNS.map((angle, index) => ({ ...turn(angle), ...(index === 1 || index === 2 ? { offset: 0.5 } : null) }))
const FLIP_MS = 380

const ZONE_LABELS: Record<MatSpot, string> = {
  get mz() { return t('practice.zone.mz') },
  get emz() { return t('practice.zone.emz') },
  get st() { return t('practice.zone.st') },
  get field() { return t('practice.zone.field') },
}

/** Las zonas de péndulo (las puntas de la fila de magias y trampas) llevan la gema azul y la roja, como en la mesa real. */
export const PENDULUM_GEM: Record<number, string> = {
  0: 'bg-[#4aa8ff]/55 shadow-[0_0_10px_#4aa8ff80]',
  4: 'bg-[#ff4d6d]/55 shadow-[0_0_10px_#ff4d6d80]',
}

const artOf = (card: MatCard) => card.art ?? card.apiCard?.imageUrlSmall ?? card.apiCard?.imageUrl ?? null

/**
 * Una jugada que todavía espera algo del jugador: los Sacrificios y/o la zona. `zone` es adonde sale la carta si ya se sabe;
 * `dropped`, que se la soltó ahí: se queda en esa zona mientras se eligen los Sacrificios o los materiales.
 */
type Picking =
  | { kind: 'zone'; label: string; action: Extract<MatAction, { type: 'place' | 'token' | 'tribute' | 'summon' }>; targets: MatTarget[] }
  | { kind: 'tributes'; label: string; required: number; chosen: string[]; action: Extract<MatAction, { type: 'tribute' }>; zone?: MatTarget; dropped?: boolean }
  /** Invocación desde el Extra: se tocan los materiales en el campo (los que sean, o ninguno) y se confirma con un botón; o se toca una casilla libre, iluminada, para invocar ahí. */
  | { kind: 'materials'; label: string; chosen: string[]; action: Extract<MatAction, { type: 'summon' }>; zone?: MatTarget; dropped?: boolean }

const NO_ART = () => null

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id])

/** Las cartas que toca una jugada (las de cada parte, en un lote). */
const cardsOfPlay = (action: MatAction): string[] => (action.type === 'batch' ? action.actions.flatMap(cardsOfPlay) : 'id' in action ? [action.id] : [])

/** La jugada hecha mirando el deck, con el barajado del resto adentro: en la carta que se saca (`shuffle`) o, si no (revelar, adjuntar, un lote), al principio de un lote: así «Arriba del deck» queda arriba. */
const shuffledIn = (action: MatAction, seed: number): MatAction =>
  action.type === 'move' || action.type === 'place' ? { ...action, shuffle: seed } : { type: 'batch', actions: [{ type: 'shuffle', seed }, ...(action.type === 'batch' ? action.actions : [action])] }

/** Dos toques seguidos al mismo material (en escritorio) cuentan como doble clic: cuánto puede pasar entre uno y otro. */
const DOUBLE_CLICK_MS = 400

/** Reproducción de un combo: cuánto espera entre jugadas a velocidad normal (a 2× espera la mitad; a 0,5×, el doble). */
const AUTOPLAY_MS = 1400
/** Cuánto dura una marca de objetivo (Target) sobre una carta: pasado el plazo se quita sola. */
const TARGET_MS = 5000
/**
 * El alto que se le deja como mínimo a la ventana de los visores de pilas (`pileStrip`): la fila del título (~4.2 rem), dos renglones de cartas de 5,25 rem con su aire (~9.4 rem cada uno), el asomo del
 * tercero (~1.5 rem) y el pie de «Elegir varias» (~3.8 rem). Con menos lugar entre la barra de arriba y la fila de las Zonas Extra, pisa la barra (nunca sale de la columna).
 */
const STRIP_MIN_REM = 28
/** El ancho máximo de la ventana de los visores: unas nueve cartas por renglón. */
const STRIP_MAX_REM = 56

/** `data-drop` y nombre de una zona de la mesa. */
const dropIdOf = (spot: MatSpot, index: number) => (spot === 'field' ? 'field' : `${spot}:${index}`)
/**
 * En el duelo automático, si una carta de la mano puede caer en esa casilla por lo que es (la clase, monstruo o Mágica y Trampa, la dicen sus jugadas): una Mágica de Campo, sólo en la
 * de campo; las demás, nunca ahí; un Péndulo, como escala, sólo en las puntas de abajo; en una Zona Extra, nada de la mano.
 */
const fitsZone = (kind: MatCardKind, { zone, index }: MatTarget) => (zone === 'field' ? kind.fieldSpell : zone === 'st' ? !kind.fieldSpell && (!kind.pendulum || index === 0 || index === 4) : zone === 'mz')
const zoneLabelOf = (spot: MatSpot, index: number) => (spot === 'field' ? ZONE_LABELS.field : t('practice.zone.numbered', { zone: ZONE_LABELS[spot], n: index + 1 }))

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** Lo que hay que dibujar de un ataque: sus puntos en pantalla; nada si se pidió reducir el movimiento o no hay de dónde salir. */
const strikeOf = (spec: StrikeSpec): Strike | null => (prefersReducedMotion() ? null : measureStrike(spec))

/**
 * Lo que se ve con un paso además del movimiento de las cartas: la carta que destella (activada, mostrada, declarada o marcada como objetivo; la `key` repite el destello si pasa dos veces
 * seguidas), las cartas grandes del centro (activar, mostrar, declarar y, al reproducir un combo, lo que mueve cada paso), la zona donde cae un monstruo, el cartel de la fase nueva y el marco
 * de la mano cuando recibe una carta. Cada uno se va solo a su tiempo (`FX_MS`, contado desde que se dibuja).
 */
interface MatFx {
  /** `ids`: las de un lote (revelar varias de la mano: destellan todas en ella). */
  flash: { id: string; ids?: string[]; key: number; kind: SpotlightKind } | null
  stage: { ids: string[]; kind: SpotlightKind | ShowcaseKind; flip?: true; step: number; key: number } | null
  /** `dropped`: era la carta que esperaba levantada en esa casilla; cae ahí mismo (`dropFrames`) y su golpe espera a que toque. */
  landing: { spot: MatSpot; index: number; tone: LandingTone; flies: boolean; dropped: boolean; key: number; pendulum?: true; more?: true } | null
  banner: { phase: MatPhase; turn: number | null; key: number } | null
  handFlash: number | null
}

const NO_FX: MatFx = { flash: null, stage: null, landing: null, banner: null, handFlash: null }
const FX_MS: Record<keyof MatFx, number> = { flash: ACTIVATE_MS, stage: ACTIVATE_MS, landing: LANDING_MS, banner: BANNER_MS, handFlash: HAND_FLASH_MS }
const FX_NAMES = Object.keys(FX_MS) as (keyof MatFx)[]
const fxKeyOf = (fx: MatFx, name: keyof MatFx): number | null => {
  const item = fx[name]

  return item === null ? null : typeof item === 'number' ? item : item.key
}

/**
 * Los efectos de la mesa y el paso del que salieron. `step` es nuevo con cada paso que avanza (la jugada, para lo que se mide en la página: la espada de un ataque, el barajado) o `cut` al
 * deshacer o saltar; `null` si el paso no trae nada.
 */
interface FxStep {
  cursor: number
  actions: MatSession['actions']
  initial: MatSession['initial']
  replay: MatSession['replay']
  fx: MatFx
  step: { action: MatAction; shuffle: boolean; sacrifice?: MatEffects['sacrifice']; destroyed?: MatEffects['destroyed']; activate?: Array<{ id: string; spot: MatSpot; index: number }> } | { cut: true } | null
  /** Cuántos pasos barajaron el deck: su animación se repite con cada uno, en el mismo dibujo del paso (un estado aparte era otro dibujo entero de la mesa, 60 ms después). */
  shuffles: number
}

/**
 * Los efectos del paso nuevo (puro: lo calcula la mesa en el mismo dibujo del paso). Avanzar un paso los trae; deshacer, saltar a otro paso, una mano nueva o cargar otro combo corta lo que
 * estaba en curso (no era de este paso). `pendingId`: la carta que estaba soltada en una zona (esperando) hasta la jugada anterior; ya está ahí, así que su destello no espera ningún vuelo.
 * `jumped`: se llegó tocando o arrastrando la línea de tiempo; aunque caiga en el paso siguiente, es saltar (arrastrando, cada paso era un cartel y una carta grande: una ráfaga).
 */
function nextFxStep(previous: FxStep, session: MatSession, pendingId: string | null, jumped = false): FxStep {
  const at = { cursor: session.cursor, actions: session.actions, initial: session.initial, replay: session.replay }

  if (jumped || session.cursor !== previous.cursor + 1) return { ...at, fx: NO_FX, step: { cut: true }, shuffles: previous.shuffles }

  const action = session.actions[session.cursor - 1]

  if (!action) return { ...at, fx: previous.fx, step: null, shuffles: previous.shuffles }

  const before = replayMat(session.initial, session.actions, session.cursor - 1)
  const effects = matEffects(before, action)
  const key = Date.now()
  const { fx } = previous
  const dropped = 'id' in action && action.id === pendingId
  // Lo que se activa en el campo (no en la mano): su casilla, para el resplandor (`activateAt`).
  const after = effects.spotlight?.kind === 'activate' ? matReducer(before, action) : null
  const activate = (after && effects.spotlight ? (effects.spotlight.ids ?? [effects.spotlight.id]) : []).flatMap((id) => {
    const where = after && locateCard(after, id)
    return where?.kind === 'spot' ? [{ id, spot: where.spot, index: where.index }] : []
  })

  return {
    ...at,
    step: { action, shuffle: Boolean(effects.shuffle), ...(effects.sacrifice ? { sacrifice: effects.sacrifice } : {}), ...(effects.destroyed ? { destroyed: effects.destroyed } : {}), ...(activate.length > 0 ? { activate } : {}) },
    shuffles: effects.shuffle ? previous.shuffles + 1 : previous.shuffles,
    fx: {
      flash: effects.spotlight ? { ...effects.spotlight, key } : fx.flash,
      // Activar, mostrar y declarar agrandan la carta siempre; marcar un objetivo o atacar, nunca; revelar de la mano tampoco (destella en ella: `fromHand`); y reproduciendo un combo,
      // cada paso que mueve cartas las muestra. Un paso que no muestra nada saca las cartas del paso anterior (que seguirían con la línea de éste).
      stage:
        effects.spotlight && effects.spotlight.kind !== 'target' && effects.spotlight.kind !== 'attack' && !effects.spotlight.fromHand
          ? { ids: effects.spotlight.ids ?? [effects.spotlight.id], kind: effects.spotlight.kind, step: session.cursor, key }
          : effects.showcase && session.replay
            ? { ...effects.showcase, step: session.cursor, key }
            : null,
      landing: effects.landing ? { ...effects.landing, flies: effects.landing.flies && !dropped, dropped, key } : fx.landing,
      banner: effects.banner ? { ...effects.banner, key } : fx.banner,
      handFlash: effects.hand ? key : fx.handFlash,
    },
  }
}

/** Lo que la banda de la fase muestra y cómo avisa que terminó con eso (`PhaseBand.onIdle`). */
interface BandCue {
  cue: PhaseCue | null
  idle: () => void
}

/**
 * Lo que se monta en la tarea siguiente al dibujo de la jugada (las cartas grandes del centro y el cartel de la fase): `useDeferredValue` dibuja sólo este hijo, aparte, y la tarea del
 * toque queda para la mesa y los vuelos. Se ve un cuadro después del despegue; lo que se va solo, igual.
 */
function Deferred<T>({ value, children }: { value: T; children: (value: T) => ReactNode }) {
  return children(useDeferredValue(value))
}

/** Dos objetos con las mismas claves y los mismos valores (`Object.is`), a un nivel. */
function shallowSame(a: object | undefined, b: object | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  const keys = Object.keys(a)

  return keys.length === Object.keys(b).length && keys.every((key) => Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}

/**
 * Si la mesa puede saltearse un dibujo: las mismas props, con `duel` (y su `auto`) comparados campo por campo, porque las pantallas del duelo los arman de nuevo en cada
 * dibujo suyo (y el automático se dibuja con cada aviso del núcleo: una jugada eran 10 a 15 dibujos enteros de la mesa, con 2 o 3 que cambiaban algo). Lo que la mesa lee
 * llega siempre por sus props o por hooks propios: con alguna distinta se dibuja; con todas iguales no hay nada nuevo que mostrar.
 */
function sameMatProps(prev: PracticeMatProps, next: PracticeMatProps): boolean {
  const { duel: a, ...restA } = prev
  const { duel: b, ...restB } = next

  if (!shallowSame(restA, restB)) return false
  if (a === b) return true
  if (!a || !b) return false
  const { auto: autoA, stepTurns: turnsA, ...linkA } = a
  const { auto: autoB, stepTurns: turnsB, ...linkB } = b

  return shallowSame(linkA, linkB) && shallowSame(autoA, autoB) && sameStepTurns(turnsA, turnsB)
}

/** Los turnos de los pasos se arman de nuevo con cada jugada del rival aunque no cambie ninguno de los tuyos: se comparan por lo que dicen, no por la referencia. */
function sameStepTurns(a: ReadonlyMap<MatAction, StepTurn> | undefined, b: ReadonlyMap<MatAction, StepTurn> | undefined): boolean {
  return a === b || (!!a && !!b && a.size === b.size && [...a].every(([action, turn]) => sameStepTurn(turn, b.get(action))))
}

export const PracticeMat = memo(PracticeMatBody, sameMatProps)

function PracticeMatBody({
  session,
  state,
  cardsById,
  deckName,
  onDispatch,
  onUndo,
  onSeek,
  onLoadCombo,
  onNewHand,
  onExit,
  onAuto,
  footer,
  footerSummary = null,
  highlighted = EMPTY_IDS,
  highlightKind = null,
  muted = false,
  duel,
  detail: practiceDetail,
  onPeek: practicePeek,
  onHover: practiceHover,
  onHighlight: practiceHighlight,
  rivalViewer,
  shared,
}: PracticeMatProps) {
  // El detalle fijo de la izquierda y la carta que se tocó: de un duelo, o de la práctica.
  const detail = duel?.detail ?? practiceDetail
  const onPeek = duel?.onPeek ?? practicePeek
  const onHover = duel?.onHover ?? practiceHover
  const onRivalHover = duel?.onRivalHover
  const onHighlight = duel?.onHighlight ?? practiceHighlight
  // Con el panel de la derecha (los pasos de la práctica y de «Jugar solo automático», o el chat de un duelo) y el detalle a la izquierda, la mesa queda entre los dos.
  const stepsPanel = !duel || Boolean(duel.steps)
  const sidePanel = stepsPanel || Boolean(duel?.aside)
  const isDesktop = useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY)
  // El panel de detalle está a la vista sólo desde 1440 px (a la mesa le llega `detail` aunque esté oculto): ahí no hace falta abrir la carta en grande.
  const dockShown = useMediaQuery(DUEL_DETAIL_DOCK_MEDIA_QUERY) && Boolean(detail)
  // «Jugar solo automático» hasta 1100 px: tus vidas y el turno van en el marcador de la barra (`scoreInHeader`) y la mesa no lleva fila de abajo.
  const bare = !isDesktop && Boolean(duel?.scoreInHeader)
  // El celular acostado (diseño B, `landscapeDuelLayout`): el campo a todo el alto, al centro, y cada mano en abanico vertical en su columna. Repasando un combo, la mesa de siempre.
  const phoneLandscape = useMediaQuery(PHONE_LANDSCAPE_MEDIA_QUERY)
  const sideways = bare && phoneLandscape
  // Lo que el sistema se guarda a los costados y abajo (el iPhone acostado: la isla y la barra de inicio): la geometría va en lo que queda.
  const safe = useSafeSides(sideways)
  const screen = useSyncExternalStore(onResize, screenSize)
  // Laterales: en un duelo de escritorio, si la columna de la mesa tiene ancho de sobra, lo que rodea al campo va a sus costados (ver `duel-rails.ts`). Se mira sólo si entran: arrastrar el borde de un
  // panel le cambia el ancho a la columna en cada cuadro y la mesa no se vuelve a dibujar por eso.
  const columnRef = useRef<HTMLDivElement | null>(null)
  const railsRoom = useElementFits(columnRef, railsFit)
  const rails = Boolean(duel) && isDesktop && railsRoom
  // La mesa (la práctica y la del duelo) mantiene la pantalla encendida: se piensa y se espera sin tocarla.
  useWakeLock(true)

  // Las cartas de un combo guardado pueden no estar más en el deck: se buscan por carta (otra copia) o se bajan.
  const byCardId = useMemo(() => {
    const map = new Map<string, MatCard>()
    for (const [drawId, card] of cardsById) {
      map.set(cardIdOfDrawId(drawId), card)
    }
    return map
  }, [cardsById])
  const [fetched, setFetched] = useState<ReadonlyMap<number, MatCard>>(new Map())
  const requestedRef = useRef(new Set<number>())
  // Si el pedido de las cartas falla (la conexión, una extensión que bloquea la API), se repite unas veces en vez de dejarlas sin nombre toda la partida.
  const attemptsRef = useRef(new Map<number, number>())
  const retryTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [retry, setRetry] = useState(0)

  useEffect(() => () => clearTimeout(retryTimer.current), [])

  // Sólo `foreignKnown` del duelo y por lo que dice, no todo `duel` (otro objeto en cada dibujo) ni su referencia (se rearma con cada aviso del rival): así `nameOf` y `artById` duran
  // entre dibujos y las fichas de la lista de pasos no se rehacen todas.
  const foreignKey = duel ? JSON.stringify(duel.foreignKnown) : ''
  const foreignKnown = useMemo(() => (foreignKey ? (JSON.parse(foreignKey) as Readonly<Record<string, string>>) : null), [foreignKey])
  const cardOf = useCallback(
    (shown: string): MatCard => {
      if (isToken(shown)) return TOKEN_CARD

      // Un id del rival (el objetivo de un ataque, o una carta suya que controlo: `f.c12`) se resuelve por la carta que él mostró; si no mostró ninguna, no se sabe cuál es.
      // Una handtrap del rival simulado (`rival.card-…`) es la carta de su id, con su imagen desde el primer dibujo.
      const id = foreignKnown && isOpaqueId(shown) ? foreignKnown[shown] : foreignKnown && isForeignId(shown) ? foreignKnown[opaqueOfForeign(shown)] : rivalCardOf(shown)
      if (id === undefined) return RIVAL_MONSTER

      const known = cardsById.get(id) ?? byCardId.get(cardIdOfDrawId(id))
      if (known) return known

      const ygoId = parseDerivedCardId(cardIdOfDrawId(id))
      const remote = ygoId === null ? undefined : fetched.get(ygoId)
      if (remote) return remote
      // Una carta que no es de tu deck (la que el rival te da) y todavía no llegó entera: su imagen sale igual del número que lleva el id, por el proxy, sin esperar el pedido de la carta, que puede fallar.
      const art = artOfDrawId(id)
      if (!isRivalId(shown)) return { name: session.names[id] ?? UNKNOWN_CARD.name, apiCard: null, ...(art ? { art } : {}) }

      return { name: session.names[shown] ?? UNKNOWN_CARD.name, apiCard: null, ...(art ? { art } : {}) }
    },
    [cardsById, byCardId, fetched, session.names, foreignKnown],
  )

  useEffect(() => {
    // Con los monstruos del rival a los que se puede atacar, también sus nombres (los de su deck no están en `cardsById`).
    const rivals = duel ? [...duel.attackTargets.map((target) => duel.foreignKnown[target.id]), ...allMatIds(state).filter(isForeignId).map((id) => duel.foreignKnown[opaqueOfForeign(id)])].flatMap((id) => id ?? []) : []
    // Y las handtraps del rival simulado: su texto, para «Ver carta» y el detalle de la izquierda.
    const missing = [...new Set([...allMatIds(state), ...rivals, ...(state.rival?.hand ?? []).map(rivalCardOf)].map(cardIdOfDrawId))]
      .filter((cardId) => !byCardId.has(cardId))
      .map(parseDerivedCardId)
      .filter((ygoId): ygoId is number => ygoId !== null && !fetched.has(ygoId) && !requestedRef.current.has(ygoId))

    if (missing.length === 0) return

    missing.forEach((ygoId) => {
      requestedRef.current.add(ygoId)
      attemptsRef.current.set(ygoId, (attemptsRef.current.get(ygoId) ?? 0) + 1)
    })
    void fetchCardsByIds(missing)
      .then((cards) => setFetched((current) => new Map([...current, ...cards.map((card) => [card.ygoprodeckId, { name: card.name, apiCard: card }] as const)])))
      .catch(() => {
        const again = missing.filter((ygoId) => (attemptsRef.current.get(ygoId) ?? 0) < FETCH_ATTEMPTS)

        if (again.length === 0) return

        again.forEach((ygoId) => requestedRef.current.delete(ygoId))
        clearTimeout(retryTimer.current)
        retryTimer.current = setTimeout(() => setRetry((count) => count + 1), FETCH_RETRY_MS)
      })
  }, [state, byCardId, fetched, duel, retry])

  // El dorso se pide una vez, al abrir la mesa: así está en la caché cuando se reparte la mano o una carta se da vuelta.
  useEffect(() => {
    new Image().src = CARD_BACK_URL
  }, [])

  const nameOf = useCallback((id: string) => cardOf(id).name, [cardOf])
  const kindOf = useCallback((id: string) => (isToken(id) ? TOKEN_KIND : cardKindOf(cardOf(id).apiCard)), [cardOf])
  // Lo que pide la llegada al campo (`summon-entrance.ts`): su clase y si es un Ritual.
  const summonCardOf = useCallback(
    (id: string | undefined): SummonCard => (id === undefined || isToken(id) ? { kind: TOKEN_KIND, ritual: false } : { kind: kindOf(id), ritual: cardOf(id).apiCard?.frameType.toLowerCase().includes('ritual') ?? false }),
    [kindOf, cardOf],
  )
  // A quiénes se puede atacar (en un duelo): los monstruos del rival en el campo, nombrados sólo por su carta (Gastón, 2026-10-19: «solo el nombre»); si no la mostró, «Boca abajo». También se eligen tocándolos en el campo.
  const attackTargets = useMemo<AttackTarget[]>(
    () =>
      (duel?.attackTargets ?? []).map(({ id, faceDown }) => ({
        id,
        label: faceDown ? t('practice.attack.faceDown') : nameOf(id),
      })),
    [duel, nameOf],
  )
  const artById = useCallback((id: string) => artOf(cardOf(id)), [cardOf])
  const stepTurns = duel?.stepTurns
  const frames = useMemo(() => {
    const labels = describeMatSteps(session.initial, session.actions, nameOf)

    return stepTurns ? duelStepFrames(session.actions, labels, stepTurns, nameOf) : { labels }
  }, [session.initial, session.actions, nameOf, stepTurns])
  const steps = frames.labels
  // La lista de pasos: la frase de cada jugada, sus miniaturas, si es un cambio de fase y, para su ficha, la mesa de después, la clase de jugada, lo que se mueve y su color. Una vez por combo, no por paso;
  // y una jugada nueva calcula sólo la suya (`createPanelSteps`, uno por mesa).
  const [panelStepsOf] = useState(createPanelSteps)
  const panelSteps = useMemo(() => panelStepsOf(session.initial, session.actions, steps, nameOf, artById, 'turns' in frames ? frames : undefined), [panelStepsOf, session.initial, session.actions, steps, nameOf, artById, frames])
  const live = session.cursor === session.actions.length
  // El simulador de handtraps: en qué paso usó el rival cada carta, de los pasos que se ven (reproduciendo un combo, las de más adelante siguen en su mano).
  const rivalUsedAt = useMemo(() => {
    const used = new Map<string, number>()

    session.actions.slice(0, session.cursor).forEach((action, index) => {
      if (action.type === 'rivalUse' && !used.has(action.id)) used.set(action.id, index + 1)
    })

    return used
  }, [session.actions, session.cursor])

  const [menu, setMenu] = useState<
    /**
     * `ask`: la opción elegida que pregunta cómo ("¿En ataque o en defensa?", "¿Boca arriba o boca abajo?"): la pregunta se muestra en el mismo menú.
     * `drop`: la zona donde se soltó la carta; el menú ofrece lo que la saca ahí y la carta se queda en la zona mientras se elige (si se cancela, vuelve).
     */
    | { kind: 'card'; id: string; rect: DOMRect; ask?: MatMenuItem; drop?: MatTarget }
    /** Varias cartas elegidas en el visor de una pila (en el orden en que se eligieron): el menú del lote, pegado a «Elegir jugada». */
    | { kind: 'batch'; pile: MatPile; ids: string[]; rect: DOMRect; ask?: MatMenuItem }
    | { kind: 'deck'; rect: DOMRect; ask?: MatMenuItem }
    /** La ficha: sale en ataque o en defensa, en la zona donde se soltó (`zone`) o en la que se elija después. */
    /** Desde el botón +: primero qué agregar (`root`: una ficha o un contador) y, de la ficha, la posición; soltada en una zona libre, directo la posición. */
    | { kind: 'token'; rect: DOMRect; zone?: MatTarget; root?: true }
    /** Las fases de un duelo: el botón de la fase de ahora las muestra (cambiar de fase es elegir una). */
    | { kind: 'phases'; rect: DOMRect }
    | null
  >(null)
  const [viewer, setViewer] = useState<MatPile | null>(null)
  // Lo que estaba abierto cuando llegó una pregunta del núcleo (celular, automático): queda guardado debajo de ella hasta contestarla (`menuShelved`, `pileShelved`).
  const [shelf, setShelf] = useState<{ menu: typeof menu; pile: MatPile | null } | null>(null)
  const [lastAsking, setLastAsking] = useState(false)
  const [inspected, setInspected] = useState<{ id: string; rect: DOMRect } | null>(null)
  // La pausa y el final del duelo tapan la mesa: un menú o el detalle de una carta que estaba abierto se cierra, y el visor de una pila se esconde (sigue abierto: al cerrar el deck se baraja, y eso no es de la pausa).
  const covered = Boolean(duel?.cover)

  useEffect(() => {
    if (covered) {
      setMenu(null)
      setInspected(null)
    }
  }, [covered])
  const [saving, setSaving] = useState(false)
  // «Seguir en automático»: el diálogo abierto y, apagado, por qué no se puede ahora (la clave de `auto.resume.*`).
  const [toAuto, setToAuto] = useState(false)
  const autoBlocked = onAuto ? whyNotResume(state, null) : null
  const [panelOpen, setPanelOpen] = useState(false)
  const [combos, setCombos] = useState<SavedCombo[]>(() => readSavedCombos())
  // El combo guardado que se repasa: el que tiene las jugadas de la mesa. ponytail: por referencia (cargarlo pasa su `initial` y sus `actions` tal cual, renombrarlo o anotarlo
  // los conserva y una jugada nueva arma otra lista: ya no es ese combo); si un día la mesa los copia, la sesión tiene que llevar el id. Vale igual en el repaso de «Jugar solo
  // automático» (`use-auto-asks`, `review.load`, pasa las mismas listas); un duelo en vivo nunca es un combo guardado.
  const reviewed = useMemo(() => (session.replay ? (combos.find((combo) => combo.initial === session.initial && combo.actions === session.actions) ?? null) : null), [session.replay, session.initial, session.actions, combos])
  // Un combo grabado en «Jugar solo automático» con el campo del rival o la cadena (`theirs`, `chain`), se abra por donde se abra (el enlace, Replays, «Tus combos»): la mesa manual los dibuja
  // con las piezas del repaso del automático (`useComboScene`). `scene` es lo que se ve del rival y de la cadena: el del duelo o, sin duelo, el del combo; sin ellos, la práctica de siempre.
  const comboScene = useComboScene(duel ? null : (reviewed ?? (shared?.combo.actions === session.actions ? shared.combo : null)), session.cursor, nameOf, artById)
  const scene = duel ?? comboScene
  // Los vuelos y las escenas del rival: los del duelo o, repasando un combo que lo trae, los suyos (`useComboScene`).
  const rivalFlights = duel ? duel.rivalFlights : comboScene?.rivalFlights
  const [picking, setPicking] = useState<Picking | null>(null)
  // Invocar varias por Péndulo: la hoja abierta (con la carta desde la que se abrió ya elegida) y, al confirmar, las que faltan colocar, de a una con el flujo de siempre (posición y zona):
  // `total` es para el «1 de 3» y `open`, que la de adelante ya tiene su menú abierto (si se cierra sin colocarla, se cancela el resto).
  const [pendulumPick, setPendulumPick] = useState<string[] | null>(null)
  const [pendulumQueue, setPendulumQueue] = useState<{ ids: string[]; total: number; open: boolean } | null>(null)
  // Lo que se hace y el rival ve: mirar una pila (el visor abierto) o elegir cómo jugar una carta (materiales, Sacrificios, zona).
  const activity: Activity | null = viewer !== null && viewer !== 'hand' ? viewer : picking !== null ? 'choosing' : null
  const onActivity = duel?.onActivity

  useEffect(() => {
    onActivity?.(activity)
  }, [activity, onActivity])
  // Poner o quitar contadores: las cartas del campo se encienden y cada toque suma o resta uno, hasta tocar "Listo" (no es un `picking` porque sigue después de cada jugada).
  // Celular: la pregunta de terminar el turno (se abre al tocar el botón de la End Phase).
  const [endingTurn, setEndingTurn] = useState(false)
  const [counterMode, setCounterMode] = useState<1 | -1 | null>(null)
  // Lo que se ve con cada paso (el destello, las cartas grandes del centro, la zona donde cae un monstruo, el cartel de la fase y el marco de la mano): un solo estado (`MatFx`), ver abajo.
  const [fxStep, setFxStep] = useState<FxStep>(() => ({ cursor: session.cursor, actions: session.actions, initial: session.initial, replay: session.replay, fx: NO_FX, step: null, shuffles: 0 }))
  const { fx } = fxStep
  const { flash, landing, banner, stage, handFlash } = fx
  // La banda de la fase: la tuya en violeta y la del rival en lima. En un duelo tu mesa sólo trae tus fases, y su pase (turno nuevo) abre el del rival; sus fases llegan en `notice`, y la que
  // te devuelve el turno («Tu turno», `label`) abre el tuyo. Si están las dos, la más nueva (las dos claves son `Date.now()`): una que todavía no se fue no tapa a la que llega. Esos dos pases son
  // cambios de turno (`turn`: antes, «Cambio de turno»); el primer turno no tiene pase.
  const rivalNotice = duel?.notice
  const dueling = Boolean(duel)
  // El aviso del rival más nuevo que llegó: cuando se va, tu fase de antes (que la mesa todavía guarda) no vuelve como si fuera nueva; si volvía, «Cambio de turno» cruzaba otra vez y
  // tapaba sus jugadas 2 s. Si volvía o no dependía de cuándo se borra el aviso de tu mesa (`BANNER_MS`, con `Date.now()`), no del reloj del duelo.
  const [rivalSeen, setRivalSeen] = useState(0)
  if (rivalNotice && rivalNotice.key > rivalSeen) setRivalSeen(rivalNotice.key)
  const phaseCue = useMemo<PhaseCue | null>(() => {
    // Un pase deja el turno 2 o más: el arranque de la mesa (de 0 a 1) no es un cambio de turno.
    const passed = dueling && banner?.turn != null && banner.turn > 1
    // Tu End Phase en un duelo espera antes de entrar (`settle`): el pase suele seguirla enseguida y entonces no sale.
    const own: PhaseCue | null = banner && banner.key >= rivalSeen ?{ key: banner.key, phase: banner.phase, side: passed ? 'theirs' : 'mine', turn: passed, settle: dueling && !passed && banner.phase === 'end' } : null
    const rival: PhaseCue | null = rivalNotice ? { key: rivalNotice.key, phase: rivalNotice.phase, side: rivalNotice.label ? 'mine' : 'theirs', turn: Boolean(rivalNotice.label) } : null

    return own && rival ? (own.key >= rival.key ? own : rival) : (own ?? rival)
  }, [banner, rivalNotice, rivalSeen, dueling])
  // Si hay un cartel en curso: hasta que la banda dice que terminó con el aviso de ahora (`onIdle`). Cada cambio de `phaseCue` es un aviso nuevo, también quedarse sin fase (la
  // banda sigue con su reloj): cuenta desde el dibujo en que llega (la banda lo toma un cuadro después, `Deferred`). En el automático, mientras tanto tus cartas no abren su menú y
  // la pantalla no pregunta ni muestra la jugada siguiente (`onBanding`).
  const [idleFor, setIdleFor] = useState<BandCue | null>(null)
  const bandCue = useMemo(() => {
    const now: BandCue = { cue: phaseCue, idle: () => setIdleFor(now) }

    return now
  }, [phaseCue])
  const bandBusy = idleFor !== bandCue
  const onBanding = duel?.onBanding
  // La entrada larga de una Invocación del Extra Deck o Ritual en curso (`summon-entrance.ts`): dura lo que su velo, que es quien dice que terminó (no un reloj aparte). Mientras tanto,
  // como con un cartel, las cartas no responden (`openCard`) y la pantalla no pregunta ni muestra la jugada siguiente (`onEntering`). Es una referencia, no estado: un estado redibujaba la
  // mesa entera al entrar y al salir (dos tareas largas con la CPU frenada).
  const entrance = useRef<Scene | null>(null)
  const onEnteringRef = useRef(duel?.onEntering)
  onEnteringRef.current = duel?.onEntering
  // Lo leen los toques (no la dibuja de nuevo: un cambio de la banda no rehace los oyentes de las cartas).
  const banding = useRef(false)
  useLayoutEffect(() => {
    banding.current = bandBusy
    onBanding?.(bandBusy)
    return () => onBanding?.(false)
  }, [bandBusy, onBanding])
  useEffect(() => () => entrance.current?.cancel(), [])
  // El ataque que cruza la mesa (el propio o el del rival): se mide al empezar y `AttackFx` se saca solo al terminar.
  const [strike, setStrike] = useState<Strike | null>(null)
  const sectionRef = useRef<HTMLElement | null>(null)
  // El ancho de los paneles de los costados (el detalle a la izquierda; los pasos y combos o el chat a la derecha): 20 rem hasta que se arrastra su borde (`ResizeHandle`), y se recuerda.
  const panels = useMatPanels(sectionRef, { left: Boolean(detail), right: sidePanel })
  const view = useMatView()
  const isDuel = Boolean(duel)
  // El duelo en el celular: geometría fija, sacada sólo del tamaño de la pantalla (`phoneDuelLayout`): el campo y tu mano no se mueven con nada de lo que aparece.
  const [screenWidth, screenHeight] = screen.split('x').map(Number) as [number, number]
  const phone = bare ? matDuelLayout(screenWidth, screenHeight, { tilted: view === '3d', bar: PHONE_DUEL_BAR, bottom: PHONE_DUEL_BOTTOM }) : null
  // Acostado, la geometría del diseño B en lo que dejan los bordes del sistema; todo lo de la mesa se corre `safe.left` a la derecha.
  const side = sideways ? landscapeDuelLayout(screenWidth - safe.left - safe.right, screenHeight - safe.bottom, { tilted: view === '3d' }) : null
  // La caja del campo: arriba, el lugar de la mano del rival (en 3D, menos lo que la perspectiva baja su borde); las filas con forma de carta y la carta de adentro, por variables (ver `CELL`). Acostado, en
  // su lugar fijo al centro.
  const phoneField = side
    ? ({ ...phoneFieldStyle(side), position: 'absolute', left: safe.left + side.fieldLeft, top: side.fieldBoxTop, margin: 0 } as CSSProperties)
    : phone
      ? ({ ...phoneFieldStyle(phone), marginInline: 'auto', marginTop: phone.rivalRoom + phone.rivalGap - phone.drop } as CSSProperties)
      : null
  // La mano del rival, a 0,8 de la tuya (`TheirHand` la lee); acostado, en abanico vertical en la columna de la izquierda.
  const [rivalCard, rivalWidth, rivalRoom, rivalFan] = side ? [side.rivalCard, side.column, 0, side.rivalFanHeight] : phone ? [phone.rivalCard, phone.rivalWidth, phone.rivalRoom, 0] : [0, 0, 0, 0]
  const rivalSize = useMemo(() => (rivalCard ? { cardWidth: rivalCard, maxWidth: rivalWidth, room: rivalRoom, ...(rivalFan ? { vertical: rivalFan } : {}) } : null), [rivalCard, rivalWidth, rivalRoom, rivalFan])
  const isAuto = Boolean(duel?.auto)
  // El automático desde 1101 px: la línea de abajo del campo (la cadena) y su casilla más chica.
  const deskLine = isDesktop && isAuto
  // Sin laterales, la mano del rival sube al medio de la barra (`DESKTOP_AUTO_RISE`).
  const rise = deskLine && !rails ? DESKTOP_AUTO_RISE : 0
  // La ficha y las fases del automático (sólo con `duel.auto`): la frontera con los menús de la mesa manual.
  const autoMenus = isAuto ? duel?.menus : undefined
  // El ATK/DEF de cada monstruo boca arriba (`StatTag`, siempre): el de ahora si hay núcleo (`duel.auto.stats`, que arma la pantalla), el impreso si no.
  const autoStats = duel?.auto?.stats
  const fieldStats = useMemo(() => autoStats ?? (isAuto ? NO_FIELD_STATS : fieldStatsOf(state, (id) => printedStat(cardOf(id).apiCard))), [autoStats, isAuto, state, cardOf])
  // La mano del rival del simulador de handtraps está arriba del campo (sólo en la práctica): el campo de la vista 3D no sube más que ella.
  const hasRivalStrip = !isDuel && (state.rival?.hand.length ?? 0) > 0
  // Los sonidos de la práctica (Gastón, 2026-10-20: «en la práctica no suenan los efectos del duelo»): cada jugada, deshacer y los pasos de un combo. En un duelo suenan con `useDuelSounds`, las de los dos.
  usePracticeSounds(isDuel ? null : session)

  // Ventana grande (Gastón, 2026-10-19: «la práctica no tiene modo pantalla completa y debería»): la práctica ocupa toda la pantalla, sin el menú lateral, como la mesa de un duelo. Es de la mesa: se apaga al salir.
  useEffect(() => {
    if (isDuel) return

    return () => setDuelFullscreen(false)
  }, [isDuel])

  useEscapeKey(() => setPicking(null), picking !== null)
  useEscapeKey(() => setCounterMode(null), counterMode !== null)
  // En automático, Escape cancela lo que se elige en la mesa (cartas, Sacrificios) o es «No responder» en una cadena, como su botón.
  useEscapeKey(() => duel?.auto?.cancel?.(), Boolean(duel?.auto?.cancel))

  // Los efectos salen con cada paso que avanza (jugadas propias y replay por igual): ver `matEffects`. Deshacer o saltar de paso no los repite.
  // Se fijan en el mismo dibujo del paso (un `setState` durante el render: React rehace la mesa al instante, antes de dibujar los hijos), no en un efecto que la volvía a dibujar entera
  // justo cuando despegan los vuelos. `pendingRef` es la carta que esperaba en una zona hasta la jugada anterior (la escribe un efecto de más abajo, después de cada dibujo).
  const pendingRef = useRef<string | null>(null)
  // El paso al que se saltó con la línea de tiempo (`seekTimeline`): llega en el mismo dibujo que el paso o en el siguiente, y se usa una vez.
  const [jumpedTo, setJumpedTo] = useState<number | null>(null)

  if (fxStep.cursor !== session.cursor || fxStep.actions !== session.actions || fxStep.initial !== session.initial || fxStep.replay !== session.replay) {
    setFxStep(nextFxStep(fxStep, session, pendingRef.current, jumpedTo === session.cursor))
    if (jumpedTo !== null) setJumpedTo(null)
  }
  const seekTimeline = useCallback(
    (step: number) => {
      setJumpedTo(step)
      onSeek(step)
    },
    [onSeek],
  )

  // Lo que se mide en la página va después del dibujo: la espada de un ataque (del atacante a su objetivo, a una carta del rival o directo a su barra de vida; sin rival, al borde de la mesa)
  // y el barajado (tocar el deck o sumar una carta a la mano: el deck con su animación, la mano carta por carta). Deshacer o saltar de paso corta la espada.
  const { step } = fxStep
  // La mano se baraja cuando ya está entera (la carta que entra se reparte un dibujo después): ver el efecto del reparto, más abajo.
  const handShuffleRef = useRef(false)

  useEffect(() => {
    if (!step) return
    if ('cut' in step) {
      setStrike(null)
      return
    }

    const { action } = step

    if (action.type === 'attack') {
      setStrike(strikeOf({ from: `[data-card-id="${action.id}"]`, to: action.target === undefined ? undefined : `[data-rival-card-id="${action.target}"]`, direct: 'theirs', bounds: sectionRef.current }))
    }
    // Los Sacrificios: su efecto sale de la casilla que dejan, mientras vuelan al Cementerio.
    for (const { spot, index } of step.sacrifice ?? []) {
      const rect = sectionRef.current?.querySelector(`[data-drop="${dropIdOf(spot, index)}"]`)?.getBoundingClientRect()
      if (rect) sacrificeAt(rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width)
    }
    // Lo destruido (la marca del núcleo): su onda cian, desde la casilla que deja, al despegar.
    for (const { spot, index } of step.destroyed ?? []) {
      const rect = sectionRef.current?.querySelector(`[data-drop="${dropIdOf(spot, index)}"]`)?.getBoundingClientRect()
      if (rect) leaveAt(rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width, FX_RGB.cyan)
    }
    // Lo que se activa en el campo: su resplandor, sobre la activación (la que llega volando, al tocar su casilla).
    for (const { id, spot, index } of step.activate ?? []) {
      activateAt(sectionRef.current?.querySelector(`[data-drop="${dropIdOf(spot, index)}"]`) ?? null, action.type === 'place' ? landingDelay(true, false) : 0, spellTrapOf(cardOf(id).apiCard))
    }
    // El deck se baraja con el dibujo del paso (`shuffles`); la mano, cuando está entera.
    if (step.shuffle) handShuffleRef.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cardOf` sólo lee la carta
  }, [step])

  // Cada efecto se va solo, `FX_MS` después de dibujarse (`shownRef`: cuándo se dibujó cada uno, por su `key`). Un solo temporizador, al más próximo (y de ahí al siguiente): los que vencen
  // juntos (el destello y las cartas grandes de una activación) se van en un solo dibujo.
  const shownRef = useRef(new Map<number, number>())

  useEffect(() => {
    const now = Date.now()
    const shown = new Map<number, number>()
    let ends = FX_NAMES.flatMap((name) => {
      const key = fxKeyOf(fx, name)

      if (key === null) return []
      shown.set(key, shownRef.current.get(key) ?? now)

      return [{ name, key, end: shown.get(key)! + FX_MS[name] }]
    })
    let timer = 0
    const arm = () => {
      if (ends.length === 0) return
      timer = window.setTimeout(
        () => {
          const at = Date.now()
          const gone = ends.filter(({ end }) => end <= at + 2)

          ends = ends.filter(({ end }) => end > at + 2)
          // Sólo si sigue siendo el mismo (otro paso pudo haber traído uno nuevo en su lugar).
          setFxStep((current) => {
            const left = { ...current.fx }

            for (const { name, key } of gone) if (fxKeyOf(left, name) === key) left[name] = null

            return FX_NAMES.some((name) => left[name] !== current.fx[name]) ? { ...current, fx: left } : current
          })
          arm()
        },
        Math.min(...ends.map(({ end }) => end)) - Date.now(),
      )
    }

    shownRef.current = shown
    arm()

    return () => window.clearTimeout(timer)
  }, [fx])

  // El ataque del rival: la espada sale de su monstruo hacia la carta tuya atacada, o hacia tu barra de vida si es directo. `announcement` es el mismo objeto hasta que llega otro ataque.
  const announcement = duel?.announcement

  useEffect(() => {
    if (announcement) {
      setStrike(strikeOf({ from: `[data-rival-card-id="${announcement.attackerId}"]`, to: announcement.targetId === undefined ? undefined : `[data-card-id="${announcement.targetId}"]`, direct: 'mine', bounds: sectionRef.current }))
    }
  }, [announcement])

  // La mano: el orden que le dio el jugador, y el reparto de a una carta desde el mazo (que se baraja con cada mano nueva).
  const [handOrder, setHandOrder] = useState<string[]>([])
  const [dealt, setDealt] = useState(() => (duel?.dealt ? state.hand.length : 0))
  // La mesa de arranque que ya llegó repartida (`duel.dealt`): con ésa, ni barajado ni reparto.
  const [dealtStart] = useState(() => (duel?.dealt ? session.initial : null))
  const [shuffleKey, setShuffleKey] = useState(0)
  // El deck se baraja a la vista con una mano nueva o un barajado a mano (`shuffleKey`) y con cada paso que baraja (`fxStep.shuffles`, que cambia en el mismo dibujo del paso): sus capas, después del dibujo.
  const deckKey = shuffleKey + fxStep.shuffles
  const deckRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (deckKey > 0) shuffleDeck(deckRef.current?.querySelectorAll('[data-layer]') ?? [])
  }, [deckKey])
  const fieldRef = useRef<HTMLDivElement | null>(null)
  // El campo se dibuja cuando ya hay mano repartida: el efecto de abajo lo espera (por eso es estado y no sólo una referencia).
  const [fieldNode, setFieldNode] = useState<HTMLDivElement | null>(null)
  const setField = useCallback((node: HTMLDivElement | null) => {
    fieldRef.current = node
    setFieldNode(node)
  }, [])

  /**
   * La entrada larga (`playEntrance`) de lo que sale del Extra Deck o de un Ritual, sobre su casilla: la carta (tuya, `mine`, o del rival) y el fantasma de su vuelo no se ven hasta el
   * golpe. Con «Livianos» o movimiento reducido no va: devuelve `false` y queda la llegada de siempre.
   */
  const enter = (tone: ArrivalTone, id: string, cell: Element, mine: boolean, materials: number, art: string | null): boolean => {
    const kind = entranceOf(tone)
    if (!kind || !entranceAllowed()) return false
    const escaped = CSS.escape(id)
    // La carta, el fantasma de su vuelo y el destello de la casilla (`LandingBurst`): la entrada trae su golpe.
    const hide = [...(sectionRef.current?.querySelectorAll(mine ? `[data-card-id="${escaped}"]` : `[data-rival-card-id="${escaped}"]`) ?? []), ...document.querySelectorAll(`[data-flight-ghost="${escaped}"]`), ...cell.querySelectorAll('[data-fx="landing"]')]
    entrance.current?.cancel()
    // La caja de la carta (con su forma, no la de la casilla), en el centro de la casilla: medida sin las transformaciones de un vuelo en curso.
    const box = cell.getBoundingClientRect()
    const card = hide.find((element): element is HTMLElement => element instanceof HTMLElement && sectionRef.current?.contains(element) === true && element.offsetWidth > 0)
    const [w, h] = card ? [Math.min(box.width, card.offsetWidth), Math.min(box.height, card.offsetHeight)] : [box.width, box.height]
    const played = playEntrance({
      kind,
      cell: new DOMRect(box.left + (box.width - w) / 2, box.top + (box.height - h) / 2, w, h),
      art,
      materials,
      hide,
      field: fieldRef.current,
      onDone: () => {
        if (entrance.current !== played) return
        entrance.current = null
        onEnteringRef.current?.(false)
      },
    })
    entrance.current = played
    if (played) onEnteringRef.current?.(true)
    return played !== null
  }

  /**
   * La Invocación por Péndulo es una sola escena con todas sus cartas (`playPendulum`), pero la mesa las coloca de a una (la cola de «Invocar varias por Péndulo»): mientras falte alguna de la misma Invocación, la que llega espera escondida (`pendulumWait`, sin anillo); con la última, la escena. Cortar la cola la lanza con las que hay;
   * saltar o deshacer, no (vuelven a verse).
   */
  const pendulumWait = useRef<{ id: string; cell: Element; held: Playing[]; mine: boolean }[]>([])
  const pendulumHidden = (id: string, mine: boolean) => {
    const escaped = CSS.escape(id)
    return [...(sectionRef.current?.querySelectorAll(mine ? `[data-card-id="${escaped}"]` : `[data-rival-card-id="${escaped}"]`) ?? []), ...document.querySelectorAll(`[data-flight-ghost="${escaped}"]`)]
  }
  /** Una carta de una Invocación por Péndulo que llegó: espera escondida si vienen más de la misma (`more`); con la última, la escena. Devuelve si la tomó. */
  const pendulumLanding = (id: string, cell: Element, mine: boolean, more: boolean) => {
    if (!entranceAllowed()) return false
    pendulumWait.current.push({ id, cell, held: [], mine })
    if (!more) {
      flushPendulum()
      return true
    }
    const wait = pendulumWait.current.at(-1)!
    wait.held = pendulumHidden(id, mine).map((element) => playFrames(element, [{ opacity: 0 }, { opacity: 0 }], PENDULUM_HOLD_MS))
    return true
  }
  const releasePendulum = () => {
    const waiting = pendulumWait.current
    pendulumWait.current = []
    for (const { held } of waiting) for (const animation of held) animation.cancel()
    return waiting
  }
  const flushPendulum = () => {
    const waiting = releasePendulum()
    if (waiting.length === 0) return
    entrance.current?.cancel()
    const cards = waiting.map(({ id, cell, mine }) => {
      const hide = [...pendulumHidden(id, mine), ...cell.querySelectorAll('[data-fx="landing"]')]
      const box = cell.getBoundingClientRect()
      const card = hide.find((element): element is HTMLElement => element instanceof HTMLElement && sectionRef.current?.contains(element) === true && element.offsetWidth > 0)
      const [w, h] = card ? [Math.min(box.width, card.offsetWidth), Math.min(box.height, card.offsetHeight)] : [box.width, box.height]
      return { cell: new DOMRect(box.left + (box.width - w) / 2, box.top + (box.height - h) / 2, w, h), art: mine ? artById(id) : (rivalFlights?.artOf(id) ?? null), hide }
    })
    const played = playPendulum({
      cards,
      field: fieldRef.current,
      onDone: () => {
        if (entrance.current !== played) return
        entrance.current = null
        onEnteringRef.current?.(false)
      },
    })
    entrance.current = played
    if (played) onEnteringRef.current?.(true)
    else for (const { cell } of waiting) impactOn(cell, fieldRef.current, 'light', 0, 'pendulum')
  }

  /**
   * La beta «Imagen de la carta al invocar» (`app/summon-art.ts`, apagada de fábrica): la irrupción en capas, una sola vez por carta (por su imagen) en el duelo, sobre la llegada de siempre.
   * Un combo que se repasa no la lleva (como el replay y el video). Devuelve si salió.
   */
  const burstSeen = useRef<{ initial: MatSession['initial']; arts: Set<string> }>({ initial: session.initial, arts: new Set() })
  const [rivalBurst, setRivalBurst] = useState<{ id: string; at: number } | null>(null)
  const burst = (tone: ArrivalTone, id: string, art: string | null): boolean => {
    if (!art || isToken(id) || session.replay || !summonArtOn() || !summonArtFits(tone)) return false
    if (burstSeen.current.initial !== session.initial) burstSeen.current = { initial: session.initial, arts: new Set() }
    if (burstSeen.current.arts.has(art) || !playSummonArt(art, fieldRef.current)) return false
    burstSeen.current.arts.add(art)
    return true
  }

  // El impacto de una Invocación (`field-impact.ts`): el anillo desde la casilla y la sacudida del campo cuando la carta la toca. Por el DOM, sin dibujar la mesa de nuevo.
  const landingKey = landing?.key
  useEffect(() => {
    if (!landing || landingKey === undefined) return
    const cell = sectionRef.current?.querySelector(`[data-drop="${dropIdOf(landing.spot, landing.index)}"]`) ?? null
    const placed = landing.spot === 'mz' || landing.spot === 'emz' ? state[landing.spot][landing.index] : null
    // Un combo guardado que se repasa (`session.replay`) grabado antes de la marca del núcleo (sin `sure`: el Péndulo se deducía): ahí no va.
    const sure = surePendulum(landing, session.replay && !session.sure)
    const tone = landingToneOf(sure, summonCardOf(placed?.id))
    const step = fxStep.step && 'action' in fxStep.step ? fxStep.step.action : null
    // ¿Falta otra de la misma Invocación? Lo marca el núcleo (`more`) o la cola de la mesa manual tiene más sin colocar.
    if (sure.pendulum && placed && cell && pendulumLanding(placed.id, cell, true, Boolean(landing.more) || (pendulumQueue?.ids.some((id) => id !== placed.id && locateCard(state, id)?.kind !== 'spot') ?? false))) return
    const materials = step?.type === 'summon' ? step.materials.length : (placed?.materials.length ?? 0)
    if (placed && cell && enter(tone, placed.id, cell, true, materials, artById(placed.id))) return
    // La beta: sólo lo que llega volando o cae de la mano (no el Volteo, una ficha ni lo que cambia de manos).
    if (placed && (landing.flies || landing.dropped)) burst(tone, placed.id, artById(placed.id))
    impactOn(cell, fieldRef.current, shakeOf({ landing: landing.tone }), landingDelay(landing.flies, landing.dropped), tone)
    // Una vez por Invocación (su `key`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landingKey])

  // Se cortó la cola de «Invocar varias por Péndulo»: la escena, con las que se colocaron.
  useEffect(() => {
    if (!pendulumQueue && pendulumWait.current.length > 0) flushPendulum()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo cuando se va la cola
  }, [pendulumQueue])

  // Saltar o deshacer corta la entrada en curso (no era de este paso) y las del Péndulo que esperaban vuelven a verse.
  const cut = fxStep.step !== null && 'cut' in fxStep.step
  useEffect(() => {
    if (!cut) return
    entrance.current?.cancel()
    releasePendulum()
  }, [cut, fxStep])

  // Las del rival: la mesa no recibe sus jugadas, sólo ve su campo cambiar (`rivalFlights`): un monstruo que llega boca arriba a una zona, de a uno (un `sync` que trae varios no es un golpe).
  const rivalState = rivalFlights?.state ?? null
  const rivalBefore = useRef(rivalState)
  // Repasando un combo, sus escenas sólo al avanzar un paso: saltar no las trae, como lo tuyo.
  const stepped = Boolean(duel) || (fxStep.step !== null && 'action' in fxStep.step)
  // Lo que el rival activa en el campo (su jugada, el automático): el mismo resplandor que lo tuyo. Va antes del efecto de abajo, que pasa `rivalBefore` a la mesa nueva; activar sin costo no cambia
  // su mesa, así que se sigue por su jugada. En el duelo por enlace (sin jugada), por la carta que muestra al activar (`rivalEffect`).
  const rivalAction = stepped ? rivalFlights?.action : undefined
  const rivalShown = duel?.rivalEffect?.kind === 'activate' && !duel.rivalFlights?.action ? duel.rivalEffect : null
  useEffect(() => {
    const before = rivalBefore.current
    if (!before || !rivalState || typeof CSS === 'undefined' || typeof CSS.escape !== 'function') return
    const spotlight = rivalAction ? matEffects(before, rivalAction).spotlight : undefined
    const ids = spotlight?.kind === 'activate' ? (spotlight.ids ?? [spotlight.id]) : (rivalShown?.cards.map((card) => card.id) ?? [])
    for (const id of ids) {
      if (locateCard(rivalState, id)?.kind !== 'spot') continue
      const card = sectionRef.current?.querySelector(`[data-rival-card-id="${CSS.escape(id)}"]`)
      activateAt(card?.closest('[data-rival-drop], [data-drop]') ?? card?.parentElement ?? null, rivalAction?.type === 'place' ? Math.round(FLIGHT_MS * LANDING_AT) : 0, spellTrapOf(cardOf(id).apiCard))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez por jugada (o por carta mostrada); `cardOf` sólo lee la carta
  }, [rivalAction, rivalShown?.key])
  useEffect(() => {
    const before = rivalBefore.current
    rivalBefore.current = rivalState
    if (!before || !rivalState || before === rivalState || !stepped || typeof CSS === 'undefined' || typeof CSS.escape !== 'function') return
    // Su jugada, si la trae (el automático y el combo grabado ahí: con las marcas del núcleo): un Sacrificio destella donde estaba la carta, sobre el comienzo de su vuelo (la carta ya no está en la casilla).
    const action = rivalAction
    const moved = action?.type === 'move' && locateCard(rivalState, action.id)?.kind !== 'spot' ? action : null
    const left = moved ? matEffects(before, moved) : null
    if (moved && (left?.sacrifice || left?.destroyed)) {
      const rect = document.querySelector(`[data-flight-ghost="${CSS.escape(moved.id)}"]`)?.getBoundingClientRect()
      if (rect && left.sacrifice) sacrificeAt(rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width)
      // Destruida: su onda cian, igual que lo tuyo.
      if (rect && left.destroyed) leaveAt(rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width, FX_RGB.cyan)
    }
    const [arrived, ...more] = arrivals(before, rivalState)
    if (!arrived || more.length > 0) return
    const card = sectionRef.current?.querySelector(`[data-rival-card-id="${CSS.escape(arrived.id)}"]`)
    // La llegada de su jugada (el automático: `place` con las marcas del núcleo, `summon` con su mecánica): por Péndulo, la escena; por Sacrificio, el anillo rojo; del Extra Deck, su entrada.
    // En el repaso de un combo grabado antes de la marca del núcleo (sin `sure`), su Péndulo no se cree (`surePendulum`), como lo tuyo.
    const told = (action?.type === 'place' || action?.type === 'summon') && action.id === arrived.id ? matEffects(before, action).landing : undefined
    const landing = told && surePendulum(told, !duel && !session.sure)
    // La casilla: la Zona Extra es una de las tuyas (`data-drop`); sus Zonas Principales (`DuelTable`) no llevan marca, así que es la que tiene la carta.
    const cell = card?.closest('[data-rival-drop], [data-drop]') ?? card?.parentElement ?? null
    if (landing?.pendulum && cell && pendulumLanding(arrived.id, cell, false, Boolean(landing.more))) return
    const tone = landing ? landingToneOf(landing, summonCardOf(arrived.id)) : arrivalToneOf(arrived, summonCardOf(arrived.id))
    const placed = rivalState[arrived.spot][arrived.index]
    if (cell && enter(tone, arrived.id, cell, false, placed?.materials.length ?? 0, rivalFlights?.artOf(arrived.id) ?? null)) return
    // La beta reemplaza la carta grande que el duelo por enlace muestra al invocar (`rivalEffect`, que llega un dibujo después): no se suman las dos.
    if (burst(tone, arrived.id, rivalFlights?.artOf(arrived.id) ?? null)) setRivalBurst({ id: arrived.id, at: Date.now() })
    impactOn(cell, fieldRef.current, shakeOf({ arrival: arrived.from }), Math.round(FLIGHT_MS * LANDING_AT), tone)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `summonCardOf` y `enter` sólo leen la carta y la mesa
  }, [rivalState])

  // La vista 3D se agranda hasta ocupar el lugar que tiene (la inclinación le quita alto y la perspectiva, fondo): el campo con la mano del rival crece parejo desde su borde de abajo (que no se mueve, así la mano
  // y todo lo de abajo siguen en su lugar) hasta donde entra a lo ancho y hasta la barra de arriba. Se mide a tamaño natural y se le avisa al CSS con `--field-zoom`; no cambia el diseño (la grilla ni el scroll).
  useLayoutEffect(() => {
    const field = fieldNode
    const column = columnRef.current

    if (!field || !column) {
      return
    }

    if (view !== '3d' || !isDesktop) {
      field.style.removeProperty('--field-zoom')
      column.style.removeProperty('--field-overhang')

      return
    }

    const measure = () => {
      field.style.setProperty('--field-zoom', '1')

      const box = field.getBoundingClientRect()
      const hand = field.querySelector('[data-rival-drop="hand"]')?.getBoundingClientRect()
      const area = column.getBoundingClientRect()
      // Con la barra de arriba dentro de la columna (sin laterales) el campo no puede subir más que ella; con laterales, la barra está a los costados. En la práctica, tampoco más que la mano del rival del simulador de handtraps.
      const strip = column.querySelector('[data-rival-strip]')
      const headerBottom = isDuel && !rails ? (column.firstElementChild?.getBoundingClientRect().bottom ?? area.top) : (strip?.getBoundingClientRect().bottom ?? area.top)
      // El ancho del campo son sus casillas (la grilla se centra y puede ser más angosta que su caja).
      const style = getComputedStyle(field)
      const tracks = style.gridTemplateColumns.split(' ').map(parseFloat).filter(Number.isFinite)
      const tracksWidth = tracks.reduce((sum, track) => sum + track, 0) + (parseFloat(style.columnGap) || 0) * Math.max(0, tracks.length - 1)
      const zoom = fieldZoom({
        width: tracksWidth || box.width,
        height: box.bottom - Math.min(box.top, hand?.top ?? box.top),
        // Sin laterales, su borde de abajo (el más ancho) entra entero en la columna, sin su `px-4`: ni el Deck ni el Extra Deck se cortan detrás de los paneles.
        availWidth: rails ? area.width - RAILS_SIDE_RESERVE_PX : area.width - 32,
        availHeight: box.bottom - Math.max(area.top, headerBottom) - 8,
      })

      field.style.setProperty('--field-zoom', String(Math.round(zoom * 1000) / 1000))
      // Con laterales el campo agrandado se mete en ellos (sólo se reserva aire): cuánto, por costado, para que lo que va en el lateral debajo de las vidas (la línea del registro, lo que falta elegir) no quede debajo del tablero.
      const columns = rails ? getComputedStyle(column).gridTemplateColumns.split(' ').map(parseFloat) : []

      column.style.setProperty('--field-overhang', `${columns.length === 3 ? Math.max(0, Math.round(((tracksWidth || box.width) * zoom - columns[1]!) / 2)) : 0}px`)
    }

    measure()

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)

    observer?.observe(column)
    observer?.observe(field)

    return () => {
      observer?.disconnect()
      field.style.removeProperty('--field-zoom')
      column.style.removeProperty('--field-overhang')
    }
  }, [fieldNode, view, isDesktop, isDuel, rails, hasRivalStrip])

  // Escritorio automático: tu mano crece con el alto libre debajo del grupo del campo y la mano (hasta el borde de la columna o, sin laterales, hasta la fila de abajo), hasta una casilla
  // (`growHand`). Sale del tamaño de la ventana y de los paneles, nunca de lo que pasa en el duelo; el alto que suma lo descuenta su margen negativo: el campo no se mueve. A lo ancho va entre tu Extra Deck y
  // tu Deck como se ven (`handInset`), y crece sólo hasta arriba de tu chapa y los botones que le quedan debajo (`handFloor`): crecida, con muchas cartas o con una levantada, no tapa nada.
  const groupRef = useRef<HTMLDivElement | null>(null)
  const handSlots = Math.max(session.initial.hand.length, 1)
  const [deskHand, setDeskHand] = useState({ cardWidth: DESKTOP_AUTO_HAND, extra: 0, inset: 0 })

  useLayoutEffect(() => {
    const group = groupRef.current
    const column = columnRef.current
    const field = fieldNode

    if (!deskLine || !group || !column || !field) {
      setDeskHand((now) => (now.extra === 0 && now.inset === 0 && now.cardWidth === DESKTOP_AUTO_HAND ? now : { cardWidth: DESKTOP_AUTO_HAND, extra: 0, inset: 0 }))
      return
    }

    const measure = () => {
      const next = rails ? null : group.nextElementSibling
      const box = group.getBoundingClientRect()
      const inset = handInset(box, ['extra', 'deck'].map((pile) => field.querySelector(`[data-drop="${pile}"]`)?.getBoundingClientRect()), MAT_GAP)
      const floor = handFloor(
        Math.min(column.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(column).paddingBottom) || 0), next ? next.getBoundingClientRect().top - MAT_GAP : Number.POSITIVE_INFINITY),
        { left: box.left + inset, right: box.right - inset },
        // Lo de la columna que queda más abajo que el arriba de tu mano y fuera de ella y del campo: tu chapa y los botones de abajo.
        Array.from(column.querySelectorAll('button, [data-life-badge]'))
          .filter((node) => !group.contains(node))
          .map((node) => node.getBoundingClientRect())
          .filter((rect) => rect.top > box.top),
        MAT_GAP,
      )
      const grown = growHand({
        base: DESKTOP_AUTO_HAND,
        below: floor - box.bottom,
        cell: parseFloat(getComputedStyle(field).gridTemplateColumns.split(' ')[1] ?? '') || 0,
        width: group.clientWidth - 2 * inset,
        slots: handSlots,
      })

      setDeskHand((now) => (now.cardWidth === grown.cardWidth && now.inset === inset ? now : { ...grown, inset }))
    }

    measure()

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)

    observer?.observe(column)
    observer?.observe(group)

    return () => observer?.disconnect()
  }, [fieldNode, deskLine, rails, handSlots])
  // El reparto de una mano nueva suena (el barajado y una carta por vez); las cartas que se suman después, por una jugada, ya suenan con ella.
  const initialDealRef = useRef(true)

  useEffect(() => {
    if (session.initial === dealtStart) return
    initialDealRef.current = true
    handShuffleRef.current = false
    setHandOrder([])
    setDealt(0)
    setShuffleKey((key) => key + 1)
    setPicking(null)
    setCounterMode(null)
    setPendulumPick(null)
    setPendulumQueue(null)
    playSfx('shuffle')
  }, [session.initial, dealtStart])

  const handTotal = state.hand.length
  // Un efecto barajó tu mano (`duel.handShuffle`): como un paso que baraja, cuando está entera. Sólo al subir (montarse con la cuenta puesta no baraja) y si no se está barajando ya.
  const effectShuffle = duel?.handShuffle ?? 0
  const effectShuffleSeen = useRef(effectShuffle)

  useEffect(() => {
    if (effectShuffle === effectShuffleSeen.current) return
    effectShuffleSeen.current = effectShuffle
    if (!shuffling(sectionRef.current?.querySelectorAll('[data-drop="hand"] [role="listitem"]') ?? [])) handShuffleRef.current = true
  }, [effectShuffle])

  // La mano que se baraja (un paso que baraja o que le suma una carta, o un efecto), ya entera: si la carta nueva todavía vuela, `shuffleHand` espera a que aterrice.
  useEffect(() => {
    if (!handShuffleRef.current || dealt < handTotal) return
    handShuffleRef.current = false
    shuffleHand(sectionRef.current?.querySelectorAll('[data-drop="hand"] [role="listitem"]') ?? [])
  }, [step, dealt, handTotal, effectShuffle])

  useEffect(() => {
    if (dealt >= handTotal) {
      initialDealRef.current = false
      return
    }

    if (prefersReducedMotion()) {
      setDealt(handTotal)
      return
    }

    const timer = window.setTimeout(
      () => {
        if (initialDealRef.current) playSfx('draw')
        setDealt((count) => count + 1)
      },
      dealt === 0 ? FIRST_DEAL_MS : NEXT_DEAL_MS,
    )
    return () => window.clearTimeout(timer)
  }, [dealt, handTotal])

  // La carta soltada en una zona que todavía espera que se elija cómo sale (el menú de esa zona, o los Sacrificios o materiales) se queda en la zona,
  // en vez de volver a la mano; si se cancela, vuelve. Sin jugada no hay cambio de estado: es sólo cómo se la dibuja mientras tanto. En automático, también mientras el núcleo la cuenta.
  const autoDropped = duel?.auto?.dropped ?? null
  const pending = useMemo<({ id: string } & MatTarget) | null>(() => {
    const waiting =
      menu?.kind === 'card' && menu.drop
        ? { id: menu.id, ...menu.drop }
        : (picking?.kind === 'tributes' || picking?.kind === 'materials') && picking.dropped && picking.zone
          ? { id: picking.action.id, ...picking.zone }
          : autoDropped

    // Sólo espera mientras la mesa sigue como estaba al soltarla (la carta en una pila y la zona libre): si cambió por debajo (deshacer, un arrastre
    // a esa zona), no hay nada que dibujar esperando y la carta se queda donde está.
    return waiting && locateCard(state, waiting.id)?.kind === 'pile' && !placedAt(state, waiting.zone, waiting.index) ? waiting : null
  }, [menu, picking, state, autoDropped])
  const pendingId = pending?.id ?? null

  // Si la mesa cambia por debajo de lo que esperaba una elección (deshacer, un paso del panel, un arrastre, otro combo), el menú y los Sacrificios o
  // materiales que se estaban eligiendo ya no valen: se cancelan. Jugar desde el menú ya los cierra por su cuenta.
  // Una marca de objetivo que se quita sola (ver `TARGET_MS`) es una jugada más, pero no mueve nada: no cancela lo que se estaba eligiendo (tampoco las de un lote, que vencen juntas).
  // Como los efectos del paso, en el mismo dibujo (`fxStep` todavía es el paso anterior): un efecto era otro dibujo de la mesa con los vuelos en el aire.
  const lastAction = session.actions[session.cursor - 1]
  const lastType = lastAction ? playType(lastAction) : undefined
  const shownLast = fxStep.actions[fxStep.cursor - 1]

  if ((fxStep.cursor !== session.cursor || fxStep.initial !== session.initial || (shownLast ? playType(shownLast) : undefined) !== lastType) && lastType !== 'target') {
    if (menu !== null) setMenu(null)
    if (picking !== null) setPicking(null)
  }

  // Después de cada dibujo: el paso nuevo lee la anterior al dibujarse (`nextFxStep`); al jugarse, la carta ya no está esperando.
  useEffect(() => {
    pendingRef.current = pendingId
  }, [pendingId])

  const orderedHand = useMemo(() => mergeHandOrder(handOrder, state.hand), [handOrder, state.hand])
  const handCards = useMemo<HandCardData[]>(() => orderedHand.slice(0, dealt).filter((id) => id !== pendingId).map((id) => ({ id, ...cardOf(id) })), [orderedHand, dealt, cardOf, pendingId])
  const isDealt = dealt >= handTotal
  // Celular: las salidas y problemas van plegados en una píldora de la barra de arriba (en el lugar libre antes de Deshacer) que los abre debajo de ella; antes flotaban sobre la mano y, en
  // «Jugar solo automático» (la mano sube sobre el campo) o en una pantalla baja, tapaban tus magias, trampas y pilas. En escritorio van abajo del panel lateral.
  const rulesPill = footer && footerSummary && isDealt && !isDesktop ? <RulesPill summary={footerSummary}>{footer}</RulesPill> : null

  // Las cartas vuelan entre zonas con cada jugada (y al reproducir un combo): `artById`, de arriba.
  // Las cartas se miden de nuevo cuando todo quedó quieto (ver `useCardFlights`): si no, el reparto, una carta robada o buscada y la mano reacomodada
  // dejaban la medida de cuando todavía volaban, y la próxima jugada arrancaba de ahí (desde el mazo, con una carta gigante y estirada).
  // La carta del menú se levanta (crece un 15 %): se vuelve a medir, así al jugarla sale volando desde donde se ve.
  // Achicar o agrandar un panel de los costados (o la ventana) corre las cartas sin jugada: también se vuelven a medir, así la próxima jugada no las hace volar desde donde estaban antes.
  const fitKey = `${screen}:${panels.left.value}:${panels.right.value}`
  const { dealsFromDeck } = useCardFlights(sectionRef, state, artById, `${isDesktop}:${dealt}:${handOrder.join(',')}:${pendingId ?? ''}:${menu?.kind === 'card' ? menu.id : ''}:${fitKey}`)
  // El rival tocó su deck o sumó una carta a su mano: su deck y su mano se barajan (lo ve quien mira).
  const rivalShuffle = duel?.rivalShuffle ?? 0
  useEffect(() => {
    if (rivalShuffle === 0) return

    const root = sectionRef.current
    shuffleDeck(root?.querySelectorAll('[data-rival-drop="deck"] [data-layer]') ?? [])
    shuffleHand(root?.querySelectorAll(THEIR_HAND_CARDS) ?? [])
  }, [rivalShuffle])
  // Un efecto barajó su mano: sólo su mano (si no se está barajando ya, por sumarle una carta).
  const rivalHandShuffle = duel?.rivalHandShuffle ?? 0
  useEffect(() => {
    const cards = sectionRef.current?.querySelectorAll(THEIR_HAND_CARDS) ?? []

    if (rivalHandShuffle !== 0 && !shuffling(cards)) shuffleHand(cards)
  }, [rivalHandShuffle])
  // Las cartas del rival, con sus propias marcas en el DOM (`data-rival-card-id`, `data-rival-drop`).
  useCardFlights(sectionRef, rivalFlights?.state ?? null, rivalFlights?.artOf ?? NO_ART, `rival:${fitKey}`, 'theirs')

  // El aviso de «Deshacer» de lo que acabás de activar: en la práctica, la jugada `at` (se ve mientras es la última y no se deshizo); en el automático lo arma la pantalla (`duel.undoPlay`).
  const practice = !duel
  const [manualPlay, setManualPlay] = useState<(UndoPlay & { at: number }) | null>(null)
  const timedPlay = useUndoPlay(manualPlay)
  const undoPlay = duel ? (duel.undoPlay ?? null) : timedPlay && !session.replay && session.cursor === timedPlay.at && session.actions.length === timedPlay.at ? timedPlay : null

  // Reproducir un combo: las jugadas avanzan solas (arranca al cargarlo; cualquier jugada propia lo pausa), más rápido con el avance rápido.
  const [autoplay, setAutoplay] = useState(false)
  const [speed, setSpeed] = useState<ReplaySpeed>(1)

  useEffect(() => {
    if (!autoplay || !isDealt) return

    if (session.cursor >= session.actions.length) {
      setAutoplay(false)
      return
    }

    // Con una entrada larga en curso, la jugada siguiente espera a que termine (cortada, no sigue).
    let live = true
    const timer = window.setTimeout(() => {
      const busy = entrance.current
      if (!busy) onSeek(session.cursor + 1)
      else busy.finished.then(() => live && onSeek(session.cursor + 1), () => {})
    }, AUTOPLAY_MS / speed)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [autoplay, isDealt, session.cursor, session.actions.length, onSeek, speed])

  // Abrir un menú o elegir Sacrificios también pausa la reproducción: si no, los pasos seguirían avanzando por debajo de lo que se está eligiendo.
  useEffect(() => {
    if (menu || picking || counterMode !== null) setAutoplay(false)
  }, [menu, picking, counterMode])

  // Una marca de objetivo dura `TARGET_MS` y se quita sola, con la misma jugada que la saca a mano (así el rival también la ve irse). Las de un mismo lote vencen juntas, en una sola jugada
  // («Sacás el target de A, B y C»); las sueltas, cada una con su plazo. Si se está repasando un combo, no se toca. En automático, nunca: la mesa no despacha (la mira la quita el núcleo).
  const dispatchRef = useRef(onDispatch)
  // Por la jugada que las marcó (su lugar en la lista): su plazo y las cartas que siguen marcadas.
  const targetTimers = useRef(new Map<number, { timer: number; ids: string[] }>())
  const idle = session.cursor === session.actions.length && !autoplay && !duel?.auto

  useEffect(() => {
    dispatchRef.current = onDispatch
  }, [onDispatch])

  useEffect(() => {
    const groups = targetTimers.current

    for (const [step, group] of groups) {
      group.ids = idle ? group.ids.filter((id) => state.targeted.includes(id)) : []

      if (group.ids.length === 0) {
        window.clearTimeout(group.timer)
        groups.delete(step)
      }
    }

    if (!idle) return

    const timed = new Set([...groups.values()].flatMap((group) => group.ids))

    for (const id of state.targeted) {
      if (timed.has(id)) continue

      // La última jugada que le tocó la mira es la que la marcó.
      const step = session.actions.findLastIndex((action) => (action.type === 'batch' ? action.actions : [action]).some((part) => part.type === 'target' && part.id === id))
      const known = groups.get(step)

      if (known) {
        known.ids.push(id)
        continue
      }

      const group = { timer: 0, ids: [id] }

      group.timer = window.setTimeout(() => {
        groups.delete(step)

        const [first, ...rest] = group.ids

        if (first !== undefined) dispatchRef.current(rest.length === 0 ? { type: 'target', id: first } : { type: 'batch', actions: group.ids.map((card) => ({ type: 'target', id: card })) })
      }, TARGET_MS)
      groups.set(step, group)
    }
  }, [state.targeted, idle, session.actions])

  useEffect(() => {
    const groups = targetTimers.current

    return () => {
      groups.forEach((group) => window.clearTimeout(group.timer))
      groups.clear()
    }
  }, [])

  const closeViewer = useCallback(() => {
    // Después de mirar el deck sin sacar nada se baraja, como en la mesa real (y la jugada queda anotada). Vacío no hay nada que barajar: tocarlo sin cartas no deja un paso de más.
    // En automático no: el deck lo lleva el núcleo y la mesa nunca despacha.
    if (viewer === 'deck' && state.deck.length > 0 && !isAuto) {
      onDispatch({ type: 'shuffle', seed: randomSeed() })
      setShuffleKey((key) => key + 1)
    }

    setViewer(null)
  }, [viewer, onDispatch, state.deck.length, isAuto])

  // El visor no tapa el campo, así que se puede tocar otra pila con uno abierto: cambia lo que muestra. Dejar el deck por otra pila es dejar de mirarlo: se baraja, como al cerrarlo.
  const openViewer = useCallback(
    (pile: MatPile) => {
      if (viewer === 'deck' && pile !== 'deck') closeViewer()
      setViewer(pile)
      // Guardado debajo de una pregunta del núcleo, tocar su pila lo trae encima.
      setShelf((current) => (current?.pile === pile ? { ...current, pile: null } : current))
    },
    [viewer, closeViewer],
  )

  // El visor de las pilas del rival va en el mismo lugar: al abrirse, el de la mesa se cierra (sólo entonces: abrir el de la mesa cierra el del rival, ver `DuelScreen`).
  const rivalViewing = Boolean(duel?.rivalViewing)
  const closeViewerRef = useRef(closeViewer)

  useEffect(() => {
    closeViewerRef.current = closeViewer
  }, [closeViewer])

  useEffect(() => {
    if (rivalViewing) closeViewerRef.current()
  }, [rivalViewing])

  /** Jugar mirando el deck (sacar una carta o varias, revelarla, adjuntarla): el resto se baraja en la misma jugada (buscar = un paso, que se deshace entero; nunca dos jugadas de un toque). */
  const searching = useCallback((action: MatAction) => viewer === 'deck' && cardsOfPlay(action).some((id) => state.deck.includes(id)), [viewer, state.deck])

  // El asistente de la mesa (`app/mat-assistant.ts`): se acuerda de lo que se activó acá para decirlo **en el menú**, en voz baja, cuando se elige qué efecto activar («Ya lo usaste este turno»). No hay ningún cartel: sin manejo de
  // cadenas, activar otra vez un efecto es la forma de preguntarle al rival si quiere responder (Gastón, 2026-10-20), así que repetir una activación no es un error de nadie.
  const activationsRef = useRef<Activation[]>([])
  const turnNumber = duel?.turnNumber ?? state.turn
  // Los efectos de cada carta, por separado, llegan en un archivo aparte: cuando llegan, el menú de una carta se vuelve a armar.
  const [effectsReady, setEffectsReady] = useState(cardEffectMapLoaded)

  useEffect(() => {
    void loadCardEffects()
    void loadCardEffectMap().then(() => setEffectsReady(true))
  }, [])

  // `action` es la jugada que activa la carta `id`: `activate` (el efecto de una carta boca arriba, de una de la mano o del Cementerio) o, en una Mágica o una Trampa, la carta que queda boca arriba (`spellTrapActivation`).
  const recordUsage = useCallback(
    (action: MatAction, id: string) => {
      const card = cardOf(id)
      const api = card.apiCard
      const passcode = api?.ygoprodeckId
      const effectIndex = action.type === 'activate' ? action.effect : undefined

      if (passcode === undefined || isForeignId(id)) return

      // Con el efecto elegido (en una carta que se cuenta por efecto) vale el límite de **ese** efecto; si no, el de la carta entera. Al activar una Mágica o una Trampa (dejarla boca arriba) vale sólo el límite de la activación.
      const effect = effectIndex === undefined ? undefined : countableEffects(cardEffects(passcode, api?.description ?? '').effects)?.[effectIndex]
      const activation = action.type !== 'activate'
      const cardFacts = getCardEffectFacts(passcode) ?? 0
      const facts = effect ? effect.facts : activation ? activationFacts(cardFacts) : cardFacts

      if ((facts & LIMIT_FACTS) === 0) return

      // Sólo cuentan las activaciones que siguen en el registro: si se deshizo una, no cuenta.
      const live = new Set<MatAction>(session.actions)
      const past = activationsRef.current.filter((activation) => live.has(activation.action))
      const key = effect && effectIndex !== undefined ? effectKey(facts, passcode, id, effectIndex) : limitKey(facts, passcode, id)

      activationsRef.current = [...past, { action, turn: turnNumber, key }]
    },
    [cardOf, session.actions, turnNumber],
  )

  const play = useCallback(
    (action: MatAction) => {
      const searched = searching(action)
      const played = searched ? shuffledIn(action, randomSeed()) : action
      const activated = played.type === 'activate' ? played.id : spellTrapActivation(state, played, kindOf)
      // Las reglas de turno (una Invocación Normal, una de Péndulo): avisa, no frena.
      const repeated = repeatedTurnRule(session.initial, session.actions.slice(0, session.cursor), played)

      onDispatch(played)
      // La práctica: lo que activaste, con su aviso de «Deshacer» (otra jugada lo saca).
      if (practice) setManualPlay(activated === null ? null : { key: Date.now(), art: artOf(cardOf(activated)), at: session.cursor + 1 })
      if (activated !== null) recordUsage(played, activated)
      if (repeated !== null) showToastMessage(t(repeated === 'normalSummon' ? 'practice.assistant.normalAgain' : 'practice.assistant.pendulumAgain'), 'warning')
      setMenu(null)
      setPicking(null)
      setAutoplay(false)

      if (played.type === 'shuffle' || ((played.type === 'move' || played.type === 'place') && played.shuffle !== undefined)) {
        setShuffleKey((key) => key + 1)
      }

      // Marcar un target (una carta o varias) desde el visor de una pila lo cierra: la mira cae sobre la casilla, que ya muestra la última marcada, y se ve. Quitarlo deja el visor como está.
      // Lo que se juega con otra carta (el campo sigue vivo con el visor abierto) lo deja abierto: cerrar el deck lo barajaría, y serían dos jugadas de un toque.
      const targeting = playType(played) === 'target'
      const marking = targeting && cardsOfPlay(played).some((id) => !state.targeted.includes(id))
      const fromViewer = viewer !== null && cardsOfPlay(played).some((id) => state[viewer].includes(id))

      if (searched || (fromViewer && marking)) {
        setViewer(null)
      } else if (fromViewer && !targeting) {
        closeViewer()
      }
    },
    [onDispatch, viewer, closeViewer, searching, recordUsage, state, kindOf, session.initial, session.actions, session.cursor, practice, cardOf],
  )

  // Eligiendo a quién atacar (el segundo paso de «Atacar»): el menú no tapa la mesa y se toca el monstruo del rival en el campo; los que se pueden atacar laten (`data-attack-target`, ver index.css).
  const attackAsk = menu?.kind === 'card' && menu.ask?.choices?.some((choice) => choice.action.type === 'attack') ? menu : null
  const attackerId = attackAsk?.id ?? null

  useEffect(() => {
    const section = sectionRef.current

    if (!attackerId || !section) return

    const marked = attackTargets.flatMap((target) => {
      const card = section.querySelector<HTMLElement>(`[data-rival-card-id="${CSS.escape(target.id)}"]`)

      card?.setAttribute('data-attack-target', 'true')

      return card ? [card] : []
    })

    // Un toque en un monstruo del rival lo ataca (antes que su menú de Señalar y Target); un toque en otra carta suya cierra este menú, que no tiene nada que ver.
    const onClick = (event: MouseEvent) => {
      const card = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-rival-card-id]') : null

      if (!card) return

      const target = attackTargets.find((entry) => entry.id === card.dataset.rivalCardId)

      if (!target) {
        setMenu(null)
        return
      }

      event.stopPropagation()
      event.preventDefault()
      play({ type: 'attack', id: attackerId, target: target.id })
    }

    section.addEventListener('click', onClick, true)

    return () => {
      section.removeEventListener('click', onClick, true)
      marked.forEach((card) => card.removeAttribute('data-attack-target'))
    }
  }, [attackerId, attackTargets, play])

  // Eligiendo a quién atacar en el duelo automático (`duel.aim`), con el mouse: la estela va de tu monstruo al del rival que está debajo del puntero (los que se pueden atacar llevan
  // `data-attack-target`). Con el dedo no hay estela, sólo el aro: apuntar a todos a la vez sería ruido. Se guarda con su atacante: otro ataque empieza sin objetivo.
  const aim = duel?.aim ?? null
  const [aimAt, setAimAt] = useState<{ aim: string; target: string } | null>(null)
  const aimTarget = aim !== null && aimAt?.aim === aim ? aimAt.target : null

  useEffect(() => {
    const section = sectionRef.current

    if (aim === null || !section) return
    const over = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-attack-target="true"][data-rival-card-id]')?.dataset.rivalCardId : undefined

      setAimAt(target ? { aim, target } : null)
    }
    const leave = () => setAimAt(null)

    section.addEventListener('pointerover', over)
    section.addEventListener('pointerleave', leave)

    return () => {
      section.removeEventListener('pointerover', over)
      section.removeEventListener('pointerleave', leave)
    }
  }, [aim])

  /** Una jugada del menú: con Sacrificios primero se eligen; si puede salir a varias zonas, la mesa pide elegir una (como "Choose Zones" en DuelingBook). */
  const choose = useCallback(
    (item: MatMenuItem, dropped?: MatTarget) => {
      // Segundo paso del menú ("¿En ataque o en defensa?"): la pregunta se muestra en el mismo menú.
      if (item.choices) {
        setMenu((current) => (current && current.kind !== 'token' && current.kind !== 'phases' ? { ...current, ask: item } : current))
        return
      }

      // "Al deck: al azar": la carta se pone en el deck y se baraja todo con una semilla nueva (varias: entran todas y se baraja una vez, al final del lote).
      if (item.shuffleDeck && item.action.type === 'move') {
        play({ ...item.action, shuffle: randomSeed() })
        return
      }

      if (item.shuffleDeck && item.action.type === 'batch') {
        play({ ...item.action, actions: [...item.action.actions, { type: 'shuffle', seed: randomSeed() }] })
        return
      }

      const pick = (picking: Picking) => {
        setMenu(null)

        // La carta sale del deck recién al elegir la zona: la jugada ya lleva el barajado y el visor se cierra sin barajar aparte.
        if (picking.kind === 'zone' && picking.action.type === 'place' && searching(picking.action)) {
          setPicking({ ...picking, action: { ...picking.action, shuffle: randomSeed() } })
          setViewer(null)
          return
        }

        setPicking(picking)

        if (viewer) {
          closeViewer()
        }
      }

      // La zona se fija sólo si se soltó la carta en una: si no, se elige al final entre las que quedan libres contando las que se liberan (la única libre de antes no vale por sí sola).
      if (item.tributes && item.action.type === 'tribute') {
        pick({ kind: 'tributes', label: item.label, required: item.tributes, chosen: [], action: item.action, zone: dropped, dropped: dropped !== undefined })
        return
      }

      if (item.materials && item.action.type === 'summon') {
        pick({ kind: 'materials', label: item.label, chosen: [], action: item.action, zone: dropped, dropped: dropped !== undefined })
        return
      }

      if (item.targets && item.targets.length > 1 && item.action.type === 'place') {
        pick({ kind: 'zone', label: item.label, action: item.action, targets: item.targets })
        return
      }

      play(item.action)
    },
    [play, viewer, closeViewer, searching],
  )

  const pickZone = (zone: MatSpot, index: number) => {
    // En automático la casilla la pregunta el núcleo: tocarla contesta.
    if (duel?.auto?.zonePick) return duel.auto.zonePick.onPick(zone, index)
    // Invocando desde el Extra, tocar una casilla libre invoca ahí con los materiales que haya (o sin ninguno).
    if (picking?.kind === 'materials') {
      if (!picking.zone && (zone === 'mz' || zone === 'emz')) summonAfter(picking.label, { ...picking.action, materials: picking.chosen }, picking.chosen, { zone, index })
      return
    }

    if (picking?.kind !== 'zone') return

    if (picking.action.type === 'token' || picking.action.type === 'tribute' || picking.action.type === 'summon') {
      if (zone === 'mz' || zone === 'emz') play({ ...picking.action, zone, index })
      return
    }

    play({ ...picking.action, zone, index })
  }

  /** Con los Sacrificios o los materiales elegidos (que dejan el campo), la carta sale a la zona donde se soltó (si sigue libre) o la mesa pide elegir una: confirmar (botón, doble clic) nunca decide la casilla, ni siquiera si queda una sola libre. */
  const summonAfter = (label: string, picked: Extract<MatAction, { type: 'tribute' | 'summon' }>, removed: string[], dropped?: MatTarget) => {
    // Los Monstruos de Péndulo propios que dejan el campo van al Extra Deck boca arriba (`up`).
    const action = withPendulumUp(state, picked, kindOf)
    const after = removed.reduce((current, id) => matReducer(current, { type: 'move', id, to: 'gy' }), state)
    const targets = freeTargets(after, monsterZones(action.type === 'summon'), duel?.rivalEmz)
    const zone = dropped && targets.some((target) => target.zone === dropped.zone && target.index === dropped.index) ? dropped : null

    if (zone) play({ ...action, zone: zone.zone as 'mz' | 'emz', index: zone.index })
    else if (targets.length > 0) setPicking({ kind: 'zone', label, action, targets })
  }

  /** Un monstruo del campo elegido como Sacrificio; con todos elegidos, se pasa a la zona. */
  const pickTribute = (id: string) => {
    if (picking?.kind !== 'tributes') return

    const chosen = toggle(picking.chosen, id)

    if (chosen.length < picking.required) setPicking({ ...picking, chosen })
    else summonAfter(picking.label, { ...picking.action, tributes: chosen }, chosen, picking.zone)
  }

  /** Un monstruo del campo elegido (o deselegido) como material de una Invocación desde el Extra; se confirma con el botón (o, en escritorio, con doble clic en el único material). */
  const lastMaterialTap = useRef<{ id: string; at: number } | null>(null)
  const pickMaterial = (id: string) => {
    if (picking?.kind !== 'materials') return

    const now = Date.now()
    const last = lastMaterialTap.current
    lastMaterialTap.current = { id, at: now }

    // El primer clic lo dejó como único material: el segundo, enseguida y sobre el mismo, confirma sin buscar el botón.
    if (isDesktop && last?.id === id && now - last.at <= DOUBLE_CLICK_MS && picking.chosen.length === 1 && picking.chosen[0] === id) {
      lastMaterialTap.current = null
      summonAfter(picking.label, { ...picking.action, materials: picking.chosen }, picking.chosen, picking.zone)
      return
    }

    setPicking({ ...picking, chosen: toggle(picking.chosen, id) })
  }

  const confirmMaterials = () => {
    // Sin materiales también se invoca: los materiales son una opción, no un requisito.
    if (picking?.kind === 'materials') summonAfter(picking.label, { ...picking.action, materials: picking.chosen }, picking.chosen, picking.zone)
  }

  /** La ficha en esa posición: en la zona donde se soltó, en la única libre, o la mesa pide tocar una zona (de las principales: una ficha no viene del Extra). */
  const summonToken = useCallback(
    (pos: 'atk' | 'def', dropped?: MatTarget) => {
      const targets = freeTargets(state, monsterZones(false))
      const first = dropped ?? targets[0]

      if (!first) {
        setMenu(null)
        return
      }

      const action = { type: 'token' as const, zone: first.zone as 'mz' | 'emz', index: first.index, pos }

      if (dropped || targets.length === 1) {
        play(action)
      } else {
        setMenu(null)
        setPicking({ kind: 'zone', label: t('practice.token.the'), action, targets })
      }
    },
    [state, play],
  )

  // El mouse sobre una carta (la propia, o la del rival a la vista) la muestra en el detalle fijo de la izquierda; al sacarlo, queda la última. Un solo oyente en la mesa: las cartas no llevan uno cada una (y quien lo recibe no vuelve a dibujar
  // si es la misma carta: `useDockPeek`).
  const showHovered = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      // El dedo no pasa el mouse por encima: tocar una carta ya la fija.
      if (event.pointerType === 'touch' || !(event.target instanceof Element)) return

      const own = event.target.closest<HTMLElement>('[data-card-id]')?.dataset.cardId
      const rival = own === undefined ? event.target.closest<HTMLElement>('[data-rival-card-id]')?.dataset.rivalCardId : undefined
      const id = own ?? rival

      if (id === undefined) return

      if (own !== undefined) {
        const { name, apiCard } = cardOf(own)

        onHover?.({ name, card: apiCard })
      } else if (rival !== undefined) {
        onRivalHover?.(rival)
      }
    },
    [cardOf, onHover, onRivalHover],
  )

  const openCard = useCallback(
    (id: string, rect: DOMRect) => {
      // Tocar una carta (la que sea y para lo que sea) también la muestra, fija, en el detalle de la izquierda.
      if (onPeek) {
        const { name, apiCard } = cardOf(id)

        onPeek({ name, card: apiCard })
      }
      // Con una entrada larga en curso, nada (mirarla, sí): el toque no se guarda para después.
      if (entrance.current) return

      // En automático una carta que la pregunta ofrece se elige con el toque; si no, abre su menú con las jugadas legales. Sin ninguna, el menú dice por qué (`duel.auto.whyNot`), ofrece
      // seguir en manual y, sin el detalle fijo a la izquierda, «Ver carta» (como en la mesa manual, tocar siempre muestra algo). Eligiendo cartas o una casilla, tocar otra no hace nada.
      // Con un cartel de fase o de turno en curso, nada (mirarla, sí: el detalle de arriba y mantenerla apretada); el toque no se guarda para después.
      if (duel?.auto) {
        if (banding.current) return
        const { cardPick, zonePick } = duel.auto
        // Eligiendo la casilla, tocar la carta que ocupa una que el núcleo ofrece (el material de un Xyz, de una Sincronía o de un Link: su casilla se libera al invocar) elige esa casilla, como en la mesa manual.
        const where = zonePick ? locateCard(state, id) : null

        if (cardPick?.eligible.has(id)) cardPick.onToggle(id)
        else if (zonePick && where?.kind === 'spot' && zonePick.targets.some((target) => target.zone === where.spot && target.index === where.index)) zonePick.onPick(where.spot, where.index)
        else if (duel.auto.itemsFor(id) || !(cardPick || zonePick)) setMenu({ kind: 'card', id, rect })
        return
      }

      // Poniendo o quitando contadores: tocar una carta del campo suma o resta uno y se sigue; lo demás no hace nada.
      if (counterMode !== null) {
        const where = locateCard(state, id)

        if (where?.kind === 'spot' && (counterMode > 0 || where.placed.counters > 0)) play({ type: 'counter', id, delta: counterMode })
        return
      }

      if (picking?.kind === 'tributes' || picking?.kind === 'materials') {
        if (monstersOnField(state).includes(id)) (picking.kind === 'tributes' ? pickTribute : pickMaterial)(id)
        return
      }

      // Eligiendo la zona, tocar la carta que la ocupa (un Sacrificio o un material que se va) elige esa zona, como en el juego real.
      if (picking?.kind === 'zone') {
        const where = locateCard(state, id)

        if (where?.kind === 'spot' && picking.targets.some((target) => target.zone === where.spot && target.index === where.index)) {
          pickZone(where.spot, where.index)
          return
        }
      }

      setPicking(null)
      setMenu({ kind: 'card', id, rect })
    },
    // pickTribute y pickMaterial leen `picking` y `state` del render actual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [picking, state, counterMode, cardOf, onPeek, duel?.auto],
  )

  /** Soltar una carta de una pila en una zona libre: el menú ofrece lo que la saca ahí (si es una sola jugada, sale así) y la carta se queda en la zona mientras se elige. */
  const dropInto = useCallback(
    (id: string, zone: MatSpot, index: number) => {
      const drop = { zone, index }

      // Una Zona Extra que no se puede usar (la ocupa el rival, o ya hay un monstruo propio en la otra) no recibe cartas.
      if (zone === 'emz' && !freeTargets(state, ['emz'], duel?.rivalEmz).some((free) => free.index === index)) return

      const items = listDropActions(state, id, kindOf, nameOf, drop, duel?.rivalEmz)
      const [first] = items
      const anchor = sectionRef.current?.querySelector(`[data-drop="${dropIdOf(zone, index)}"]`) ?? sectionRef.current

      if (!first) {
        onDispatch({ type: 'place', id, zone, index, pos: 'atk' })
      } else if (items.length === 1 && !first.choices) {
        choose(first, drop)
      } else if (anchor) {
        setPicking(null)
        // Una sola jugada que pregunta (p. ej. Invocación Especial) abre directo la pregunta.
        setMenu({ kind: 'card', id, rect: anchor.getBoundingClientRect(), drop, ask: items.length === 1 ? first : undefined })
      }
    },
    [state, kindOf, nameOf, choose, onDispatch, duel?.rivalEmz],
  )

  /** En automático, lo que el núcleo deja hacer con una carta de la mano soltada en una casilla libre donde puede caer (`fitsZone`); null o vacío si nada. */
  const autoDrop = useCallback(
    (id: string, drop: MatTarget) => (state.hand.includes(id) && !placedAt(state, drop.zone, drop.index) && fitsZone(kindOf(id), drop) ? (duel?.auto?.itemsFor(id, drop) ?? null) : null),
    [state, kindOf, duel?.auto],
  )

  const handleDrop = useCallback(
    (source: MatDragSource, target: MatDropTarget | null) => {
      // En automático sólo se suelta una carta de la mano en una casilla donde tiene jugada: el menú ofrece lo que la saca ahí (con una sola sin pregunta, se hace) y la carta se queda
      // en la casilla mientras se elige y mientras el núcleo la cuenta (`duel.auto.dropped`). Si no hay nada, vuelve a la mano.
      if (duel?.auto) {
        if (target?.kind !== 'spot') return
        const drop = { zone: target.spot, index: target.index }
        const items = autoDrop(source.id, drop) ?? []
        const anchor = sectionRef.current?.querySelector(`[data-drop="${dropIdOf(drop.zone, drop.index)}"]`)

        if (items.length === 1 && !items[0]!.children) items[0]!.onSelect()
        else if (items.length > 0 && anchor) setMenu({ kind: 'card', id: source.id, rect: anchor.getBoundingClientRect(), drop })
        return
      }
      // Arrastrar el deck es robar: soltado fuera de toda zona (o en la mano, abajo) roba la carta del tope. Lo demás, soltado ahí, no hace nada.
      if (!target) {
        if (source.id === DECK_TOP && state.deck.length > 0) onDispatch({ type: 'draw', count: 1 })
        return
      }

      // La ficha soltada en una zona de monstruo principal libre pregunta si sale en ataque o en defensa, ahí mismo.
      if (source.id === NEW_TOKEN) {
        if (target.kind === 'spot' && target.spot === 'mz' && !placedAt(state, target.spot, target.index)) {
          const anchor = sectionRef.current?.querySelector(`[data-drop="${dropIdOf(target.spot, target.index)}"]`) ?? sectionRef.current

          if (anchor) {
            setPicking(null)
            setMenu({ kind: 'token', rect: anchor.getBoundingClientRect(), zone: { zone: target.spot, index: target.index } })
          }
        } else {
          // Soltado sobre una carta del campo (como en DuelingBook), le pone un contador.
          const occupant = target.kind === 'spot' ? placedAt(state, target.spot, target.index) : null

          if (occupant) onDispatch({ type: 'counter', id: occupant.id, delta: 1 })
        }
        return
      }

      if (source.id === DECK_TOP) {
        const top = state.deck[0]
        if (!top) return
        if (target.kind === 'pile') {
          if (target.pile === 'hand') onDispatch({ type: 'draw', count: 1 })
          else if (target.pile === 'gy') onDispatch({ type: 'mill', count: 1 })
          else if (target.pile === 'banished') onDispatch({ type: 'move', id: top, to: 'banished' })
        } else if (target.spot !== 'emz' && !placedAt(state, target.spot, target.index)) {
          dropInto(top, target.spot, target.index)
        }
        return
      }

      const where = locateCard(state, source.id)
      if (!where) return

      if (target.kind === 'pile') {
        // Un Monstruo de Péndulo del campo soltado en el cementerio va al Extra Deck boca arriba (regla de Péndulo); uno del Extra soltado en la mano o el deck, al Extra:
        // si ya estaba en esa pila, no pasa nada.
        const action = pileAction(state, source.id, target.pile, kindOf)
        if (where.kind === 'pile' && action.type === 'move' && action.to === where.pile) return
        onDispatch(action)
        return
      }

      const occupant = placedAt(state, target.spot, target.index)

      if (occupant) {
        if (occupant.id !== source.id && kindOf(occupant.id).xyz && kindOf(source.id).monster) {
          onDispatch({ type: 'attach', id: source.id, to: occupant.id })
        }
        return
      }

      if (where.kind === 'pile') {
        // La Extra Monster Zone es sólo para lo que viene del Extra Deck: de la mano o de otra pila no se cae ahí ni arrastrando.
        if (target.spot === 'emz' && where.pile !== 'extra') return
        dropInto(source.id, target.spot, target.index)
        return
      }

      // Una carta que ya está en el campo cambia de zona como está.
      const pos = where.kind === 'spot' ? where.placed.pos : 'atk'
      onDispatch({ type: 'place', id: source.id, zone: target.spot, index: target.index, pos })
    },
    [state, onDispatch, kindOf, dropInto, duel?.auto, autoDrop],
  )

  const handleTap = useCallback(
    (source: MatDragSource, rect: DOMRect) => {
      // El +: primero qué agregar (una ficha o un contador); de la ficha, la posición (en ataque o en defensa), y la zona se toca después si hay más de una libre.
      if (source.id === NEW_TOKEN) {
        setPicking(null)
        setCounterMode(null)
        setMenu({ kind: 'token', rect, root: true })
        return
      }

      // Tocar el deck es buscar en él: abre el visor (vacío, si no quedan cartas, como las otras pilas). Las demás opciones salen manteniéndolo apretado o con el teclado. En automático sólo se
      // mira, por nombre (Gastón, 2026-10-25: «debería poder ver mi deck, extra deck, gy y banish por más que esté en el modo automático»).
      if (source.id === DECK_TOP) {
        setPicking(null)
        setMenu(null)
        setViewer('deck')
        return
      }

      openCard(source.id, rect)
    },
    [openCard],
  )

  /**
   * Lo que hace mantener apretado un monstruo del campo: cambia de posición sin menú (`holdAction`: ataque ↔ defensa, boca abajo se voltea; un Link no tiene nada). Es sólo de la práctica: en un
   * duelo, un toque largo sin querer le mandaría una jugada al rival (en «Jugar solo automático», que se deshace, también: lo ofrece el núcleo, `holdFor`). Eligiendo una zona, Sacrificios,
   * materiales o contadores, tampoco: mantener una carta es tocarla.
   */
  const holdPlay = useCallback(
    (id: string): (() => void) | null => {
      if (duel?.auto) return duel.auto.holdFor(id)
      const action = duel || picking || counterMode !== null ? null : holdAction(state, id, kindOf, nameOf)

      return action && (() => play(action))
    },
    [duel, picking, counterMode, state, kindOf, nameOf, play],
  )

  /** Mantener apretado: el deck abre su menú de opciones (en la práctica y en un duelo; en automático no se mantiene: ver la casilla) y un monstruo del campo cambia de posición (`holdPlay`). */
  const handleHold = useCallback(
    (source: MatDragSource, rect: DOMRect) => {
      if (source.id === DECK_TOP) {
        setPicking(null)
        setMenu({ kind: 'deck', rect })
        return true
      }

      const run = holdPlay(source.id)

      run?.()
      return run !== null
    },
    [holdPlay],
  )

  // La zona bajo una carta arrastrada (de la mesa o de la mano) se enciende por el DOM, no por el estado: si no, cada zona que se cruza dibujaba la mesa entera.
  // Por eso el `data-over` de las casillas es siempre "false" en el JSX (React no vuelve a tocarlo): acá se enciende y se apaga.
  const lightZone = useCallback((previous: string | null, next: string | null) => {
    const light = (drop: string | null, on: boolean) => {
      // La mano también es un `data-drop`, pero nunca se ilumina.
      if (drop && drop !== 'hand') sectionRef.current?.querySelector(`[data-drop="${drop}"]`)?.setAttribute('data-over', String(on))
    }

    light(previous, false)
    light(next, true)
  }, [])
  const { drag, bind, setGhostElement } = useMatDrag({ onDrop: handleDrop, onTap: handleTap, onHold: handleHold, onOver: lightZone })

  // La zona que enciende la mano (la otra fuente de arrastre): se recuerda para apagarla cuando cambia.
  const handLit = useRef<string | null>(null)
  const lightFromHand = useCallback(
    (next: string | null, id?: string) => {
      const target = next && isAuto ? parseDrop(next) : null
      // En automático se enciende sólo la casilla donde esa carta tiene jugada.
      const lit = !isAuto || (id && target?.kind === 'spot' && autoDrop(id, { zone: target.spot, index: target.index })?.length) ? next : null

      lightZone(handLit.current, lit)
      handLit.current = lit
    },
    [lightZone, isAuto, autoDrop],
  )

  // Red de seguridad: pase lo que pase con un arrastre (el celular lo corta sin avisar, la mano se vuelve a armar a mitad de camino…), al levantar el dedo ninguna casilla queda
  // encendida. Se espera un poco para que el arrastre termine solo si puede (y suelte la carta donde corresponde).
  useEffect(() => {
    const clear = () => {
      window.setTimeout(() => {
        sectionRef.current?.querySelectorAll('[data-over="true"]').forEach((element) => element.setAttribute('data-over', 'false'))
        handLit.current = null
      }, 120)
    }

    window.addEventListener('pointerup', clear, true)
    window.addEventListener('pointercancel', clear, true)

    return () => {
      window.removeEventListener('pointerup', clear, true)
      window.removeEventListener('pointercancel', clear, true)
    }
  }, [])

  // La Invocación de Péndulo de la mesa manual: las dos escalas activas, el rango (o «sin rango», si una carta no trae su escala: un deck guardado antes) y lo que se puede elegir.
  const scaleOf = useCallback((id: string) => cardOf(id).apiCard?.scale, [cardOf])
  const pendulum = useMemo(() => {
    const range = matPendulumRange(state, kindOf, scaleOf)

    return { scales: activeScales(state, kindOf), range, text: describeRange(range), candidates: pendulumCandidates(state, kindOf) }
  }, [state, kindOf, scaleOf])
  const pendulumFit = useCallback((id: string) => rangeFit(pendulum.range, pendulumLevel(kindOf(id))), [pendulum.range, kindOf])
  const pendulumCards = useMemo<PendulumPickCard[]>(
    () =>
      pendulumPick === null
        ? []
        : pendulum.candidates.map(({ id, from }) => {
            const card = cardOf(id)

            return { id, from, name: card.name, art: artOf(card), level: pendulumLevel(kindOf(id)), fit: pendulumFit(id) }
          }),
    [pendulumPick, pendulum.candidates, cardOf, kindOf, pendulumFit],
  )

  /** Confirmar las elegidas: si alguna no entra en el rango, lo dice (cuáles y cuál era el rango) y sigue; después se coloca cada una, en orden. */
  const confirmPendulum = (ids: string[]) => {
    const out = ids.filter((id) => pendulumFit(id) === 'out')

    setPendulumPick(null)
    if (out.length > 0) showToastMessage(t('practice.pendulum.warn', { range: pendulum.text, cards: out.map(nameOf).join(', ') }), 'warning')
    setPendulumQueue({ ids, total: ids.length, open: false })
  }

  // Colocar las elegidas de a una: la de adelante abre su «Invocación de Péndulo · 1 de 3» (posición y, si hay varias libres, la zona: una jugada `place` por carta, que se deshace sola y el turno
  // cuenta como una sola Invocación de Péndulo). Colocada, sigue la próxima; si se cierra su menú (o la zona) sin colocarla, el resto se cancela.
  useEffect(() => {
    if (!pendulumQueue || menu || picking) return

    const [head, ...rest] = pendulumQueue.ids

    if (pendulumQueue.open) {
      setPendulumQueue(head !== undefined && locateCard(state, head)?.kind === 'spot' ? { ...pendulumQueue, ids: rest, open: false } : null)
      return
    }

    if (head === undefined) {
      setPendulumQueue(null)
      return
    }

    const isPendulum = (item: MatMenuItem) => (item.choices ?? [item]).some((choice) => choice.action.type === 'place' && choice.action.how === 'pendulum')
    const item = listCardActions(state, head, kindOf, nameOf, [], duel?.rivalEmz).find(isPendulum)

    if (!item) {
      if (freeTargets(state, monsterZones(state.extra.includes(head)), duel?.rivalEmz).length === 0) showToastMessage(t('practice.pendulum.noZone', { card: nameOf(head) }), 'warning')
      setPendulumQueue(null)
      return
    }

    const label = t('practice.pendulum.queue', { label: item.label, n: pendulumQueue.total - pendulumQueue.ids.length + 1, total: pendulumQueue.total })
    const anchor = sectionRef.current?.querySelector(`[data-card-id="${CSS.escape(head)}"]`) ?? sectionRef.current?.querySelector('[data-drop="extra"]') ?? sectionRef.current
    const rect = anchor?.getBoundingClientRect() ?? new DOMRect()

    setPendulumQueue({ ...pendulumQueue, open: true })
    if (item.choices) setMenu({ kind: 'card', id: head, rect, ask: { ...item, label } })
    else choose({ ...item, label })
  }, [pendulumQueue, menu, picking, state, kindOf, nameOf, duel?.rivalEmz, choose])

  const menuItems: MenuItem[] = useMemo(() => {
    if (!menu) return []

    // En automático los ítems son los que el núcleo ofrece (`ask-ui`): la de una carta, las fases; elegir uno cierra el menú y contesta. El deck y el lote no tienen menú.
    // La jugada de una carta del visor también lo cierra, como en la manual: si no, taparía la casilla que el núcleo pregunte después.
    const fromViewer = menu.kind === 'card' && viewer !== null && state[viewer].includes(menu.id)
    const closing = (item: MenuItem): MenuItem => ({ ...item, onSelect: () => { setMenu(null); if (fromViewer && !item.children) setViewer(null); item.onSelect() }, children: item.children?.map(closing) })

    // Las de una carta, en el orden del núcleo en todos los tamaños: la ficha del automático (`AutoCardSheet`) pone la principal primero.
    if (duel?.auto) {
      if (menu.kind === 'phases') return duel.auto.phaseItems.map(closing)

      return menu.kind === 'card' ? (duel.auto.itemsFor(menu.id, menu.drop) ?? []).map(closing) : []
    }

    // Las fases: elegir una es pasar a ella (la Draw Phase después de la End Phase es pasar el turno). Sólo lo hace quien tiene el turno (el botón no abre si no es el tuyo).
    if (menu.kind === 'phases') {
      const current = duel ? duel.phase : state.phase

      return PHASES.map((phase) => ({
        label: phase.name,
        current: phase.id === current,
        onSelect: () => {
          setMenu(null)
          play({ type: 'phase', phase: phase.id, ...(duel ? { skipDraw: true as const } : {}) })
          // En el celular no hay «Pasar turno»: llegar a la End Phase pregunta si se termina el turno.
          if (!isDesktop && phase.id === 'end') setEndingTurn(true)
        },
      }))
    }

    /** La posición de la ficha: la pregunta del segundo paso (o soltada en una zona libre) y el submenú de «Ficha» en escritorio. */
    const tokenPositions = (dropped?: MatTarget): MenuItem[] => [
      { label: t('practice.menu.attack'), onSelect: () => summonToken('atk', dropped) },
      { label: t('practice.menu.defense'), onSelect: () => summonToken('def', dropped) },
    ]

    // El + tocado: una ficha (pregunta la posición después) o poner / quitar un contador (sólo si hay cartas a las que ponérselo o quitárselo).
    if (menu.kind === 'token' && menu.root) {
      const root: MenuItem[] = []

      if (freeTargets(state, monsterZones(false)).length > 0) root.push({ label: t('practice.menu.plusToken'), onSelect: () => setMenu({ kind: 'token', rect: menu.rect }), children: tokenPositions() })
      // Poner contadores se ve siempre (Gastón, 2026-10-19: «falta la posibilidad de poner contadores a una carta»): tocarlo pide tocar la carta; sin ninguna en el campo, dice qué falta en vez de esconderse.
      const onField = fieldCards(state).length > 0

      root.push({ label: t('practice.menu.plusCounter'), onSelect: () => { setMenu(null); setCounterMode(1) }, disabled: !onField, hint: onField ? undefined : t('practice.menu.counterNeedsCard') })
      if (fieldCards(state).some((placed) => placed.counters > 0)) root.push({ label: t('practice.menu.minusCounter'), onSelect: () => { setMenu(null); setCounterMode(-1) } })
      for (const item of duel?.plusItems ?? []) root.push({ label: item.label, onSelect: () => { setMenu(null); item.onSelect() } })

      return root
    }

    if (menu.kind === 'token') {
      return tokenPositions(menu.zone)
    }

    const dropped = menu.kind === 'card' ? menu.drop : undefined
    const passcode = menu.kind === 'card' ? cardOf(menu.id).apiCard?.ygoprodeckId : undefined
    /**
     * Las respuestas de una pregunta: las mismas en el segundo paso y en el submenú de escritorio. Elegir una arma la jugada completa ("Invocación Especial: en ataque") para lo que la mesa
     * pida después.
     */
    const answersOf = (ask: MatMenuItem): MenuItem[] =>
      (ask.choices ?? []).map((choice) => ({
        label: choice.label,
        lead: choice.lead,
        // Una respuesta que no admiten todas las cartas del lote va apagada y dice por qué.
        hint: choice.disabled ?? choice.hint,
        disabled: choice.disabled !== undefined,
        // Al pasar el mouse por un efecto, el detalle de la carta resalta su frase (donde hay detalle a la izquierda).
        onPreview: choice.preview && passcode !== undefined && onHighlight ? (active: boolean) => onHighlight(active ? { ygoprodeckId: passcode, ...choice.preview! } : null) : undefined,
        onSelect: () => choose({ ...choice, label: `${ask.label}: ${choice.label.toLowerCase()}` }, dropped),
      }))
    /** Una pregunta de «cómo» (la posición, boca arriba o boca abajo, dónde del deck) lleva sus respuestas: en escritorio, el submenú al costado; en el celular, la flecha del botón. */
    const childrenOf = (item: MatMenuItem) => (asksHow(item) ? answersOf(item) : undefined)
    /** Escritorio: el menú pegado a la carta va en bloques (apoyo, envíos y las jugadas con la principal abajo); la hoja del celular, en el orden del motor. */
    const blocked = (rows: { entry: MenuItem; place: MenuPlace }[]) => (isDesktop ? inMenuBlocks(rows) : rows.map(({ entry }) => entry))

    const { ask } = menu

    if (ask?.choices) {
      return answersOf(ask)
    }

    // Varias cartas de una pila: lo que admiten todas; lo que no, apagado y con la razón («No va con Ash y Droll»).
    if (menu.kind === 'batch') {
      return blocked(
        listBatchActions(state, menu.ids, kindOf, nameOf).map((item) => ({
          entry: { label: item.label, onSelect: () => choose(item), utility: item.utility, disabled: item.disabled !== undefined, hint: item.disabled, children: childrenOf(item) },
          place: menuPlaceOf(item, menu.ids),
        })),
      )
    }

    if (menu.kind === 'deck') {
      const top = state.deck[0]
      const view = { label: t('practice.deckMenu.view'), onSelect: () => { setMenu(null); setViewer('deck') } }

      if (!top) return [view]

      const banishTop = banishItem(top, t('practice.deckMenu.banishTop'))

      return [
        { label: t('practice.deckMenu.draw'), onSelect: () => play({ type: 'draw', count: 1 }) },
        { label: t('practice.deckMenu.revealTop'), onSelect: () => play({ type: 'reveal', id: top }), utility: true },
        { label: t('practice.deckMenu.mill'), onSelect: () => play({ type: 'mill', count: 1 }), utility: true },
        { label: banishTop.label, onSelect: () => choose(banishTop), utility: true, children: childrenOf(banishTop) },
        { ...view, utility: true },
        { label: t('practice.deckMenu.shuffle'), onSelect: () => play({ type: 'shuffle', seed: randomSeed() }), utility: true },
      ]
    }

    // Una handtrap del rival simulado: usarla ahora (queda usada en su lugar); si ya la usó, la opción se apaga y dice en qué paso.
    if (isRivalId(menu.id)) {
      const step = rivalUsedAt.get(menu.id)
      const id = menu.id

      return [{ label: t('handtraps.menu.use'), onSelect: () => play({ type: 'rivalUse', id }), disabled: step !== undefined, hint: step === undefined ? undefined : t('handtraps.menu.usedAt', { step }) }]
    }

    const listed = menu.drop ? listDropActions(state, menu.id, kindOf, nameOf, menu.drop, duel?.rivalEmz) : listCardActions(state, menu.id, kindOf, nameOf, attackTargets, duel?.rivalEmz, duel?.control)
    // «Activar efecto» de una carta con varios efectos (`countableEffects`) pregunta **siempre** cuál: la pregunta va en el segundo paso, como el resto (la posición, a quién se ataca), y el rival ve cuál se activa.
    const api = cardOf(menu.id).apiCard
    const listing = !effectsReady || menu.drop || !api || isForeignId(menu.id) ? null : cardEffects(api.ygoprodeckId, api.description ?? '')
    const effects = listing ? countableEffects(listing.effects) : null
    const live = new Set<MatAction>(session.actions)
    const past = activationsRef.current.filter((activation) => live.has(activation.action))
    const items = !api || !effects ? listed : listed.map((item) => (item.action.type === 'activate' && !item.choices ? { ...item, choices: effectChoices(menu.id, api.ygoprodeckId, effects, past, turnNumber, listing!.verified) } : item))

    const id = menu.id
    const rows: { entry: MenuItem; place: MenuPlace }[] = items.flatMap((item) => {
      const place = menuPlaceOf(item, [id])
      const row = { entry: { label: item.label, onSelect: () => choose(item, menu.drop), utility: item.utility, children: childrenOf(item), ...(item.disabled === undefined ? {} : { disabled: true, hint: item.disabled }) }, place }
      const pendulumSummon = (item.choices ?? [item]).some((choice) => choice.action.type === 'place' && choice.action.how === 'pendulum')

      if (!pendulumSummon || pendulum.scales.length !== 2) return [row]

      // Con las dos escalas, la Invocación de Péndulo dice el rango (o «Fuera de rango: …» si esta carta no entra: avisa, no frena) y, con otra carta que se pueda elegir, suma «Invocar varias por Péndulo».
      const hinted = { ...row, entry: { ...row.entry, hint: pendulumFit(id) === 'out' ? t('practice.pendulum.outOf', { range: pendulum.text }) : pendulum.text } }
      const several = !menu.drop && pendulum.candidates.length >= 2 && pendulum.candidates.some((candidate) => candidate.id === id)
      const open = () => {
        setMenu(null)
        if (viewer) closeViewer()
        setPendulumPick([id])
      }

      return several ? [hinted, { entry: { label: t('practice.pendulum.many'), onSelect: open }, place }] : [hinted]
    })
    const point = duel?.point

    // Una carta mía a la vista en el campo se puede señalar: un aro que late un rato en las dos pantallas. Comunica, no es una jugada (no cambia la mesa ni queda en los pasos), y va junto a Target.
    if (point && !menu.drop && locateCard(state, menu.id)?.kind === 'spot') {
      const item: MenuItem = { label: t('duel.point.label'), onSelect: () => { setMenu(null); point(menu.id) }, utility: true }
      const targetAt = rows.findIndex(({ entry }) => entry.label === t('practice.menu.target') || entry.label === t('practice.menu.untarget'))

      rows.splice(targetAt >= 0 ? targetAt : rows.length, 0, { entry: item, place: SUPPORT_PLACE })
    }

    return blocked(rows)
  }, [menu, state, kindOf, nameOf, attackTargets, play, choose, summonToken, duel, isDesktop, cardOf, session.actions, turnNumber, effectsReady, onHighlight, rivalUsedAt, viewer, pendulum, pendulumFit, closeViewer])

  const menuCard = menu?.kind === 'card' ? cardOf(menu.id) : menu?.kind === 'token' && !menu.root ? TOKEN_CARD : null
  // En la lista de efectos de «Activar efecto» cada uno lleva sus rasgos: los de la carta entera no se repiten arriba (cada dato se dice una sola vez).
  const choosingEffect = menu?.kind === 'card' && menu.ask?.choices?.some((choice) => choice.action.type === 'activate' && choice.action.effect !== undefined) === true
  const menuWhere = menu?.kind === 'card' ? locateCard(state, menu.id) : null

  // El resaltado del detalle vale mientras se elige el efecto: al cerrar el menú, elegir uno o volver, se apaga (el `mouseleave` no llega si el menú desaparece).
  useEffect(() => {
    if (!choosingEffect || !onHighlight) return

    return () => onHighlight(null)
  }, [choosingEffect, onHighlight])
  const menuKicker =
    menu?.kind === 'phases'
      ? t('practice.mat.phases')
      : menu?.kind === 'token'
      ? menu.root ? t('practice.mat.name') : menu.zone ? zoneLabelOf(menu.zone.zone, menu.zone.index) : t('practice.menu.specialSummon')
      : menu?.ask
        ? menu.ask.label
        : menu?.kind === 'card' && menu.drop
          ? zoneLabelOf(menu.drop.zone, menu.drop.index)
          : menu?.kind === 'batch'
            ? PILE_TITLES[menu.pile]
            : menu?.kind === 'card' && isRivalId(menu.id)
              ? t('handtraps.strip.label')
              : menuWhere
                ? menuWhere.kind === 'pile' ? PILE_TITLES[menuWhere.pile] : menuWhere.kind === 'spot' ? ZONE_LABELS[menuWhere.spot] : t('practice.mat.materialOf', { name: nameOf(menuWhere.of) })
                : PILE_TITLES.deck
  // Las fases no llevan título: el nombre de la de ahora ya está en la lista, marcado. Varias cartas: cuántas («3 cartas»).
  const menuTitle = menuCard?.name ?? (menu?.kind === 'phases' ? '' : menu?.kind === 'token' ? t('practice.token.plusTitle') : t('practice.mat.cardCount', { count: menu?.kind === 'batch' ? menu.ids.length : state.deck.length }))
  // En el celular todo menú de la mesa (una carta de la mano, del campo o de una pila, lo soltado en una zona, el deck, el +) es una hoja de abajo con las jugadas a un toque (`CardSheet`); en escritorio, el menú pegado a la carta (`CardMenu`).
  // Las fases no: en todos los tamaños son la línea que sale del botón de la fase (`PhaseRow`).
  const phasesOpen = menu?.kind === 'phases' && !covered
  const sheeted = !isDesktop && menu !== null && menu.kind !== 'phases' && !covered
  // Con el detalle fijo a la izquierda (desde 1440 px) «Ver carta» no hace falta: tocar una carta ya lo muestra ahí. Con menos ancho, es la forma de verlo.
  const menuInspect = menu?.kind === 'card' && !menu.ask && !menu.drop && !isToken(menu.id) && !dockShown ? () => { setInspected({ id: menu.id, rect: menu.rect }); setMenu(null) } : undefined
  // Una carta tocada con una sola jugada directa y nada más en el menú (sin «Ver carta», sin pregunta ni submenú): en escritorio, en vez del menú de un renglón, la etiqueta pegada a la carta
  // (`PlayTag`); otro toque la hace. En el celular sigue la hoja (también un toque más, y es donde se lee la carta).
  const lonePlay = isDesktop && menu?.kind === 'card' && !menu.ask && !menu.drop && (Boolean(detail) || isToken(menu.id)) && menuItems.length === 1 && !menuItems[0]!.children && !menuItems[0]!.disabled ? menuItems[0]! : null
  // La flecha de volver de la hoja: del segundo paso a las jugadas, y de la posición de la ficha a lo que agrega el +. No la lleva la pregunta con la que el menú abrió directo (la carta soltada en una
  // zona con una sola jugada, que pregunta): no hay a dónde volver.
  const menuBack =
    menu?.kind === 'token'
      ? !menu.root && !menu.zone ? () => setMenu({ kind: 'token', rect: menu.rect, root: true }) : undefined
      : menu && menu.kind !== 'phases' && menu.ask && !(menu.kind === 'card' && menu.drop && listDropActions(state, menu.id, kindOf, nameOf, menu.drop, duel?.rivalEmz).length === 1)
        ? () => setMenu({ ...menu, ask: undefined })
        : undefined

  // Guardar es una foto de lo que se ve, hasta el paso de ahora; nunca una jugada (en automático, la mesa no despacha). Lo que contó el núcleo en vivo queda marcado (`auto`): no un
  // combo guardado que se está repasando.
  const saveCombo = (name: string) => {
    const live = Boolean(duel?.auto) && !session.replay
    const extras = live ? duel?.comboExtras?.(session.cursor) : undefined
    const combo = createSavedCombo({ name, deckName, initial: session.initial, actions: session.actions.slice(0, session.cursor), nameOf, auto: live, ...(extras ? { extras } : {}) }, combos)
    const next = [...combos, combo]
    writeSavedCombos(next)
    setCombos(next)
    setSaving(false)
    showToastMessage(t('practice.combo.saved', { name: combo.name }), 'success')
  }
  // «Guardar combo» para la barra que arma la pantalla de «Jugar solo automático» (la de la práctica lo recibe por props): el diálogo y la lista siguen siendo de la mesa.
  const canSave = session.cursor > 0
  // También con el panel de Pasos plegado (`steps: false`, de fábrica por debajo de 1440 px): el diálogo es de la mesa, no del panel.
  const hasSteps = duel?.steps !== undefined
  const saveLink = useMemo(() => (hasSteps ? { onSave: () => setSaving(true), canSave } : null), [hasSteps, canSave])

  const renameCombo = useCallback(
    (combo: SavedCombo, name: string) => {
      const next = renameSavedCombo(combos, combo.id, name)
      writeSavedCombos(next)
      setCombos(next)
    },
    [combos],
  )

  // Las ramas del que se repasa (una variante con handtrap y su base): sólo en la práctica, donde se arman (el repaso del automático es de sólo mirar).
  const stepBranches = useMemo(() => (reviewed && practice ? stepBranchesOf(comboBranches(combos), reviewed) : undefined), [reviewed, practice, combos])
  // Las notas que se ven: las del guardado o, en uno que llegó por enlace (que no se edita hasta guardarlo), las suyas.
  const stepNotes = reviewed ? reviewed.notes : shared?.combo.actions === session.actions ? shared.combo.notes : undefined
  const noteStep = useCallback(
    (index: number, note: string) => {
      if (!reviewed) return
      const next = setComboNote(combos, reviewed.id, index, note)
      writeSavedCombos(next)
      setCombos(next)
      showToastMessage(t(normalizeNote(note) ? 'practice.note.saved' : 'practice.note.deleted'), 'success')
    },
    [combos, reviewed],
  )

  const deleteCombo = useCallback(
    (combo: SavedCombo) => {
      const next = combos.filter((entry) => entry.id !== combo.id)
      writeSavedCombos(next)
      setCombos(next)
      showToastMessage(t('practice.combo.deleted', { name: combo.name }), 'warning')
    },
    [combos],
  )

  // Compartir: el enlace (la hoja del sistema en el celular, o copiado) y, si no entra en un enlace, el video (`ReplayVideoDialog`, el mismo de los duelos). Pegar un enlace lo suma a la
  // lista con un nombre que no se repite.
  const [filming, setFilming] = useState<SavedCombo | SharedCombo | null>(null)
  // El mismo objeto mientras no cambie el combo: el diálogo vuelve a empezar el video cada vez que cambia `subject` (antes, con cada dibujo de la mesa).
  const filmingSubject = useMemo(() => (filming ? { kind: 'combo' as const, combo: filming } : null), [filming])
  const shareCombo = useCallback(async (combo: SavedCombo) => {
    const outcome = await shareComboLink(combo)
    if (outcome === 'copied') showToastMessage(t('practice.share.copied', { name: combo.name }), 'success')
    else if (outcome === 'failed') showToastMessage(t('practice.share.copyFailed'), 'error', { action: { label: t('practice.share.video'), onAction: () => setFilming(combo) } })
    else if (outcome === 'tooLong') showToastMessage(t('practice.share.tooLong', { name: combo.name }), 'warning', { action: { label: t('practice.share.video'), onAction: () => setFilming(combo) } })
  }, [])
  const addCombo = useCallback(
    (incoming: SharedCombo, message: 'practice.share.imported' | 'practice.combo.saved') => {
      const combo = toSavedCombo(incoming, combos)
      const next = [...combos, combo]
      writeSavedCombos(next)
      setCombos(next)
      showToastMessage(t(message, { name: combo.name }), 'success')
    },
    [combos],
  )
  const importCombo = useCallback((result: ShareResult) => (result.ok ? addCombo(result.combo, 'practice.share.imported') : showToastMessage(t(`practice.share.error.${result.error}`), 'error')), [addCombo])
  // El enlace no trae los nombres (se piden al abrirlo): se guardan los que ya llegaron, así la lista de pasos sale al instante la próxima vez (y el video no los vuelve a pedir).
  const sharedWithNames = (combo: SharedCombo): SharedCombo => {
    const known = comboCardIds(combo.initial).flatMap((id) => (nameOf(id) === UNKNOWN_CARD.name ? [] : [[id, nameOf(id)] as const]))
    return { ...combo, names: { ...Object.fromEntries(known), ...combo.names } }
  }
  const saveShared = () => {
    if (!shared) return
    addCombo(sharedWithNames(shared.combo), 'practice.combo.saved')
    shared.onSaved()
  }

  // Los callbacks del panel y de los controles del replay son estables: así, con un destello o un cartel que se va, no se vuelven a dibujar (el panel es una lista de todos los pasos).
  // `onSeek` puede cambiar con cada jugada (el de «Jugar solo automático» mira tus jugadas): se lee del último dibujo, así el de cada ficha no cambia.
  const onSeekRef = useRef(onSeek)
  useLayoutEffect(() => {
    onSeekRef.current = onSeek
  }, [onSeek])
  const seekFromPanel = useCallback((step: number) => { setAutoplay(false); onSeekRef.current(step); setPanelOpen(false) }, [])
  const loadFromPanel = useCallback((combo: SavedCombo) => { onLoadCombo(combo); setAutoplay(true); setPanelOpen(false) }, [onLoadCombo])
  // Saltar a la otra rama: parado en el paso donde se separan (el primero distinto, `fork + 1`), sin reproducir, así se ve la diferencia sin tocar «Siguiente».
  // Por el último `onLoadCombo` (como `onSeek`): el botón de la ficha no cambia con cada dibujo.
  const onLoadComboRef = useRef(onLoadCombo)
  useLayoutEffect(() => {
    onLoadComboRef.current = onLoadCombo
  }, [onLoadCombo])
  const branchFromPanel = useCallback((combo: SavedCombo, fork: number) => { onLoadComboRef.current(combo, fork + 1); setAutoplay(false); setPanelOpen(false) }, [])
  const panel = (
    <PracticeMatPanel
      steps={panelSteps}
      initial={session.initial}
      cursor={session.cursor}
      onSeek={seekFromPanel}
      nameOf={nameOf}
      artOf={artById}
      combos={combos}
      deckName={deckName}
      onLoad={loadFromPanel}
      onRename={renameCombo}
      onDelete={deleteCombo}
      onShare={shareCombo}
      onVideo={setFilming}
      onImport={importCombo}
      showCombos={stepsPanel}
      notes={stepNotes}
      onNote={reviewed ? noteStep : undefined}
      branches={stepBranches}
      onBranch={stepBranches ? branchFromPanel : undefined}
      {...(duel?.auto ? { emptyHint: t('auto.steps.empty') } : {})}
      className="min-h-0 flex-1"
    />
  )

  // Eligiendo Sacrificios o materiales, los monstruos del campo se encienden y el elegido lleva su etiqueta.
  const choosingOnField = picking?.kind === 'tributes' || picking?.kind === 'materials' || counterMode !== null
  // Para Sacrificios y materiales, los monstruos; para un contador, cualquier carta del campo (y, al quitar, las que tienen).
  const tributeCandidates = counterMode !== null ? fieldCards(state).filter((placed) => counterMode > 0 || placed.counters > 0).map((placed) => placed.id) : choosingOnField ? monstersOnField(state) : []
  // Eligiendo materiales (y si la carta no se soltó ya en una zona), las casillas libres se iluminan: tocar una invoca ahí, con los materiales que haya o sin ninguno.
  const materialZones = picking?.kind === 'materials' && !picking.zone ? freeTargets(state, monsterZones(true), duel?.rivalEmz) : []
  // Eligiendo la zona, los Sacrificios o materiales ya confirmados siguen marcados: su zona se libera y también se puede elegir.
  const leaving = picking?.kind === 'zone' ? (picking.action.type === 'tribute' ? picking.action.tributes : picking.action.type === 'summon' ? picking.action.materials : []) : []
  // Eligiendo materiales (de la mesa o del núcleo), las elegidas laten (`MATERIAL_MARK`).
  const materialPick = duel?.auto?.cardPick ? duel.auto.cardPick.material === true : picking?.kind === 'materials' || (picking?.kind === 'zone' && picking.action.type === 'summon')
  const chosenLabel = duel?.auto?.cardPick ? t('auto.pick.chosen') : materialPick ? t('practice.mat.chosenMaterial') : t('practice.mat.chosenTribute')
  // Las cartas con la mira: las que marqué yo y las que marcó el rival (de las pilas enteras y de la mano, también se marca lo de adentro).
  const rivalMarks = duel?.marksOnMine
  // Las cartas que brillan: en un duelo, lo que podés hacer (celeste) y lo que se activa (ámbar); si no hay nada de eso, las de la salida o el problema del Lab (que oscurecen al resto).
  const glowSets = useMemo(() => ({ can: duel?.respond, ready: duel?.ready, act: scene?.act, aim: duel?.aim }), [duel?.respond, duel?.ready, scene?.act, duel?.aim])
  const duelLit = Boolean(glowSets.can?.size || glowSets.act?.size || glowSets.aim)
  const glowKindOf = useCallback((id: string): GlowKind | null => (duelLit ? glowOf(id, glowSets) : highlighted.has(id) ? (highlightKind ?? 'opening') : null), [duelLit, glowSets, highlighted, highlightKind])
  const dimUnlit = !duelLit && highlighted.size > 0
  const deckGlow = pileGlowOf(state.deck, glowSets)
  const deckLink = pileLinksOf(state.deck, scene?.links)
  const targetedIds = useMemo(() => new Set([...state.targeted, ...(rivalMarks?.cards ?? [])]), [state.targeted, rivalMarks])
  // La carta de la que se está viendo el menú lleva un marco celeste mientras tanto.
  // En el celular la hoja tapa la mano: una carta de la mano no se levanta (quedaba encima de los botones); la del campo sí lleva el marco. La ficha del automático es baja y deja ver lo de
  // arriba de tu mano: ahí la carta elegida sí se levanta.
  const selectedId = menu?.kind === 'card' && !(!isDesktop && !autoMenus && menuWhere?.kind === 'pile' && menuWhere.pile === 'hand') ? menu.id : null
  // La mano del rival del simulador de handtraps: sólo en la práctica, y sólo si se repartió.
  const rivalHand = hasRivalStrip ? (state.rival?.hand ?? null) : null

  const cell = (spot: MatSpot, index: number, area: string) => {
    const placed = placedAt(state, spot, index)
    // La carta soltada acá que espera que se elija cómo sale se queda en la zona (en ataque, hasta que se elija) en vez de volver a la mano.
    const waiting = !placed && pending && pending.zone === spot && pending.index === index ? pending : null
    const shown: Placed | null = placed ?? (waiting ? { id: waiting.id, pos: 'atk', counters: 0, materials: [] } : null)
    const drop = dropIdOf(spot, index)
    const label = zoneLabelOf(spot, index)
    const gem = spot === 'st' ? PENDULUM_GEM[index] : undefined
    // Una escala activa muestra su número abajo, con su gema (sin dato, «?»: nunca un número inventado). Va encima de la carta y no corre nada.
    const scaleHere = gem && placed && pendulum.scales.some((scale) => scale.index === index && scale.id === placed.id) ? (scaleOf(placed.id) ?? null) : undefined
    const pickableZone = (picking?.kind === 'zone' && picking.targets.some((target) => target.zone === spot && target.index === index)) || materialZones.some((target) => target.zone === spot && target.index === index) || (duel?.auto?.zonePick?.targets.some((target) => target.zone === spot && target.index === index) ?? false)
    const pickableTribute = choosingOnField && placed !== null && tributeCandidates.includes(placed.id)
    const chosen = placed !== null && (((picking?.kind === 'tributes' || picking?.kind === 'materials') && picking.chosen.includes(placed.id)) || leaving.includes(placed.id) || (duel?.auto?.cardPick?.chosen.includes(placed.id) ?? false))

    return (
      <div
        key={drop}
        role={pickableZone ? 'button' : 'group'}
        tabIndex={pickableZone ? 0 : undefined}
        aria-label={pickableZone ? t('practice.zone.pick', { zone: label }) : typeof scaleHere === 'number' ? `${label}, ${t('duel.dock.scale')} ${scaleHere}` : label}
        data-drop={drop}
        data-over="false"
        data-pick={pickableZone || pickableTribute ? 'true' : 'false'}
        data-chosen={chosen ? 'true' : 'false'}
        data-pointed={placed !== null && duel?.pointed?.card === placed.id ? 'true' : undefined}
        className={spot === 'field' ? CELL : spot === 'st' ? CELL_SPELL : CELL_MONSTER}
        style={{ gridArea: area }}
        // Una carta se elige con su toque (`openCard`); su click, que el navegador manda después, no: si no, el que cierra el doble clic de los materiales caería en la casilla del material, ya pidiendo zona, e invocaría ahí.
        onClick={pickableZone ? (event) => { if (!(event.target as Element).closest('[data-card-id]')) pickZone(spot, index) } : undefined}
        onKeyDown={pickableZone ? (event) => activate(event, () => pickZone(spot, index)) : undefined}
      >
        {spot === 'field' ? null : <ZoneLines kind={spot === 'st' ? 'spell' : 'monster'} />}
        {pickableZone || pickableTribute ? <PickMarks diamond={pickableZone && !shown} /> : null}
        {gem && !placed ? <span aria-hidden="true" className={cx('absolute left-1/2 top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45', gem)} /> : null}
        {spot === 'field' && !placed ? <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-[0.5rem] font-semibold uppercase tracking-[0.04em] text-muted @container min-[1101px]:text-micro min-[1101px]:text-foreground min-[1101px]:text-shadow-lg min-[1101px]:text-shadow-background"><span className="@max-[2rem]:hidden">{t('practice.zone.fieldLabel')}</span></span> : null}
        {shown ? (
          <PlacedCard
            key={shown.id}
            placed={shown}
            spot={spot}
            card={cardOf(shown.id)}
            pending={waiting !== null}
            dragging={drag?.source.id === shown.id}
            flash={flash?.id === shown.id ? flash : null}
            glow={glowKindOf(shown.id)}
            solve={scene?.solving ? (scene.solving.has(shown.id) ? 'now' : glowKindOf(shown.id) === 'act' ? 'wait' : null) : null}
            canAttack={duel?.attack?.has(shown.id) ?? false}
            dim={dimUnlit && !highlighted.has(shown.id)}
            chosen={chosen ? chosenLabel : null}
            stat={fieldStats.get(shown.id) ?? null}
            pickStat={duel?.auto?.cardPick?.stats?.get(shown.id) ?? null}
            tally={duel?.auto?.tallies?.get(shown.id) ?? null}
            targeted={targetedIds.has(shown.id)}
            link={scene?.links?.get(shown.id) ?? null}
            selected={selectedId === shown.id}
            hold={holdPlay(shown.id) !== null}
            still={isAuto}
            bind={bind}
            onOpen={(rect) => openCard(shown.id, rect)}
          />
        ) : null}
        {chosen && materialPick ? <span aria-hidden="true" data-material="" className={MATERIAL_MARK} /> : null}
        {scaleHere !== undefined ? (
          <span aria-hidden="true" data-scale={scaleHere ?? ''} className="pointer-events-none absolute bottom-0.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-tag bg-background/85 px-1 text-micro font-bold leading-tight tabular-nums text-white">
            <span className={cx('size-1.5 rotate-45', gem)} />
            {scaleHere ?? '?'}
          </span>
        ) : null}
        {!shown && spot === 'emz' && scene ? scene.sharedZone(index) : null}
        <Presence>{scene?.medals?.get(drop) ? <ChainBadge medals={scene.medals.get(drop)!} /> : null}</Presence>
        {landing?.spot === spot && landing.index === index ? <LandingBurst key={landing.key} tone={landing.tone} flies={landing.flies} dropped={landing.dropped} /> : null}
      </div>
    )
  }

  const topOf = (pile: MatPile) => state[pile][state[pile].length - 1] ?? null
  const pileCell = (pile: 'extra' | 'gy' | 'banished', area: string) => {
    // El Extra se ve de dorso, salvo que tenga cartas boca arriba (Monstruos de Péndulo): ahí se ve la última que llegó. Una carta desterrada boca abajo también va de dorso (el visor de la pila la muestra igual).
    const up = pile === 'extra' ? state.extraUp : []
    const top = pile === 'extra' ? (up[up.length - 1] ?? null) : topOf(pile)
    const count = state[pile].length
    // La casilla muestra la última carta marcada como objetivo que se ve adentro (en el Extra, las boca arriba): la mira cae sobre esa, no sobre cualquiera. Si no hay ninguna, la de arriba.
    const seen = pile === 'extra' ? up : state[pile]
    const shown = [...targetedIds].filter((id) => seen.includes(id)).at(-1) ?? top
    const swapped = shown !== top
    const back = pile === 'extra' ? count > 0 && up.length === 0 : shown !== null && state.facedown.includes(shown)
    // Una carta marcada como objetivo adentro (se vea o no: no es siempre la de arriba) lleva la mira sobre la casilla.
    const marked = state[pile].some((id) => targetedIds.has(id)) || (rivalMarks?.piles.includes(pile) ?? false)
    const pileGlow = pileGlowOf(state[pile], glowSets)
    const link = pileLinksOf(state[pile], scene?.links)
    const label = `${PILE_TITLES[pile]}: ${count}${up.length > 0 ? `, ${t('practice.pile.faceUpCount', { count: up.length })}` : ''}`

    return (
      <button
        key={pile}
        type="button"
        aria-label={link ? chainLinkLabel(label, link) : label}
        title={PILE_TITLES[pile]}
        data-drop={pile}
        data-over="false"
        data-targeted={marked ? 'true' : 'false'}
        // Una carta adentro con la que podés hacer algo, o que se activa: la casilla brilla como ella (el Extra, por todas, también las de dorso).
        data-glow={pileGlow ? 'true' : 'false'}
        data-glow-kind={pileGlow ?? undefined}
        data-pointed={duel?.pointed?.pile === pile ? 'true' : undefined}
        // `rounded-none`: el reset global le da a todo <button> el radio de los controles, y una casilla no va redondeada.
        className={cx(CELL, 'cursor-pointer rounded-none bg-transparent p-0 text-left focus-visible:outline-none focus-visible:shadow-focus', FX_CARD, '[--card-shadow:0_0_0_0_transparent] data-[glow=true]:z-6')}
        style={{ gridArea: area, ...fxVars('red') }}
        onClick={() => openViewer(pile)}
      >
        {pile === 'extra' ? <PileStack count={count} /> : null}
        {/* El recorte va en un contenedor aparte: el botón no recorta, así el área que se toca (`before` de `CELL`) puede salirse 4 px de la casilla. */}
        <span className={PILE_TOP}>
          {back ? <span key={shown} className={cx(CARD_BACK, swapped && 'anim-pop motion-reduce:anim-none', link?.voided && VOIDED_ART)} /> : shown ? <CardArt key={shown} remoteUrl={artOf(cardOf(shown))} name={cardOf(shown).name} frame={frameKindOf(cardOf(shown).apiCard?.frameType, cardOf(shown).apiCard?.cardType)} className={cx('block h-full w-full object-cover', swapped && 'anim-pop motion-reduce:anim-none', link?.voided && VOIDED_ART)} /> : null}
          <PileBadge count={count} up={up.length} />
          {/* La mira vuelve a caer cuando cambia la carta que se ve; su clave no puede ser la de la carta, que es su hermana (React las confundía). */}
          {marked ? <TargetMark key={`mira:${shown}`} /> : null}
        </span>
        <Presence>{scene?.medals?.get(pile) ? <ChainBadge medals={scene.medals.get(pile)!} /> : null}</Presence>
      </button>
    )
  }

  const getDeckRect = useCallback(() => deckRef.current?.getBoundingClientRect() ?? null, [])
  const getField = useCallback(() => {
    const field = fieldRef.current
    const zone = field?.querySelector('[data-drop="mz:0"]')

    // La casilla es cuadrada y la carta parada ocupa su alto: de ahí sale cuánto mide de ancho.
    return field && zone ? { rect: field.getBoundingClientRect(), zoneWidth: zone.getBoundingClientRect().height * CARD_WIDTH_PER_HEIGHT } : null
  }, [])
  // La ficha del menú se arrastra como una carta del tamaño de una zona del campo.
  const tokenSource = useMemo<MatDragSource>(
    () => ({
      id: NEW_TOKEN,
      name: TOKEN_CARD.name,
      art: TOKEN_ART,
      size: () => {
        const width = getField()?.zoneWidth

        return width ? { width, height: (width * 614) / 421 } : null
      },
    }),
    [getField],
  )

  const describeStep = useCallback(
    (step: number) => (step === 0 ? t('practice.mat.startingHand') : t('practice.replay.stepOf', { step, total: session.actions.length, text: steps[step - 1] ?? '' })),
    [steps, session.actions.length],
  )
  const togglePlay = useCallback(() => {
    if (autoplay) {
      setAutoplay(false)
    } else {
      // Al final, reproducir vuelve a empezar ("Ver de nuevo").
      if (live) onSeek(0)
      setAutoplay(true)
    }
  }, [autoplay, live, onSeek])
  const restart = useCallback(() => onSeek(0), [onSeek])
  const previousStep = useCallback(() => { setAutoplay(false); onSeek(session.cursor - 1) }, [onSeek, session.cursor])
  const nextStep = useCallback(() => { setAutoplay(false); onSeek(session.cursor + 1) }, [onSeek, session.cursor])
  const openSteps = useCallback(() => setPanelOpen(true), [])
  const replayLabel = autoplay ? t('practice.mat.pause') : live ? t('practice.mat.watchAgain') : t('practice.mat.play')
  // La línea de tiempo del replay: una marca por jugada (cambio de fase, comienzo de turno). Se arma una vez por combo, no por paso.
  const replayMarks = useMemo<ReplayMark[]>(() => {
    if (!session.replay) return []

    let current = session.initial

    return session.actions.map((action) => {
      const before = current
      current = matReducer(current, action)

      return { phase: action.type === 'phase', turnStart: current.turn !== before.turn, tone: stepTone(before, action) }
    })
  }, [session.replay, session.initial, session.actions])
  // En automático lo que falta elegir lo dice la pregunta del núcleo (una casilla, cartas); «Listo» y «Cancelar» son los suyos.
  const autoPick = duel?.auto?.cardPick ?? null
  // «Cancelar» del cartel: el de las cartas que se eligen o, en una casilla, el de la jugada (`AutoLink.cancel`: vuelve a antes de ella).
  const pickCancel = (duel?.auto?.zonePick ? duel.auto.cancel : autoPick?.cancel) ?? null
  const pickingText =
    duel?.auto?.zonePick?.label ?? autoPick?.label ??
    (picking?.kind === 'tributes'
      ? t('practice.mat.pickTributes', { count: picking.required, chosen: picking.chosen.length })
      : picking?.kind === 'materials'
        ? t(isDesktop && picking.chosen.length === 1 ? 'practice.mat.pickMaterialsOne' : 'practice.mat.pickMaterials', { count: picking.chosen.length })
        : picking
          ? t('practice.mat.pickZone', { label: picking.label })
          : counterMode !== null
            ? t(counterMode > 0 ? 'practice.mat.pickCounterAdd' : 'practice.mat.pickCounterRemove')
            : null)
  // De qué carta es lo que se elige y si es su costo o su efecto (`AskWhy`): debajo de lo que se pide, en el estado y en el visor.
  const pickWhy = pickingText !== null ? (duel?.auto?.why ?? null) : null
  // Debajo de «Elegí una casilla» en el celular: qué jugada y de qué carta (`zonePlayText`). En escritorio la frase va sola, como siempre.
  const zoneDetail = !isDesktop && !pickWhy ? (duel?.auto?.zonePick?.detail ?? null) : null
  // Eligiendo (una zona, Sacrificios, materiales o a quién ponerle contadores) las fases y el replay se van y el estado pide lo que falta.
  const choosing = picking !== null || counterMode !== null || pickingText !== null

  // Los visores de las pilas en escritorio, en todas las mesas (la práctica, el duelo, «Jugar solo» automático y el duelo automático), son una ventana ancha que flota sobre el centro de la mesa, sin velo, y
  // termina en la fila de las Zonas Extra: no llega a tus zonas ni a tu mano, y las columnas de los costados (pasos, chat, detalle) quedan a la vista (Gastón, 2026-10-25: «debe ser un modal nuevo como
  // la referencia»). Tapa el campo del rival y la fila del medio (las fases, el reloj); se esconde mientras se elige en el campo (una casilla, cartas, a quién atacar), salvo en el visor que elige.
  const pileStrip = isDesktop
  const stripOpen = pileStrip && (viewer !== null || rivalViewing || Boolean(duel?.auto?.viewer))
  const stripHidden = pileStrip && (attackAsk !== null || (choosing && !duel?.auto?.viewer))
  const slotRef = useRef<HTMLDivElement | null>(null)

  // Dónde va la ventana: se mide en pantalla (la vista 3D corre y agranda el campo) al abrirse y cuando cambian la ventana, el campo o el scroll de la columna, un cuadro después (primero se agranda el
  // campo: ver `--field-zoom`). De ancho, hasta `STRIP_MAX_REM`, centrada en el campo y dentro de la columna de la mesa (con laterales, sólo la del medio: el campo agrandado se mete en ellos, la
  // ventana no). De alto, hasta la barra de arriba (sin laterales es lo primero de la columna; con laterales va a los costados): la pisa sólo si no le queda lugar para dos renglones (`STRIP_MIN_REM`).
  // El lugar va en variables de la caja, sin otro dibujo.
  useLayoutEffect(() => {
    const slot = slotRef.current
    const section = sectionRef.current
    const field = fieldNode
    const column = columnRef.current

    if (!stripOpen || !slot || !section || !field || !column) return

    let frame = 0
    const measure = () => {
      const box = section.getBoundingClientRect()
      const area = column.getBoundingClientRect()
      const row = field.querySelector('[data-drop="emz:0"]')?.getBoundingClientRect()
      const first = field.querySelector('[data-drop="extra"]')?.getBoundingClientRect()
      const last = field.querySelector('[data-drop="deck"]')?.getBoundingClientRect()

      if (!row || !first || !last) return

      const style = getComputedStyle(column)
      const tracks = style.gridTemplateColumns.split(' ').map(parseFloat)
      const middle = rails && tracks.length === 3 ? area.left + parseFloat(style.paddingLeft) + tracks[0]! + (parseFloat(style.columnGap) || 0) : null
      const from = middle ?? area.left + parseFloat(style.paddingLeft)
      const to = middle === null ? area.right - parseFloat(style.paddingRight) : middle + tracks[1]!
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const width = Math.min(STRIP_MAX_REM * rem, to - from)
      const left = Math.min(Math.max((first.left + last.right) / 2 - width / 2, from), to - width)
      const right = left + width
      const bar = rails ? null : column.firstElementChild?.getBoundingClientRect().bottom
      // Debajo de la barra; sólo si no le queda lugar para dos renglones (`STRIP_MIN_REM`), la pisa. La cadena en grande no ataja toques: no se esquiva.
      const top = Math.max(area.top + 8, Math.min(Math.max(area.top, bar ?? area.top) + 8, row.bottom - STRIP_MIN_REM * rem))

      slot.style.setProperty('--strip-top', `${Math.round(top - box.top)}px`)
      slot.style.setProperty('--strip-left', `${Math.round(left - box.left)}px`)
      slot.style.setProperty('--strip-right', `${Math.round(box.right - right)}px`)
      // Sin el campo del rival arriba (la práctica) no hay lugar sobre las Zonas Extra: baja lo que le falte para dos renglones, sin llegar a tu mano.
      const hand = section.querySelector('[data-drop="hand"]')?.getBoundingClientRect()
      const bottom = isDuel ? row.bottom : Math.max(row.bottom, Math.min(top + STRIP_MIN_REM * rem, (hand?.top ?? box.bottom) - 8))

      slot.style.setProperty('--strip-bottom', `${Math.round(box.bottom - bottom)}px`)
    }
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later)

    measure()
    // La cadena se acomoda debajo de la barra en otro efecto de este mismo cuadro: se vuelve a medir en el siguiente.
    later()
    observer?.observe(section)
    observer?.observe(field)
    column.addEventListener('scroll', later, { passive: true })

    return () => {
      observer?.disconnect()
      column.removeEventListener('scroll', later)
      cancelAnimationFrame(frame)
    }
  }, [stripOpen, fieldNode, view, rails, isDuel, scene?.chain])

  // La capa de la cadena (`duel.chain`, hasta 1100 px): sobre el campo que se ve (en 3D, el inclinado), centrada en él. La llena la cadena en grande (lámina C); deja pasar los toques.
  const chainRef = useRef<HTMLDivElement | null>(null)
  const hasChain = Boolean(scene?.chain)

  useLayoutEffect(() => {
    const layer = chainRef.current
    const section = sectionRef.current

    if (!hasChain || !layer || !section || !fieldNode) return
    const place = () => {
      const box = fieldNode.getBoundingClientRect()

      layer.style.top = `${Math.round(box.top - section.getBoundingClientRect().top)}px`
      layer.style.height = `${Math.round(box.height)}px`
    }

    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [hasChain, view, fieldNode])

  // El lugar fijo de los carteles de la mesa (Gastón, 2026-10-28: «todos los modales del duelo deben salir fijos en el mismo lugar»; `matSpot`): la pregunta del medio (`duel.prompt`) y el asa de
  // lo minimizado apoyan su borde de abajo sobre la fila de las Zonas Extra y crecen hacia el campo del rival (tu campo y la fila Extra se ven siempre); las hojas del duelo (`Modal anchor="mat"`) van
  // al centro de esa fila. No esquivan nada ni se corren: se mide la fila (una sola fase de lectura y una de escritura) con la ventana, el scroll de la columna y el tamaño de la mesa, y se escribe
  // en la capa de la pregunta (`top`/`bottom`) y en variables de la página (`--mat-x`, `--mat-y`, `--mat-extra`, `--mat-room`, `--mat-w`), porque las hojas van en un portal.
  // La cadena en grande va en su capa, sobre el campo: no se corre por la pregunta ni la corre.
  const promptLayerRef = useRef<HTMLDivElement | null>(null)
  const promptRef = useRef<HTMLDivElement | null>(null)
  const hasPrompt = Boolean(duel?.prompt)

  // El campo no se mueve nunca, tampoco en `x`: en escritorio el campo se sale un poco de la columna (se recorta, `overflow-x-hidden`) y el navegador, al enfocar o abrir algo que queda a medio ver
  // (el Cementerio), la desplaza para mostrarlo entero y el campo, la chapa «Vos» y el botón de fases se corren y no vuelven. Esa columna sólo se desplaza hacia abajo.
  useEffect(() => {
    const column = columnRef.current

    if (!column) return
    const pin = () => {
      if (column.scrollLeft) column.scrollLeft = 0
    }

    column.addEventListener('scroll', pin, { passive: true })
    return () => column.removeEventListener('scroll', pin)
  }, [])

  useLayoutEffect(() => {
    const section = sectionRef.current
    const column = columnRef.current
    const field = fieldNode

    if (!section || !column || !field) return

    const page = document.documentElement.style
    const vars = ['--mat-x', '--mat-y', '--mat-extra', '--mat-room', '--mat-w']
    let frame = 0
    const set = (style: CSSStyleDeclaration, name: string, value: string) => {
      if (style.getPropertyValue(name) !== value) style.setProperty(name, value)
    }
    const place = () => {
      const box = promptRef.current
      const open = Boolean(box && !box.querySelector('[data-minimized]'))

      // Las lecturas, todas juntas.
      const area = section.getBoundingClientRect()
      const col = column.getBoundingClientRect()
      const extra = [...field.querySelectorAll('[data-drop^="emz:"]')].map((cell) => cell.getBoundingClientRect())
      // Nunca sobre la barra de arriba (sin laterales, en un duelo, es lo primero de la columna). Acostado no hay barra arriba (va en la columna de la izquierda): con ella, el cartel
      // quedaba sin alto (la confirmación de «Rendirse» se abría aplastada en 2 px).
      const bar = Math.max(col.top, (isDuel && !rails && !sideways ? column.firstElementChild?.getBoundingClientRect().bottom : null) ?? col.top)
      const spot = matSpot(extra, { top: col.top, bottom: Math.min(col.bottom, window.innerHeight), left: col.left, right: col.right }, bar)
      const boxHeight = box?.getBoundingClientRect().height ?? 0
      // Las cartas del cartel (escritorio): lo que mide todo lo demás (el cartel entero, con lo que se desplaza, menos una carta) y lo que queda para la carta, del alto de la capa.
      const body = isDesktop && open ? box?.querySelector('[data-prompt-body]') : null
      const art = body?.querySelector('[data-pick-art]')
      const rest = body && art ? boxHeight + body.scrollHeight - body.clientHeight - art.getBoundingClientRect().height : null

      // Las escrituras, todas al final.
      if (!spot) {
        for (const name of vars) page.removeProperty(name)
        return
      }
      set(page, '--mat-x', `${Math.round(spot.x)}px`)
      set(page, '--mat-y', `${Math.round(spot.y)}px`)
      set(page, '--mat-extra', `${Math.round(spot.top)}px`)
      set(page, '--mat-room', `${spot.room}px`)
      set(page, '--mat-w', `${spot.width}px`)
      const layer = promptLayerRef.current

      if (layer) {
        set(layer.style, 'top', `${Math.round(bar - area.top)}px`)
        set(layer.style, 'bottom', `${Math.round(area.bottom - spot.top)}px`)
        // Sin pregunta (o en el celular) no queda; minimizada o sin cartas, queda la última: la que viene después no sale un cuadro cortada.
        if (!isDesktop || !box) layer.style.removeProperty('--prompt-art')
        else if (rest !== null) set(layer.style, '--prompt-art', `${Math.max(PROMPT_ART_MIN_PX, Math.floor(spot.top - bar - rest))}px`)
      }
    }
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(place)
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later)

    place()
    // La cadena que aparece o cambia de alto, la pregunta que cambia de alto (otra pregunta, una línea más) y la mesa que cambia de tamaño (la vista 3D se agranda después de medirse) la vuelven a ubicar.
    for (const element of [section, column, field, promptRef.current, chainRef.current]) if (element) observer?.observe(element)
    window.addEventListener('resize', later)
    column.addEventListener('scroll', later, { passive: true })
    section.addEventListener('cardmove', later)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', later)
      column.removeEventListener('scroll', later)
      section.removeEventListener('cardmove', later)
      cancelAnimationFrame(frame)
      for (const name of vars) page.removeProperty(name)
    }
  }, [fieldNode, hasPrompt, hasChain, view, rails, isDesktop, isDuel, sideways])

  // El visor: el de una búsqueda del núcleo (sólo las candidatas) o el de la pila que se abrió. En automático el deck va por nombre: su orden en la mesa es inventado (después de barajar no lo sabe
  // nadie: `docs/duelos-automaticos.md`) y «tope primero» regalaría las próximas cartas, o el orden de las candidatas de una búsqueda; las que ya se eligieron van primero.
  const autoViewer = duel?.auto?.viewer ?? null
  const viewerPile = autoViewer?.pile ?? viewer
  const byName = isAuto && viewerPile === 'deck'
  const viewerIds = autoViewer ? [...autoViewer.ids] : viewer ? state[viewer] : []
  const pickedIds = autoPick?.chosen ?? []
  const viewerList = byName ? [...viewerIds].sort((a, b) => Number(pickedIds.includes(b)) - Number(pickedIds.includes(a)) || nameOf(a).localeCompare(nameOf(b))) : viewerIds

  // Deshacer, siempre abajo (Gastón, 2026-11-19: «en el modo manual el boton para volver la jugada tambien debe estar abajo»), en su caja de 44 px: en un duelo, el primero de la fila de abajo;
  // en la práctica, a la derecha de tu mano. Y la ficha y la lista de pasos. En un duelo los botones de abajo van en cajas oscuras de 44 px (como en el diseño); en la práctica, sin caja.
  const dockTone = duel ? 'tile' : 'flat'
  // El mismo Deshacer abajo y en el aviso de lo que acabás de activar (`undoChip`).
  const undoLast = () => {
    setAutoplay(false)
    onUndo()
  }
  const undoButton = (
    <IconButton tone="tile" size="sm" data-undo="" aria-label={t('practice.mat.undo')} title={duel?.undoPending ? t('duel.undo.waiting') : t('practice.mat.undo')} disabled={(duel?.undoAvailable === undefined ? session.cursor === 0 : !duel.undoAvailable) || Boolean(duel?.undoPending) || Boolean(duel?.undoBlocked)} className="disabled:opacity-35" onClick={undoLast}>
      <Icon name="undo" />
    </IconButton>
  )
  // Ficha: se toca para elegir la posición (y la zona) o se arrastra a una zona de monstruo.
  // Va en el campo (al medio, junto a la fase): la caja de la mesa también en la práctica.
  const tokenButton = (
    <IconButton
      tone="tile"
      size="sm"
      aria-label={t('practice.token.name')}
      title={t('practice.token.create')}
      className="touch-none select-none [-webkit-touch-callout:none]"
      {...bind(tokenSource)}
      onKeyDown={(event) => activate(event, () => handleTap(tokenSource, event.currentTarget.getBoundingClientRect()))}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Icon name="plus" />
    </IconButton>
  )
  // La lista de pasos en el celular: en la práctica, arriba con los íconos de la mesa; en «Jugar solo automático», abajo a la derecha, en la caja de los botones del duelo (arriba ya va el engranaje).
  const stepsButton = (
    <IconButton tone={dockTone} size="sm" aria-label={t('practice.mat.stepsAndCombos')} title={t('practice.mat.stepsAndCombos')} className="min-[1101px]:hidden" onClick={() => setPanelOpen(true)}>
      <Icon name="list" />
    </IconButton>
  )
  // La botonera del duelo (`dock`, el ⚙): «Guardar combo» vive en sus Opciones, así que lleva el de la mesa. Hasta 1100 px va con Deshacer primero (el pulgar: chapa … ↶ ≡ ⚙) y los pasos.
  const dock = duel?.dock ? <MatSaveContext.Provider value={saveLink}>{duel.dock}</MatSaveContext.Provider> : null
  const dockRow = (
    <>
      {undoButton}
      {duel?.steps ? stepsButton : null}
      {dock}
    </>
  )
  const replayBar =
    session.replay && !choosing ? (
      <ReplayBar
        marks={replayMarks}
        cursor={session.cursor}
        playing={autoplay}
        playLabel={replayLabel}
        speed={speed}
        describe={describeStep}
        onSeek={seekTimeline}
        onTogglePlay={togglePlay}
        onRestart={restart}
        onPrevious={previousStep}
        onNext={nextStep}
        onOpenSteps={openSteps}
        onSpeed={setSpeed}
      />
    ) : null
  // «Jugar solo automático» en el celular, sin la fila de abajo (Gastón, 2026-10-27, opción B): el replay se parte. Arriba, en el aviso del repaso, qué paso se mira (`MatReplayContext`); abajo, los
  // botones en un renglón y, debajo, la línea de tiempo con la lista (Gastón, 2026-10-29: «chips de replay debajo del reproductor»). Tu mano se achica (`REVIEW_HAND`) y el campo y ella suben
  // (`REVIEW_LIFT`) lo que dejó libre arriba la línea de tiempo, para quedar enteros arriba de los dos renglones.
  const splitReplay = bare && replayBar !== null
  // Acostado, los botones del replay van abajo en la columna de la izquierda (96 px): anterior y siguiente arriba, reproducir y la velocidad («1×») abajo. Volver al principio, tocando el
  // comienzo de la línea de tiempo.
  const sideTransport = splitReplay ? (
    <ReplayTransport
      total={replayMarks.length}
      cursor={session.cursor}
      playing={autoplay}
      playLabel={replayLabel}
      speed={speed}
      onTogglePlay={togglePlay}
      onPrevious={previousStep}
      onNext={nextStep}
      onSpeed={setSpeed}
      compactSpeed
      className="pointer-events-auto grid! grid-cols-2 justify-items-center gap-1! [&>div]:order-2 [&>span]:contents [&>span>button:nth-child(2)]:order-1 [&>span>button:nth-child(2)]:size-11"
    />
  ) : null
  const replayLink = splitReplay
    ? { step: session.cursor === 0 ? t('practice.mat.startingHand') : t('practice.replay.stepShort', { step: session.cursor, total: session.actions.length, text: steps[session.cursor - 1] ?? '' }) }
    : null
  // Una carta tuya sin jugadas en automático: por qué (lo que se sabe), en lugar de «No hay nada para hacer desde acá». «Seguir en modo manual» no va acá: vive en Opciones (decisión del Jefe, 2026-11-19).
  const whyNot = duel?.auto?.whyNot && menu?.kind === 'card' && !menu.drop ? duel.auto.whyNot(menu.id) : null
  const noPlays = whyNot ? <NoPlays reasons={whyNot} /> : undefined

  // La fase de ahora y de quién es el turno: el botón de las fases (`p3`, en el medio del campo) es el mismo en un duelo y en la práctica; al tocarlo muestra las seis y elegir una pasa a ella (la Draw Phase
  // después de la End Phase pasa el turno: ahí sube la cuenta de turnos). En la práctica el turno nuevo roba solo; en un duelo roba el otro (por eso va `skipDraw`). En un duelo la fase es la compartida, la de quien
  // tiene el turno; en la práctica el turno siempre es tuyo.
  const phaseNow = duel ? duel.phase : state.phase
  const myTurn = duel ? duel.myTurn : true
  // Sólo la mesa manual: en el automático terminar el turno es la respuesta `duel.auto.endTurn` que el núcleo espera (el botón de la fase la manda directo, sin cartel).
  const passTurn = () => play({ type: 'phase', phase: 'draw', ...(duel ? { skipDraw: true as const } : {}) })
  // El estado: eligiendo, pide lo que falta; si no, es sólo para el lector de pantalla (la última jugada y el contador ya están en la lista de pasos).
  // Eligiendo se apoya sobre la fila de abajo que ese momento no se usa (`absolute inset-0`): no suma ni quita alto. En un duelo de escritorio es una cápsula centrada que sí recibe toques (la barra de abajo no los ataja: el medio es de la mano).
  const pileSheet = !isDesktop && !covered && (viewerPile !== null || rivalViewing)
  // En el celular, una sola hoja abajo (duelo automático): la pregunta del núcleo que llega gana a lo que estaba abierto (la ficha o las fases, `menu`, y el visor de una pila), que queda guardado
  // (`shelf`) y vuelve como estaba al contestarla; lo que abrís con la pregunta ya abierta va encima de ella (la esconde `AutoPanel`) hasta que lo cerrás. La ficha gana al visor. La cabeza de lo que
  // gana dice qué tapa («‹ GY · 2», «‹ Ficha de X»). Una búsqueda del núcleo en el visor es la pregunta misma: ésa no cede.
  const asking = !isDesktop && Boolean(autoMenus) && !covered && Boolean(duel?.asking)

  if (asking !== lastAsking) {
    setLastAsking(asking)
    setShelf(asking && (menu !== null || viewerPile !== null) ? { menu, pile: viewerPile } : null)
  }
  const menuShelved = asking && menu !== null && shelf?.menu === menu
  const pileShelved = asking && viewerPile !== null && shelf?.pile === viewerPile && !autoViewer
  const pileYield = !isDesktop && Boolean(autoMenus) && !covered && (menu !== null || pileShelved)
  const pileTitle = viewerPile !== null ? `${PILE_TITLES[viewerPile]} · ${viewerList.length}` : null
  const layerBack = menuShelved && menu.kind === 'card' ? t('auto.layer.card', { name: menuTitle }) : pileShelved ? pileTitle : null
  const status = (
    <div
      className={cx(
        'flex min-w-0 items-center gap-2 px-1 text-micro text-muted',
        choosing ? (duel ? 'pointer-events-auto absolute inset-0 z-10' : 'pointer-events-auto absolute inset-x-0 bottom-0 z-10 h-10 border-t border-primary-hover/30 bg-background/80') : 'sr-only',
        // En el celular, la tira de «elegir en la mesa» (M-06) es de un renglón y de 56 px, pegada abajo del espacio de 60 px que le deja el campo.
        choosing && duel && 'max-[1101px]:top-auto max-[1101px]:h-14 max-[1101px]:bg-background min-[1101px]:inset-auto min-[1101px]:left-1/2 min-[1101px]:top-1/2 min-[1101px]:w-max min-[1101px]:max-w-full min-[1101px]:-translate-x-1/2 min-[1101px]:-translate-y-1/2 min-[1101px]:rounded-card min-[1101px]:border min-[1101px]:border-border-subtle min-[1101px]:bg-card-background min-[1101px]:px-3 min-[1101px]:py-1.5 min-[1101px]:shadow-card',
        // Con el visor de una pila del celular abierto, la hoja lo tapa y, bajada, su tira (44 px) también: no queda cortado ni asomando por encima de ella.
        choosing && pileSheet && 'invisible',
        // Acostado, sobre tu mano en la columna de la derecha (arriba de tu chapa y los botones): «Cancelar» arriba y la frase debajo, entera (en varios renglones, sin cortarse), en el ancho de la columna.
        choosing && sideways && 'top-0! bottom-30! h-auto! flex-col! items-stretch! justify-start! gap-2! px-1.5! py-2! text-center [&>*]:flex-none! [&>*]:self-auto! [&_.truncate]:whitespace-normal! [&_.truncate]:overflow-visible! [&_.line-clamp-2]:line-clamp-none!',
      )}
      role="status"
      aria-label={t('practice.mat.currentStep')}
      data-mat-choosing={choosing ? '' : undefined}
    >
      {pickingText ? (
        <>
          {/* En el celular, «Cancelar» del automático va primero, a la izquierda (la frase a su derecha): lo que elegís en la mesa queda arriba, al alcance; el único botón de la tira lleva caja. */}
          {duel?.auto && pickCancel && !isDesktop ? (
            <span className="flex shrink-0">
              <Button variant={autoPick?.done ? 'tertiary' : 'secondary'} size="sm" className="min-h-11! px-3" onClick={pickCancel}>
                {t('common.cancel')}
              </Button>
            </span>
          ) : null}
          {pickWhy ? (
            // Pegado abajo: la hoja de la cadena del celular se apoya sobre el borde de arriba del estado.
            <span className="grid min-w-0 flex-1 self-end pb-1">
              {/* Si no entra, se corta la frase, nunca la cuenta («· 4 de 4»), que es lo que dice cuánto falta. */}
              <span className="flex min-w-0 font-semibold leading-tight text-accent">
                <span className="truncate">{pickingText.includes(' · ') ? pickingText.slice(0, pickingText.lastIndexOf(' · ')) : pickingText}</span>
                {pickingText.includes(' · ') ? <span className="shrink-0 whitespace-pre tabular-nums">{pickingText.slice(pickingText.lastIndexOf(' · '))}</span> : null}
              </span>
              <AskWhy why={pickWhy} />
            </span>
          ) : zoneDetail ? (
            // En el celular, debajo, para qué y de qué carta («para Invocar a …»).
            <span className="grid min-w-0 flex-1">
              <span className="truncate font-semibold leading-tight text-accent">{pickingText}</span>
              <span className="truncate leading-tight text-muted">{zoneDetail}</span>
            </span>
          ) : (
            <span className="line-clamp-2 min-w-0 flex-1 font-semibold leading-tight text-accent">{pickingText}</span>
          )}
          {duel?.auto ? (pickCancel && isDesktop ? <Button variant="tertiary" size="sm" className="px-3" onClick={pickCancel}>{t('common.cancel')}</Button> : null) : (
          <Button variant={counterMode !== null ? 'primary' : 'tertiary'} size="sm" className="px-3" onClick={() => { setPicking(null); setCounterMode(null) }}>
            {counterMode !== null ? t('practice.mat.pickDone') : t('common.cancel')}
          </Button>
          )}
          {/* La principal de los menús del duelo, en lima como en sus carteles (`PANEL_LIME` de `auto/AutoPanel`, sin importarlo: la mesa manual no carga el automático). */}
          {autoPick?.done ? <Button variant="primary" size="sm" className="bg-info! px-3 text-info-foreground! hover:bg-info-soft! active:bg-info!" onClick={autoPick.done.onSelect}>{autoPick.done.label}</Button> : picking?.kind === 'materials' ? (
            <Button variant="primary" size="sm" className="px-3" onClick={confirmMaterials}>
              {t('practice.mat.confirm')}
            </Button>
          ) : null}
        </>
      ) : null}
      {!choosing && session.actions.length > 0 ? (
        <span className="font-semibold tabular-nums text-foreground">
          {session.cursor}/{session.actions.length}
        </span>
      ) : null}
      {!choosing ? <span className="min-w-0 flex-1 truncate">{session.cursor === 0 ? (session.actions.length > 0 ? t('practice.mat.startingHand') : t('practice.mat.hint')) : steps[session.cursor - 1]}</span> : null}
    </div>
  )


  // Los bordes de los paneles de los costados se arrastran para cambiarles el ancho (Gastón, 2026-10-22), sólo donde hay panel: el del detalle desde 1440 px y el de la derecha (los pasos o el chat)
  // desde 1101. Cada agarre va sobre su borde, fuera de la grilla (no ocupa lugar ni corre nada) y encima de la mesa y de los paneles; en el orden del foco, junto a su panel.
  // El duelo automático: la ficha con todas las jugadas que da el núcleo, la misma en el celular y en escritorio (la mesa manual sigue con `CardSheet` y `CardMenu`); en escritorio, una sola jugada sigue
  // siendo su etiqueta (`PlayTag`).
  const cardSheet =
    // Con la carta en grande a la vista (`inspected`), la ficha se esconde sin cerrarse: al cerrar el visor, vuelve.
    autoMenus && menu && menu.kind !== 'phases' && !covered && !lonePlay && !menuShelved && !inspected ? (
      <autoMenus.Card
        key={menu.kind === 'card' ? menu.id : menu.kind}
        name={menuTitle}
        kicker={menuKicker}
        art={menuCard ? artOf(menuCard) : null}
        back={menuCard === null}
        apiCard={menuCard?.apiCard ?? null}
        items={menuItems}
        empty={noPlays}
        // «Ver carta», salvo con el detalle fijo (tocar la carta ya la muestra ahí).
        onInspect={menu.kind === 'card' && !menu.drop && !isToken(menu.id) && (!isDesktop || menuInspect) ? () => setInspected({ id: menu.id, rect: menu.rect }) : undefined}
        onClose={() => setMenu(null)}
        // Tapa el visor de una pila (celular): «‹ GY · 2» la cierra y el visor vuelve como estaba (si la carta ya no está ahí, igual).
        {...(pileYield && pileTitle !== null ? { crumb: { label: pileTitle, onBack: () => setMenu(null) } } : {})}
      />
    ) : null
  const rightHandle = <ResizeHandle panel="right" {...panels.right} label={t('practice.mat.resizePanel')} title={t('practice.mat.resizeHint')} className="hidden right-[var(--mat-right,20rem)] translate-x-1/2 min-[1101px]:block" />

  const mat = (
    <section
      ref={sectionRef}
      aria-label={t('practice.mat.label')}
      onPointerOver={detail ? showHovered : undefined}
      // `--mat-left` y `--mat-right`: el ancho de los paneles de los costados, sólo si se eligió otro que el de siempre (20 rem, el de las clases).
      style={panels.style}
      className={cx(
        // `select-none`: un arrastre que arranca entre dos cartas no debe pintar texto seleccionado por toda la mesa.
        // `relative isolate`: las cartas grandes del centro se acomodan sobre la mesa (no sobre la pantalla) y sus capas no se mezclan con las de afuera.
        // `grid-cols-[minmax(0,1fr)]`: la columna mide lo que mide la pantalla; sin eso crece hasta lo más ancho que tenga adentro (la barra de arriba) y en un celular chico se corta todo el lado derecho.
        // `mat-square`: la mesa va con esquinas rectas (los radios de los tokens en 0); sus hojas, que salen por un portal, lo llevan cada una. `**:rounded-none!`: lo que no sale de un token
        // (`rounded-full` de `IconButton`, la píldora de salidas, las fichas, los interruptores del ⋯, los efectos) también queda recto, sin cambiar esos componentes fuera de la mesa.
        'mat-square relative isolate **:rounded-none! grid h-full min-h-0 select-none grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] bg-background',
        // Los pasos y combos son de la práctica: en un duelo la mesa ocupa todo el ancho.
        sidePanel && 'min-[1101px]:grid-cols-[minmax(0,1fr)_var(--mat-right,20rem)]',
        // Con el detalle fijo a la izquierda (y los pasos o el chat a la derecha) son tres columnas: el detalle, la mesa y el panel (20 rem cada uno, o lo que se les dé arrastrando su borde).
        Boolean(detail) && (sidePanel ? 'min-[1440px]:grid-cols-[var(--mat-left,20rem)_minmax(0,1fr)_var(--mat-right,20rem)]' : 'min-[1440px]:grid-cols-[var(--mat-left,20rem)_minmax(0,1fr)]'),
      )}
    >
      {/* El fondo de la mesa (la arena): la columna de la mesa, a todo el alto. Es decoración: va detrás de todo y no ocupa lugar en la grilla. */}
      {/* Termina donde termina la columna (`col-end-2`): sin eso, un hijo absoluto de la grilla llega hasta su borde y el remolino pasa por debajo del panel de la derecha. */}
      <MatScene className={cx('absolute inset-0 -z-10 col-start-1 col-end-2 row-span-2 row-start-1', Boolean(detail) && 'min-[1440px]:col-start-2 min-[1440px]:col-end-3')} />
      {/* Barra (práctica): el turno a la izquierda y, a la derecha, los íconos de la mesa (`MatBarActions`, los mismos que en «Jugar solo automático») y (en el celu) el panel. En un duelo la barra es la de la pantalla (`duel.header`). */}
      {duel ? null : (
        // En un celular angosto los botones y el turno no entran en una fila: se achican (`MAT_BAR_ROW`) y el turno se esconde.
        // Con el detalle fijo a la izquierda (columna 1), la barra va arriba de la mesa (columna 2), no encima del detalle.
        <div className={cx('relative col-start-1 row-start-1 px-2 pt-2 max-[419px]:px-1 min-[1101px]:px-4 min-[1101px]:pt-3', MAT_BAR_ROW, Boolean(detail) && 'min-[1440px]:col-start-2')} role="toolbar" aria-label={t('practice.mat.name')}>
          <ShellMenuButton className="-ml-1" />
          {onExit ? <MatExitButton onExit={onExit} /> : null}
          <span className="whitespace-nowrap bg-tint/8 px-2.5 py-1 text-micro font-semibold tabular-nums text-muted max-[419px]:hidden" aria-label={t('practice.mat.turn', { turn: state.turn })}>
            {t('practice.mat.turn', { turn: state.turn })}
          </span>
          {rulesPill}
          {/* Las handtraps del rival: la mesa manual de Solo no tiene una hoja de reglas a mano, así que se encienden y se elige el pool acá; aplicar reparte una mano nueva. */}
          <MatBarActions
            className="ml-auto"
            onNewHand={onNewHand}
            onHandtraps={onNewHand}
            onSave={() => setSaving(true)}
            canSave={session.cursor > 0}
            more={onAuto ? [{ label: t('auto.resume.ask'), icon: 'play', disabled: autoBlocked !== null, ...(autoBlocked ? { hint: t(`auto.resume.${autoBlocked}`) } : {}), onSelect: () => setToAuto(true) }] : []}
          />
          {stepsButton}
          {/* Lo que acabás de activar se deshace desde acá también: abajo de la barra, a la derecha, en el aire que queda arriba del campo (no tapa cartas). */}
          {undoPlay ? (
            <div className="absolute right-2 top-full z-30 mt-2 min-[1101px]:right-4">
              <UndoChip key={undoPlay.key} art={undoPlay.art} onUndo={undoLast} />
            </div>
          ) : null}
        </div>
      )}

      <div
        ref={columnRef}
        // Con laterales: una grilla de tres columnas (lateral, campo, lateral) y tres filas (arriba, el medio que se estira y abajo); el campo ocupa las tres. `--cell-h` es la casilla que deja el alto: sin la barra de arriba ni la de abajo sobran 17,25 rem.
        style={rails ? ({ '--cell-h': `max(3.5rem, min(12rem, calc((100dvh - ${RAILS_CHROME_REM}rem) / 5)))` } as CSSProperties) : undefined}
        className={cx(
          !duel && '@container',
          Boolean(detail) && 'min-[1440px]:col-start-2',
          'col-start-1 row-start-2 min-h-0 overflow-y-auto overflow-x-hidden pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] min-[1101px]:px-4 min-[1101px]:pt-2',
          deskLine ? 'min-[1101px]:pb-2' : 'min-[1101px]:pb-4',
          // El automático de escritorio entra entero en la pantalla desde 40 rem de alto (su casilla se achica): ahí lo que asoma un instante abajo (un aviso que entra) no hace aparecer la barra de scroll,
          // que le sacaría ancho a la columna y correría el campo. Más bajo sí scrollea (la mano no entra), y la práctica también.
          deskLine && 'min-[1101px]:[@media(min-height:40rem)]:overflow-y-clip',
          // En el celular la orilla de 4 px de `phoneDuelLayout`, también en la práctica (con 6 px, a 360 las casillas del medio quedaban en 51,8 y la regla es 52). Acostado, cada pieza va en su lugar fijo
          // (`landscapeDuelLayout`) y nada scrollea.
          phone ? 'px-1' : 'px-1.5 max-sm:px-1',
          sideways && 'relative overflow-hidden',
          rails ? 'grid grid-cols-[minmax(13rem,1fr)_minmax(0,calc(var(--cell-h)*6.3714+3rem))_minmax(13rem,1fr)] grid-rows-[auto_minmax(0,1fr)_auto_auto] gap-x-4' : 'flex flex-col gap-2',
        )}
      >
        <DuelRailsContext.Provider value={rails}>
          <MatSaveContext.Provider value={saveLink}>
            {/* Hasta 1100 px Deshacer va abajo, en la botonera (`dock`), y no hay aviso de lo que acabás de activar (eran dos Deshacer): la barra lleva sólo las salidas. */}
            <MatRulesContext.Provider value={rulesPill}>
                <MatReplayContext.Provider value={replayLink}>
                  {/* Celular: los avisos van debajo de la barra, sobre la mano del rival (como el resultado): flotan, no suman alto ni tapan la barra; la cadena va por encima (`z-[125]`). */}
                  {side ? (
                    // Acostado: la barra en la columna de la izquierda, a todo el alto (`MatSideContext`), y los avisos sobre el borde de arriba del campo.
                    <>
                      <MatSideContext.Provider value={{ foot: splitReplay ? sideTransport : <span inert={choosing} className="contents">{dock}</span>, float: { left: side.fieldLeft - side.rivalLeft, top: side.fieldTop - SIDE_EDGE, width: side.fieldWidth } }}>
                        <div className="absolute z-30" style={{ left: safe.left + side.rivalLeft, top: SIDE_EDGE, width: side.column, height: screenHeight - safe.bottom - 2 * SIDE_EDGE }}>
                          {duel?.header}
                        </div>
                      </MatSideContext.Provider>
                      {duel?.line ? (
                        <div data-mat-line="" className="pointer-events-none absolute z-20 mt-1 h-11" style={{ left: safe.left + side.fieldLeft + 2, top: side.fieldTop, width: side.fieldWidth - 4 }}>
                          {duel.line}
                        </div>
                      ) : null}
                    </>
                  ) : phone ? (
                    <div className="relative">
                      {duel?.header}
                      {duel?.line ? <div data-mat-line="" className="pointer-events-none absolute inset-x-0.5 top-full z-20 mt-1 h-11">{duel.line}</div> : null}
                    </div>
                  ) : (
                    duel?.header
                  )}
                </MatReplayContext.Provider>
            </MatRulesContext.Provider>
          </MatSaveContext.Provider>
        </DuelRailsContext.Provider>
        {/* En un duelo el campo y tu mano van en un mismo grupo, centrado: el aire que sobra queda arriba y abajo del grupo y no entre los dos (la mano tapa un poco de tu zona de magias y trampas). */}
        {/* En el celular el grupo va pegado abajo, sobre tu fila de 60 px (`mb-15`, en `PHONE_DUEL_BOTTOM`), y cada pieza mide lo que dice `phoneDuelLayout`: su lugar sale sólo del alto de la pantalla. */}
        <div ref={groupRef} className={cx(duel ? (sideways ? 'absolute inset-0' : rails ? '@container col-start-2 row-span-4 row-start-1 flex flex-col gap-2 self-center' : cx('relative flex flex-col', phone ? 'mt-auto mb-15' : 'my-auto gap-2', deskLine && '@container', !bare && 'max-[1101px]:pb-12', splitReplay && REVIEW_LIFT)) : 'contents')}>
        {/* Escritorio sin laterales: las vidas del rival en la esquina de arriba a la derecha, apoyadas sobre el borde del campo, en el aire que se le deja a su mano (que va al centro). Flotan: no corren
            nada. En el celular van en la barra de arriba (las pone la pantalla). */}
        {duel?.corner && !rails && isDesktop ? (
          <div data-corner="theirs" className="absolute right-0 z-20 -translate-y-full" style={{ top: THEIR_HAND.desktop.room - rise }}>
            {duel.corner}
          </div>
        ) : null}
        {/* Celular: la mano del rival y el campo van juntos y centrados: el alto que sobra se reparte arriba y abajo (ni pegado a la barra ni un hueco antes de tu mano). Escritorio: sin envoltorio y el campo se centra. */}
        {/* Con la mano del rival del simulador de handtraps, también en escritorio van juntos y centrados la franja y el campo (lo que va junto, se junta). */}
        {/* Acostado, la mano del rival va en la columna de la izquierda, entre las dos puntas de botones (fuera del campo: no se inclina con él). */}
        {side && scene?.rivalHand ? (
          <div className="absolute z-10" style={{ left: safe.left + side.rivalLeft, top: side.rivalFanTop, width: side.column, height: side.rivalFanHeight }}>
            <TheirHandSize value={rivalSize}>{scene.rivalHand}</TheirHandSize>
          </div>
        ) : null}
        <div className={cx('flex flex-col gap-2', sideways ? 'contents' : hasRivalStrip ? cx('my-auto', RIVAL_STRIP_GROUP) : cx('min-[1101px]:contents', !duel && 'max-[1101px]:my-auto'))}>
        {/* El simulador de handtraps (sólo en «Jugar solo»): la mano del rival, en una franja fija arriba del campo. Sin él la mesa queda como siempre. */}
        {rivalHand ? (
          <RivalHandStrip
            cards={rivalHand.map((id) => ({ id, name: cardOf(id).name, art: artOf(cardOf(id)), usedAt: rivalUsedAt.get(id) ?? null }))}
            selectedId={selectedId}
            onOpen={openCard}
            // Un poco más de aire que entre las demás piezas.
            className="mb-1"
          />
        ) : null}
        {/* El campo en todos los tamaños: a la izquierda la zona de campo y el Extra Deck; a la derecha, de arriba abajo, destierro, cementerio y deck (como pidió Gastón: el Banish arriba del GY); las fases y las zonas extra entre medio.
            Las cinco columnas del centro son cuadradas (una carta acostada entra en su zona sin pisar a la vecina) y las de los costados miden lo justo de una carta (0,6857 de una del centro), así que todas las cartas miden lo mismo. */}
        <div
          ref={setField}
          // Escritorio: `my-auto` reparte el aire que sobra arriba y abajo del campo (ni pegado a la barra ni un hueco antes de la mano). En el celular, de arriba, el campo deja lugar a la mano del rival (que se apoya en su borde de arriba).
          data-tilted={view === '3d' ? 'true' : undefined}
          data-phone={phone ? '' : undefined}
          // Lo que sacude un impacto (`field-impact.ts`): el campo entero, con la mano del rival; tu mano, no.
          data-field=""
          // Con el campo del rival de un combo (`comboScene`), las cinco filas entran en el alto de la práctica.
          className={cx(!duel && 'min-[1101px]:my-auto', !duel && (hasRivalStrip ? RIVAL_STRIP_FIELD : comboScene ? 'min-[1101px]:[--cell:max(3.5rem,min(calc((100cqw-3rem)/6.3714),calc((100dvh-36.5rem)/5),12rem))]' : 'min-[1101px]:[--cell:max(8rem,min(calc((100cqw-3rem)/6.3714),calc((100dvh-19.5rem)/3.2),15rem))]'), "relative isolate grid grid-cols-[minmax(0,0.6857fr)_repeat(5,minmax(0,1fr))_minmax(0,0.6857fr)] gap-1 [transform-origin:50%_100%] max-sm:gap-0.75 data-phone:gap-0.75 min-[1101px]:justify-center min-[1101px]:gap-2 min-[1101px]:grid-cols-[minmax(0,calc(var(--cell,8rem)*0.6857))_repeat(5,minmax(0,var(--cell,8rem)))_minmax(0,calc(var(--cell,8rem)*0.6857))]", view === '3d' && '[transform:scale(var(--field-zoom,1))_perspective(var(--field-perspective))_rotateX(var(--field-tilt))_scaleY(var(--field-stretch))]',
            // Las áreas: en la práctica, escritas acá; en un duelo las arma la pantalla (`duel.areas`, por variable). Siete columnas en todos los anchos, también en el celular.
            scene ? '[grid-template-areas:var(--areas)]' : "[grid-template-areas:'._p1_emz1_p2_emz2_p3_ban'_'fld_m1_m2_m3_m4_m5_gy'_'extra_s1_s2_s3_s4_s5_deck']",
          )}
          aria-label={t('practice.mat.field')}
          // En un duelo, las áreas de los dos campos (el estilo en línea gana a la clase de las áreas de uno solo); y en escritorio las cartas se achican hasta que las cinco filas, la mano y la barra de abajo (con su propia fila: 23,5 rem de alto de lo que no es campo) entran en la pantalla.
          // En el celular, la caja de `phoneField`.
          style={duel ? ({ '--areas': duel.areas, '--cell': rails ? 'max(3.5rem, min(var(--cell-h), calc((100cqw - 3rem) / 6.3714)))' : deskLine ? DESKTOP_AUTO_CELL : 'max(3.5rem, min(12rem, calc((100dvh - 30.8rem) / 5)))', ...(duel.rivalHand ? { marginTop: isDesktop ? THEIR_HAND.desktop.room + DESKTOP_HAND_GAP - rise : THEIR_HAND.mobile.room } : null), ...(phone ? phoneField : null) } as CSSProperties) : comboScene ? ({ '--areas': comboScene.areas, marginTop: isDesktop ? THEIR_HAND.desktop.room + DESKTOP_HAND_GAP : THEIR_HAND.mobile.room } as CSSProperties) : undefined}
        >
          {/* Tu magia de campo boca arriba: su arte de fondo, sólo en tu mitad (la del rival va en `duel.opponent`). Sale de la mesa, no de la carta que espera en la zona a que se elija cómo sale. */}
          <FieldArt side="mine" src={fieldArtSrc(state.field, artById)} />
          {/* La mano del rival queda arriba del borde del campo, centrada (inclinada con él en la vista 3D: `TheirHand` se endereza), sin tapar nada de él. En el celular, tu mano espejada a 0,8. */}
          {scene?.rivalHand && !side ? (
            <div className="absolute bottom-full left-1/2 z-10 -translate-x-1/2" style={{ marginBottom: phone ? phone.rivalGap : isDesktop ? DESKTOP_HAND_GAP : MOBILE_HAND_GAP }}>
              <TheirHandSize value={rivalSize}>{scene.rivalHand}</TheirHandSize>
            </div>
          ) : null}
          {/* La mascota del duelo, una sola: en escritorio, en la esquina libre de arriba a la izquierda del campo; en el celular, parada sobre esa esquina, detrás de lo demás. */}
          {duel?.marks}
          {scene ? scene.opponent : <DuelMascot className="absolute bottom-full left-0 -z-10 mb-1 size-[4.5rem] min-[1101px]:static min-[1101px]:z-0 min-[1101px]:mb-0 min-[1101px]:size-[5.25rem] min-[1101px]:self-end min-[1101px]:justify-self-center min-[1101px]:[grid-area:1/1]" />}
          {/* La fila del medio, de izquierda a derecha: el reloj de turnos (`p1`, entre el Banish del rival y la Zona Extra de monstruos), el botón de la fase de ahora al medio del campo (`p2`, entre las
              dos Zonas Extra: Gastón, 2026-11-12, «el botón de fases anterior estaba bien, debe estar en el medio»), que al tocarlo muestra todas, y en `p3` el + (la práctica y el manual) o las
              restricciones (el automático). Un solo lugar para las fases, en todos los anchos y los duelos. */}
          {duel?.clock ? <div className="grid min-h-0 min-w-0 place-items-center" style={{ gridArea: 'p1' }}>{duel.clock}</div> : null}
          <div className="grid min-h-0 min-w-0 place-items-center" style={{ gridArea: 'p3' }}>{duel?.auto ? duel.limits : tokenButton}</div>
          <div className="relative grid min-h-0 min-w-0 place-items-center [container-type:size]" style={{ gridArea: 'p2' }}>
              {/* Sólo la sigla de dos letras, en todos los anchos y en todos los duelos (Gastón, 2026-10-27: «está bien que sólo muestre 2 letras y se abra el menú al tocarlo»): el nombre completo lo
                  dicen las fases que abre y su `aria-label`. La caja de la mesa (`tile`): en lima cuando el turno es tuyo (es lo que se toca); en el del rival, la sigla en lila. Llena toda su casilla, con
                  borde grueso y la sigla grande (C-01 y C-02 del kit: es lo que más se toca, Fitts). Cuadrado (Gastón, 2026-11-12: «ya no es cuadrado»): el lado es el menor de la casilla (el ancho de su columna en el celular), centrado,
                  y con 44 px como piso; la fila `p2` no cambia de alto, manda la casilla (`[container-type:size]`: el botón no la estira). */}
              <IconButton
                tone="tile"
                size="sm"
                aria-label={`${t('practice.mat.phases')}: ${PHASES.find((phase) => phase.id === phaseNow)?.name ?? ''}`}
                aria-haspopup="menu"
                aria-expanded={menu?.kind === 'phases'}
                data-active={myTurn}
                disabled={!myTurn}
                className="size-[100cqmin]! min-h-11 min-w-11 border-2! text-lead font-extrabold leading-none"
                onClick={(event) => {
                  // En el celular, en la End Phase el botón pregunta si se termina el turno (no hay «Pasar turno»); antes, muestra las fases.
                  // En el automático no pregunta: terminar el turno es la respuesta que el núcleo espera (`endTurn`) y se manda directo; si no hay ninguna, muestra lo que el núcleo ofrece.
                  if (!isDesktop && phaseNow === 'end' && !isAuto) setEndingTurn(true)
                  else if (!isDesktop && phaseNow === 'end' && duel?.auto?.endTurn) duel.auto.endTurn()
                  else setMenu({ kind: 'phases', rect: event.currentTarget.getBoundingClientRect() })
                }}
              >
                {PHASES.find((phase) => phase.id === phaseNow)?.short}
              </IconButton>
              {/* Sin el aro del botón: la banda de la fase ya lo cruza (no son dos avisos); queda el `status` para el lector de pantalla. */}
              {duel && !session.replay ? <span role="status" className="sr-only">{phaseSaid(duel.notice ?? (banner ? { phase: banner.phase, ...(banner.turn !== null && duel.rivalTurnLabel ? { label: duel.rivalTurnLabel } : {}) } : null))}</span> : null}
              {/* En escritorio, «Pasar turno» no está hasta llegar a la End Phase y entonces aparece justo debajo del botón de las fases (encima de la zona de abajo, sin correr nada). */}
              {isDesktop && !isAuto && myTurn && phaseNow === 'end' ? (
                <Button
                  variant="primary"
                  size="sm"
                  iconEnd="arrow-right"
                  className="absolute left-1/2 top-[calc(50%+1.75rem)] z-20 -translate-x-1/2 whitespace-nowrap"
                  onClick={passTurn}
                >
                  {t('practice.mat.passTurn')}
                </Button>
              ) : null}
          </div>
          {cell('field', 0, 'fld')}
          {cell('emz', 0, 'emz1')}
          {cell('emz', 1, 'emz2')}
          {state.mz.map((_, index) => cell('mz', index, `m${index + 1}`))}
          {state.st.map((_, index) => cell('st', index, `s${index + 1}`))}

          {/* Deck: tocarlo es buscar (el visor), arrastrar su tope es robar (o mandarlo al cementerio, al destierro o al campo, según dónde se suelte) y mantenerlo apretado abre el menú; con el
              teclado, el menú. Se baraja con cada mano nueva y reparte de a una. En automático sólo se mira: tocarlo o Enter abre el visor, sin arrastre ni menú. */}
          <div
            ref={deckRef}
            role="button"
            tabIndex={0}
            aria-label={deckLink ? chainLinkLabel(`${PILE_TITLES.deck}: ${state.deck.length}`, deckLink) : `${PILE_TITLES.deck}: ${state.deck.length}`}
            title={t(isAuto ? 'practice.mat.deckHelpAuto' : 'practice.mat.deckHelp')}
            data-drop="deck"
            data-over="false"
            data-targeted={rivalMarks?.piles.includes('deck') ? 'true' : 'false'}
            data-pointed={duel?.pointed?.pile === 'deck' ? 'true' : undefined}
            data-glow={deckGlow ? 'true' : 'false'}
            data-glow-kind={deckGlow ?? undefined}
            className={cx(CELL, isAuto ? 'cursor-pointer' : state.deck.length > 0 && 'cursor-grab touch-none select-none [-webkit-touch-callout:none]', 'focus-visible:outline-none focus-visible:shadow-focus', HOLD_PRESS, DUEL_GLOW, '[--card-shadow:0_0_0_0_transparent] data-[glow=true]:z-6')}
            style={{ gridArea: 'deck' }}
            {...bind({ id: DECK_TOP, name: 'Deck', art: null, back: true, hold: !isAuto, still: isAuto })}
            onKeyDown={(event) => activate(event, () => (isAuto ? setViewer('deck') : setMenu({ kind: 'deck', rect: event.currentTarget.getBoundingClientRect() })))}
            onContextMenu={(event) => event.preventDefault()}
          >
            {/* El grosor del deck, debajo: se afina al robar. */}
            <PileStack count={state.deck.length} />
            {state.deck.length > 0 ? (
              <span className={cx('absolute inset-0', deckLink?.voided && VOIDED_ART)}>
                {DECK_LAYERS.map((layer, index) => (
                  <span key={index} data-layer className={cx(CARD_BACK, layer)} />
                ))}
                {/* Cada carta repartida le da un tirón a la de arriba (por dentro: su capa es la que se baraja). */}
                <span data-layer className="absolute inset-0 z-1">
                  <span key={dealt} className={cx(CARD_BACK, 'anim-pile-draw motion-reduce:anim-none')} />
                </span>
              </span>
            ) : null}
            <PileBadge count={state.deck.length} />
            {rivalMarks?.piles.includes('deck') ? <TargetMark /> : null}
            <Presence>{scene?.medals?.get('deck') ? <ChainBadge medals={scene.medals.get('deck')!} /> : null}</Presence>
          </div>
          {pileCell('extra', 'extra')}
          {pileCell('gy', 'gy')}
          {pileCell('banished', 'ban')}

          {/* Cambio de fase: la banda cruza el campo por la fila del medio, del color de quien juega (`PhaseBand`), en la práctica, repasando un combo y en los duelos; en un duelo, el pase antes con «Cambio de turno». */}
          <Deferred value={bandCue}>{({ cue, idle }) => <PhaseBand cue={cue} onIdle={idle} />}</Deferred>
          {/* El ataque del rival en un duelo: quién ataca a quién, en un cartelito sobre la fila de las fases (que en ese momento no se tocan: ataca el rival), así no tapa las vidas ni el reloj. Se va solo, como los otros avisos. */}
          {announcement ? (
            <span
              key={announcement.key}
              role="status"
              className="pointer-events-none absolute left-1/2 top-1/2 z-30 w-max max-w-[92%] -translate-x-1/2 -translate-y-1/2 truncate border-2 border-[color:rgb(var(--fx-rgb)/0.9)] bg-background/90 px-3.5 py-1 text-micro font-bold text-foreground shadow-[0_0_18px_rgb(var(--fx-rgb)/0.5)]"
              style={fxVars('red')}
            >
              {announcement.caption}
            </span>
          ) : null}
        </div>
        </div>

        {/* Celular: sin línea entre el campo y tu mano (Gastón, 2026-11-12: «evitar espacio vacío entre campo y mano»). `data-duel-line` queda como marca de 0 px en el borde de abajo del campo (el
            techo de las hojas, `AutoPanel`); los avisos van arriba, debajo de la barra. */}
        {side ? (
          // Acostado, en el borde de arriba de la mesa: las hojas suben lo que necesiten (no hay alto libre debajo del campo).
          <div data-duel-line="" className="absolute inset-x-0 top-0 h-0" />
        ) : phone ? (
          <div data-duel-line="" className="relative h-0 shrink-0" style={{ marginBottom: phone.gap }} />
        ) : deskLine ? (
          // Escritorio automático: tampoco hay línea. La marca de 0 px (con `-mb-2`, que anula su `gap-2`) queda en el borde de abajo del campo: es el techo de las ventanas (`AutoPanel`).
          <div data-duel-line="" aria-hidden="true" className="-mb-2 h-0 shrink-0" />
        ) : null}

        {/* Abajo del todo, como en la mesa real: la mano en abanico. Las salidas y problemas van en la píldora de la barra en el celu (`rulesPill`) y en el panel lateral en escritorio. */}
        {/* Cuando la mano recibe una carta (robada, buscada o devuelta), se enmarca un instante en celeste. */}
        {/* Repasando un combo en un duelo de escritorio, tu mano se achica como `REVIEW_HAND`: la barra del replay va debajo, a lo largo de la mesa, y le tapaba la franja de abajo. Con poco
            alto (46 rem o menos, la mesa angosta: 1101 × 700), al 66 % y sin bajar: al 72 % le asomaban 9 px debajo de la barra. En el celular, con una hoja abierta (la ficha, una pregunta, un
            visor), tu mano se atenúa: la hoja es lo que se lee (pieza P-03); con la ficha baja del automático, no (queda a la vista, con la carta elegida levantada). */}
        {/* En la práctica, Deshacer va abajo a la derecha (Gastón, 2026-11-19): en el celular, en el aire de arriba de tu mano; en escritorio, a su costado, en el lugar que la mano deja a cada lado
            (`px-13`: centrada como siempre; con una mano de más de seis cartas, éstas se juntan un poco en vez de pasar por debajo del botón). */}
        <div className={cx('relative', !duel && 'min-[1101px]:px-13', duel && 'pointer-events-none z-10', phone && 'transition-opacity duration-150 motion-reduce:transition-none', phone && ((menu !== null && menu.kind !== 'phases' && !(autoMenus && menu.kind === 'card')) || pileSheet || asking) && 'opacity-35', duel && isDesktop && replayBar && 'origin-top translate-y-1 scale-72 [@media(max-height:46rem)]:translate-y-0 [@media(max-height:46rem)]:scale-66')} style={side ? { position: 'absolute', left: safe.left + side.mineLeft, top: side.mineFanTop, width: side.column, height: side.mineFanHeight } : phone ? { height: phone.handHeight, flexShrink: 0, ...(splitReplay ? REVIEW_HAND : null) } : duel ? { marginTop: isDesktop ? -MAT_GAP : -(MAT_GAP + HAND_TOP_ROOM), ...(deskLine && deskHand.extra > 0 ? { marginBottom: -deskHand.extra } : null), ...(deskLine && deskHand.inset > 0 ? { marginInline: deskHand.inset } : null), ...(isDesktop ? null : splitReplay ? REVIEW_HAND : { transform: `translateY(${MOBILE_HAND_GAP}px)` }) } : undefined} data-pointed={duel?.pointed?.pile === 'hand' ? 'true' : undefined}>
          {rivalMarks?.piles.includes('hand') ? (
            <span
              role="img"
              aria-label={t('practice.card.targetMark')}
              data-targeted="true"
              data-marked="hand"
              className="pointer-events-none absolute -inset-x-1 -top-1 bottom-0 z-20 anim-fx-lock rounded-card border-2 border-[color:rgb(var(--fx-rgb))] bg-[rgb(var(--fx-rgb)/0.08)] shadow-[0_0_22px_rgb(var(--fx-rgb)/0.6)] motion-reduce:anim-none"
              style={fxVars('red')}
            />
          ) : null}
          <PracticeHand
            cards={handCards}
            sizeSlots={handSlots}
            maxCardWidth={side ? side.handCard : phone ? phone.handCard : isDesktop ? (deskLine ? deskHand.cardWidth : duel ? 100 : 124) : duel ? 84 : 110}
            fanDegrees={2.2}
            {...(side ? { vertical: side.mineFanHeight } : {})}
            glowOf={glowKindOf}
            {...(scene?.links?.size ? { links: scene.links } : {})}
            {...(scene?.medals?.get('hand') ? { medals: scene.medals.get('hand')! } : {})}
            {...(duel?.auto?.tallies?.size ? { tallies: duel.auto.tallies } : {})}
            dimUnlit={dimUnlit}
            muted={muted}
            flash={flash}
            targeted={targetedIds}
            selectedId={selectedId}
            getDeckRect={getDeckRect}
            dealsFromDeck={dealsFromDeck}
            getField={getField}
            onReorder={setHandOrder}
            onTap={(card, rect) => openCard(card.id, rect)}
            onDragOver={lightFromHand}
            onDrop={(card, target) => {
              lightFromHand(null)
              const parsed = parseDrop(target)
              if (parsed) handleDrop({ id: card.id, name: card.name, art: artOf(card) }, parsed)
            }}
          />
          {duel ? null : (
            <div data-mat-undo="" inert={choosing} className={cx('absolute bottom-full right-2 z-55 mb-2 min-[1101px]:bottom-0 min-[1101px]:right-1 min-[1101px]:mb-0', choosing && 'invisible')}>
              {undoButton}
            </div>
          )}
          {handFlash !== null ? (
            <span
              key={handFlash}
              aria-hidden="true"
              data-fx="hand"
              className="pointer-events-none absolute inset-0 anim-fx-zone border-2 border-[color:rgb(var(--fx-rgb))] bg-[color:rgb(var(--fx-rgb)/0.06)] shadow-[0_0_20px_rgb(var(--fx-rgb)/0.5),inset_0_0_24px_rgb(var(--fx-rgb)/0.18)] motion-reduce:hidden"
              style={fxVars('cyan')}
            />
          ) : null}
        </div>
        </div>

        {/* Replay (sólo viendo un combo guardado): los controles de YGOPocket. La lista de pasos se abre aparte, en el mismo panel del celular. En un duelo (repasando en «Jugar solo automático»), abajo. */}
        {duel ? null : replayBar}

        {/* Abajo: las seis fases con Pasar turno pegado a la End Phase (Deshacer está arriba y los pasos en la lista, así que ni Anterior / Siguiente ni la última jugada hacen falta). En un duelo de escritorio van a la derecha, junto a tus vidas.
            Eligiendo (una zona, Sacrificios, materiales, contadores) ninguna fila se saca: la que no se usa queda invisible y quieta, y lo que falta elegir se apoya encima (`status`). El alto de la barra es siempre el mismo, así el campo y la mano no se corren. */}
        {/* La barra tiene su propia fila abajo de la mano, también en escritorio: antes subía sobre la franja de abajo de la mano, y con la mano ancha de una notebook (1280–1440 px, con el menú y el chat abiertos) las fases y Pasar turno quedaban encima de las cartas, entre el 55 y el 75 % de su área. */}
        {/* Las fases y los botones van siempre arriba de la mano: una carta recién robada o seleccionada (z 50) no los tapa; sólo la que se arrastra (z 100) pasa por encima. */}
        {/* Con laterales, lo que falta elegir (`status`) se centra en lo que el campo agrandado deja libre del lateral (`--field-overhang`): nunca debajo del tablero. Las vidas y Deshacer van a la derecha: no se mueven. */}
        {/* Sin fila de abajo («Jugar solo automático» hasta 1100 px: tus vidas van en el marcador de la barra): lo que falta elegir se apoya sobre los 44 px de abajo de tu
            mano sólo mientras está (no ocupa alto ni ataja toques si no); los botones del replay van ahí, debajo de tu mano achicada (`REVIEW_HAND`); Deshacer, los pasos y el ⚙, abajo a la derecha. */}
        {bare ? (
          <div
            className={cx('pointer-events-none absolute z-55', side ? null : cx('inset-x-1.5 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))]', phone && !splitReplay ? 'h-15' : 'h-11'))}
            // Acostado: la columna de la derecha a todo el alto; abajo tu chapa y deshacer y los pasos (lo demás de la botonera va abajo a la izquierda, `MatSideContext`), y lo que falta elegir, sobre tu mano.
            style={side ? { left: safe.left + side.mineLeft, top: SIDE_EDGE, width: side.column, height: screenHeight - safe.bottom - 2 * SIDE_EDGE } : undefined}
            data-mat-float=""
          >
            {side ? (
              <div inert={choosing} data-mat-seat="" style={{ height: LANDSCAPE_SEAT }} className="absolute inset-x-0 bottom-0 flex flex-col items-start justify-end gap-1 *:pointer-events-auto [&>[data-life-badge]]:max-w-full">
                {duel?.life}
                {splitReplay ? (
                  // Repasando un combo: debajo de tu chapa, la línea de tiempo y la lista de pasos (los botones del replay van abajo a la izquierda).
                  <div data-replay-timeline="" className="w-full">
                    <ReplayTimeline marks={replayMarks} cursor={session.cursor} describe={describeStep} onSeek={seekTimeline} onOpenSteps={openSteps} />
                  </div>
                ) : (
                  <span className="flex items-center gap-1">
                    {undoButton}
                    {duel?.steps ? stepsButton : null}
                  </span>
                )}
              </div>
            ) : null}
            {/* El celular: tu fila de abajo (60 px), tu chapa a la izquierda y la botonera cuadrada a la derecha; lo que falta elegir se apoya encima (`status`). */}
            {phone && !side && !splitReplay ? (
              // Tu chapa cede el ancho que le falta a la botonera (recorta su turno con «…»). El turno se termina desde el botón de la fase, al medio del campo.
              <div inert={choosing} data-mat-seat="" className="absolute inset-0 flex items-center justify-between gap-2 *:pointer-events-auto [&>[data-life-badge]]:min-w-0 [&>[data-life-badge]]:shrink">
                {duel?.life}
                <span className="flex items-center gap-2">{dockRow}</span>
              </div>
            ) : null}
            {splitReplay && !side ? (
              <div className="pointer-events-auto absolute inset-x-0 bottom-0 grid">
                <ReplayTransport total={replayMarks.length} cursor={session.cursor} playing={autoplay} playLabel={replayLabel} speed={speed} onTogglePlay={togglePlay} onRestart={restart} onPrevious={previousStep} onNext={nextStep} onSpeed={setSpeed} />
                <div data-replay-timeline="">
                  <ReplayTimeline marks={replayMarks} cursor={session.cursor} describe={describeStep} onSeek={seekTimeline} onOpenSteps={openSteps} />
                </div>
              </div>
            ) : null}
            {status}
            {/* Lo propio del duelo que iba en la fila de abajo (los diálogos de los juegos, que abre el +): sin la fila, igual se monta. */}
            {duel?.tools}
          </div>
        ) : (
        <div className={cx('z-55 grid grid-cols-[minmax(0,1fr)] gap-1 max-[1101px]:bg-background', rails ? 'relative col-start-3 row-start-3 self-end' : 'sticky bottom-0')} style={rails ? { paddingLeft: 'var(--field-overhang, 0px)' } : undefined}>
          {/* Duelo: una sola fila abajo con tus vidas y los botones que se tocan seguido. Celular: las vidas a la izquierda, las dos reacciones en el medio (centradas, alineadas con las vidas y los botones) y deshacer y el chat a la derecha
              (el pulgar de quien juega con la derecha). Escritorio: deshacer junto a tus vidas, en la esquina opuesta a las del rival. */}
          {duel ? (
            <div className={cx('relative', replayBar && !rails && '@container')}>
              {/* Repasando un combo, los controles del replay van en el lugar de esta fila (en escritorio miden lo mismo, 44 px: el campo no se corre); con laterales, en su propia fila de abajo.
                  Angosta, la barra pasa a dos renglones y el de más sube sobre la franja que deja libre tu mano achicada: la fila sigue midiendo uno (con poco alto va en uno: `ReplayBar`). */}
              {replayBar ? (rails ? null : <div className="-mt-11 @min-[46rem]:mt-0 min-[1101px]:[@media(max-height:46rem)]:mt-0">{replayBar}</div>) : (
              <div
                role="toolbar"
                aria-label={t('practice.mat.name')}
                inert={choosing}
                // Con tus vidas (el duelo por enlace en escritorio), mide lo que ellas (37 px: suben 12 sobre tu mano) y Deshacer no le suma alto (`-my-1`): a 1101 × 760 la columna no scrollea.
                className={cx('flex items-center justify-between max-[1101px]:grid max-[1101px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]', rails && 'flex-col! items-end! gap-2', choosing && 'max-[1101px]:opacity-35 min-[1101px]:invisible')}
              >
                <span className="pointer-events-auto flex items-center max-[1101px]:col-start-3 max-[1101px]:row-start-1 max-[1101px]:justify-self-end">
                  {isDesktop ? null : undoButton}
                  {duel.tools}
                  {duel.steps && !isDesktop ? stepsButton : null}
                  {/* En escritorio tus vidas van a la izquierda: en la esquina opuesta a las del rival (con laterales, las pone la barra). */}
                  {isDesktop && !rails ? duel.life : null}
                </span>
                <span className={cx('pointer-events-auto flex items-center gap-2 max-[1101px]:col-start-1 max-[1101px]:row-start-1', rails && 'flex-col-reverse items-end')}>
                  {/* Deshacer, abajo a la derecha, el primero de su fila: con la botonera, ↶ ≡ ⚙ (como en el celular; también con laterales); sin ella (el duelo por enlace), solo en la esquina.
                      Las fases y, en la End Phase, Pasar turno están en el centro del campo; en el celular, Deshacer va en la botonera de abajo. */}
                  {isDesktop ? (
                    <span className={cx('flex items-center gap-2', !dock && '-my-1')}>
                      {undoButton}
                      {dock}
                    </span>
                  ) : (
                    duel.life
                  )}
                </span>
              </div>
              )}
              {/* Lo que acabás de activar («Jugar solo automático»), con su Deshacer: en esta fila, en el lugar libre (celular: junto a Pasos; escritorio: entre tus vidas y la botonera; con
                  laterales, arriba de lo apilado). Flota: no corre nada. Eligiendo, la fila es de lo que falta elegir. */}
              {undoPlay && !choosing ? (
                <div className={cx('absolute z-10', rails ? 'bottom-full right-0 mb-2' : 'top-1/2 -translate-y-1/2 max-[1101px]:right-13 min-[1101px]:left-1/2 min-[1101px]:-translate-x-1/2')}>
                  <UndoChip key={undoPlay.key} art={undoPlay.art} onUndo={undoLast} />
                </div>
              ) : null}
              {status}
            </div>
          ) : (
            <div className="relative">{status}</div>
          )}
        </div>
        )}
        {/* Con laterales, el replay va en una fila propia abajo de todo, a lo largo de la mesa, de lateral a lateral (Gastón, 2026-10-29: «siempre a lo largo, nunca colapsado en una esquina»). El
            campo ocupa las cuatro filas: la de la barra le quita alto a la del medio y no a él, así no se corre al entrar o salir del repaso; tus vidas suben con la fila de arriba. */}
        {rails && duel && replayBar ? <div className="relative z-55 col-span-full row-start-4 pt-2">{replayBar}</div> : null}
      </div>

      {/* El panel fijo de un duelo (el chat), a la derecha y a todo el alto, sólo en escritorio. */}
      {duel?.aside ? (
        <>
          {rightHandle}
          <section className={cx('hidden min-h-0 border-l border-border-subtle px-3 pb-3 pt-3 min-[1101px]:row-span-2 min-[1101px]:row-start-1 min-[1101px]:flex min-[1101px]:flex-col', 'min-[1101px]:col-start-2', Boolean(detail) && 'min-[1440px]:col-start-3')}>{duel.aside}</section>
        </>
      ) : null}

      {/* El detalle fijo (la carta que se tocó) de un duelo y de la práctica, a la izquierda y a todo el alto, sólo en escritorio: la columna está siempre (vacía hasta la primera carta), así la mesa no se corre. */}
      {detail ? (
        <>
          <section aria-label={t('duel.dock.label')} data-card-dock="" className="hidden min-h-0 border-r border-border-subtle bg-background px-4 pb-4 pt-4 min-[1440px]:col-start-1 min-[1440px]:row-span-2 min-[1440px]:row-start-1 min-[1440px]:flex min-[1440px]:flex-col">{detail}</section>
          {/* Su borde derecho se arrastra (como el del panel de la derecha: `rightHandle`). */}
          <ResizeHandle panel="left" {...panels.left} label={t('practice.mat.resizeDetail')} title={t('practice.mat.resizeHint')} className="hidden left-[var(--mat-left,20rem)] -translate-x-1/2 min-[1440px]:block" />
        </>
      ) : null}

      {/* Panel lateral (escritorio): arriba los pasos y combos y abajo, a la altura de la mano, las salidas y problemas; la explicación del chip tocado crece hacia arriba sobre la lista. El detalle de una carta se abre desde su menú.
          El mismo en la práctica y en «Jugar solo automático» (`duel.steps`). */}
      {stepsPanel ? (
        <>
          {rightHandle}
          <section className={cx('hidden min-h-0 border-l border-border-subtle bg-background px-3 pb-3 pt-3 min-[1101px]:col-start-2 min-[1101px]:row-span-2 min-[1101px]:row-start-1 min-[1101px]:flex min-[1101px]:flex-col min-[1101px]:gap-3', Boolean(detail) && 'min-[1440px]:col-start-3')} aria-label={t('practice.mat.stepsAndCombos')}>
            {panel}
            {footer && isDealt && isDesktop ? <div className="flex-none anim-sheet-in motion-reduce:anim-none">{footer}</div> : null}
          </section>

          <Modal isOpen={panelOpen} onClose={() => setPanelOpen(false)} size="md" veil={false} movable square kicker={t('practice.mat.name')} title={t('practice.mat.stepsAndCombos')}>
            {panel}
          </Modal>
        </>
      ) : null}

      {/* Celular: la hoja se va con la jugada, la X, Escape o al tocar afuera (y baja: `Presence` la deja montada mientras sale). */}
      {/* El duelo automático: la ficha con todas las jugadas que da el núcleo, la misma en el celular y en escritorio (la mesa manual sigue con `CardSheet` y `CardMenu`); en escritorio, una sola jugada sigue siendo su etiqueta (`PlayTag`). */}
      <Presence>{cardSheet}</Presence>
      <Presence>{sheeted && menu && !autoMenus ? (
        <CardSheet
          name={menuTitle}
          kicker={menuKicker}
          plain={menu.kind === 'batch'}
          art={menuCard ? artOf(menuCard) : null}
          back={menuCard === null}
          apiCard={menuCard?.apiCard ?? null}
          items={menuItems}
          traits={!choosingEffect}
          stacked={choosingEffect}
          asking={menu.kind !== 'token' ? menu.ask?.label : undefined}
          empty={noPlays}
          onBack={menuBack}
          onInspect={menu.kind === 'card' && !menu.ask && !menu.drop && !isToken(menu.id) ? () => { setInspected({ id: menu.id, rect: menu.rect }); setMenu(null) } : undefined}
          passThrough={attackAsk !== null}
          onClose={() => setMenu(null)}
        />
      ) : null}</Presence>

      {/* Celular, mesa manual (en el automático no: terminar el turno es la respuesta que el núcleo espera): sin «Pasar turno», la End Phase pregunta si se termina el turno. «Seguir jugando» deja todo como está; para pasar el turno hay que volver a tocar el botón de la End Phase. */}
      <ConfirmDialog veil={false} anchor="mat"
          isOpen={endingTurn && !isDesktop && !isAuto && !covered && myTurn && phaseNow === 'end'}
          title={t('practice.mat.endTurnTitle')}
          description={duel ? t('practice.mat.endTurnText', { name: duel.control?.rival ?? t('duel.bar.rival') }) : t('practice.mat.endTurnSolo')}
          confirmLabel={t('practice.mat.endTurnConfirm')}
          cancelLabel={t('duel.bar.keepPlaying')}
          onCancel={() => setEndingTurn(false)}
          onConfirm={() => {
            setEndingTurn(false)
            passTurn()
          }}
        />

      {onAuto ? (
        <ConfirmDialog veil={false} anchor="mat"
          isOpen={toAuto && autoBlocked === null}
          title={t('auto.resume.ask')}
          description={t('auto.resume.text')}
          confirmLabel={t('auto.resume.ask')}
          onCancel={() => setToAuto(false)}
          onConfirm={() => {
            setToAuto(false)
            onAuto(state)
          }}
        />
      ) : null}

      {/* Las fases en una línea, con las mismas opciones que armaba el menú (`menuItems`): qué fase se puede elegir lo deciden la mesa manual o el núcleo, no la línea. */}
      <PhaseRow anchor={phasesOpen && !menuShelved ? menu.rect : null} items={phasesOpen && !menuShelved ? menuItems : []} onClose={() => setMenu(null)} />
      <CardMenu
        anchor={covered || sheeted || lonePlay || phasesOpen || autoMenus ? null : (menu?.rect ?? null)}
        kicker={menuKicker}
        title={menuTitle}
        items={menuItems}
        empty={noPlays}
        wide={choosingEffect}
        onInspect={menuInspect}
        passThrough={attackAsk !== null}
        note={attackAsk ? t('practice.menu.attackPick') : undefined}
        onClose={() => setMenu(null)}
      />
      <PlayTag anchor={covered || !lonePlay ? null : (menu?.rect ?? null)} item={lonePlay} name={menuTitle} onClose={() => setMenu(null)} />

      {/*
        El lugar de los visores de las pilas en escritorio (el de la mesa y, en un duelo, el del rival): la ventana de `pileStrip`, de la barra de arriba a la fila de las Zonas Extra (lo mide su efecto). No
        tapan el detalle de la carta ni las columnas de los costados ni oscurecen nada, y el campo sigue vivo (Gastón, 2026-10-24: «el detalle de la carta se ve opacado cuando estoy en un modal y no puedo
        acceder a la info»). La caja va `absolute` (no cambia la grilla) y no ataja toques: sólo el panel. En el celular el visor es la hoja de abajo (va por portal).
      */}
      <div
        ref={slotRef}
        data-pile-slot=""
        className={cx(
          'pointer-events-none absolute z-[115] grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]',
          'top-[var(--strip-top,0.5rem)] right-[var(--strip-right,0px)] bottom-[var(--strip-bottom,50%)] left-[var(--strip-left,0px)]',
        )}
      >
        {/* Un solo visor, siempre montado (así sale al cerrarse): cada vez que se abre arranca sin filtro (lo buscado en el deck no se hereda al abrir el cementerio, donde con pocas cartas el buscador ni se ve). La pausa lo esconde sin cerrarlo. */}
        {/* En automático, una búsqueda del núcleo (`duel.auto.viewer`) muestra sólo las candidatas; tocar una la elige, la X cancela si se puede (o termina, si se puede terminar sin elegir más). */}
        <PileStripContext.Provider value={pileStrip}>
        {/* En el celular una pregunta del núcleo, la ficha de una carta y las fases del automático esconden los visores (el tuyo y el del rival) sin cerrarlos (`pileYield`). */}
        <PileYieldContext.Provider value={pileYield}>
        <PileViewer
          pile={viewerPile}
          hidden={covered || stripHidden}
          ids={viewerList}
          kicker={byName ? t('practice.dialog.byName') : undefined}
          // Una búsqueda del núcleo dice qué pide y por qué en el celular, donde el visor tapa el estado de abajo (en escritorio queda a la vista).
          note={autoViewer && pickingText && !isDesktop ? (
            <span className="grid min-w-0 gap-0.5">
              <span className="text-micro font-semibold text-accent">{pickingText}</span>
              {pickWhy ? <AskWhy why={pickWhy} /> : null}
            </span>
          ) : undefined}
          info={(id) => ({ name: cardOf(id).name, art: artOf(cardOf(id)), faceDown: state.facedown.includes(id), faceUp: state.extraUp.includes(id) })}
          targeted={targetedIds}
          // Eligiendo en el visor (una búsqueda del núcleo), las candidatas no se iluminan: el brillo es de la que ya elegiste, no de todas las que se pueden elegir.
          glow={(id) => {
            const kind = glowOf(id, glowSets)

            return duel?.auto?.viewer && kind === 'can' && !duel.auto.cardPick?.chosen.includes(id) ? null : kind
          }}
          // Tocar una carta del visor (también eligiendo varias) la muestra, fija, en el detalle de la izquierda, y pasarle el mouse también (mientras no haya otra fija), como una de la mano o del campo.
          onPeek={
            onPeek
              ? (id) => {
                  const { name, apiCard } = cardOf(id)

                  onPeek({ name, card: apiCard })
                }
              : undefined
          }
          onHover={
            onHover
              ? (id) => {
                  const { name, apiCard } = cardOf(id)

                  onHover({ name, card: apiCard })
                }
              : undefined
          }
          // En automático, como una carta de la mano o del campo (`openCard`): la elige si la pregunta la ofrece; si no, su menú (sin jugadas, «Ver carta» donde no hay detalle fijo).
          onPick={(id, rect) => (duel?.auto ? openCard(id, rect) : setMenu({ kind: 'card', id, rect }))}
          // Elegir varias: «Elegir jugada» abre el menú del lote, pegado al botón (o la hoja, en el celular); la jugada cierra el visor.
          many={duel?.auto ? duel.auto.viewer?.many : {
            label: () => t('practice.many.choosePlay'),
            onPick: (ids, rect) => {
              if (viewer) setMenu({ kind: 'batch', pile: viewer, ids, rect })
            },
          }}
          onClose={duel?.auto?.viewer ? (duel.auto.cardPick?.cancel ?? duel.auto.cardPick?.done?.onSelect ?? (() => {})) : closeViewer}
        />
        {rivalViewer}
        </PileYieldContext.Provider>
        </PileStripContext.Provider>
      </div>

      <Presence>{pendulumPick && !covered ? <PendulumPicker key="pendulum" cards={pendulumCards} range={pendulum.text} initial={pendulumPick} onConfirm={confirmPendulum} onCancel={() => setPendulumPick(null)} /> : null}</Presence>

      <SaveComboDialog isOpen={saving} defaultName={t('practice.combo.defaultName', { n: combos.length + 1 })} onSave={saveCombo} onClose={() => setSaving(false)} />

      <Presence>{inspected && !covered ? <CardDetailOverlay key={inspected.id} name={cardOf(inspected.id).name} card={cardOf(inspected.id).apiCard} origin={inspected.rect} onClose={() => setInspected(null)} /> : null}</Presence>

      {/* En el automático, activar no sale acá (ni lo propio ni lo del rival): lo muestra la cadena en grande, en su capa (lámina C). Un combo guardado no trae cadena: ahí sí (`session.replay`). */}
      {/* Activar, mostrar o declarar (y, al reproducir un combo, lo que mueve cada paso): las cartas aparecen grandes en el centro de la mesa, con su marco de color, su nombre y lo que pasó arriba, y se desvanecen. Marcar un objetivo o atacar no las agranda: ahí sólo cae la mira o cruza la espada. En escritorio el centro es el del campo, sin los paneles de los costados (`--mat-left` / `--mat-right`, como en la grilla de arriba). Cada una sale de su carta en la mesa (o de su pila). */}
      {/* Si llega otra mientras se ve una, la anterior sale antes (`SpotlightSwap`): nunca se reemplaza en seco. */}
      <Deferred value={stage}>
        {(shown) => (
          <SpotlightSwap>{shown && !(isAuto && shown.kind === 'activate' && !session.replay) ? (
            <Spotlight
              key={shown.key}
              kind={shown.kind}
              cards={shown.ids.map((id) => ({ id, name: cardOf(id).name, art: artOf(cardOf(id)) }))}
              // Sin cartel: repasando, el paso ya se lee en la barra o en el aviso de arriba, y jugando no hay texto de paso (Gastón, 2026-11-12: «evitemos información repetida o redundante»).
              flip={shown.flip}
              origin={(id) => cardPose(sectionRef.current, state, id, 'mine')}
              className={cx('absolute inset-y-0 left-0 right-0 z-[120]', sidePanel && 'min-[1101px]:right-[var(--mat-right,20rem)]', Boolean(detail) && 'min-[1440px]:left-[var(--mat-left,20rem)]')}
            />
          ) : null}</SpotlightSwap>
        )}
      </Deferred>

      {/* Lo que hace el rival y se anima: sus cartas aparecen grandes en el centro con un cartel que dice qué pasó, como en un combo guardado. Salen de su carta (de cabeza, como se ven) o del medio de su mano y se enderezan en el camino. */}
      <SpotlightSwap>{duel?.rivalEffect && !duel.rivalEffect.quiet && !(isAuto && duel.rivalEffect.kind === 'activate') && !burstReplaces(duel.rivalEffect, rivalBurst) ? (
        <Spotlight
          key={duel.rivalEffect.key}
          kind={duel.rivalEffect.kind}
          cards={duel.rivalEffect.cards.map((card) => ({ id: card.id, name: card.name ?? '', art: card.art, back: card.art === null }))}
          flip={duel.rivalEffect.flip}
          linger={duel.rivalEffect.linger}
          // Con la imagen a la vista el nombre ya está impreso: el cartel dice sólo quién y qué hizo (con un efecto elegido entre varios queda su número y la carta: no tiene forma corta).
          caption={!duel.rivalEffect.detail && duel.rivalEffect.cards.every((card) => card.art !== null) ? (duel.rivalEffect.brief ?? duel.rivalEffect.caption) : duel.rivalEffect.caption}
          detail={duel.rivalEffect.detail}
          origin={(id) => cardPose(sectionRef.current, duel.rivalFlights?.state ?? null, id, 'theirs')}
          className={cx('absolute inset-y-0 left-0 right-0 z-[120]', sidePanel && 'min-[1101px]:right-[var(--mat-right,20rem)]', Boolean(detail) && 'min-[1440px]:left-[var(--mat-left,20rem)]')}
        />
      ) : null}</SpotlightSwap>

      {/* Un ataque (el propio o el del rival): la espada cruza la mesa desde el atacante hasta su objetivo y se va sola. */}
      {strike ? <AttackFx key={strike.key} strike={strike} onDone={() => setStrike(null)} /> : null}
      {/* La estela del ataque mientras se decide (duelo automático): la tuya al objetivo bajo el mouse; la del rival a tu carta o a tus vidas mientras le podés responder, cuando se va su cartel
          («X ataca a Y», sobre la fila del medio, por donde pasa la estela): dicen lo mismo, de a uno. */}
      {aim !== null && aimTarget !== null ? <AttackTrail from={`[data-card-id="${aim}"]`} to={`[data-rival-card-id="${aimTarget}"]`} boundsRef={sectionRef} /> : null}
      {duel?.rivalAim && !announcement ? (
        <AttackTrail from={`[data-rival-card-id="${duel.rivalAim.attackerId}"]`} {...(duel.rivalAim.targetId === undefined ? {} : { to: `[data-card-id="${duel.rivalAim.targetId}"]` })} direct="mine" boundsRef={sectionRef} />
      ) : null}

      {/* En el celular la cadena y las preguntas son la hoja de abajo (`BottomSheet`): una sola (la cadena presta su pie a la pregunta); mientras se elige en la mesa o la mano se reduce a su asa y,
          con el visor de una pila abierto (otra hoja), se esconde. */}
      <SheetHost yieldTo={pileSheet && !pileShelved ? 'hide' : choosing ? 'grip' : null}>
      {/* La cadena (duelo automático), en todos los anchos: una capa centrada sobre el campo que se ve (la ubica `chainRef`; en escritorio, sobre la columna del medio, sin el detalle ni los pasos), que
          deja pasar los toques; sólo lo suyo los recibe. */}
      {scene?.chain ? (
        <div ref={chainRef} data-testid="duel-chain-layer" className={cx('group/chain pointer-events-none absolute inset-x-0 top-0 z-[125] flex items-center justify-center px-4', sidePanel && 'min-[1101px]:right-[var(--mat-right,20rem)]', Boolean(detail) && 'min-[1440px]:left-[var(--mat-left,20rem)]')}>
          {scene.chain}
        </div>
      ) : null}

      {/* La pregunta del medio (`duel.prompt`: del núcleo, la del rival de pasar de fase): en su lugar fijo, apoyada sobre la fila de las Zonas Extra y centrada en la columna de la mesa (sin el chat ni el detalle);
          la capa va de la barra de arriba a esa fila (la ubica el efecto de `matSpot`) y la pregunta crece hacia arriba: si no entra, sus cartas se achican (`--prompt-art`, en la capa) y, sólo si ni así, su cuerpo se desplaza. La capa deja pasar los toques; sólo la pregunta los recibe.
          Contestada, sigue mientras sale (`Presence`) y mientras tanto su caja tampoco ataja toques (`data-leaving`). */}
      <Presence>
        {duel?.prompt ? (
          <div ref={promptLayerRef} data-testid="duel-prompt-layer" data-spot="extra" className={cx('pointer-events-none absolute inset-y-0 left-0 right-0 z-[130] flex flex-col items-center justify-end px-4', sidePanel && 'min-[1101px]:right-[var(--mat-right,20rem)]', Boolean(detail) && 'min-[1440px]:left-[var(--mat-left,20rem)]')}>
            {/* Minimizada, la caja es la del asa (sólo ella ataja toques). */}
            <div ref={promptRef} className="pointer-events-auto flex min-h-0 w-[min(24rem,100%)] max-w-full flex-col has-data-leaving:pointer-events-none has-data-minimized:w-auto">
              <LayerBackContext value={layerBack}>{duel.prompt}</LayerBackContext>
            </div>
          </div>
        ) : null}
      </Presence>
      </SheetHost>

      {/* La pausa y el final del duelo tapan la mesa, no el chat de al lado: se centran en su columna y el chat sigue a mano (un "gg" al terminar). El final y su «Ver el resultado» (`data-cover-pass`) sólo atajan en su bloque: ⚙, Pasos y deshacer se siguen tocando. */}
      {duel?.cover ? <div className={cx('absolute inset-y-0 left-0 right-0 z-[140] has-[[data-cover-pass]]:pointer-events-none', sidePanel && 'min-[1101px]:right-[var(--mat-right,20rem)]', Boolean(detail) && 'min-[1440px]:left-[var(--mat-left,20rem)]')}>{duel.cover}</div> : null}

      {drag
        ? createPortal(
            <div ref={setGhostElement} className="pointer-events-none fixed left-0 top-0 z-200 opacity-90 will-change-transform" style={{ width: drag.width, height: drag.height }} aria-hidden="true">
              {drag.source.back ? (
                <CardBack className="h-full" />
              ) : (
                <CardArt remoteUrl={drag.source.art} name={drag.source.name} className="block h-full w-full object-cover shadow-[0_18px_32px_rgba(0,0,0,0.55)]" />
              )}
            </div>,
            document.body,
          )
        : null}
    </section>
  )

  // El video de un combo (el ⋯ de la lista, o la barra del compartido): el mismo diálogo de progreso que el de un duelo.
  const video = <ReplayVideoDialog subject={filmingSubject} onClose={() => setFilming(null)} />

  if (!shared) {
    return (
      <>
        {mat}
        {video}
      </>
    )
  }

  // Un combo que llegó por enlace: arriba de la mesa, de quién es, «Descargar video» y «Guardar en mis combos» (la mesa lo repasa como uno cargado de la lista).
  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)]">
      <SharedComboBar combo={shared.combo} onSave={saveShared} onClose={shared.onClose} onVideo={() => setFilming(sharedWithNames(shared.combo))} />
      {mat}
      {video}
    </div>
  )
}


/** "mz:2" / "field" / "gy" → destino de la mesa (lo mismo que lee el arrastre de las zonas). */
function parseDrop(value: string): MatDropTarget | null {
  if (value === 'field') return { kind: 'spot', spot: 'field', index: 0 }
  if (value === 'deck' || value === 'extra' || value === 'hand' || value === 'gy' || value === 'banished') return { kind: 'pile', pile: value }

  const [zone, index] = value.split(':')
  const at = Number(index)

  return (zone === 'mz' || zone === 'emz' || zone === 'st') && Number.isInteger(at) ? { kind: 'spot', spot: zone, index: at } : null
}

function activate(event: ReactKeyboardEvent<HTMLElement>, run: () => void) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    run()
  }
}

/**
 * La cantidad, grande en el centro de la pila (pieza P-05 del kit: qué pila es lo dice el dorso o la carta de arriba, y su nombre para el lector de pantalla). En una pila angosta
 * (menos de 2 rem) el número baja un paso. El número va blanco y sin cuadro ni color de dueño (Gastón, 2026-11-12: «deberían ser sólo un número»; el dueño lo dice el lado del campo), con la
 * sombra de texto de la casa para leerse sobre el dorso y sobre la casilla vacía.
 * `up`: los Monstruos de Péndulo boca arriba del Extra (Gastón, 2026-12-10: «dale con el chip»). Debajo del total va un chip con el ojo y cuántas son, en lima (`info`: el dato que se
 * destaca, el único de la casilla) sobre el carbón opaco, para leerse también sobre el arte; con 0 no hay chip. Es sólo para mirar (`aria-hidden`, sin toques): el «N boca arriba» lo
 * dice el nombre de la casilla. No gira con la carta del rival (va fuera del arte) ni se anima.
 */
export const PileBadge = memo(function PileBadge({ count, up = 0 }: { count: number; up?: number }) {
  return (
    <span className="pointer-events-none absolute inset-0 z-2 grid place-content-center justify-items-center gap-0.5 text-center leading-none @container">
      <span className="text-lead font-extrabold tabular-nums text-foreground text-shadow-lg text-shadow-background min-[1101px]:text-title @max-[2rem]:text-body">{count}</span>
      {up > 0 ? (
        <span aria-hidden="true" data-pile-up={up} className="flex h-4 items-center gap-0.5 rounded-tag bg-background/90 px-1 text-micro font-bold tabular-nums text-info-soft @max-[2rem]:h-3.5 @max-[2rem]:gap-px @max-[2rem]:px-px">
          <Icon name="eye" size={12} variant="bold" className="shrink-0 [--icon-cut:var(--background)] @max-[2rem]:size-2.5" />
          {up}
        </span>
      ) : null}
    </span>
  )
})

/** La carta que se está mirando (al pasar el mouse o tocarla), como el panel de la izquierda de DuelingBook. */
interface PlacedCardProps {
  placed: Placed
  spot: MatSpot
  card: MatCard
  dragging: boolean
  /** El destaque en curso (activar, mostrar, declarar o marcar como objetivo), con su clave; null = quieta. */
  flash: { key: number; kind: SpotlightKind } | null
  glow: GlowKind | null
  /** La cadena resolviéndose (#70): `now`, su eslabón es el que se resuelve (la luz crece); `wait`, está en la cadena y espera (el aro quieto); null, nada. */
  solve: 'now' | 'wait' | null
  /** Puede atacar ahora (duelo automático, tu Battle Phase): la espada sobre el borde de arriba y «Puede atacar» en su descripción. */
  canAttack: boolean
  dim: boolean
  /** Elegida como Sacrificio o como material (la etiqueta que lleva), o null. */
  chosen: string | null
  /** Su ATK/DEF boca arriba en el campo (`StatTag`: el de ahora en el duelo automático, el impreso en la mesa manual), o null. */
  stat: PickStat | null
  /** Su ATK/DEF de ahora mientras se elige en el campo (`pickStatsOf`: también boca abajo), o null: el nombre dice «elegible». */
  pickStat: PickStat | null
  /** Lo que cuenta (duelo automático, `tally.ts`: Angelechy Shatranga), o null: el número de arriba a la derecha (`TallyChip`). */
  tally: TallyView | null
  /** Marcada como objetivo. */
  targeted: boolean
  /** Sus eslabones en la cadena a la vista (la insignia «CL1»), o null. */
  link: ChainBadgeData | null
  /** Es la carta de la que se está viendo el menú. */
  selected: boolean
  /** La carta soltada que todavía espera que se elija cómo sale: está en la zona (como se la verá, si la elección es otra se acomoda) pero no se toca ni se arrastra, y lleva el marco de la carta del menú. */
  pending: boolean
  /** Mantenerla apretada hace algo (en la práctica, cambiarla de posición): mientras se espera, se hunde. */
  hold: boolean
  /** No se arrastra (el duelo automático): sólo se toca y, con `hold`, se mantiene. */
  still: boolean
  bind: ReturnType<typeof useMatDrag>['bind']
  onOpen: (rect: DOMRect) => void
}

/** El cambio de brillo de la carta (boca abajo se ve atenuada), con `motion` (`useTween`): espera a que la carta, al darse vuelta, esté de canto. */
const DIM_TWEEN: Tween = { ms: 150, delay: 135, ease: EASE_OUT }
const DIM_PROPS = ['filter'] as const

function PlacedArt({ set, voided, pending, children }: { set: boolean; voided: boolean; pending?: boolean; children: ReactNode }) {
  const ref = useTween<HTMLSpanElement>(`${set}:${voided}`, DIM_PROPS, DIM_TWEEN)

  return (
    <span ref={ref} className={cx('block h-full w-full', set && 'brightness-[0.4] saturate-[0.55]', pending && 'anim-pop motion-reduce:anim-none', voided && VOIDED_ART)}>
      {children}
    </span>
  )
}

/**
 * Carta en una zona del campo: es tuya, así que boca abajo se ve su imagen atenuada (como en DuelingBook); en defensa o
 * colocada en una zona de monstruo se acuesta a su tamaño y dentro de su casilla (cuadrada, ver `CELL_MONSTER`): sin achicarse ni pisar a la
 * de al lado; los contadores y el objetivo como etiquetas, y los materiales de un Xyz detrás de ella con su cantidad en el medio (`MaterialStack`). Al darla vuelta se angosta y se abre; los contadores y los materiales rebotan al cambiar.
 */
function PlacedCard({ placed, spot, card, dragging, flash, glow, solve, canAttack, dim, chosen, stat, pickStat, tally, targeted, link, selected, pending, hold, still, bind, onOpen }: PlacedCardProps) {
  // Sólo un Xyz muestra sus materiales (otra carta con `materials` no dibuja nada).
  const materials = cardKindOf(card.apiCard).xyz ? placed.materials.length : 0
  // El nombre y lo que lo acompaña (boca abajo o en defensa, sus materiales, su ATK/DEF al elegir, etiqueta de elegida, con target): cada pedazo es su mensaje.
  let label = placed.pos === 'set' ? t('practice.mat.cardFaceDown', { name: card.name }) : placed.pos === 'def' ? t('practice.mat.cardDefense', { name: card.name }) : card.name
  if (materials > 0) label = t('practice.mat.cardMaterials', { label, count: materials })
  if (pickStat) label = pickStatLabel(label, pickStat)
  else if (stat) label = statLabel(label, stat)
  label = tallyLabel(label, tally)
  if (chosen) label = t('practice.mat.cardChosen', { label, chosen })
  if (targeted) label = t('practice.card.targeted', { name: label })
  if (link) label = chainLinkLabel(label, link)
  const sideways = spot !== 'st' && spot !== 'field' && placed.pos !== 'atk'
  // El marco celeste: la carta del menú y la que espera en la zona (tiene el menú, o los Sacrificios, todavía por delante).
  const framed = selected || pending
  const glowed = glowFrame(glow)
  // Mientras otra carta resuelve su eslabón, la que espera queda con el aro quieto (sin la luz que gira).
  const frame = glowed && solve === 'wait' ? { ...glowed, orbit: false } : glowed
  const place = spot === 'field' ? 'absolute inset-x-0 top-0 mx-auto aspect-[421/614] w-full' : ZONE_CARD

  const cardRef = useRef<HTMLDivElement | null>(null)
  const previousPos = useRef(placed.pos)
  const wasPending = useRef(pending)
  const { lift, hover } = useTableCard(cardRef, { sideways, selected: framed, dragging })
  useTween(dim, DIM_FILTER, { ms: UI_ANIMATION_MS, ease: EASE_OUT, target: cardRef })

  // La soltada que esperaba levantada en su casilla, al jugarse ahí: la pausa en lo alto, cae y se asienta (`dropFrames`; el impacto espera a que toque, `DROP_HIT_MS`).
  useEffect(() => {
    const dropped = wasPending.current && !pending
    wasPending.current = pending
    const card = cardRef.current

    if (dropped && card && typeof card.animate === 'function' && !prefersReducedMotion()) playFrames(card, dropFrames(4), DROP_MS)
  }, [pending])

  useEffect(() => {
    const wasFaceDown = previousPos.current === 'set'
    previousPos.current = placed.pos

    const card = cardRef.current
    if (wasFaceDown === (placed.pos === 'set') || prefersReducedMotion() || typeof card?.animate !== 'function') return

    // Sus animaciones se leen una vez (el giro y la base salen de ahí); el giro terminado deja la carta como estaba (una Web Animation terminada le sacaba a la GPU la
    // transición de acostarse que viniera después). Si vuela, gira al llegar: dos animaciones de `transform` sumadas no se componen en la GPU.
    let live = true
    const turn = () => {
      if (!live) return
      const own = ownTransform(card)
      playFrames(card, flipFrames((angle) => ({ transform: `${own}perspective(700px) rotateY(${angle})` })), FLIP_MS, { easing: EASE_IN_OUT })
    }
    const animations = animationsOf(card)
    if (!flying(card, animations)) turn()
    else void Promise.allSettled(animations.map((animation) => animation.finished)).then(turn)
    return () => {
      live = false
    }
  }, [placed.pos])

  return (
    <>
      {/* Antes de la carta, así queda detrás; arrastrada o atenuada, la acompaña. */}
      <MaterialStack count={materials} sideways={sideways} className={cx(dragging && 'opacity-30', dim && 'brightness-[0.42] saturate-[0.6]')} />
      {solve === 'now' && !dragging ? <SolveGlow className={cx(place, sideways && '[transform:rotate(90deg)]')} /> : null}
      <div
        ref={cardRef}
        // Esperando que se elija cómo sale, la carta es sólo una imagen: lo que se puede hacer lo dice el menú (o la barra de pasos).
        role={pending ? undefined : 'button'}
        tabIndex={pending ? undefined : 0}
        aria-hidden={pending || undefined}
        aria-label={pending ? undefined : label}
        aria-description={glow === 'aim' ? t('practice.card.attacking') : canAttack ? t('practice.card.canAttack') : undefined}
        title={pending ? undefined : label}
        // Rotación en `transform` (no en `rotate`): así el vuelo entre zonas la lee y la compone bien.
        // Parada, la carta ocupa el alto de la casilla y queda centrada (en la zona de campo, de la forma de una carta, es la casilla entera); acostada gira sobre su centro y entra justo.
        className={cx(MAT_CARD, place, sideways && '[transform:rotate(90deg)]', pending && 'pointer-events-none')}
        // El color de su aro: el del destaque, o el rojo de la mira.
        style={fxVars(flash ? SPOTLIGHT_TONE[flash.kind] : 'red')}
        data-card-id={placed.id}
        data-pending={pending ? 'true' : undefined}
        data-dragging={dragging ? 'true' : 'false'}
        data-flash={flash ? 'true' : 'false'}
        data-flash-kind={flash?.kind}
        data-targeted={targeted ? 'true' : 'false'}
        data-selected={framed ? 'true' : 'false'}
        data-glow={glow ? 'true' : 'false'}
        data-glow-kind={glow ?? undefined}
        data-solve={solve ?? undefined}
        data-dim={dim ? 'true' : 'false'}
        data-lift={lift ? 'true' : 'false'}
        data-still={still || undefined}
        {...hover}
        {...bind({ id: placed.id, name: card.name, art: artOf(card), hold, still })}
        onKeyDown={(event) => activate(event, () => onOpen(event.currentTarget.getBoundingClientRect()))}
        onContextMenu={(event) => event.preventDefault()}
      >
        <PlacedArt set={placed.pos === 'set'} voided={Boolean(link?.voided)} pending={pending}>
          <CardArt remoteUrl={artOf(card)} name={card.name} frame={frameKindOf(card.apiCard?.frameType, card.apiCard?.cardType)} className="block h-full w-full object-cover" />
        </PlacedArt>
        {placed.counters > 0 ? <span key={placed.counters} className="absolute left-0.5 top-0.5 z-2 anim-pop bg-primary px-1.5 py-px text-[0.6rem] font-extrabold leading-tight text-white motion-reduce:anim-none">{placed.counters}</span> : null}
        <MaterialCount count={materials} sideways={sideways} />
        {tally && !dragging ? <TallyChip tally={tally} /> : null}
        {chosen ? <span className="absolute inset-x-0 bottom-0 z-2 bg-primary py-0.5 text-center text-[0.55rem] font-extrabold uppercase tracking-[0.06em] text-white">{chosen}</span> : null}
        {framed ? <FxFrame tone="cyan" /> : null}
        {frame ? <FxFrame {...frame} /> : null}
        {flash && flash.kind !== 'target' ? <FxFrame key={flash.key} tone={SPOTLIGHT_TONE[flash.kind]} shine /> : null}
        {targeted ? <TargetMark /> : null}
      </div>
      {canAttack && !dragging ? <AttackMark /> : null}
      {/* Parada, la carta llega al pie de la casilla: la etiqueta de elegida va ahí, y el ATK/DEF, encima. */}
      {spot === 'mz' || spot === 'emz' ? <StatTag stat={dragging ? null : (pickStat ?? stat)} className={cx(chosen && !sideways && 'bottom-4.5')} /> : null}
    </>
  )
}
