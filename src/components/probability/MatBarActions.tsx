import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'

import { toggleDuelFullscreen, useDuelFullscreen } from '../../app/duel-fullscreen'
import { setMatView, useMatView } from '../../app/mat-view'
import { setSoundsOn, useSoundsOn } from '../../app/sound-prefs'
import { setSummonArt, useSummonArt } from '../../app/summon-art'
import { DESKTOP_DECK_BUILDER_MEDIA_QUERY, useMediaQuery } from '../../app/use-media-query'
import { t } from '../../i18n'
import { useHandtrapsSheet } from '../duel/HandtrapPool'
import { cx } from '../ui/cx'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { OverflowMenu, type OverflowItem } from '../ui/OverflowMenu'

/** La fila de la barra de arriba que lleva los íconos de la mesa (la de la práctica y la de «Jugar solo automático»): con tres o cuatro íconos de 44 px entran también a 360 px. */
export const MAT_BAR_ROW = 'flex items-center gap-1'

/** «Volver a Jugar» (la flecha de la izquierda de la barra de la mesa): la práctica y el automático salen igual, al inicio de Jugar. */
export function MatExitButton({ onExit }: { onExit: () => void }) {
  return (
    <IconButton tone="flat" size="sm" aria-label={t('practice.mat.exit')} title={t('practice.mat.exit')} onClick={onExit}>
      <Icon name="chevron-left" />
    </IconButton>
  )
}

/**
 * «Guardar combo» de la mesa, para lo que arma la pantalla (las Opciones del ⚙ de «Jugar solo automático»): el diálogo y la lista de combos son de la mesa (`PracticeMat`),
 * que lo pone alrededor de la barra y de la botonera; sin `onSave`, `MatBarActions` toma éste.
 */
export const MatSaveContext = createContext<{ onSave: () => void; canSave: boolean } | null>(null)

/** Las salidas y problemas de la mano en el celular (`RulesPill`), que la mesa pone en la barra antes de Deshacer: la de la práctica y la de «Jugar solo automático». Sin ella, nada. */
export const MatRulesContext = createContext<ReactNode>(null)

/**
 * El duelo con el celular acostado (`landscapeDuelLayout`): la barra de arriba pasa a la columna de la izquierda, que la mesa le da a todo el alto. Arriba, dos filas (≡ y la salida o el reloj; debajo la
 * chapa del rival); abajo, hasta dos filas con lo de pocas veces: lo suyo (las salidas, el ⋯ y salir) y `foot`, lo de la botonera que la mesa manda ahí (el chat, el ⚙). `float` es la caja de los avisos y
 * del resultado, sobre el borde de arriba del campo (medida desde la columna). Sin él (`null`), la barra de siempre.
 */
export const MatSideContext = createContext<{ foot: ReactNode; float: CSSProperties } | null>(null)

/** Las dos puntas de la columna de la izquierda acostado: arriba la barra, abajo lo de pocas veces (ver `MatSideContext`). Las filas de 44 px no se mueven aunque falte algún botón. */
export function MatSideBar({ top, seat, bottom }: { top: ReactNode; seat: ReactNode; bottom: ReactNode }) {
  return (
    <div data-bar-side="" className="flex h-full min-w-0 flex-col justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div role="toolbar" aria-label={t('practice.mat.name')} className={cx('h-11', MAT_BAR_ROW)}>
          {top}
        </div>
        <span data-bar-seat="" className="flex h-11 min-w-0 items-center *:min-w-0">
          {seat}
        </span>
      </div>
      <div className="flex min-w-0 flex-wrap-reverse items-center gap-1">{bottom}</div>
    </div>
  )
}

/**
 * El replay partido de «Jugar solo automático» en el celular (sin la fila de abajo): qué paso se mira (`step`, el segundo renglón del aviso del repaso). La mesa lo da sólo mientras se repasa un
 * combo; abajo quedan los botones (`ReplayTransport`) y, debajo, la línea de tiempo con la lista. Sin él, el aviso va como siempre.
 */
export const MatReplayContext = createContext<{ step: string } | null>(null)

/**
 * «La mesa», el primer grupo del menú ⋯ de toda mesa (la práctica, «Jugar solo automático» y el duelo por enlace): la vista 3D, los sonidos, la ventana grande (sólo en escritorio: en el celular la mesa
 * ya ocupa todo) y la imagen de la carta al invocar (beta, apagada de fábrica), cada uno con su interruptor. Vienen prendidos de fábrica (la vista 3D y los sonidos) y por eso no van a la vista ni en color: su estado se lee en el interruptor.
 */
export function useMatTableItems(view3d = true): OverflowItem[] {
  const view = useMatView()
  const sounds = useSoundsOn()
  const bigWindow = useDuelFullscreen()
  const summonArt = useSummonArt()
  const isDesktop = useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY)

  return [
    ...(view3d ? [{ group: t('practice.mat.groupTable'), label: t('practice.view.3d'), icon: 'cube', checked: view === '3d', onSelect: () => setMatView(view === '3d' ? 'top' : '3d') } satisfies OverflowItem] : []),
    { ...(view3d ? {} : { group: t('practice.mat.groupTable') }), label: t('practice.mat.sounds'), icon: sounds ? 'volume' : 'volume-off', checked: sounds, onSelect: () => setSoundsOn(!sounds) },
    // Ventana grande: sin el menú lateral y, si el navegador deja, en pantalla completa. Es de la mesa: se apaga al salir de ella.
    ...(isDesktop ? [{ label: t('duel.bar.bigWindowOn'), icon: bigWindow ? 'minimize' : 'maximize', checked: bigWindow, onSelect: toggleDuelFullscreen } satisfies OverflowItem] : []),
    // La beta de la irrupción (`app/summon-art.ts`): apagada de fábrica.
    { label: t('duel.options.summonArt'), hint: t('duel.options.summonArtHint'), icon: 'image', checked: summonArt, onSelect: () => setSummonArt(!summonArt) },
  ]
}

/** El ⋯ de la barra de la mesa (blanco de 44 px; lima al apuntarlo, al enfocarlo o abierto): «La mesa» y lo de cada una, en grupos. */
export function MatMoreMenu({ items, defaultOpen = false, view = true }: { items: OverflowItem[]; /** Abierto de entrada (la muestra del catálogo). */ defaultOpen?: boolean; /** Sin esto, no lleva la vista 3D (en un duelo automático va en Opciones, el ⚙). */ view?: boolean }) {
  return <OverflowMenu trigger="bar" label={t('practice.mat.more')} items={[...useMatTableItems(view), ...items]} defaultOpen={defaultOpen} />
}

const NOTHING = () => {}

interface MatBarActionsProps {
  /** «Nueva mano»: la práctica reparte otra; el automático arma otro duelo, con otra semilla (otras cartas). */
  onNewHand: () => void
  /** Se aplicaron las handtraps del rival (ya quedaron guardadas): la práctica reparte otra mano. */
  onHandtraps?: () => void
  /** «Guardar combo»; `canSave` apagado sin jugadas. Sin esto, el de la mesa (`MatSaveContext`, el automático) o ninguno (el duelo por enlace). */
  onSave?: () => void
  canSave?: boolean
  /** Lo propio de cada mesa, al final del menú (el automático en el celular: «Opciones del duelo»). */
  more?: OverflowItem[]
  /** Para el ⋯: la práctica empuja el grupo a la derecha (`ml-auto`). */
  className?: string
  /** El ⋯ abierto de entrada (la muestra del catálogo). */
  menuOpen?: boolean
  /** Sin esto, el ⋯ no lleva la vista 3D (un duelo automático la tiene en Opciones). */
  view?: boolean
}

/**
 * La barra de arriba de la práctica (`PracticeMat`): a la vista sólo el ⋯ (`MatMoreMenu`; deshacer va abajo, a la derecha de tu mano: Gastón, 2026-11-19),
 * que lleva lo demás en dos grupos: «La mesa» (la vista 3D, los sonidos y la ventana grande, con su interruptor) y «El duelo» (las handtraps del rival, «Nueva mano», «Guardar combo» y lo de cada mesa).
 * La flecha de salir va antes, en la barra de cada una (Gastón, 2026-10-26: «muchos íconos juntos»; antes eran siete a la vista).
 *
 * - Estados: blancos y en lima sólo al apuntarlos, al enfocarlos (el aro de siempre) o con el menú abierto; deshacer se apaga sin nada que deshacer y «Guardar combo» sin jugadas («sin jugadas»).
 *   Ningún ícono de la barra queda en lima por estar prendido: lo prendido se lee en su interruptor, adentro del ⋯.
 * - Accesibilidad: cada uno con `aria-label` y `title`; el menú es `role="menu"` (los ajustes, `menuitemcheckbox`), ↑ ↓ lo recorren y Escape lo cierra.
 * - El estado es de toda la app (la vista, los sonidos, la ventana grande y las handtraps se recuerdan): las mesas lo comparten y acá no se guarda nada.
 * - Hacer: lo propio de una mesa va en `more` o después, en su barra. No hacer: sacar uno de estos al lado del ⋯ ni copiar uno en otra barra.
 * - Usos: la barra de la práctica (`PracticeMat`) y la muestra del catálogo; la del duelo por enlace manual (`DuelBar`) arma su ⋯ con el mismo grupo «La mesa» (`MatMoreMenu`). Los duelos
 *   automáticos no llevan ⋯: «La mesa» va en su ⚙ (`OptionsGear`, con `useMatTableItems`).
 */
export function MatBarActions({ onNewHand, onHandtraps, onSave, canSave = false, more = [], className, menuOpen = false, view = true }: MatBarActionsProps) {
  const fromMat = useContext(MatSaveContext)
  const rules = useContext(MatRulesContext)
  const save = onSave ? { onSave, canSave } : fromMat
  const handtraps = useHandtrapsSheet({ onApply: onHandtraps ?? NOTHING })

  return (
    <>
      {/* La píldora toma el lugar libre (`flex-1`): ya empuja los íconos a la derecha. */}
      {rules}
      <span className={cx('flex', !rules && className)}>
        <MatMoreMenu
          defaultOpen={menuOpen}
          view={view}
          items={[
            { group: t('practice.mat.groupDuel'), label: t('handtraps.title'), icon: 'hand', meta: t(handtraps.config.enabled ? 'handtraps.mat.on' : 'handtraps.mat.off'), opens: true, onSelect: handtraps.open },
            { label: t('practice.mat.newHand'), icon: 'refresh', onSelect: onNewHand },
            ...(save ? [{ label: t('practice.mat.saveCombo'), icon: 'save', disabled: !save.canSave, ...(save.canSave ? {} : { meta: t('practice.mat.saveNone') }), onSelect: save.onSave } satisfies OverflowItem] : []),
            ...more,
          ]}
        />
      </span>
      {handtraps.sheet}
    </>
  )
}
