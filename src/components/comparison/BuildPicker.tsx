import type { BuildSource } from '../../app/comparison-selection'
import { formatInteger } from '../../app/utils'
import { t } from '../../i18n'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { cx } from '../ui/cx'
import { Icon, type IconName } from '../ui/Icon'
import { HitArea, IconButton } from '../ui/IconButton'
import { ListRow } from '../ui/ListRow'
import { Modal } from '../ui/Modal'
import { OverflowMenu } from '../ui/OverflowMenu'
import type { SourceKind, SourceOption } from './build-sources'
import type { Side } from './comparison-rows'
import { SideBadge } from './SideBadge'

const OTHER: Record<Side, Side> = { A: 'B', B: 'A' }

const cardsText = (option: SourceOption) => t('meta.compare.source.cards', { count: option.zones.main.length, n: formatInteger(option.zones.main.length) })
const pendingText = (option: SourceOption) => t('meta.compare.source.pending', { n: formatInteger(option.pending) })

interface BuildPairProps {
  a: SourceOption
  b: SourceOption | null
  /** `stacked`: el celular, las dos en una caja, una debajo de la otra (el ⇅ va en la barra de abajo) · `row`: escritorio, dos chips con el ⇅ en el medio. */
  layout: 'stacked' | 'row'
  onPick: (side: Side) => void
  onSwap?: () => void
}

/** El par A/B: cada build en su chip (la insignia, el nombre y de dónde sale); tocar uno abre «Mis builds» para cambiarla. */
export function BuildPair({ a, b, layout, onPick, onSwap }: BuildPairProps) {
  const chip = (side: Side, option: SourceOption | null) => (
    <HitArea
      layout="flow"
      aria-haspopup="dialog"
      aria-label={option ? t('meta.compare.pick', { side, name: option.name }) : t('meta.compare.pickEmpty', { side })}
      onClick={() => onPick(side)}
      className={cx(
        'flex min-h-14 w-full min-w-0 items-center gap-2.5 px-3 py-2 transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none',
        layout === 'row' ? 'rounded-control' : side === 'A' ? 'rounded-t-control' : 'rounded-b-control',
      )}
    >
      <SideBadge side={side} />
      {/* Apilada, por debajo de 430 px el nombre y de dónde sale no entran lado a lado (se cortaban los dos): de dónde sale baja abajo del nombre, como en escritorio. */}
      <span className={cx('min-w-0 flex-1', layout === 'row' ? 'grid' : 'flex items-baseline gap-2 max-[430px]:grid max-[430px]:gap-0')}>
        <span className={cx('truncate text-body font-semibold', option ? 'text-foreground' : 'text-muted', layout === 'stacked' && 'min-w-0 flex-1')}>
          {option ? option.name : t('meta.compare.pickPlaceholder')}
        </span>
        {option ? <span className={cx('truncate text-micro', option.pending > 0 ? 'text-warning-soft' : 'text-muted', layout === 'stacked' && 'shrink-0 min-[430px]:max-w-[45%]')}>{option.pending > 0 ? pendingText(option) : option.meta}</span> : null}
      </span>
      <Icon name="chevron-down" size={16} className="shrink-0 text-soft" />
    </HitArea>
  )

  if (layout === 'stacked') {
    return (
      <div role="group" aria-label={t('meta.compare.pair')} className="grid divide-y divide-border-subtle rounded-control border border-border bg-input">
        {chip('A', a)}
        {chip('B', b)}
      </div>
    )
  }

  return (
    <div role="group" aria-label={t('meta.compare.pair')} className="flex min-w-0 items-center gap-1">
      <div className="w-60 min-w-0 rounded-control border border-border bg-input">{chip('A', a)}</div>
      {onSwap ? (
        <IconButton tone="ghost" aria-label={t('meta.compare.swap')} onClick={onSwap}>
          <Icon name="swap" />
        </IconButton>
      ) : null}
      <div className="w-60 min-w-0 rounded-control border border-border bg-input">{chip('B', b)}</div>
    </div>
  )
}

const KIND_ICON: Record<SourceKind, IconName> = { current: 'cards', 'deck-before': 'timer', saved: 'save' }

interface SourceSheetProps {
  /** Qué build se está eligiendo (`null`: cerrado). */
  side: Side | null
  options: readonly SourceOption[]
  selection: { a: BuildSource; b: BuildSource | null }
  onChoose: (side: Side, source: BuildSource) => void
  onRename: (option: SourceOption) => void
  onDelete: (option: SourceOption) => void
  onImport: () => void
  onSaveCurrent: () => void
  onClose: () => void
}

/**
 * «Mis builds»: de dónde puede salir A o B (tu deck, «Tu deck de antes» y las builds guardadas, con su origen, su fecha y sus cartas),
 * una por fila; la elegida con el aro lima y la del otro lado apagada. Elegir es un toque. Las builds guardadas se renombran y se borran desde sus tres puntos.
 * Es una hoja de abajo en el celular y un diálogo chico en escritorio (`Modal keypad`).
 */
export function SourceSheet({ side, options, selection, onChoose, onRename, onDelete, onImport, onSaveCurrent, onClose }: SourceSheetProps) {
  const shown = side ?? 'B'
  const chosen = shown === 'A' ? selection.a : selection.b
  const taken = shown === 'A' ? selection.b : selection.a

  return (
    <Modal
      isOpen={side !== null}
      onClose={onClose}
      size="keypad"
      title={t('meta.compare.picker.title')}
      subtitle={t('meta.compare.picker.subtitle', { side: shown })}
      footer={
        <>
          <Button variant="secondary" icon="upload" className="flex-1 whitespace-nowrap" onClick={onImport}>
            {t('meta.compare.import')}
          </Button>
          <Button variant="secondary" icon="save" className="flex-1 whitespace-nowrap" onClick={onSaveCurrent}>
            {t('meta.compare.saveCurrent')}
          </Button>
        </>
      }
    >
      <div role="radiogroup" aria-label={t('meta.compare.picker.title')}>
        <ul className="m-0 grid list-none gap-1 p-0">
          {options.map((option) => {
            const selected = option.source === chosen
            const other = option.source === taken
            const facts = [option.kind === 'current' ? option.deckName : option.meta, cardsText(option), ...(other ? [t('meta.compare.source.otherSide', { side: OTHER[shown] })] : [])].filter(Boolean)

            return (
              <ListRow
                key={option.source}
                choice
                title={option.name}
                media={selected || other ? <SideBadge side={selected ? shown : OTHER[shown]} /> : <Icon name={KIND_ICON[option.kind]} size={20} className="mx-1 shrink-0 text-foreground" />}
                subtitle={
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="min-w-0">{facts.join(' · ')}</span>
                    {option.pending > 0 ? (
                      <Badge tone="warning" size="sm">
                        {pendingText(option)}
                      </Badge>
                    ) : null}
                  </span>
                }
                selected={selected}
                disabled={other}
                onClick={() => onChoose(shown, option.source)}
                trailing={
                  option.kind === 'saved' ? (
                    <OverflowMenu
                      label={t('meta.compare.picker.more', { name: option.name })}
                      items={[
                        { label: t('meta.compare.rename'), icon: 'pencil', onSelect: () => onRename(option) },
                        { label: t('common.delete'), icon: 'trash', onSelect: () => onDelete(option) },
                      ]}
                    />
                  ) : undefined
                }
              />
            )
          })}
        </ul>
      </div>
    </Modal>
  )
}
