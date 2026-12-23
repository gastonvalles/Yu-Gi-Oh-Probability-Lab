import { useContext, useLayoutEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

import type { AutoPrefs } from '../../app/auto-prefs'
import type { RivalKind } from '../../app/handtraps'
import { useDuelRails } from '../../app/duel-rails'
import { setMatMenus, useMatMenus } from '../../app/mat-menus'
import { setMatView, useMatView } from '../../app/mat-view'
import { DESKTOP_DECK_BUILDER_MEDIA_QUERY, useMediaQuery } from '../../app/use-media-query'
import { Presence } from '../../app/use-presence'
import { t, type MessageKey } from '../../i18n'
import { BAR_SEAT, LaneBanner, RAIL_LANE_STYLE, type LaneNotice } from '../duel/DuelBar'
import { LifeBadge } from '../duel/LifeScore'
import { MAT_BAR_ROW, MatExitButton, MatRulesContext, MatSaveContext, MatSideBar, MatSideContext, useMatTableItems } from '../probability/MatBarActions'
import { PaletteSwitcher } from '../ui/PaletteSwitcher'
import { ConfirmDialog } from '../probability/ConfirmDialog'
import { ShellMenuButton } from '../shell/ShellMenu'
import { Button } from '../ui/Button'
import { cx } from '../ui/cx'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { AutoPanel } from './AutoPanel'
import { Segmented, type SegmentedOption } from '../ui/Segmented'
import { Switch } from '../ui/Switch'

/** Cuándo te pregunta si respondés a una cadena: siempre que tengas algo que activar (`ask`, «Siempre») o nunca (`never`: contesta «No responder» solo). */
export type AutoChainMode = AutoPrefs['chain']

const CHAIN_MODES = {
  ask: ['auto.bar.always', 'auto.bar.chainAskHint'],
  never: ['auto.bar.never', 'auto.bar.chainNeverHint'],
} as const satisfies Record<AutoChainMode, readonly [MessageKey, MessageKey]>

/** Los dos modos de respuesta («Siempre · Nunca»), cada uno con lo que hace para el lector de pantalla: en «Más opciones» y en la banda de responder. */
export const chainModeOptions = (): SegmentedOption<AutoChainMode>[] => (['ask', 'never'] as const).map((value) => ({ value, label: t(CHAIN_MODES[value][0]), detailLabel: t(CHAIN_MODES[value][1]) }))
/** Lo que hace el modo elegido (la línea chica del ajuste). */
const chainModeHint = (mode: AutoChainMode) => t(CHAIN_MODES[mode][1])
/** Si la casilla de cada carta la elegís vos (`ask`) o va a la primera libre (`auto`). */
export type AutoPlaceMode = 'ask' | 'auto'

/** Lo que se ajusta del duelo: en «Más opciones» (el engranaje de la barra) y, en escritorio, en la botonera (`AutoDock`). El estado entra y sale por acá (la pantalla lo guarda en las preferencias). */
export interface AutoOptions {
  chain: AutoChainMode
  onChain: (mode: AutoChainMode) => void
  place: AutoPlaceMode
  onPlace: (mode: AutoPlaceMode) => void
  /** «Reiniciar el mismo duelo» de «Más opciones»: desde el principio, con las mismas cartas (sin esto, no se ofrece). */
  onRestart?: () => void
  /** «Nueva mano»: otro duelo, con otra semilla (otras cartas). Sin esto, no se ofrece. */
  onNewHand?: () => void
  /** «Rendirse» de Opciones (Solo): pide confirmar y termina el duelo como derrota (sin esto, no se ofrece). */
  onConcede?: () => void
  /** «Seguir en modo manual»: abre el diálogo para seguir la partida en la mesa manual (sin esto, no se ofrece). */
  onManual?: () => void
  /** «Guardar replay»: abre el diálogo para guardar el duelo como está (sin esto, no se ofrece). */
  onSaveReplay?: () => void
  /** «Qué hizo el bot y por qué»: abre la hoja con los motivos del rival (sin esto, no se ofrece). */
  onBotLog?: () => void
  /** «Rival»: contra quién jugás (`kind`), en una línea (`summary`), y «Cambiar rival» (la pantalla abre su hoja; al aplicar, el duelo empieza de nuevo). */
  rival: { kind: RivalKind; summary: string; onChange: () => void }
  /** La mano del rival de dorso: «A ciegas» con handtraps y, con el bot, lo contrario de «Mostrar la mano del bot». Con el pasivo no va. */
  blind: boolean
  onBlind: (on: boolean) => void
}

interface AutoBarProps {
  rivalName: string
  /** Los puntos de vida de los dos, en las chapas (`LifeBadge`) de los laterales (la del rival arriba a la derecha, la tuya abajo a la izquierda). Sin laterales las pone la pantalla: en la fila de arriba y abajo hasta 1100 px y en las esquinas del campo en escritorio. */
  life: { mine: number; theirs: number }
  /** Si la mesa va con laterales (las vidas, en el izquierdo): sin ellos, la pantalla pone las vidas en la mesa. */
  onRails?: (rails: boolean) => void
  /** Si el turno es tuyo (el borde grueso de la chapa de quien juega). */
  myTurn: boolean
  /** La flecha de «Volver a Jugar», como en la práctica. */
  onExit: () => void
  /** Lo que se apoya sobre la línea del registro (el núcleo resolviendo, la cadena con «No responder»): la misma fila, sin sumar alto. */
  lane?: LaneNotice | null
  /** El celular: la chapa del rival (sus vidas), a la derecha de la fila. */
  seat?: ReactNode
  /** El celular repasando: «Volver al duelo», en el lugar de la chapa del rival (y no en un aviso sobre tu mano). */
  back?: () => void
}

/** Una fila de Opciones (M-10): de 44 px, el nombre a la izquierda y su control a la derecha. Lo que explica va en el `title` (sin párrafos de ayuda debajo: «explican lo justo y necesario»). */
function OptionRow({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div title={hint} className="flex min-h-11 min-w-0 items-center justify-between gap-3 border-b border-border-subtle last:border-b-0">
      <span className="min-w-0 text-body font-semibold text-foreground">{title}</span>
      {children}
    </div>
  )
}

/** Una fila de Opciones que se enciende y se apaga: el interruptor a la derecha. */
function SwitchRow({ title, hint, checked, onChange }: { title: string; hint?: string | undefined; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <OptionRow title={title} {...(hint ? { hint } : {})}>
      <Switch checked={checked} onChange={onChange} label={title} />
    </OptionRow>
  )
}

/** Una fila de Opciones que hace algo (o abre algo): toda la fila es el botón, con su «›» a la derecha y, si hace falta, el dato de hoy en gris. */
export function ActionRow({ title, hint, value, danger = false, onClick, ...rest }: { title: string; hint?: string; value?: string; danger?: boolean; onClick: () => void } & Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-haspopup' | 'disabled'>) {
  return (
    <div className="border-b border-border-subtle last:border-b-0">
      <Button variant="tertiary" {...(danger ? { color: 'danger' as const } : {})} iconEnd="chevron-right" fullWidth title={hint} aria-label={title} className="justify-between px-0! text-left" onClick={onClick} {...rest}>
        <span className={cx('truncate', value ? 'shrink-0' : 'min-w-0 flex-1')}>{title}</span>
        {value ? <span className="min-w-0 flex-1 truncate text-right text-micro font-normal text-muted">{value}</span> : null}
      </Button>
    </div>
  )
}

/** «Rendirse» de Opciones: qué pasa (`text`, en la confirmación) y cómo se pide; `disabled`, sin duelo en juego o sin rival a quien ganarle. */
interface ConcedeOption {
  onConcede: () => void
  text: string
  disabled?: boolean
}

/** Las dos respuestas de una fila de Opciones, el segmentado chico en la misma fila (la cadena y la casilla). */
const rowSegmented = { size: 'sm', dense: true, className: '-my-1 shrink-0' } as const

/** Un grupo de Opciones con su rótulo chico (como los del ⋯: «La mesa», «El duelo»). */
function OptionGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="pt-3 first:pt-0">
      <span aria-hidden="true" className="block pb-1 text-micro font-bold uppercase tracking-wider text-soft">
        {title}
      </span>
      {children}
    </div>
  )
}

/**
 * El panel de Opciones (M-10), el único menú de un duelo automático (Gastón, 2026-11-12: «el botón de 3 puntos compite con el de configuración»): la hoja recta de abajo del resto de los menús del duelo
 * (`AutoPanel`: asa, ✕, Escape o tocar afuera) y, en escritorio, su ventana recta. En grupos: «La mesa» (la vista 3D, los sonidos y la ventana grande de `useMatTableItems`, los colores y «Menús
 * flotantes»: se prenden y apagan en medio del duelo, la pregunta abierta cambia en el acto) y «El duelo» (lo propio de cada duelo, `children`: cada uno, una fila) con «Rendirse ›» al final.
 */
function OptionsPanel({ onClose, onConcede, disabled, children }: { onClose: () => void; onConcede?: () => void; disabled: boolean; children: ReactNode }) {
  const view = useMatView()
  const menus = useMatMenus()
  // Los sonidos y la ventana grande (sólo en escritorio), los mismos ajustes que «La mesa» del ⋯ de la práctica.
  const table = useMatTableItems(false)

  return (
    <AutoPanel kind="options" label={t('duel.options.title')} tall onDismiss={onClose}>
      <div>
        <OptionGroup title={t('practice.mat.groupTable')}>
          <SwitchRow title={t('practice.view.3d')} hint={t('duel.options.viewHint')} checked={view === '3d'} onChange={(on) => setMatView(on ? '3d' : 'top')} />
          {table.map((item) => (
            <SwitchRow key={item.label} title={item.label} hint={item.hint} checked={item.checked === true} onChange={() => item.onSelect()} />
          ))}
          <OptionRow title={t('common.palette')}>
            <PaletteSwitcher className="-my-1 shrink-0" />
          </OptionRow>
          <SwitchRow title={t('duel.options.floating')} hint={t('duel.options.floatingHint')} checked={menus === 'floating'} onChange={(on) => setMatMenus(on ? 'floating' : 'docked')} />
        </OptionGroup>
        <OptionGroup title={t('practice.mat.groupDuel')}>
          {children}
          {onConcede ? <ActionRow danger title={t('duel.options.concede')} aria-haspopup="dialog" disabled={disabled} onClick={onConcede} /> : null}
        </OptionGroup>
      </div>
    </AutoPanel>
  )
}

/**
 * El ⚙ de abajo a la derecha (44 px, en el celular y en escritorio) y sus Opciones (`OptionsPanel`). Sin velo: la mesa se sigue viendo. Es lo único que lleva la vista 3D y las ventanas en un
 * duelo automático: su ⋯ ya no. El estado es de toda la app (`mat-view`, `mat-menus`).
 */
export function OptionsGear({ children, concede }: { children: ReactNode | ((close: () => void) => ReactNode); concede?: ConcedeOption }) {
  const [open, setOpen] = useState(false)
  const [conceding, setConceding] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <IconButton tone="tile" size="sm" data-mat-gear="" aria-haspopup="dialog" aria-label={t('auto.dock.options')} title={t('auto.dock.options')} onClick={() => setOpen(true)}>
        <Icon name="gear" />
      </IconButton>
      <Presence>
        {open ? (
          <OptionsPanel
            onClose={close}
            disabled={concede?.disabled === true}
            {...(concede
              ? {
                  onConcede: () => {
                    close()
                    setConceding(true)
                  },
                }
              : {})}
          >
            {typeof children === 'function' ? children(close) : children}
          </OptionsPanel>
        ) : null}
      </Presence>
      {concede ? (
        <ConfirmDialog
          veil={false}
          anchor="mat"
          isOpen={conceding}
          title={t('duel.bar.concedeTitle')}
          description={concede.text}
          confirmLabel={t('duel.options.concede')}
          cancelLabel={t('duel.bar.keepPlaying')}
          confirmColor="danger"
          onCancel={() => setConceding(false)}
          onConfirm={() => {
            setConceding(false)
            concede.onConcede()
          }}
        />
      ) : null}
    </>
  )
}

/** «Respuestas»: siempre o nunca te pregunta si respondés a una cadena (en la misma fila). */
export function ChainRow({ chain, onChain }: { chain: AutoChainMode; onChain: (mode: AutoChainMode) => void }) {
  return (
    <OptionRow title={t('auto.bar.chain')} hint={chainModeHint(chain)}>
      <Segmented label={t('auto.bar.chain')} value={chain} onChange={onChain} options={chainModeOptions()} {...rowSegmented} />
    </OptionRow>
  )
}

/** «Casilla»: la elegís vos o va a la primera libre (en la misma fila). */
export function PlaceRow({ place, onPlace }: { place: AutoPlaceMode; onPlace: (mode: AutoPlaceMode) => void }) {
  return (
    <OptionRow title={t('auto.bar.place')} hint={t('auto.bar.placeHint')}>
      <Segmented label={t('auto.bar.place')} value={place} onChange={onPlace} options={[{ value: 'ask', label: t('auto.bar.ask') }, { value: 'auto', label: t('auto.bar.auto') }]} {...rowSegmented} />
    </OptionRow>
  )
}

/** Lo de Opciones que es de «Jugar solo automático»: las respuestas a la cadena, la casilla, el rival y su mano de dorso, nueva mano, guardar combo, reiniciar el mismo duelo, el replay, el bot y seguir en modo manual; cada uno, una fila. */
function SoloSettings({ chain, onChain, place, onPlace, onRestart, onNewHand, onManual, onSaveReplay, onBotLog, rival, blind, onBlind, close }: AutoOptions & { close: () => void }) {
  // «Guardar combo» es de la mesa (su diálogo y su lista): la mesa lo pone alrededor de la botonera.
  const save = useContext(MatSaveContext)
  // Cada acción cierra el panel antes de abrir lo suyo (una hoja o un diálogo).
  const go = (action: () => void) => () => {
    close()
    action()
  }

  return (
    <>
      <ChainRow chain={chain} onChain={onChain} />
      <PlaceRow place={place} onPlace={onPlace} />
      <ActionRow title={t('auto.rival.change')} value={rival.summary} aria-haspopup="dialog" onClick={go(rival.onChange)} />
      {rival.kind === 'bot' ? (
        <SwitchRow title={t('auto.rival.botHand')} hint={t('auto.rival.botHandHint')} checked={!blind} onChange={(shown) => onBlind(!shown)} />
      ) : rival.kind === 'handtraps' ? (
        <SwitchRow title={t('auto.bar.blind')} hint={t('auto.bar.blindHint')} checked={blind} onChange={onBlind} />
      ) : null}
      {onNewHand ? <ActionRow title={t('practice.mat.newHand')} onClick={go(onNewHand)} /> : null}
      {save ? <ActionRow title={t('practice.mat.saveCombo')} aria-haspopup="dialog" disabled={!save.canSave} {...(save.canSave ? {} : { value: t('practice.mat.saveNone') })} onClick={go(save.onSave)} /> : null}
      {onRestart ? <ActionRow title={t('auto.bar.restart')} hint={t('auto.bar.restartHint')} onClick={go(onRestart)} /> : null}
      {onSaveReplay ? <ActionRow title={t('meta.duels.save.button')} hint={t('auto.bar.saveReplayHint')} aria-haspopup="dialog" onClick={go(onSaveReplay)} /> : null}
      {onBotLog ? <ActionRow title={t('auto.bot.log.open')} hint={t('auto.bot.log.optionHint')} aria-haspopup="dialog" onClick={go(onBotLog)} /> : null}
      {onManual ? <ActionRow title={t('auto.bar.manual')} hint={t('auto.bar.manualHint')} onClick={go(onManual)} /> : null}
    </>
  )
}

/**
 * Las herramientas de la mesa en «Jugar solo automático» (abajo a la derecha, dos cuadrados de 44 px; Gastón, 2026-11-12: «los botones son horribles»): ≡ «Pasos» (muestra u oculta el panel de la derecha;
 * sólo en escritorio, `steps`: en el celular ≡ es el de la mesa) y ⚙ «Opciones» (`OptionsGear`). La cadena, el modo manual y lo demás ya no tienen ficha: viven en Opciones.
 */
export function AutoDock({ steps, onConcede, ...options }: AutoOptions & { steps?: { open: boolean; onToggle: () => void; count?: number } }) {
  const concede = onConcede ? { onConcede, text: t('duel.options.concedeSolo') } : undefined

  return (
    <div role="group" aria-label={t('auto.dock.label')} data-mat-tools="" className="flex items-center gap-2">
      {steps ? (
        <IconButton tone="tile" size="sm" aria-pressed={steps.open} aria-label={t('practice.mat.stepsAndCombos')} title={t('practice.mat.stepsAndCombos')} className="relative" onClick={steps.onToggle}>
          <Icon name="list" />
          {/* Plegado, cuántos pasos lleva el duelo (abierto ya lo dice la pestaña «Pasos»): el registro queda a un toque y se ve que sigue. */}
          {!steps.open && steps.count ? (
            <span aria-hidden="true" data-steps-count="" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center border border-border-subtle bg-background px-1 text-micro font-bold leading-none tabular-nums text-foreground">
              {steps.count}
            </span>
          ) : null}
        </IconButton>
      ) : null}
      <OptionsGear {...(concede ? { concede } : {})}>{(close) => <SoloSettings {...options} close={close} />}</OptionsGear>
    </div>
  )
}

/**
 * La barra de arriba de «Jugar solo automático» (la ranura `duel.header` de `PracticeMat`), hermana chica de `DuelBar`, que está atada al duelo por enlace: la flecha de «Volver a Jugar» a la
 * izquierda (Deshacer va abajo, en la botonera, en todos los tamaños). Sin ⋯: todo lo demás va en el ⚙ de abajo (`AutoDock`). Hasta 1100 px (celular y
 * tableta, la misma barra): la hamburguesa, la flecha y, a la derecha, la chapa del rival (repasando, «Volver al duelo» en su lugar); los avisos los pone la mesa debajo. El turno no se dice con texto: lo
 * dice el borde grueso de la chapa de quien juega (`LifeBadge` con `active`), en los mismos lugares con laterales o sin ellos. Nada de esto suma alto cuando aparece o se va: el campo no se
 * mueve. Todo el estado entra por props.
 */
export function AutoBar({ rivalName, life, onRails, myTurn, onExit, lane = null, seat, back }: AutoBarProps) {
  const docked = useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY)
  const rails = useDuelRails()
  // La píldora de las salidas va antes de la chapa del rival (toma el lugar libre).
  const rules = useContext(MatRulesContext)
  const side = useContext(MatSideContext)

  useLayoutEffect(() => onRails?.(rails), [rails, onRails])
  // Con laterales (escritorio ancho), las piezas van a la grilla de la mesa como las de `DuelBar`: arriba a la izquierda la flecha y las vidas, y los avisos debajo; arriba a la derecha los íconos
  // (de 40 px, como los de `DuelBar`: el lateral más angosto tiene lugar para cinco por fila).
  if (rails) {
    return (
      <>
        {/* Las chapas, en los mismos lugares que sin laterales y que en el celular: la del rival arriba a la derecha (debajo de Deshacer) y la tuya abajo a la izquierda. */}
        <div className="col-start-1 row-start-1 flex min-w-0 items-start gap-2">
          <MatExitButton onExit={onExit} />
        </div>
        <div className="col-start-1 row-start-3 flex min-w-0 items-end">
          <LifeBadge name={t('duel.bar.you')} label={t('duel.bar.you')} life={life.mine} mine active={myTurn} />
        </div>
        <div className="col-start-3 row-start-1 flex min-w-0 flex-col items-end">
          <LifeBadge name={rivalName} label={t('duel.bar.rivalTag')} life={life.theirs} active={!myTurn} />
        </div>
        {/* El aviso, en lo que el campo agrandado deja libre del lateral (`--field-overhang`, de la mesa) y por encima del tablero (`z-20`): nunca cortado ni debajo. Con menos de 11 rem libres se apoya sobre el borde del campo.
            La caja no ataja toques, sólo el aviso: ocupa todo el lateral y, encima del campo, tapaba el Extra Deck (`RAIL_LANE_STYLE`). */}
        <div className="pointer-events-none relative z-20 col-start-1 row-start-2 flex min-h-0 flex-col items-stretch gap-2 pt-4 *:pointer-events-auto" style={RAIL_LANE_STYLE}>{lane ? <LaneBanner lane={lane} rivalName={rivalName} rail /> : null}</div>
      </>
    )
  }

  if (docked) {
    return (
      // Escritorio: una sola fila. A la izquierda la flecha y a la derecha los íconos; el turno no se dice (la chapa de quien juega lo dice). Las vidas van en las esquinas del campo (las pone la pantalla);
      // la fila guarda el alto de cuando las llevaba (`min-h-18`): el campo queda donde estaba.
      <div className="relative flex items-center gap-1.5 px-0.5 pt-1.5">
        <MatExitButton onExit={onExit} />
        <div className="min-h-18" />
        {/* El aviso, centrado debajo de la barra. */}
        {lane ? (
          <div className="absolute left-1/2 top-full z-20 mt-1 h-11 w-[min(24rem,100%)] -translate-x-1/2">
            <LaneBanner lane={lane} rivalName={rivalName} />
          </div>
        ) : null}
      </div>
    )
  }

  // El celular acostado: la columna de la izquierda (`MatSideBar`); repasando, «Volver al duelo» va abajo, en el lugar de las salidas.
  if (side) {
    return (
      <MatSideBar
        top={
          <>
            <ShellMenuButton />
            <MatExitButton onExit={onExit} />
          </>
        }
        seat={seat}
        bottom={
          <>
            {back ? (
              <Button variant="secondary" size="sm" className="shrink-0" onClick={back}>
                {t('auto.review.back')}
              </Button>
            ) : (
              rules
            )}
            {side.foot}
          </>
        }
      />
    )
  }

  return (
    // Hasta 1100 px: arriba la hamburguesa, la flecha y las salidas (Deshacer y el ⚙ van abajo), debajo el marcador y la línea del registro (en el celular no hay: los avisos los pone la mesa).
    <div className="relative flex flex-col gap-1.5 px-0.5 pt-1.5">
      <div role="toolbar" aria-label={t('practice.mat.name')} className={cx('-mr-1 h-11', MAT_BAR_ROW)}>
        <ShellMenuButton className="-ml-2" />
        <MatExitButton onExit={onExit} />
        {rules}
        {/* En el celular, a la derecha, la chapa del rival; repasando, «Volver al duelo» en su lugar (lo único de la barra que no se mira mientras repasás; nada flota sobre tu mano). */}
        {back ? (
          <Button variant="secondary" size="sm" className={cx('shrink-0', !rules && 'ml-auto')} onClick={back}>
            {t('auto.review.back')}
          </Button>
        ) : seat ? (
          <span data-bar-seat="" className={cx(BAR_SEAT, !rules && 'ml-auto')}>{seat}</span>
        ) : null}
      </div>
    </div>
  )
}
