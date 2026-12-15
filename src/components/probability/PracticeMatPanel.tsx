import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'

import type { StepInfo } from '../../app/mat-step-info'
import { KIND_KEY, ORIGIN_KEY, routeOf } from '../../app/mat-step-text'
import { prefersReducedMotion } from '../../app/motion'
import { PHASES, type MatState } from '../../app/practice-mat'
import { showToastMessage } from '../../app/use-toast-message'
import { readComboLink, type SharedCombo, type ShareResult } from '../../app/combo-share'
import { comboSummary, type ComboSummary } from '../../app/combo-summary'
import { comboBranches, groupSavedCombos, type ComboBranch, type SavedCombo, type StepBranch } from '../../app/saved-combos'
import { formatDay, t } from '../../i18n'
import { CardArt } from '../CardArt'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { cx } from '../ui/cx'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { CloseButton, IconButton } from '../ui/IconButton'
import { OverflowMenu } from '../ui/OverflowMenu'
import { Segmented } from '../ui/Segmented'
import { Switch } from '../ui/Switch'
import { ConfirmDialog } from './ConfirmDialog'
import { SaveComboDialog, StepNoteDialog } from './MatDialogs'
import { MatSnapshot } from './MatSnapshot'
import type { PanelStep } from './panel-steps'
import { FX_RGB, FX_TEXT_RGB, type FxTone } from './practice-styles'

type PanelTab = 'steps' | 'combos'

interface PracticeMatPanelProps {
  steps: PanelStep[]
  /** La mesa antes de la primera jugada: el tablero de «Mano inicial». */
  initial: MatState
  /** Hasta qué jugada se ve (0 = mano inicial). */
  cursor: number
  onSeek: (step: number) => void
  /** El nombre y el arte de una carta por su id: para «Qué se mueve» y los tableros chicos. */
  nameOf: (id: string) => string
  artOf: (id: string) => string | null
  combos: SavedCombo[]
  deckName: string
  onLoad: (combo: SavedCombo) => void
  onRename: (combo: SavedCombo, name: string) => void
  onDelete: (combo: SavedCombo) => void
  /** Compartir el enlace de un combo y bajarlo como video (el ⋯ de cada ficha), y pegar el enlace de uno (arriba de la lista). Sin ellos, la lista no los ofrece. */
  onShare?: (combo: SavedCombo) => void
  onVideo?: (combo: SavedCombo) => void
  onImport?: (result: ShareResult) => void
  /** Sin la pestaña de combos guardados (en un duelo, donde no se guardan combos). */
  showCombos?: boolean
  /** Lo que dice la lista vacía, si no es el de la práctica (en «Jugar solo automático» no se arrastra ni se mantiene). */
  emptyHint?: string
  /** Las notas del combo que se repasa (`SavedCombo.notes`: la clave es el índice de la jugada, el paso N es la jugada N − 1). */
  notes?: Record<string, string> | undefined
  /** Escribir la nota de una jugada (por su índice; vacía, la borra): sólo en un combo guardado. Sin esto, las notas se leen pero no se editan. */
  onNote?: ((index: number, note: string) => void) | undefined
  /** Las ramas del combo que se repasa (`stepBranchesOf`: la clave es el índice de la jugada donde se separa) y abrir el otro combo parado en ese paso. */
  branches?: Record<number, StepBranch[]> | undefined
  onBranch?: ((combo: SavedCombo, fork: number) => void) | undefined
  className?: string
}

/** Si la lista lleva los detalles (los chips, el tablero de cada paso y, en el actual, «Qué se mueve») o es la lista compacta de siempre. Se recuerda en el navegador. */
const DETAILS_KEY = 'ygo-lab:steps-details'

function readDetails(): boolean {
  try {
    return localStorage.getItem(DETAILS_KEY) !== 'off'
  } catch {
    return true
  }
}

function writeDetails(on: boolean) {
  try {
    localStorage.setItem(DETAILS_KEY, on ? 'on' : 'off')
  } catch {
    // Sin almacenamiento (ventana privada): vale mientras el panel esté abierto.
  }
}

const NO_CARDS: PanelStep['cards'] = []

/** Panel lateral de la mesa: las jugadas de esta partida (se toca una para volver a ese paso) y los combos guardados. */
export const PracticeMatPanel = memo(function PracticeMatPanel({ steps, initial, cursor, onSeek, nameOf, artOf, combos, deckName, onLoad, onRename, onDelete, onShare, onVideo, onImport, showCombos = true, emptyHint, notes, onNote, branches, onBranch, className }: PracticeMatPanelProps) {
  const [tab, setTab] = useState<PanelTab>('steps')
  // El paso (su número en la lista) cuya nota se está escribiendo.
  const [noting, setNoting] = useState<number | null>(null)
  const openNote = useCallback((step: number) => setNoting(step), [])
  // ponytail: cada panel (el lateral y el del celular) lee la preferencia al abrirse; si se cambia en uno, el otro —que está escondido— la toma recién al volver a montarse.
  const [details, setDetails] = useState(readDetails)
  const toggleDetails = useCallback((on: boolean) => {
    setDetails(on)
    writeDetails(on)
  }, [])

  return (
    // `**:rounded-none!`: en el celular el panel sale en un diálogo (un portal, fuera de la mesa) y sus círculos (`rounded-full`) también van rectos, como en la mesa.
    <div className={cx('flex min-h-0 flex-col gap-3 **:rounded-none!', className)}>
      {showCombos ? (
        <Segmented
          value={tab}
          onChange={setTab}
          label={t('practice.panel.label')}
          size="sm"
          fullWidth
          options={[
            { value: 'steps', label: t('practice.panel.steps'), count: steps.length },
            { value: 'combos', label: t('practice.panel.combos'), count: combos.length },
          ]}
        />
      ) : null}

      {tab === 'steps' || !showCombos ? (
        steps.length === 0 ? (
          <>
            {/* El duelo automático (`emptyHint`) en el panel de escritorio: el vacío en una línea; la hoja del celular sigue con su título y su pista. */}
            <EmptyState icon="hand" title={t('practice.panel.noPlays')} className={emptyHint ? 'min-[1101px]:hidden' : undefined}>
              {emptyHint ?? t('practice.panel.noPlaysHint')}
            </EmptyState>
            {emptyHint ? <p className="m-0 hidden px-1 text-body text-muted min-[1101px]:block">{t('auto.steps.emptyLine')}</p> : null}
          </>
        ) : (
          <>
            <div className="flex items-center justify-end gap-3">
              <span className="text-micro font-semibold text-muted">{t('practice.panel.details')}</span>
              <Switch checked={details} onChange={toggleDetails} label={t('practice.panel.details')} />
            </div>
            {/* Una línea de tiempo: la última jugada arriba, como un registro, y la mano inicial al final. */}
            <ol className={cx('m-0 grid list-none content-start p-0 min-[1101px]:overflow-y-auto min-[1101px]:overflow-x-hidden', details ? 'gap-2' : 'gap-1')} aria-label={t('practice.panel.plays')}>
              {steps
                .map((step, index) => (
                  <StepTile
                    key={index}
                    index={index + 1}
                    label={step.label}
                    divider={step.divider}
                    turn={step.turn}
                    cards={step.cards}
                    after={step.after}
                    info={step.info}
                    arrows={step.arrows}
                    tone={step.tone}
                    active={cursor === index + 1}
                    past={index + 1 < cursor}
                    details={details}
                    onSeek={onSeek}
                    nameOf={nameOf}
                    artOf={artOf}
                    note={notes?.[index]}
                    onNote={onNote ? openNote : undefined}
                    // Sólo el paso donde se separa lleva la rama (y el botón): las demás fichas no cambian de props.
                    branch={onBranch ? branches?.[index] : undefined}
                    onBranch={onBranch && branches?.[index] ? onBranch : undefined}
                  />
                ))
                .reverse()}
              <StepTile index={0} label={t('practice.mat.startingHand')} divider={false} cards={NO_CARDS} after={initial} info={null} tone={null} active={cursor === 0} past={cursor > 0} details={details} onSeek={onSeek} nameOf={nameOf} artOf={artOf} />
            </ol>
            {onNote ? (
              <StepNoteDialog
                step={noting}
                defaultNote={noting === null ? '' : (notes?.[noting - 1] ?? '')}
                onSave={(note) => {
                  if (noting !== null) onNote(noting - 1, note)
                  setNoting(null)
                }}
                onClose={() => setNoting(null)}
              />
            ) : null}
          </>
        )
      ) : (
        <SavedCombosList combos={combos} deckName={deckName} onLoad={onLoad} onRename={onRename} onDelete={onDelete} onShare={onShare} onVideo={onVideo} onImport={onImport} />
      )}
    </div>
  )
})

interface SavedCombosListProps {
  combos: SavedCombo[]
  /** Deck actual: sus combos van primero. */
  deckName: string
  onLoad: (combo: SavedCombo) => void
  onRename: (combo: SavedCombo, name: string) => void
  onDelete: (combo: SavedCombo) => void
  onShare?: ((combo: SavedCombo) => void) | undefined
  onVideo?: ((combo: SavedCombo) => void) | undefined
  onImport?: ((result: ShareResult) => void) | undefined
}

/**
 * Traer un combo: el enlace que esté copiado (se lee del portapapeles: no hay campo de texto que abra el teclado). Abrir el enlace en el navegador también lo trae (`#combo=…`).
 * Como archivo se manda el video, que no se vuelve a abrir acá.
 */
function ComboImport({ onImport }: { onImport: (result: ShareResult) => void }) {
  const paste = async () => {
    let text: string
    try {
      text = await navigator.clipboard.readText()
    } catch {
      showToastMessage(t('practice.share.pasteFailed'), 'warning')
      return
    }
    onImport(await readComboLink(text))
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <IconButton tone="ghost" size="sm" aria-label={t('practice.share.paste')} title={t('practice.share.paste')} onClick={() => void paste()}>
        <Icon name="link" />
      </IconButton>
    </div>
  )
}

/**
 * El resumen se calcula una vez por combo: reproducir cientos de jugadas en cada render (o cada vez que se abre la pestaña) no tiene sentido. Por referencia: renombrar
 * crea otro objeto y recalcula sólo ese; los que se borran se van solos.
 */
const SUMMARIES = new WeakMap<SavedCombo, ComboSummary>()

function summaryOf(combo: SavedCombo): ComboSummary {
  let summary = SUMMARIES.get(combo)

  if (!summary) {
    summary = comboSummary(combo)
    SUMMARIES.set(combo, summary)
  }

  return summary
}

/** Hasta cuántas cartas se nombran al arrancar y al terminar; las demás, «y N más» (todas en el `title`). */
const MAX_STARTS = 4
const MAX_ENDS = 5

/** «Arranca con» y «Termina con» debajo de los datos de la ficha: el rótulo más tenue y en negrita, las cartas como los datos. Una línea sin cartas no se muestra. */
function ComboSummaryLines({ combo }: { combo: SavedCombo }) {
  const { starts, ends } = summaryOf(combo)

  return (
    <>
      <SummaryLine label={t('practice.panel.comboStarts')} names={starts} max={MAX_STARTS} />
      <SummaryLine label={t('practice.panel.comboEnds')} names={ends} max={MAX_ENDS} />
    </>
  )
}

function SummaryLine({ label, names, max }: { label: string; names: string[]; max: number }) {
  if (names.length === 0) return null

  const rest = names.length - max

  return (
    // Sin `line-clamp`: con el panel al mínimo cuatro nombres largos («Ash Blossom & Joyous Spring») ocupan cuatro renglones y cortarlos escondía el «y N más». El tope de nombres es el que lo acota.
    <p className="m-0 wrap-break-word text-micro text-muted" title={names.join(', ')}>
      <span className="font-semibold text-soft">{label}</span> {names.slice(0, max).join(', ')}
      {rest > 0 ? ` ${t('practice.panel.comboMore', { count: rest })}` : null}
    </p>
  )
}

/** La rama de la ficha, como «Arranca con»: de una variante, su base y el paso donde se separa; de un base, cuántas variantes tiene. Sólo texto: la acción sigue siendo «Cargar». */
function BranchLine({ branch, variants }: { branch: ComboBranch | undefined; variants: number }) {
  if (branch) {
    return (
      <p className="m-0 wrap-break-word text-micro text-muted">
        <span className="font-semibold text-soft">{t('practice.panel.variantOf')}</span> {t('practice.panel.variantFrom', { name: branch.base.name, step: branch.fork + 1 })}
      </p>
    )
  }

  return variants > 0 ? <p className="m-0 text-micro text-muted">{t('practice.panel.variants', { count: variants })}</p> : null
}

/** Los combos guardados en este dispositivo: cargar uno lo reproduce en la mesa, el lápiz le cambia el nombre, borrar pide confirmación y el ⋯ lo comparte (enlace o video). */
export function SavedCombosList({ combos, deckName, onLoad, onRename, onDelete, onShare, onVideo, onImport }: SavedCombosListProps) {
  const [renaming, setRenaming] = useState<SavedCombo | null>(null)
  const [deleting, setDeleting] = useState<SavedCombo | null>(null)
  const groupsId = useId()
  const groups = groupSavedCombos(combos, deckName)
  // Las ramas, una vez por lista: de cada variante, su base; de cada base, cuántas variantes tiene.
  const { variantOf, variants } = useMemo(() => {
    const branches = comboBranches(combos)
    const count = new Map<string, number>()
    for (const { base } of branches) count.set(base.id, (count.get(base.id) ?? 0) + 1)
    return { variantOf: new Map(branches.map((branch) => [branch.variant.id, branch])), variants: count }
  }, [combos])
  const importer = onImport ? <ComboImport onImport={onImport} /> : null

  if (groups.length === 0) {
    return (
      <>
        {importer}
        <EmptyState icon="save" title={t('practice.panel.noCombos')}>
          {t('practice.panel.noCombosHint')}
        </EmptyState>
      </>
    )
  }

  const tiles = (list: SavedCombo[]) =>
    list.map((combo) => (
      <li key={combo.id} className="grid gap-2 rounded-card border border-border-subtle bg-card-background px-3 py-2">
        {/* El nombre y los datos arriba, con todo el ancho (con tres botones al lado el nombre quedaba en unas quince letras); las acciones, abajo. */}
        <div className="grid min-w-0 gap-0.5">
          {/* Con el panel angosto (se arrastra su borde) el nombre baja a un segundo renglón y los datos, a los que hagan falta: nada se corta a mitad de la fecha. */}
          <strong className="line-clamp-2 wrap-break-word text-body font-semibold text-foreground" title={combo.name}>
            {combo.name}
          </strong>
          <span className="wrap-break-word text-micro text-muted">
            {t('practice.panel.comboMeta', { deck: combo.deckName, plays: t('practice.panel.comboPlays', { count: combo.actions.length }), date: formatDay(combo.savedAt) })}
          </span>
          <ComboSummaryLines combo={combo} />
          <BranchLine branch={variantOf.get(combo.id)} variants={variants.get(combo.id) ?? 0} />
        </div>
        <div className="flex items-center justify-end gap-1">
          <Button variant="secondary" size="sm" icon="play" aria-label={t('practice.panel.loadNamed', { name: combo.name })} onClick={() => onLoad(combo)}>
            {t('practice.panel.load')}
          </Button>
          <IconButton tone="ghost" size="sm" aria-label={t('practice.panel.renameNamed', { name: combo.name })} title={t('practice.panel.rename')} onClick={() => setRenaming(combo)}>
            <Icon name="pencil" />
          </IconButton>
          <IconButton tone="ghost" size="sm" aria-label={t('practice.panel.deleteNamed', { name: combo.name })} title={t('common.delete')} onClick={() => setDeleting(combo)}>
            <Icon name="trash" />
          </IconButton>
          {/* Compartir y bajar van al ⋯: con el panel al mínimo (16 rem) y los objetivos de 44 px del dedo, dos íconos más no entran en la fila. */}
          {onShare && onVideo ? (
            <OverflowMenu
              label={t('practice.share.more', { name: combo.name })}
              items={[
                { label: t('practice.share.link'), icon: 'link', onSelect: () => onShare(combo) },
                { label: t('practice.share.video'), icon: 'download', onSelect: () => onVideo(combo) },
              ]}
            />
          ) : null}
        </div>
      </li>
    ))

  return (
    <>
      {importer}
      {/* Un solo scroll por panel: en el celular lo lleva el diálogo; en escritorio, que acota el alto, la lista (si no, el ⋯ de la última ficha quedaba adentro de un scroll metido en otro). */}
      {groups.length === 1 ? (
        // Con una sola clase de combos, ningún título: un encabezado solitario no separa nada.
        <ul className="m-0 grid list-none content-start gap-2 p-0 min-[1101px]:overflow-y-auto" aria-label={t('practice.panel.saved')}>
          {tiles(groups[0]!.combos)}
        </ul>
      ) : (
        // Los grupos: poco aire entre el título y sus fichas y más entre grupos (4 · 8 · 16), sin caja: la ficha sigue siendo el único borde.
        <div role="group" aria-label={t('practice.panel.saved')} className="grid min-h-0 content-start gap-4 min-[1101px]:overflow-y-auto">
          {groups.map(({ group, combos: list }) => (
            <div key={group} className="grid gap-1">
              <p id={`${groupsId}-${group}`} className="m-0 text-micro font-semibold uppercase tracking-wide text-soft">
                {t(group === 'base' ? 'practice.panel.groupBase' : 'practice.panel.groupHandtrap')} · <span className="tabular-nums">{list.length}</span>
              </p>
              <ul aria-labelledby={`${groupsId}-${group}`} className="m-0 grid list-none gap-2 p-0">
                {tiles(list)}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* El campo arranca con el nombre del combo que se toca (lo pone al abrirse; al cerrarse sale como estaba). */}
      <SaveComboDialog
        rename
        isOpen={renaming !== null}
        defaultName={renaming?.name ?? ''}
        onSave={(name) => {
          if (renaming) {
            onRename(renaming, name)
          }

          setRenaming(null)
        }}
        onClose={() => setRenaming(null)}
      />

      <ConfirmDialog
        veil={false}
        isOpen={deleting !== null}
        title={deleting ? t('practice.panel.deleteTitle', { name: deleting.name }) : ''}
        description={t('practice.panel.deleteBody')}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('common.delete')}
        confirmColor="danger"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            onDelete(deleting)
          }

          setDeleting(null)
        }}
      />
    </>
  )
}

/**
 * El aviso de un combo que llegó por enlace, arriba de la mesa que lo repasa: qué combo es (nombre, deck, jugadas y fecha, como su ficha en la lista), «Descargar video» (ícono) y
 * «Guardar en mis combos» (la principal, al final) o «Cerrar» (la X). Lo de adentro es texto: nada de lo que vino en el enlace se interpreta.
 */
export function SharedComboBar({ combo, onSave, onClose, onVideo }: { combo: SharedCombo; onSave: () => void; onClose: () => void; onVideo?: () => void }) {
  return (
    // Le roba alto a la mesa: el nombre y sus datos en un renglón cada uno (con «…»), «Cerrar» es la X y «Descargar video» un ícono, así la principal entra con su
    // texto. Angosta (el celular), la X en la esquina de los datos y abajo el video y la principal; ancha (36 rem), todo en un renglón con la X al final.
    <div role="region" aria-label={t('practice.share.banner')} className="@container border-b border-border-subtle bg-card-background px-gutter py-1.5 min-[1101px]:px-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <div className="grid min-w-0 flex-1 basis-40">
          <span className="text-micro font-semibold uppercase tracking-wide text-info-soft">{t('practice.share.banner')}</span>
          <strong className="truncate text-body font-semibold text-foreground">{combo.name}</strong>
          <span className="truncate text-micro text-muted">
            {t('practice.panel.comboMeta', { deck: combo.deckName, plays: t('practice.panel.comboPlays', { count: combo.actions.length }), date: formatDay(combo.savedAt) })}
          </span>
        </div>
        <CloseButton aria-label={t('common.close')} title={t('common.close')} className="@xl:order-last" onClick={onClose} />
        <div className="flex basis-full items-center justify-end gap-2 @xl:basis-auto">
          {onVideo ? (
            <IconButton tone="ghost" aria-label={t('practice.share.video')} title={t('practice.share.video')} onClick={onVideo}>
              <Icon name="download" />
            </IconButton>
          ) : null}
          <Button variant="primary" size="sm" icon="save" onClick={onSave}>
            {t('practice.share.save')}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Cuántas cartas se nombran en «Qué se mueve» (un Enlace con cuatro materiales son cinco); las demás, «y N cartas más». */
const MAX_MOVES = 6

/** El círculo de cada paso en la línea: el actual en lima (como su pastilla en el reproductor), los ya jugados llenos y los que faltan, sólo el borde. */
const CIRCLE = {
  current: 'bg-info text-accent-foreground',
  past: 'bg-lavender text-foreground',
  upcoming: 'border border-border bg-background text-soft',
} as const

interface StepTileProps {
  /** El número del paso (0 = la mano inicial). */
  index: number
  label: string
  divider: boolean
  /** El turno del duelo del paso (el automático); sin esto, el de la mesa de después. */
  turn?: PanelStep['turn'] | undefined
  cards: PanelStep['cards']
  after: MatState
  /** `null` en la mano inicial. */
  info: StepInfo | null
  /** Las flechas del tablero (ninguna en la mano inicial). */
  arrows?: PanelStep['arrows']
  tone: FxTone | null
  active: boolean
  past: boolean
  details: boolean
  onSeek: (step: number) => void
  nameOf: (id: string) => string
  artOf: (id: string) => string | null
  /** «Por qué este paso» (texto de quien armó el combo, quizá de otra persona: se muestra como texto). */
  note?: string | undefined
  /** Abre el diálogo de la nota de este paso (por su número): sólo en un combo guardado. */
  onNote?: ((step: number) => void) | undefined
  /** Las ramas que se separan en este paso (sólo el paso `fork + 1` las lleva) y abrir el otro combo ahí. */
  branch?: StepBranch[] | undefined
  onBranch?: ((combo: SavedCombo, fork: number) => void) | undefined
}

/**
 * Un paso de la línea de tiempo (Gastón, 2026-10-20, con la lista de otro simulador: «nuestras replays y movimientos no se ven así»): el círculo con su número sobre la línea y,
 * con los detalles, una ficha con **un solo borde** (adentro nada lleva caja: se separa con aire y una línea fina): las miniaturas, el chip de la jugada con el color de su
 * destello y el de dónde sale la carta, la frase y el tablero de cómo quedó la mesa. El paso actual se abre con un fundido corto: el turno y la fase, y **«Qué se mueve»** (cada carta, de dónde a
 * dónde). Los cambios de fase y de turno son cabeceras (`data-divider`), sin ficha. Sin los detalles es la lista compacta de siempre (miniaturas y frase).
 *
 * El botón es sólo el número y la frase (lo que se lee y lo que dicen las pruebas); su `::after` cubre la ficha entera, así se toca en cualquier lado y el foco la rodea. Es `memo`
 * con props estables: al avanzar un combo sólo cambian `active` y `past` de dos fichas.
 */
const StepTile = memo(function StepTile({ index, label, divider, turn, cards, after, info, arrows, tone, active, past, details, onSeek, nameOf, artOf, note, onNote, branch, onBranch }: StepTileProps) {
  const ref = useRef<HTMLLIElement | null>(null)
  const originId = useId()
  const movesId = useId()
  const state = active ? 'current' : past ? 'past' : 'upcoming'
  const boxed = details && !divider
  const kind = boxed && info ? info.kind : null
  // «Robar» ya dice que sale del deck.
  const origin = kind && kind !== 'draw' ? info?.origin ?? null : null
  const moves = boxed && active ? (info?.moves ?? []) : []
  const phase = PHASES.find((entry) => entry.id === (turn ?? after).phase)?.name ?? (turn ?? after).phase
  const context = turn ? t(turn.mine ? 'practice.steps.context' : 'practice.steps.contextRival', { turn: turn.turn, phase }) : t('practice.steps.context', { turn: after.turn, phase })

  // El paso actual se mantiene a la vista mientras un combo se reproduce solo: la lista se desplaza suave hasta él. Al abrirse la lista el paso
  // actual ya está activo y va de un salto (no se barre la lista entera); con movimiento reducido, siempre de un salto.
  const primeraVez = useRef(true)
  useEffect(() => {
    const abriendo = primeraVez.current
    primeraVez.current = false
    if (!active) return
    // En el cuadro siguiente, con su layout: en el efecto forzaba estilo y layout de toda la página en la tarea que agregó el paso (cerrar el visor del deck lo baraja).
    const frame = requestAnimationFrame(() => ref.current?.scrollIntoView?.({ block: 'nearest', behavior: (abriendo || prefersReducedMotion()) ? 'auto' : 'smooth' }))

    return () => cancelAnimationFrame(frame)
  }, [active])

  // En la lista compacta la columna mide siempre lo mismo (el texto queda alineado); en la ficha, lo que ocupan sus cartas (una carta de 3 rem de alto mide 2,06 de ancho y cada una más asoma media).
  const thumbs =
    cards.length > 0 ? (
      <span aria-hidden="true" className={cx('relative block', boxed ? 'h-12' : 'h-9 w-10', kind && 'row-span-2 self-start')} style={boxed ? { width: `${2.06 + (cards.length - 1) * 0.5}rem` } : undefined}>
        {cards.map((card, position) => (
          <span key={position} className={cx('absolute top-0 aspect-[421/614] overflow-hidden bg-input shadow-[0_0_0_1px_rgb(var(--background-rgb)/0.9)]', boxed ? 'h-12' : 'h-9')} style={{ left: `${position * 0.5}rem`, zIndex: position }}>
            <CardArt remoteUrl={card.art} name={card.name} className="block h-full w-full object-cover" />
          </span>
        ))}
      </span>
    ) : null

  const button = (
    <button
      type="button"
      aria-current={active ? 'step' : undefined}
      aria-describedby={origin ? originId : undefined}
      data-divider={divider ? 'true' : 'false'}
      className={cx(
        'block w-full min-w-0 rounded-none bg-transparent p-0 text-left focus-visible:outline-none',
        // El paso entero se toca: el `::after` cubre la ficha (o la fila) por encima de todo lo que tiene adentro y lleva el aro del foco.
        'after:absolute after:inset-0 after:z-10 focus-visible:after:shadow-focus',
        boxed ? 'after:rounded-card' : 'after:rounded-control',
      )}
      onClick={() => onSeek(index)}
    >
      <span className={cx('absolute right-full mr-2 grid size-7 place-items-center rounded-full text-micro font-semibold tabular-nums transition-colors duration-150 motion-reduce:transition-none', boxed ? 'top-2' : 'top-1/2 -translate-y-1/2', CIRCLE[state])}>{index}</span>
      <span
        className={cx(
          'block',
          // El cambio de fase separa las jugadas de cada fase: la frase de siempre, en versalitas y violeta claro.
          divider ? 'text-micro font-bold uppercase tracking-wide' : 'text-body',
          divider ? (state === 'upcoming' ? 'text-accent/80' : 'text-accent') : state === 'upcoming' ? 'text-muted' : 'text-foreground',
          boxed && 'font-semibold',
        )}
      >
        {label}
      </span>
    </button>
  )

  // Escribir la nota (sólo en un combo guardado): por encima del `::after` del paso. En la ficha va al final de los chips (con margen negativo, no agranda el renglón ni le roba
  // ancho a la frase con el panel al mínimo); en la lista compacta, a la derecha de la fila.
  const noteLabel = t(note ? 'practice.note.edit' : 'practice.note.add', { step: index })
  const noteButton = onNote ? (
    <IconButton tone="ghost" size="sm" className={cx('relative z-20 shrink-0', kind && '-my-1.5 pointer-coarse:-my-3')} aria-label={noteLabel} title={noteLabel} onClick={() => onNote(index)}>
      <Icon name={note ? 'pencil' : 'chat'} />
    </IconButton>
  ) : null

  // Las miniaturas a la izquierda y, a su lado, los chips arriba de la frase (en la lista compacta, sólo la frase).
  const heading =
    thumbs || kind ? (
      <div className={cx('grid items-center gap-x-2.5 gap-y-1.5', thumbs ? 'grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)]')}>
        {thumbs}
        {kind ? (
          <span className="flex min-w-0 items-center gap-1">
            {/* Los chips son lo que se ve de un vistazo: la clase de la jugada (la frase ya la dice: no se lee dos veces) y de dónde sale (eso sí: es la descripción del botón). */}
            <span aria-hidden="true" className="flex min-w-0 flex-1 flex-wrap gap-1">
              <Badge size="sm" shape="tag" rgb={tone ? FX_RGB[tone] : undefined} textRgb={tone ? FX_TEXT_RGB[tone] : undefined}>
                {t(KIND_KEY[kind])}
              </Badge>
              {origin ? (
                <Badge size="sm" shape="tag" id={originId}>
                  {t(ORIGIN_KEY[origin])}
                </Badge>
              ) : null}
            </span>
            {noteButton}
          </span>
        ) : null}
        {button}
      </div>
    ) : (
      button
    )
  // La nota, debajo de la jugada y pegada a ella, chica y sin caja: texto de quien armó el combo (quizá de otra persona), nunca HTML. Un paso sin nota no gasta lugar.
  const noteLine = note ? (
    <p className={cx('m-0 flex gap-1 text-micro text-muted', boxed && '-mt-1.5')}>
      <Icon name="chat" size={12} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span className="min-w-0 wrap-break-word">{note}</span>
    </p>
  ) : null
  // La rama, debajo de la jugada como la nota: el otro combo y un botón (por encima del `::after` del paso) que lo abre parado acá. El margen negativo no agranda el renglón con el
  // mouse; con el dedo, el botón mide sus 44 px y las filas no se pisan.
  const branchLines =
    branch && onBranch ? (
      <div className={cx('grid gap-2', boxed && '-mt-1.5')}>
        {branch.map(({ combo, fork, role }) => {
          const open = t('practice.steps.openBranch', { name: combo.name, step: fork + 1 })
          return (
            <div key={combo.id} className="flex items-center gap-1 text-micro text-muted">
              <Icon name="swap" size={12} aria-hidden="true" className="shrink-0" />
              <span className="min-w-0 flex-1 wrap-break-word">{t(role === 'variant' ? 'practice.steps.branch' : 'practice.steps.forkOf', { name: combo.name })}</span>
              <IconButton tone="ghost" size="sm" className="relative z-20 -my-1 shrink-0 pointer-coarse:my-0" aria-label={open} title={open} onClick={() => onBranch(combo, fork)}>
                <Icon name="arrow-right" />
              </IconButton>
            </div>
          )
        })}
      </div>
    ) : null
  const lines = (
    <>
      {noteLine}
      {branchLines}
    </>
  )
  const noted =
    noteButton && !kind ? (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1">
        <div className="grid min-w-0 gap-1">
          {heading}
          {lines}
        </div>
        {noteButton}
      </div>
    ) : (
      <>
        {heading}
        {lines}
      </>
    )
  const rail = cx('relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2', 'before:absolute before:left-[0.8125rem] before:top-0 before:-bottom-2 before:w-0.5 before:bg-border-subtle first:before:top-4 last:before:bottom-auto last:before:h-4')

  if (!boxed) {
    return (
      <li ref={ref} className={rail}>
        {/* 44 px de alto como mínimo (con o sin miniaturas, también las cabeceras): es un objetivo táctil y las filas quedan parejas, como la lista de siempre. */}
        <div className={cx('relative col-start-2 grid min-h-11 min-w-0 items-center rounded-control px-2 py-1 transition-colors duration-150 motion-reduce:transition-none', active ? 'bg-tint/14' : 'hover:bg-tint/8')}>{noted}</div>
      </li>
    )
  }

  return (
    <li ref={ref} className={rail}>
      <div className={cx('@container relative col-start-2 min-w-0 rounded-card border bg-card-background p-3 transition-colors duration-150 motion-reduce:transition-none', active ? 'border-info' : 'border-border-subtle hover:border-border')}>
        {/* Angosta (la columna de la mesa, el celular), el tablero va abajo; ancha (el diálogo en una tableta), a la derecha, como en la referencia. */}
        <div className="grid gap-2.5 @min-[30rem]:grid-cols-[minmax(0,1fr)_15rem] @min-[30rem]:items-start">
          <div className="grid min-w-0 content-start gap-2.5">
            {active ? <p className="m-0 anim-step-in text-micro font-semibold uppercase tracking-wide text-info-soft motion-reduce:anim-none">{context}</p> : null}
            {noted}
            {moves.length > 0 ? (
              <div className="grid anim-step-in gap-2 border-t border-border-subtle pt-2.5 motion-reduce:anim-none">
                <p id={movesId} className="m-0 text-micro font-semibold uppercase tracking-wide text-soft">
                  {t('practice.moves.title')}
                </p>
                <ul aria-labelledby={movesId} className="m-0 grid list-none gap-1.5 p-0">
                  {moves.slice(0, MAX_MOVES).map((move) => (
                    <li key={move.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
                      <span aria-hidden="true" className="relative block aspect-[421/614] h-8 overflow-hidden bg-input">
                        <CardArt remoteUrl={artOf(move.id)} name="" className="block h-full w-full object-cover" />
                      </span>
                      <span className="grid min-w-0">
                        <span className="truncate text-micro font-semibold text-foreground">{nameOf(move.id)}</span>
                        <span className="text-micro text-muted">{routeOf(move, nameOf)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {moves.length > MAX_MOVES ? <p className="m-0 text-micro text-soft">{t('practice.moves.more', { count: moves.length - MAX_MOVES })}</p> : null}
              </div>
            ) : null}
          </div>
          {/* Debajo de la frase, hasta 18 rem (más grande no dice más y aleja la ficha siguiente), con las flechas de lo que se movió. */}
          <MatSnapshot state={after} change={info?.change} arrows={arrows} artOf={artOf} className="w-full max-w-[18rem] @min-[30rem]:max-w-none" />
        </div>
      </div>
    </li>
  )
})
