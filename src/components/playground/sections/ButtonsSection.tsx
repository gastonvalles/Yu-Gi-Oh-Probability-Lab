import { useState } from 'react'

import { prefersLightText } from '../../../app/tierlist-maker'
import { labelInk } from '../../meta/TierStrip'
import { CARD_BACK, FX_RGB, FX_TEXT_RGB, type FxTone } from '../../probability/practice-styles'
import { Badge } from '../../ui/Badge'
import { Button, ChipButton, KeyButton, type ButtonVariant } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { CopiesBadge } from '../../ui/CopiesBadge'
import { cx } from '../../ui/cx'
import { DraggableFab } from '../../ui/DraggableFab'
import { FilterChips } from '../../ui/FilterChips'
import { Icon } from '../../ui/Icon'
import { CloseButton, HitArea, IconButton, TileButton } from '../../ui/IconButton'
import { OverflowMenu } from '../../ui/OverflowMenu'
import { ScrollRow } from '../../ui/ScrollRow'
import { Segmented } from '../../ui/Segmented'
import { SelectChip } from '../../ui/SelectChip'
import { ShineFrame } from '../../ui/ShineFrame'
import { listItemSelected, rowAddButton } from '../../ui/surfaces'
import { Stepper } from '../../ui/Stepper'
import { Switch } from '../../ui/Switch'
import { TONE, type Tone } from '../../ui/tone'
import { Specimen, SpecimenGrid, Tag } from '../Specimen'

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'tertiary', 'outline']
const SIZES = ['sm', 'md', 'lg'] as const
const ICON_TONES = ['raised', 'close', 'ghost', 'flat', 'outline', 'tile'] as const
/** `swatch`: un pastel elegido, otro sin elegir y el gris oscuro elegido (con la tilde clara). */
const SWATCHES = ['#ff7f7f', '#7fbfff', '#3b3b3b'] as const
const TONES = Object.keys(TONE) as Tone[]
/** Los chips de muestra de `FilterChips`: los puestos de los decks de torneo (uno sin decks, apagado) y las rarezas de una expansión. */
const PLACEMENTS = [
  { name: 'Winner', count: 103 },
  { name: 'Runner-Up', count: 87 },
  { name: 'Top 4', count: 160 },
  { name: 'Top 8', count: 0 },
]
const RARITIES = [
  { name: 'Super Rare', count: 79 },
  { name: 'Ultra Rare', count: 147 },
  { name: 'Secret Rare', count: 79 },
  { name: 'Starlight Rare', count: 0 },
]
/** Las muestras de `SelectChip`: la región, el orden de una expansión (con su forma corta) y «Tiene» de una condición. */
const REGIONS = [
  { value: 'tcg', label: 'TCG' },
  { value: 'ocg', label: 'OCG' },
]
const SORTS = [
  { value: 'code', label: 'Por código', short: 'Código' },
  { value: 'price', label: 'Por precio', short: 'Precio' },
]
const HAS = [
  { value: 'include', label: 'Tiene' },
  { value: 'exclude', label: 'No tiene' },
]
/** Las filas de muestra de «Fila elegida y + por fila»: la elegida, una cualquiera y la recién agregada. */
const SEARCH_ROWS = [
  { name: 'Ash Blossom & Joyous Spring', note: 'Elegida: el aro ámbar', state: 'chosen' },
  { name: 'Maxx "C"', note: 'Pasá el mouse por el «+» o llegá con Tab', state: 'idle' },
  { name: 'Nibiru, the Primal Being', note: 'Recién agregada: verde', state: 'added' },
] as const

/** Cuatro opciones que a 244 px no entran: la pista se desliza. */
const FLOATING = [
  { value: 'none', label: 'Nada' },
  { value: 'notice', label: 'Aviso' },
  { value: 'chain', label: 'Cadena' },
  { value: 'moment', label: 'Momento' },
]

/** Los botones de la app y los controles que se tocan: todos salen de `src/components/ui/` (Button, IconButton, Segmented, SelectChip, FilterChips, Switch, Stepper, Badge, surfaces.ts). */
export function ButtonsSection() {
  const [track, setTrack] = useState('b')
  const [chips, setChips] = useState('b')
  const [cards, setCards] = useState('b')
  const [floating, setFloating] = useState('none')
  const [on, setOn] = useState(true)
  const [copies, setCopies] = useState(3)
  const [chosen, setChosen] = useState(['a'])
  const [placements, setPlacements] = useState<string[]>([])
  const [rarity, setRarity] = useState<string | null>('Ultra Rare')
  const [fab, setFab] = useState(false)
  const [tried, setTried] = useState(false)
  const [hit, setHit] = useState<string | null>(null)
  const [region, setRegion] = useState('tcg')
  const [sort, setSort] = useState('code')
  const [has, setHas] = useState('include')
  const options = [
    { value: 'a', label: 'Primero' },
    { value: 'b', label: 'Segundo' },
    { value: 'c', label: 'Promedio' },
  ]

  return (
    <div className="grid gap-4">
      <Specimen title="Button" layout="column" note={<>Una sola <Tag>primary</Tag> por vista. En táctil los tamaños chicos crecen solos. Archivo: <Tag>ui/Button.tsx</Tag></>}>
        <div className="grid gap-3">
          {VARIANTS.map((variant) => (
            <div key={variant} className="flex flex-wrap items-center gap-3">
              <Tag>{variant}</Tag>
              {SIZES.map((size) => (
                <Button key={size} variant={variant} size={size}>
                  Guardar {size}
                </Button>
              ))}
              <Button variant={variant} icon="save">
                Con ícono
              </Button>
              <Button variant={variant} iconEnd="arrow-right">
                Siguiente
              </Button>
              <Button variant={variant} disabled>
                Deshabilitado
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Tag>danger</Tag>
            <Button variant="primary" color="danger" icon="trash">
              Borrar
            </Button>
            <Button variant="secondary" color="danger">
              Quitar
            </Button>
            <Button variant="tertiary" color="danger">
              Descartar
            </Button>
            {/* `outline` + `danger`: cierra algo sin borrarlo, con borde rojo («Terminar turno» del duelo automático). */}
            <Button variant="outline" color="danger">
              Terminar turno
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Tag>success</Tag>
            <Button variant="primary" color="success" icon="check">
              Estoy listo
            </Button>
            <Button variant="secondary" color="success">
              Listo
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Tag>confirm</Tag>
            <Button variant="primary" color="confirm" icon="check">
              Listo (pasá el mouse)
            </Button>
          </div>
          {/* `disabledFocusable`: se ve como `disabled`, pero se enfoca, se lee y el clic llega (el «Crear regla» de una regla incompleta: al tocarlo, marca lo que falta). */}
          <div className="flex flex-wrap items-center gap-3">
            <Tag>disabledFocusable</Tag>
            <Button variant="primary" disabledFocusable onClick={() => setTried(true)}>
              Crear regla
            </Button>
            <span className={cx('text-body', tried ? 'font-semibold text-danger-soft' : 'text-muted')}>Falta elegir qué cuenta</span>
          </div>
          <Button fullWidth icon="download">
            Ocupa todo el ancho
          </Button>
          <Card level="hero" padding="md" className="flex flex-wrap items-center gap-3">
            <Tag>onBrand</Tag>
            <Button variant="onBrand">Sobre una tarjeta violeta</Button>
            <Button variant="onBrand" icon="play" size="sm">
              Ver
            </Button>
          </Card>
          {/* La acción principal de una pantalla, sobre la portada violeta: verde lleno con el texto blanco y el marco que se mueve (un hilo ámbar que da la vuelta y un brillo blanco que cruza), sólo transform;
              quieto con movimiento reducido. Uno por pantalla. */}
          <Card level="hero" padding="md" className="flex flex-wrap items-center gap-3">
            <Tag>ShineFrame</Tag>
            <ShineFrame>
              <Button variant="primary" color="success" icon="play">
                Jugar ahora
              </Button>
            </ShineFrame>
            <ShineFrame active={false}>
              <Button variant="primary" color="success" icon="play" disabled>
                Quieto
              </Button>
            </ShineFrame>
          </Card>
          {/* Por qué existe `outline`: sobre una tarjeta la lavanda de `secondary` casi no se ve (1,08:1); el borde fino sí, y se enciende en ámbar al apuntarlo. */}
          <Card padding="md" className="flex flex-wrap items-center gap-3">
            <Tag>sobre una tarjeta</Tag>
            <Button variant="secondary" icon="layers">
              secondary
            </Button>
            <Button variant="outline" icon="layers">
              Ver deck (outline)
            </Button>
          </Card>
        </div>
      </Specimen>

      <SpecimenGrid>
        <Specimen title="IconButton" note={<>Un botón sin texto va <b>sin fondo y siempre blanco</b>: el aviso es que se pone <b>ámbar</b> al pasar el mouse y mientras está seleccionado (el único con relleno es <Tag>primary</Tag>, la acción principal de una barra). Siempre con <Tag>aria-label</Tag>. Archivo: <Tag>ui/IconButton.tsx</Tag></>} layout="column">
          {ICON_TONES.map((tone) => (
            <div key={tone} className="flex items-center gap-3">
              <span className="w-16 shrink-0"><Tag>{tone}</Tag></span>
              {SIZES.map((size) => (
                <IconButton key={size} tone={tone} size={size} aria-label={`${tone} ${size}`}>
                  <Icon name="plus" />
                </IconButton>
              ))}
            </div>
          ))}
          <div className="flex items-center gap-3">
            <span className="w-16 shrink-0"><Tag>close</Tag></span>
            <CloseButton aria-label="Cerrar" />
          </div>
          {/* El color de una fila de tier list (el menú de la fila): el elegido, con el aro ámbar y la tilde; el gris oscuro, con la tilde clara y un filo lavanda. */}
          <div className="flex items-center gap-3">
            <span className="w-16 shrink-0"><Tag>swatch</Tag></span>
            {SWATCHES.map((color, index) => (
              <IconButton key={color} tone="swatch" aria-pressed={index !== 1} aria-label={`Color ${color}`} className={cx(labelInk(color), prefersLightText(color) && 'inset-ring inset-ring-tint/50')} style={{ backgroundColor: color }}>
                {index !== 1 ? <Icon name="check" strokeWidth={2.5} /> : null}
              </IconButton>
            ))}
          </div>
        </Specimen>

        {/* La familia de la mesa del duelo: una sola caja para todo lo que se toca en el campo y en la botonera; el estado es siempre el mismo (ámbar = prendido o lo de ahora). */}
        <Specimen
          title="TileButton · la mesa"
          note={<>Todo lo que se toca en la mesa es <b>la misma caja</b> (<Tag>IconButton tone=&quot;tile&quot;</Tag>; con su nombre debajo, <Tag>TileButton</Tag>): ícono blanco, <b>ámbar</b> al apuntarlo y ámbar con el borde ámbar si está prendido o es lo de ahora. Sin rellenos: el violeta lleno es sólo de la acción con texto (Listo, Pasar turno). Archivo: <Tag>ui/IconButton.tsx</Tag></>}
          layout="column"
        >
          <div className="flex flex-wrap items-start gap-1">
            <TileButton label="Automático" aria-pressed="true" aria-label="Automático (prendido)">
              <Icon name="play" />
            </TileButton>
            <TileButton label="Cadena" aria-label="Cadena">
              <Icon name="link" />
            </TileButton>
            <TileButton label="Pasos" aria-pressed="false" aria-label="Pasos">
              <Icon name="list" />
            </TileButton>
            <TileButton label="Opciones" aria-label="Opciones">
              <Icon name="gear" />
            </TileButton>
          </div>
          <div className="flex flex-wrap items-start gap-1">
            {(['DP', 'SP', 'M1', 'BP'] as const).map((short, at) => (
              <TileButton key={short} label={['Draw', 'Standby', 'Main 1', 'Battle'][at]!} aria-label={short} aria-current={at === 0 ? 'true' : undefined} aria-disabled={at === 3 || undefined}>
                <span className="text-micro font-extrabold leading-none">{short}</span>
              </TileButton>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Tag>la fase</Tag>
            <IconButton tone="tile" size="sm" data-active aria-label="Fase de ahora, tu turno" className="text-micro font-extrabold leading-none">
              M1
            </IconButton>
            <IconButton tone="tile" size="sm" disabled aria-label="Fase del rival" className="text-micro font-extrabold leading-none">
              M1
            </IconButton>
            <Tag>+ y deshacer</Tag>
            <IconButton tone="tile" size="sm" aria-label="Ficha">
              <Icon name="plus" />
            </IconButton>
            <IconButton tone="tile" size="sm" disabled aria-label="Deshacer (nada que deshacer)">
              <Icon name="undo" />
            </IconButton>
          </div>
        </Specimen>

        {/* Las teclas de la calculadora de vidas: rectas y llenas, como el teclado de Neuron; la operación elegida, teñida de rojo o verde; el «−» y el «+» de los contadores, llenos de rojo y verde; Reiniciar y Deshacer, sin relleno. */}
        <Specimen
          title="KeyButton · la calculadora de vidas"
          note={<>La tecla de la calculadora (<Tag>KeyButton</Tag>): <b>recta</b>, llena y se hunde al apretarla, sin el rebote de <Tag>Button</Tag>. Toma el tamaño de su celda; el alto (44 px), la letra y el acomodo los pone quien la usa. <Tag>fill</Tag>: <Tag>lavender</Tag> (los dígitos), <Tag>primary</Tag> (la que aplica: «=», Calcular), <Tag>danger</Tag> y <Tag>success</Tag> (los contadores), <Tag>danger-tint</Tag> y <Tag>success-tint</Tag> (la operación elegida, con <Tag>aria-pressed</Tag>: el color va por <Tag>fill</Tag>, nunca por <Tag>className</Tag>) y <Tag>quiet</Tag> (Reiniciar y Deshacer, entre las vidas). Archivo: <Tag>ui/Button.tsx</Tag></>}
          layout="column"
        >
          <div className="grid w-full max-w-xs grid-cols-4 gap-2">
            <KeyButton className="min-h-11 text-lead">Borrar</KeyButton>
            {['7', '8', '9'].map((digit) => (
              <KeyButton key={digit} className="min-h-11 text-title">
                {digit}
              </KeyButton>
            ))}
            <KeyButton fill="primary" className="col-span-4 min-h-11 text-stat" aria-label="Aplicar">
              =
            </KeyButton>
          </div>
          <div className="grid w-full max-w-xs grid-cols-4 gap-2">
            <KeyButton fill="danger-tint" className="min-h-11 text-title" aria-label="Restar (elegida)" aria-pressed>
              −
            </KeyButton>
            <KeyButton className="min-h-11 text-title" aria-label="Sumar" aria-pressed={false}>
              +
            </KeyButton>
            <KeyButton className="min-h-11 text-title" aria-label="Restar" aria-pressed={false}>
              −
            </KeyButton>
            <KeyButton fill="success-tint" className="min-h-11 text-title" aria-label="Sumar (elegida)" aria-pressed>
              +
            </KeyButton>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <KeyButton fill="danger" className="grid min-h-11 min-w-11 place-items-center" aria-label="Contador: menos">
              <Icon name="minus" size={22} strokeWidth={2.4} />
            </KeyButton>
            <KeyButton fill="success" className="grid min-h-11 min-w-11 place-items-center" aria-label="Contador: más">
              <Icon name="plus" size={22} strokeWidth={2.4} />
            </KeyButton>
            <KeyButton fill="danger" disabled className="grid min-h-11 min-w-11 place-items-center" aria-label="Contador: menos (en 0)">
              <Icon name="minus" size={22} strokeWidth={2.4} />
            </KeyButton>
            <KeyButton fill="quiet" className="grid min-h-11 justify-items-center gap-0.5 px-1 py-1 text-tag" aria-label="Reiniciar">
              <Icon name="refresh" size={20} />
              Reiniciar
            </KeyButton>
            <KeyButton fill="quiet" disabled className="grid min-h-11 justify-items-center gap-0.5 px-1 py-1 text-tag" aria-label="Deshacer">
              <Icon name="undo" size={20} />
              Deshacer
            </KeyButton>
          </div>
        </Specimen>

        <Specimen title="Segmented" note={<>Elegir una opción entre pocas. Lo elegido va en <b>violeta</b> con el texto blanco (la tarjeta elegida, <Tag>cards</Tag>, con el borde y el texto ámbar). La excepción es una opción con <Tag>tone</Tag> en la pista: verde o rojo lleno con el texto blanco («Qué es» de una regla, en «Reglas del Lab»). Archivo: <Tag>ui/Segmented.tsx</Tag></>} layout="column">
          <Segmented label="Pista" variant="track" value={track} onChange={setTrack} options={options} />
          <Segmented label="Pastillas" variant="chips" value={chips} onChange={setChips} options={options} />
          {/* Los detalles del turno del Lab (los de antes, «5 cartas · 57%», no entraban en tres tarjetas de esta columna y pisaban el borde de la elegida). */}
          <Segmented label="Tarjetas" variant="cards" value={cards} onChange={setCards} options={options.map((option, at) => ({ ...option, detail: ['5 cartas', '6 cartas', '50/50'][at] }))} />
          <Segmented label="Chico" variant="track" size="sm" value={track} onChange={setTrack} options={options} />
          {/* La lente de Comparar: la elegida dice qué mano mira y las otras su ▲/▼ en verde o rojo (`detailTone`), con las palabras para el lector de pantalla (`detailLabel`). */}
          <Segmented
            label="Con ▲/▼"
            variant="cards"
            value={cards}
            onChange={setCards}
            options={options.map((option, at) => (option.value === cards ? { ...option, detail: ['5 cartas', '6 cartas', '5 y 6 cartas'][at] } : { ...option, detail: ['▲7', '▼2', '='][at], detailTone: (['success', 'danger', undefined] as const)[at], detailLabel: ['7 más con B', '2 menos con B', 'igual en las dos'][at] }))}
          />
          {/* En lista: una opción por renglón con su frase («Volver atrás» de «Seguir en manual»). */}
          <div className="w-full max-w-sm">
            <Segmented label="Lista" variant="list" value={cards} onChange={setCards} options={options.map((option, at) => ({ ...option, detail: ['Invocación Normal: Ash Blossom', 'Invocación Especial: S:P Little Knight', 'Battle Phase'][at] }))} />
          </div>
        </Specimen>

        <Specimen
          title="Segmented que no entra"
          note={<>Si las opciones no entran ni partiendo las etiquetas (cuatro en un celular de 320 px), la pista se desliza de costado con el degradé y las flechas de <Tag>ScrollRow</Tag>; mientras entra, es la de siempre. No hace falta pedirlo: lo mide el componente. Acá, en 244 px y a todo el ancho. Archivos: <Tag>ui/Segmented.tsx</Tag> <Tag>ui/ScrollRow.tsx</Tag></>}
          layout="column"
        >
          <div className="w-61 max-w-full">
            <Segmented label="Qué flota (244 px)" variant="track" value={floating} onChange={setFloating} options={FLOATING} />
          </div>
          <Segmented label="Qué flota" variant="track" value={floating} onChange={setFloating} options={FLOATING} />
        </Specimen>

        <Specimen
          title="SelectChip"
          note={<>Un orden o una región: una elección de fondo que no recorta nada. Muestra su valor y abre el selector del sistema (un <Tag>select</Tag> nativo transparente encima), así que el teclado y el teléfono vienen gratis; se llama «Región: TCG». Pasá el mouse (tinte) o llegá con Tab (foco). Archivo: <Tag>ui/SelectChip.tsx</Tag></>}
          layout="column"
        >
          <div className="flex flex-wrap items-center gap-2">
            <SelectChip label="Región" showLabel value={region} onChange={setRegion} options={REGIONS} />
            <SelectChip label="Orden" icon="sort" value={sort} onChange={setSort} options={SORTS} />
            <SelectChip label="Orden" showLabel icon="sort" value={sort} onChange={setSort} options={SORTS} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SelectChip label="Región" showLabel size="sm" value={region} onChange={setRegion} options={REGIONS} />
            <SelectChip label="Región" showLabel size="sm" disabled value={region} onChange={setRegion} options={REGIONS} />
            <SelectChip label="Si la mano la tiene o no" variant="filled" value={has} onChange={setHas} options={HAS} />
          </div>
        </Specimen>

        <Specimen
          title="Fila de chips y menú ⋯"
          note={<>Como la fila de categorías y los tres puntos de un video de YouTube: los chips en una sola fila que scrollea de costado (`variant="scroll"` dentro de un <Tag>ScrollRow</Tag>, con flechas y degradé donde se corta) y el menú de acciones de segundo plano de una tarjeta. Archivos: <Tag>ui/ScrollRow.tsx</Tag> <Tag>ui/OverflowMenu.tsx</Tag></>}
          layout="column"
        >
          <div className="w-full max-w-md">
            <ScrollRow>
              <Segmented label="Torneo" variant="scroll" value={chips} onChange={setChips} options={[...options, { value: 'ycs', label: 'YCS Paris 2026', count: 18 }, { value: 'wcq', label: 'WCQ Brussels 2026 · Genesys', count: 12 }, { value: 'na', label: 'North American WCQ', count: 1 }]} />
            </ScrollRow>
          </div>
          <OverflowMenu label="Más opciones" items={[{ label: 'Ver deck Elfnote', icon: 'layers', onSelect: () => {} }]} />
        </Specimen>

        <Specimen title="Switch y Stepper" note={<>El interruptor encendido va en ámbar con el pulgar oscuro; <Tag>disabled</Tag>, cuando no se puede usar (el porqué va en el texto de al lado). Archivos: <Tag>ui/Switch.tsx</Tag> <Tag>ui/Stepper.tsx</Tag></>}>
          <Switch label="Interruptor" checked={on} onChange={setOn} />
          <Switch label="Apagado" checked={false} onChange={() => {}} />
          <Switch label="Sin poder usarse" checked={false} disabled onChange={() => {}} />
          <Stepper label="Copias" value={copies} min={0} max={3} onChange={setCopies} />
          <Stepper label="En línea" variant="inline" value={copies} min={0} max={3} onChange={setCopies} />
        </Specimen>

        <Specimen title="Pastillas de selección" note={<><Tag>ChipButton</Tag>, con las clases de <Tag>ui/surfaces.ts</Tag>: <Tag>choice</Tag> (<Tag>choiceChip</Tag>: lavanda; elegida con <Tag>aria-pressed</Tag>, violeta; el alto, el aire y la letra los pone quien la usa: las salidas de «No encontramos cartas», las búsquedas recientes) y <Tag>filter</Tag> (<Tag>filterChip</Tag>: un filtro puesto, violeta, se toca para quitarlo). No rebotan. Archivo: <Tag>ui/Button.tsx</Tag></>}>
          {['a', 'b', 'c'].map((value) => (
            <ChipButton
              key={value}
              aria-pressed={chosen.includes(value)}
              className="min-h-9 px-4 text-body pointer-coarse:min-h-11"
              onClick={() => setChosen((current) => (current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value]))}
            >
              Opción {value.toUpperCase()}
            </ChipButton>
          ))}
          <ChipButton kind="filter">
            Filtro activo
            <Icon name="x" size={12} strokeWidth={2.5} />
          </ChipButton>
        </Specimen>

        {/* El área tocable invisible: sobre una carta (con la lupa de «Ver carta», como la ficha de la mesa) y sobre una carta sola (marcar la del rival, abrir una de su mano). */}
        <Specimen title="HitArea · el área tocable invisible" note={<>Un botón sin dibujo que cubre su caja (<Tag>absolute inset-0</Tag>) sobre el arte de una carta o la miniatura de un video: se ve lo de abajo, o lo que lleve adentro (la lupa de «Ver carta», el ▶ del replay); del botón, sólo el foco. No rebota (achicaría la carta). La capa la pone quien lo usa: sobre un dorso (<Tag>CARD_BACK</Tag>, que va en <Tag>z-1</Tag>) necesita una más alta. Siempre con <Tag>aria-label</Tag>. Probá con Tab. Archivo: <Tag>ui/IconButton.tsx</Tag></>}>
          <span className="relative block aspect-[421/614] w-16 overflow-hidden">
            <span aria-hidden="true" className={CARD_BACK} />
            <HitArea aria-label="Ver carta" title="Ver carta" className="z-2 grid place-items-end justify-items-end p-0.5 text-white" onClick={() => setHit('Ver carta')}>
              <span className="grid size-5 place-items-center border border-border-subtle bg-background/85">
                <Icon name="search" size={12} />
              </span>
            </HitArea>
          </span>
          <span className="relative block aspect-[421/614] w-16 overflow-hidden">
            <span aria-hidden="true" className={CARD_BACK} />
            <HitArea aria-label="Marcar como objetivo" title="Marcar como objetivo" className="z-2 rounded-none" onClick={() => setHit('Marcar como objetivo')} />
          </span>
          {hit ? <Tag>{`Tocaste: ${hit}`}</Tag> : null}
        </Specimen>

        <Specimen title="HitArea flow · el botón de texto sin relleno" layout="column" note={<>El mismo botón sin dibujo, pero en el flujo (<Tag>layout="flow"</Tag>): se ve lo que lleva adentro y, del botón, sólo el foco. No rebota ni suma alto, aire ni hover: los pone quien lo usa, con <b>44 px con el dedo</b>. El título de un replay, contra quién en la barra de Solo, el encabezado que pliega una sección del Lab, una carta de una grilla, el «Borrar» de las recientes. Probá con Tab. Archivo: <Tag>ui/IconButton.tsx</Tag></>}>
          <HitArea layout="flow" className="grid min-h-11 min-w-0 content-start gap-0.5 rounded-tag" onClick={() => setHit('Abrir el replay')}>
            <strong className="line-clamp-2 text-body font-semibold leading-snug text-foreground">Ryzeal vs Maliss · Top 8 del YCS</strong>
            <span className="truncate text-micro text-muted tabular-nums">YCS · 9 dic · 2 decks</span>
          </HitArea>
          <HitArea layout="flow" aria-expanded={false} className="flex min-h-10 items-center justify-between gap-3 pointer-coarse:min-h-11" onClick={() => setHit('Plegar la sección')}>
            <span className="text-body font-semibold text-foreground">Qué robás de cada rol</span>
            <Icon name="chevron-down" size={18} className="shrink-0 text-soft" />
          </HitArea>
          <span className="flex items-center justify-between text-micro font-semibold uppercase tracking-[0.08em] text-soft">
            <span>Recientes</span>
            <HitArea layout="flow" className="rounded-tag px-1 text-micro normal-case tracking-normal text-muted hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:px-3" onClick={() => setHit('Borrar')}>
              Borrar
            </HitArea>
          </span>
        </Specimen>

        <Specimen title="HitArea bare · el botón sin acomodo" layout="column" note={<>El mismo botón sin dibujo y sin acomodo (<Tag>layout="bare"</Tag>): ni capa que cubre ni texto a la izquierda; el texto queda centrado, como en todo botón, y la forma, la posición y el alto los pone quien lo usa (<b>44 px con el dedo</b>). Los lugares de la barra de abajo, las filas centradas de un menú de la mesa, el asa que minimiza el panel del duelo automático. Probá con Tab. Archivo: <Tag>ui/IconButton.tsx</Tag></>}>
          <span className="grid w-56 gap-0.5 rounded-control border border-border bg-surface-raised p-1">
            {['Invocar de modo normal', 'Colocar'].map((label) => (
              <HitArea key={label} layout="bare" className="block min-h-11 w-full rounded-tag px-2 py-1.5 text-body font-medium text-foreground text-balance transition-[background-color,box-shadow] duration-100 hover:bg-tint/12 focus-visible:bg-tint/12" onClick={() => setHit(label)}>
                {label}
              </HitArea>
            ))}
          </span>
          <span className="relative block h-11 w-56 rounded-control bg-surface-raised">
            <HitArea layout="bare" aria-label="Minimizar" title="Minimizar" className="absolute left-1/2 top-0 grid h-11 w-16 -translate-x-1/2 content-start justify-items-center pt-0.5" onClick={() => setHit('Minimizar')}>
              <span aria-hidden="true" className="h-1 w-10 bg-muted/50" />
            </HitArea>
          </span>
        </Specimen>

        <Specimen title="Fila elegida y «+» por fila" layout="column" note={<>Clases de <Tag>ui/surfaces.ts</Tag> para las listas de resultados: <Tag>listItemSelected</Tag> (la fila elegida —el resultado que se ve en la vista previa del builder, la impresión del zoom—: un aro ámbar por dentro sobre el velo violeta) y <Tag>rowAddButton</Tag> (el «+» que se repite en cada fila: no es la principal, así que va oscuro con el ícono blanco y se enciende en ámbar al apuntarlo o con el foco; recién agregada, verde). Archivos: <Tag>search/DesktopSearchPanel.tsx</Tag> <Tag>search/MobileCardSearch.tsx</Tag> <Tag>card-detail/PrintingMenu.tsx</Tag></>}>
          <div className="grid w-full max-w-sm gap-1">
            {SEARCH_ROWS.map(({ name, note, state }) => (
              <div key={name} className={cx('flex items-center gap-3 rounded-control p-2 transition-colors duration-150', state === 'chosen' ? listItemSelected : 'hover:bg-tint/7')}>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <strong className="truncate text-body font-semibold text-foreground">{name}</strong>
                  <span className="text-micro text-muted">{note}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Agregar ${name} al deck`}
                  className={cx('grid size-11 shrink-0 place-items-center rounded-full border transition-[color,border-color,background-color] duration-150 focus-visible:outline-none focus-visible:shadow-focus', state === 'added' ? 'border-success/70 bg-success/25 text-success-soft' : rowAddButton)}
                >
                  <Icon name={state === 'added' ? 'check' : 'plus'} strokeWidth={2} />
                </button>
              </div>
            ))}
          </div>
        </Specimen>

        <Specimen title="Botón flotante" note={<>El de la práctica y el de la calculadora de LP: se arrastra y se pega al borde. Archivo: <Tag>ui/DraggableFab.tsx</Tag></>}>
          <Button size="sm" onClick={() => setFab((current) => !current)}>
            {fab ? 'Ocultar el botón' : 'Mostrarlo en la página'}
          </Button>
          {fab ? (
            <DraggableFab label="Botón de prueba" storageKey="ygo-lab:playground-fab" onClick={() => setFab(false)}>
              <Icon name="hand" size={24} strokeWidth={1.8} />
            </DraggableFab>
          ) : null}
        </Specimen>
      </SpecimenGrid>

      <Specimen
        title="FilterChips"
        layout="column"
        note={
          <>
            La fila de chips para filtrar, en píldoras: el que apaga los filtros («Todos») y uno por valor con su cuenta; con el dedo miden 44 px y la fila de arriba (<Tag>scroll</Tag>, en un <Tag>ScrollRow</Tag>) deja asomar el siguiente. Lo elegido va en <b>violeta</b> con el texto blanco, igual que un filtro
            puesto (<Tag>filterChip</Tag>, el primero de la fila de arriba); uno sin elementos queda apagado en su lugar. El mouse y el teclado muestran el hover y el foco.
            Archivo: <Tag>ui/FilterChips.tsx</Tag>
          </>
        }
      >
        {/* Arriba, «Todos» elegido (variante `scroll`, como los decks de torneo); abajo, una rareza elegida entre varias (variante `wrap`, como Expansiones). */}
        <div className="w-full max-w-2xl">
          <ScrollRow>
            <ChipButton kind="filter" className="shrink-0">
              <span className="truncate">Ash Blossom & Joyous Spring</span>
              <Icon name="x" size={12} strokeWidth={2.2} />
            </ChipButton>
            <FilterChips
              variant="scroll"
              label="Puesto"
              all="Todos"
              allActive={placements.length === 0}
              onAll={() => setPlacements([])}
              chips={PLACEMENTS.map(({ name, count }) => ({
                key: name,
                name,
                count,
                active: placements.includes(name),
                disabled: count === 0,
                onToggle: () => setPlacements((current) => (current.includes(name) ? current.filter((entry) => entry !== name) : [...current, name])),
              }))}
            />
          </ScrollRow>
        </div>
        <FilterChips
          label="Rareza"
          all="Todas"
          allActive={rarity === null}
          onAll={() => setRarity(null)}
          chips={RARITIES.map(({ name, count }) => ({ key: name, name, count, active: rarity === name, disabled: count === 0, onToggle: () => setRarity((current) => (current === name ? null : name)) }))}
        />
      </Specimen>

      <Specimen title="Badge" layout="column" note={<>Estado, conteo o tipo. El color significa algo: <Tag>brand</Tag> lo tuyo · <Tag>success</Tag> bien · <Tag>warning</Tag> ojo · <Tag>danger</Tag> mal · <Tag>info</Tag> dato. Archivo: <Tag>ui/Badge.tsx</Tag></>}>
        {(['pill', 'tag'] as const).map((shape) => (
          <div key={shape} className="flex flex-wrap items-center gap-2">
            <span className="w-16 shrink-0"><Tag>{shape}</Tag></span>
            {TONES.map((tone) => (
              <Badge key={tone} tone={tone} shape={shape} dot>
                {tone}
              </Badge>
            ))}
            <Badge tone="brand" shape={shape} icon="tag">
              Con ícono
            </Badge>
            <Badge tone="success" size="sm" shape={shape}>
              sm
            </Badge>
          </div>
        ))}
        {/* `onImage`: sobre una foto (la portada de un deck de torneo) el tinte de un tono no se lee; va el fondo oscuro casi opaco. */}
        <div className="flex flex-wrap items-center gap-2">
          <Tag>onImage</Tag>
          <span className="relative block h-16 w-28 overflow-hidden rounded-tag">
            <span aria-hidden="true" className={CARD_BACK} />
            <span className="absolute right-1.5 top-1.5 z-2">
              <Badge onImage icon="play" size="sm">
                2
              </Badge>
            </span>
          </span>
        </div>
        {/* `solid`: lleno con el texto blanco, sólo verde, rojo y violeta (la etiqueta Salida / Problema de una regla, del color de su opción en «Qué es»; la «Mano» de una carta para elegir). */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 shrink-0"><Tag>solid</Tag></span>
          <Badge tone="success" shape="tag" size="sm" solid>
            Salida
          </Badge>
          <Badge tone="danger" shape="tag" size="sm" solid>
            Problema
          </Badge>
          <Badge tone="success" solid>
            success
          </Badge>
          <Badge tone="danger" solid>
            danger
          </Badge>
          <Badge tone="brand" shape="tag" size="sm" icon="hand" solid>
            Mano
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 shrink-0"><Tag>copias</Tag></span>
          <CopiesBadge copies={1} />
          <CopiesBadge copies={3} />
        </div>
        {/* `rgb`: un color de afuera de los tonos; el chip de cada jugada en la lista de pasos lleva el de su destello en la mesa (el texto del rojo, más claro: `textRgb`). */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 shrink-0"><Tag>rgb</Tag></span>
          {(Object.keys(FX_RGB) as FxTone[]).map((fx) => (
            <Badge key={fx} size="sm" shape="tag" rgb={FX_RGB[fx]} textRgb={FX_TEXT_RGB[fx]}>
              {fx}
            </Badge>
          ))}
        </div>
      </Specimen>
    </div>
  )
}
