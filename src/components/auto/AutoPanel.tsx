import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { distinctLabels, shortPlayLabel } from '../../app/auto/ask-ui'
import { cardTypeLabel, frameKindOf, frameTextClass } from '../../app/card-frame'
import { printedBadge } from '../../app/field-stats'
import { useMatMenus } from '../../app/mat-menus'
import { useDraggableOffset } from '../../app/use-draggable-offset'
import { useFocusTrap } from '../../app/use-focus-trap'
import { DESKTOP_DECK_BUILDER_MEDIA_QUERY, useMediaQuery } from '../../app/use-media-query'
import { useEscapeKey } from '../../app/use-overlay'
import { useEnter, useLeaving, usePresence } from '../../app/use-presence'
import { useFoldMotion } from '../../app/use-fold-motion'
import { useSwipeFold } from '../../app/use-swipe-fold'
import { t } from '../../i18n'
import type { ApiCardReference } from '../../types'
import { CardArt } from '../CardArt'
import { CardEffectText } from '../card-detail/CardEffectText'
import { GHOST_CLICK_MS, LayerBackContext, type MenuItem } from '../probability/MatDialogs'
import { levelText } from '../probability/MatFx'
import { CARD_BACK } from '../probability/practice-styles'
import { Badge } from '../ui/Badge'
import { useSheetHost } from '../ui/BottomSheet'
import { Button } from '../ui/Button'
import { cx } from '../ui/cx'
import { Icon } from '../ui/Icon'
import { CloseButton, HitArea, IconButton } from '../ui/IconButton'

/** `docked`: apoyado abajo, sobre tu mano (el celular). `floating`: la ventana que se arrastra y se estira (el escritorio, desde 1101 px; en el celular con «Menús flotantes»). Sin decirlo, según el ancho y esa preferencia. */
type AutoPanelVariant = 'docked' | 'floating'

/**
 * Dónde recuerda cada ventana su lugar y su tamaño: las preguntas comparten una (la próxima sale donde quedó la anterior); la ficha de una carta, la suya; las del catálogo (`playground`), otra,
 * así probarlas no corre las de la mesa.
 */
const OWN_PLACE = new Set(['card', 'playground', 'options'])
export const autoWindowKey = (kind: string) => `ygo-lab:auto-window:v1:${OWN_PLACE.has(kind) ? kind : 'ask'}`
/** El lugar de la ventana en el celular: aparte del de escritorio (otra pantalla, otras medidas). */
const onPhone = (key: string) => `${key}:phone`
/**
 * Lo más chica que se deja estirar una ventana; lo más grande, la pantalla. El mínimo alcanza para la barra (44), la cabeza de la ficha (64: la miniatura), la fila de botones entera en **un** renglón
 * (44; dos botones de `min-w-32` y su aire piden 18 rem) y los márgenes (12; con el dedo 28 abajo: por eso el celular pide 200 y el escritorio, 186: lo que mide al abrir, así achicar nunca la corre: lo que no entra es el contenido, que se desplaza, y los botones nunca quedan fuera del marco.
 */
const WINDOW_MIN = { width: 420, height: 186 }
/** En el celular (390 px de pantalla; la ventana sale de 19 rem) dos botones largos («Colocar» e «Invocación Normal») no entran en un renglón: el alto mínimo alcanza para dos filas, así ninguna queda fuera del marco. */
const WINDOW_MIN_PHONE = { width: 296, height: 256 }
const ARROW_KEYS: Record<string, readonly [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
const WINDOW_KEYS = 'ArrowUp ArrowDown ArrowLeft ArrowRight Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight Enter'

/**
 * Los botones de la fila de abajo (B-01 a B-04): la principal y las que hacen algo llevan esto (en el celular se reparten el ancho; en la ventana, a su ancho y a la derecha). Lo que descarta
 * (`tertiary`) va sin esto, a su ancho y a la izquierda. Todos `size="md"` (44 px) y en un renglón (lo pone la fila).
 */
const PANEL_MAIN = 'flex-1 group-data-[auto-panel=floating]/panel:min-w-32 group-data-[auto-panel=floating]/panel:flex-none'
/**
 * El color de la principal de los menús del duelo (Gastón, 2026-11-12): lima (`info`) con letras oscuras (`info-foreground`: carbón; con Índigo, el ámbar con su violeta casi negro). Vive acá, en un solo
 * lugar, y no toca el `primary` del resto de la app (los `!` ganan al relleno de `Button`). Al apuntarlo se aclara (`info-soft`), apretado vuelve al lima, y apagado es el mismo botón sin relleno:
 * el borde y el texto en lima tenue, del mismo alto (el borde va adentro), que se lee apagado y no como un bloque opaco (el 40 % de opacidad de siempre dejaría el lima y su texto ilegibles).
 */
export const PANEL_LIME = 'border border-transparent bg-info! text-info-foreground! hover:bg-info-soft! active:bg-info! disabled:border-info/40! disabled:bg-transparent! disabled:text-info/60! disabled:opacity-100!'
/** La principal de la fila de abajo: `PANEL_MAIN` (ancho y lugar) con el color de los menús (`PANEL_LIME`). */
export const PANEL_PRIMARY = `${PANEL_MAIN} ${PANEL_LIME}`
/** En la ventana de escritorio, la pestaña o el chip del lugar de una carta va sobre su arte, abajo a la izquierda (quien la lleva es `relative`): la carta no crece de alto por él. */
const ON_ART = 'group-data-[window]/panel:absolute group-data-[window]/panel:bottom-1 group-data-[window]/panel:left-0.5 group-data-[window]/panel:z-1'
/** La pestaña neutra (sin relleno propio) sobre el arte: opaca, así se lee encima de la imagen. */
export const ON_ART_TAG = `${ON_ART} group-data-[window]/panel:bg-background`
/**
 * La fila de abajo: un renglón, la principal al final (a la derecha); en la ventana, todo a la derecha y pegada al borde de abajo (`mt-auto`: estirada, el aire queda entre el contenido y ella). Con
 * el dedo, la esquina de estirar (36 px) va a la derecha de los botones, no debajo: sin un renglón vacío al pie.
 * Si no entran en un renglón, bajan de renglón: la principal (la última) queda siempre abajo a la derecha. Lo que sobra a la izquierda («Seguir en modo manual») sube a su propio renglón con una
 * consulta a la ventana (`@container`), en `AskPrompt`.
 */
const WRAP_RIGHT = 'group-data-[auto-panel=floating]/panel:flex-wrap group-data-[auto-panel=floating]/panel:justify-end'
const ACTIONS = `flex min-w-0 shrink-0 items-center gap-2 *:whitespace-nowrap group-data-[auto-panel=floating]/panel:mt-auto ${WRAP_RIGHT} group-data-[auto-panel=floating]/panel:pointer-coarse:pr-7`

/**
 * La carta de la que habla un cartel, al medio (un sí o no de un efecto, la posición): del tamaño de las de la bandeja (`--desk-card` en la ventana, que crece con ella), con la pestaña de su lugar
 * sobre el arte y, si se toca, «Ver carta».
 */
export function PanelCard({ name, art, place, onInspect }: { name: string; art: string | null; place?: string; onInspect?: (rect: DOMRect) => void }) {
  return (
    <span data-panel-card="" className="relative grid w-14 justify-items-center gap-1 group-data-[auto-panel=floating]/panel:w-18 group-data-[window]/panel:w-(--desk-card)!">
      {place ? (
        <Badge size="sm" shape="tag" className={cx('max-w-full justify-self-start', ON_ART_TAG)}>
          {place}
        </Badge>
      ) : null}
      <span className="relative block aspect-[421/614] w-full overflow-hidden bg-input">
        <CardArt remoteUrl={art} name={name} className="block h-full w-full object-cover" />
        {onInspect ? <HitArea aria-label={t('practice.dialog.viewCard')} title={t('practice.dialog.viewCard')} onClick={(event) => onInspect(event.currentTarget.getBoundingClientRect())} /> : null}
      </span>
    </span>
  )
}

interface AutoPanelProps {
  /** `data-prompt`: qué cartel es (la mesa y las pruebas lo buscan por esto). */
  kind: string
  /** La pregunta, en texto: el título, la tira minimizada y su nombre accesible. */
  label: string
  /** La tira minimizada, en un renglón, en lugar de `label` cuando éste es largo: la forma corta de la pregunta (si no entra, se corta lo que ella lleva, nunca la pregunta: `StripText`). `label` sigue siendo su nombre accesible. */
  strip?: ReactNode
  /** El `id` del título (el `h2` con `label`), para que quien lo arma lo nombre junto con otra cosa (`labelledBy`). */
  titleId?: string
  /** En lugar del título (la ficha de una carta): quien lo pasa nombra el cartel con `labelledBy`. En la ventana de escritorio va debajo de la barra, que igual lleva `label`. */
  head?: ReactNode
  /** Arriba de la pregunta, chico: de qué carta es (`AskWhy`) o qué pasó. */
  top?: ReactNode
  /** A la derecha del título (el contador «2 de 3», el modo de respuesta en escritorio): no suma un renglón. */
  aside?: ReactNode
  /** La bandeja de cartas o las opciones: lo único que se desplaza si no entra. */
  children?: ReactNode
  /** Los botones de abajo (lo que descarta a la izquierda, sin caja; la principal a la derecha, con `PANEL_MAIN`): también en la tira minimizada. */
  actions?: ReactNode
  /** Al abrirse, el foco va a esto (un selector adentro). */
  focus?: string
  /** Escape lo minimiza (sólo si Escape no hace otra cosa: en una cadena es «No responder»). */
  escape?: boolean
  /** dialog (por defecto); group, la banda que no se lleva el foco de la mesa; region, la ficha de una carta (como la hoja de la mesa manual). */
  role?: 'dialog' | 'group' | 'region'
  labelledBy?: string
  describedBy?: string
  /** Se cierra (la ficha de una carta): la X, Escape y tocar afuera; el foco queda adentro y vuelve a lo que lo tenía. Sin esto, hay que contestar: sólo se minimiza. */
  onDismiss?: () => void
  /** Lo que este cartel tapa en el celular (el visor de una pila bajo la ficha): arriba, «‹ GY · 2», que lo cierra y lo deja a la vista. Una pregunta lo lee de `LayerBackContext`, sin botón. */
  crumb?: { label: string; onBack: () => void }
  variant?: AutoPanelVariant
  /** Opciones: lleva más filas que una pregunta, así que puede subir hasta la mitad de la pantalla (en escritorio, todo el alto de la columna de la mesa; tapa el campo, que no se corre) en vez de quedarse sobre tu mano. */
  tall?: boolean
  /**
   * La ficha de una carta en el celular (`AutoCardSheet`; Gastón, 2026-12-13): una hoja baja pegada abajo que sale **cerrada**, con esto (la miniatura y el nombre) y «⌃ detalle» arriba de la fila
   * de botones; tocarla o deslizarla hacia arriba la **abre** con `head` entero (la carta grande y su texto), y hacia abajo vuelve a cerrarla; cerrada, hacia abajo o tocar afuera la cierra
   * (`onDismiss`). Sin barra, sin minimizar a una tira y sin la X a la vista (con el teclado, Escape o el botón de cerrar que aparece al enfocarlo). Los botones no se mueven entre los dos estados
   * ni en el pase: lo que sube y baja es sólo el detalle, por detrás de la fila (Gastón: «los botones de acción del menú deben estar siempre visibles»).
   */
  peek?: ReactNode
  /** Con `peek`, sale abierta (sólo el catálogo, para ver los dos estados lado a lado). */
  peekOpen?: boolean
  className?: string
}

/**
 * El cascarón de los carteles del duelo automático (la pregunta, la bandeja, las opciones y la ficha de una carta): **texto arriba, bandeja si hay, botones abajo**, apoyado sobre tu mano desde
 * abajo y con techo en el borde de abajo de la línea (`data-duel-line`): nunca empuja ni tapa el campo (va en un portal `fixed`; la mesa no se entera). Mide lo de su contenido (sin alto fijo):
 * 8 px entre grupos y la pregunta en `text-body`; fondo opaco, sin desenfoque, y esquinas rectas (`mat-square`). Sin cabecera de fase ni de turno ni flecha de bajar (cada dato, una vez): se
 * baja arrastrando el asa de arriba (o tocándola: es un botón, «Minimizar»; o Escape con `escape`) y queda una tira con la pregunta y sus botones que **se sube tocándola entera**; nunca se
 * cierra solo.
 * En escritorio (`floating`) es una ventana apaisada, abajo y centrada en la columna de la mesa (`--mat-x`), apoyada sobre tu mano sin tapar el campo (su techo es `data-duel-line`), con el
 * ancho de tu mano sin pisar tu chapa ni la botonera (`--window-w`). Su barra violeta lleva la pregunta (el `h2`, en un renglón) y el contador, y es el asa (`useDraggableOffset`: se lleva con
 * el mouse; enfocada, flechas, Alt + flechas la estiran, Enter o doble clic la vuelven a su lugar y su tamaño); se estira del borde derecho, del de abajo y de la esquina. Con `side`, las cartas
 * del tamaño de las de tu mano (`--desk-card`, sin pasar el alto que queda bajo el campo) y los botones en la misma fila, abajo a la derecha. Lugar y tamaño se recuerdan por tipo
 * (`autoWindowKey`). Va dentro de un `Presence` (así sale al contestarse).
 */
export function AutoPanel({ kind, label, titleId: givenId, strip, head, top, aside, children, actions, focus, escape = false, role = 'dialog', labelledBy, describedBy, onDismiss, crumb, variant, tall = false, peek, peekOpen = false, className }: AutoPanelProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const ownId = useId()
  const titleId = givenId ?? ownId
  const leaving = useLeaving()
  const host = useSheetHost()
  // En un marco del catálogo (`SheetHost phone`), en su lugar: ni portal ni `fixed`.
  const inline = host?.phone === true
  const desktop = useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY) && host?.phone !== true
  // «Menús flotantes» (Opciones): la ventana también en el celular, con el dedo. En un marco del catálogo no vale.
  const menus = useMatMenus()
  const floating = variant === 'floating' || (variant === undefined && (desktop || (menus === 'floating' && !inline)))
  const phoneWindow = floating && !desktop && !inline
  // La ventana de escritorio (también la del catálogo): las cartas al medio y los botones a su lado. La del celular, en columna; las dos llevan la pregunta en la barra (`data-window`).
  const desk = floating && !phoneWindow
  const saved = useContext(LayerBackContext)
  // La ficha del celular (`peek`): «minimizada» es cerrada (baja, con la fila de botones) y abierta es con la carta entera.
  const sheet = peek !== undefined && !floating
  const [minimized, setMinimized] = useState(sheet && !peekOpen)
  // El techo: el borde de abajo de la línea (el del campo); sin línea, la mitad de la pantalla. Opciones (`tall`): en escritorio, el borde de arriba de la columna de la mesa; en el celular, la
  // mitad. En la ventana de escritorio, además, el ancho de fábrica (`--window-w`) y el de la carta de tu mano (`--hand-card`). Se mide al abrir y al cambiar el tamaño de la ventana, antes de
  // que `useDraggableOffset` acote el lugar y el tamaño guardados (la ventana del celular los acota a su marco, que se mide acá).
  useLayoutEffect(() => {
    const root = ref.current

    if (!root || inline) return
    // La ventana del celular escribe el techo y el piso en su marco (`frame`, que los hereda a ella): con ellos el marco es lo que la ventana puede ocupar.
    const holder = phoneWindow && root.parentElement ? root.parentElement : root
    const set = (name: string, value: string) => {
      if (holder.style.getPropertyValue(name) !== value) holder.style.setProperty(name, value)
    }
    const place = () => {
      const line = document.querySelector('[data-duel-line]')
      // La ventana (celular y escritorio) puede subir sobre el campo lo que necesite para mostrar su contenido entero (Gastón, 2026-11-12: «nada escondido»): su techo es el borde de arriba de la mesa.
      // La hoja acoplada también (a 360×740 recortaba 21 px la carta de «¿Respondés?»): mide su contenido, así que sólo sube lo que le hace falta. Opciones en la hoja, hasta la mitad.
      const edge = tall && !floating ? undefined : line?.parentElement?.getBoundingClientRect().top

      set('--panel-ceiling', edge === undefined ? '50dvh' : `${Math.max(0, Math.round(edge))}px`)
      // Y su piso, 8 px arriba de tu chapa y de la botonera (↶ ≡ ⚙): nunca las tapa.
      if (phoneWindow) {
        const tops = [...document.querySelectorAll('[data-life-badge], [data-mat-tools]')].map((node) => node.getBoundingClientRect()).filter((box) => box.width && box.top > window.innerHeight / 2).map((box) => box.top)

        set('--panel-floor', tops.length ? `${Math.max(0, Math.round(window.innerHeight - Math.min(...tops) + 8))}px` : '0px')
      }
      const hand = desk && !tall ? document.querySelector('[data-drop="hand"]') : null
      const cards = hand ? [...hand.querySelectorAll('[data-card-id]')].map((card) => card.getBoundingClientRect().width).filter(Boolean) : []

      if (!hand || !line) return
      const box = hand.getBoundingClientRect()
      const mid = box.left + box.width / 2
      const floor = line.getBoundingClientRect().bottom
      // El ancho de tu mano, parejo a los dos lados de su centro, hasta 8 px antes de tu chapa y de la botonera si están abajo, junto a ella.
      const half = [...document.querySelectorAll('[data-life-badge], [data-mat-tools]')].reduce((room, node) => {
        const near = node.getBoundingClientRect()

        return !near.width || near.bottom <= floor ? room : near.right <= mid ? Math.min(room, mid - near.right - 8) : near.left >= mid ? Math.min(room, near.left - mid - 8) : room
      }, box.width / 2)

      set('--window-w', `${Math.max(WINDOW_MIN.width, Math.floor(half * 2))}px`)
      // La menos girada del abanico mide lo que mide una carta.
      if (cards.length) set('--hand-card', `${Math.round(Math.min(...cards))}px`)
    }

    // La pregunta que no entra en los dos renglones de la barra ensancha la ventana de fábrica (en proporción a lo que le falta; estirada a mano, manda lo suyo).
    const widen = () => {
      const title = root.querySelector('[data-window-bar] h2')

      if (!desk || root.style.width || !title || title.scrollHeight <= title.clientHeight + 1) return
      set('--window-w', `${Math.min(window.innerWidth - 32, Math.ceil((root.offsetWidth * title.scrollHeight) / title.clientHeight) + 24)}px`)
    }
    const fit = () => {
      place()
      widen()
    }

    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [inline, minimized, tall, desk, phoneWindow, floating])
  // En la ventana, lo que mide la fila de botones (`--actions-h`): angosta, baja de renglón (en el celular, tres jugadas no entran en uno), y lo que crece con el alto (la miniatura de la
  // ficha) se lo descuenta; si no, la carta pasaba por debajo de los botones y quedaba cortada.
  const rowRef = useRef<HTMLDivElement | null>(null)
  const hasRow = Boolean(actions)
  useLayoutEffect(() => {
    const root = ref.current
    const row = rowRef.current

    if (!floating || !root || !row) return
    const write = () => root.style.setProperty('--actions-h', `${row.offsetHeight}px`)

    write()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(write)

    observer?.observe(row)
    return () => observer?.disconnect()
  }, [floating, minimized, hasRow])
  // La ventana se lleva de la barra y se estira del borde y la esquina; posición y tamaño, por tipo (`autoWindowKey`). En la mesa se centra con su `translate`: el corrimiento va en `--drag-x/y`.
  const move = useDraggableOffset(phoneWindow ? onPhone(autoWindowKey(kind)) : autoWindowKey(inline ? 'playground' : kind), ref, floating, !inline, phoneWindow ? WINDOW_MIN_PHONE : WINDOW_MIN, true, true)
  // La ficha del celular: lo que se abre y se cierra es sólo su detalle (lo de arriba de la fila de botones); la fila queda quieta, pegada abajo, también en el pase.
  const detailRef = useRef<HTMLDivElement | null>(null)
  // Minimizar y abrir sin saltos: baja hasta la tira y recién ahí se minimiza; abierto, sube desde la tira. En el marco del catálogo (en el flujo, sin apoyarse abajo), como siempre. En la ficha
  // del celular se mueve el detalle, que pasa por detrás de la fila de botones; la hoja entera sólo vuelve a su lugar si se la soltó cerca al deslizarla para cerrarla (`slide`).
  const fold = useFoldMotion(sheet ? detailRef : ref, minimized)
  const slide = useFoldMotion(ref, minimized)
  // Entra con `motion`: la ventana crece como un modal; apoyado abajo, sube desde el borde.
  const panelEnter = useEnter(floating ? 'dialog-enter' : 'sheet-up', ref)
  const dragged = useRef(0)
  // Con el dedo, la franja de arriba sigue al dedo hacia abajo (corriendo su `translate`, sin redibujar) y, soltada lejos, lo minimiza; soltada cerca, vuelve deslizándose. Minimizado, la tira hacia arriba lo abre.
  const follow = (dy: number | null) => {
    const moving = sheet ? detailRef.current : ref.current

    if (moving) moving.style.translate = dy === null ? '' : `${desktop && !sheet ? '-50%' : '0'} ${dy}px`
    if (dy === null) fold.settle(dragged.current)
    dragged.current = dy ?? 0
  }
  // Lo que queda a la vista minimizado: la tira del celular (44 px y su aire) o, en la ventana, la barra y la fila de botones. Si queda corrida unos px, la tira se acomoda sola.
  // Lo que mide el detalle de la ficha cerrada: hasta ahí baja al cerrarse (deslizándose, y recién al llegar cambia).
  const closedHeight = useRef(84)
  useLayoutEffect(() => {
    if (sheet && minimized && detailRef.current?.offsetHeight) closedHeight.current = detailRef.current.offsetHeight
  }, [sheet, minimized])
  const minimize = (from = 0) => (inline ? setMinimized(true) : fold.fold(() => setMinimized(true), (panel) => panel.offsetHeight - (sheet ? closedHeight.current : floating ? 44 + (actions ? 52 : 0) : 52), from))
  const restore = () => (inline ? setMinimized(false) : fold.raise(() => setMinimized(false)))
  // Abrir y cerrar la ficha con «detalle» deja el foco en él (al salir, en la primera jugada: `focus`).
  const toggled = useRef(false)
  const expand = () => {
    toggled.current = true
    restore()
  }
  const collapse = (from = 0) => {
    toggled.current = true
    minimize(from)
  }
  const dismissible = Boolean(onDismiss) && !leaving
  const openedAt = useRef(0)

  useEscapeKey(() => (onDismiss ? onDismiss() : minimize()), (dismissible || escape) && (!minimized || sheet) && !leaving)
  useFocusTrap(ref, dismissible && (!minimized || sheet) && !inline)

  // Al abrir (y al reabrirlo), el foco va a lo que se decide; minimizado, a la tira que lo sube. La ficha del celular, al abrirla o cerrarla, a su «detalle». Sin desplazar la página.
  useEffect(() => {
    const target = sheet && toggled.current ? '[data-panel-toggle]' : minimized && !sheet ? '[data-panel-show]' : (focus ?? '[data-panel-grip], [data-window-bar]')

    ref.current?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
  }, [minimized, focus, sheet])

  // Lo que lo cierra tocando afuera: el toque fantasma del celular (el clic que sigue al dedo que abrió la ficha) no cuenta.
  useEffect(() => {
    openedAt.current = performance.now()
  }, [])

  const attrs = {
    role,
    // Minimizado, su nombre es la pregunta corta de la tira (lo que lo nombraba abierto ya no está). La ficha del celular lleva su nombre en los dos estados.
    ...(minimized && !sheet ? { 'aria-label': label } : { 'aria-labelledby': labelledBy ?? titleId, ...(describedBy ? { 'aria-describedby': describedBy } : {}) }),
    'data-prompt': kind,
    'data-auto-panel': floating ? 'floating' : 'docked',
    // La ventana (la de escritorio y la del celular): lo que va distinto adentro se apoya en esto (`group-data-[window]/panel:`): la pregunta en la barra, el lugar sobre el arte.
    ...(floating ? { 'data-window': '' } : {}),
    // `data-lowered`: el mismo estado con el nombre de las hojas del celular (lo leen la mesa y sus pruebas).
    ...(minimized && !sheet ? { 'data-minimized': '', 'data-lowered': '' } : {}),
    // La ficha del celular: cerrada (baja, sobre tu mano) o abierta (la carta entera).
    ...(sheet ? { 'data-sheet': minimized ? 'closed' : 'open' } : {}),
  }
  const place = inline
    ? 'relative mx-auto w-full max-w-155 border border-primary/60'
    : cx(
      // En la tableta (hasta 1100 px), de ancho máximo razonable y centrada (el celular, hasta 619 px, la lleva a todo el ancho).
      'fixed inset-x-0 bottom-0 z-[130] mx-auto max-w-155 min-[640px]:border-x max-h-[calc(100dvh-var(--panel-ceiling,50dvh))] border-t border-primary/60 shadow-overlay',
      // Una sola hoja abajo en el celular: lo que abrís con una pregunta abierta (la ficha, el visor de una pila) va encima y la esconde sin cerrarla; al cerrarlo, vuelve. Lo que ya estaba
      // abierto cuando llegó la pregunta, al revés, queda guardado debajo de ella (`PracticeMat`).
      !onDismiss && 'in-[body:has(>[data-auto-panel=docked][data-prompt=card],[data-pile-sheet]:not([hidden]))]:hidden',
    )
  // La hoja sube desde abajo, de su borde (`sheet-up`); la ventana crece desde el centro (`dialog-enter`).
  const surface = 'group/panel mat-square pointer-events-auto bg-card-background text-body text-foreground'
  // El aire de abajo de la hoja, apoyada en el borde: el suyo más el área segura, en una sola clase (dos `pb-*` sueltas se pisaban y la fila de botones quedaba al ras del borde).
  const fixedDock = !inline

  // La ventana del escritorio: apoyada sobre tu mano y centrada en la columna de la mesa como el cartel de siempre (no empuja ni tapa el campo al abrirse); corrida, flota encima de lo que haya.
  const windowPlace = inline
    ? 'relative w-[min(30rem,100%)] border border-primary'
    : cx(
      'fixed left-[var(--mat-x,50%)] z-[130] translate-x-[calc(var(--drag-x,0px)-50%)] translate-y-[var(--drag-y,0px)] border border-primary shadow-overlay',
      // En el celular, sobre tu chapa y la botonera (`--panel-floor`), casi del ancho de la pantalla: la ficha con dos jugadas en un renglón y cuatro cartas a la vista.
      phoneWindow ? 'bottom-[var(--panel-floor,0px)] max-h-[calc(100dvh-var(--panel-ceiling,50dvh)-var(--panel-floor,0px))] w-[min(24rem,calc(100vw-1rem))]' : 'bottom-0 max-h-[calc(100dvh-var(--panel-ceiling,50dvh))] w-[min(var(--window-w,30rem),var(--mat-w,100vw))]',
    )
  /**
   * El ancho de una carta en la ventana: crece y se achica con ella (Gastón, 2026-11-12: «el contenido debe crecer cuando agrando o achico el menu»), sin JavaScript por cuadro:
   * - `--fit-h`: lo que deja el alto (el de la ventana estirada, `--win-h`, o el que tiene hasta su techo) menos la barra de dos renglones, la línea de qué carta es, los botones, el aire y los bordes (10,5 rem).
   * - `--card-cap`: de fábrica, la carta de tu mano (`--hand-card`); estirada, hasta 11 rem (`--win-h` × 1000 sólo dice si hay un alto puesto).
   * - `--desk-card`: una sola carta (`PanelCard`), entre 4 rem y el tope, sin pasar el ancho (`cqw` de la ventana, que es `@container`). La bandeja (`TRAY`) reparte el ancho entre sus cartas.
   */
  const cardScale =
    '@container [--fit-h:calc((var(--win-h,calc(100dvh_-_var(--panel-ceiling,50dvh)_-_var(--panel-floor,0px)))_-_10.5rem)*421/614)] [--card-cap:min(11rem,max(var(--hand-card,5.5rem),calc(var(--win-h,0px)*1000)))] [--desk-card:clamp(4rem,min(calc(100cqw_-_1.5rem),var(--fit-h)),var(--card-cap))]'
  const windowSurface = cx('group/panel mat-square pointer-events-auto bg-card-background text-body text-foreground', cardScale)
  /** Con la barra enfocada: las flechas la mueven 16 px (Mayús: 64), Alt + flechas la estiran y Enter la vuelve a su lugar y su tamaño. */
  const onBarKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey) return
    if (event.key === 'Enter') {
      event.preventDefault()
      move.reset()
      return
    }
    const arrow = ARROW_KEYS[event.key]

    if (!arrow) return
    event.preventDefault()
    const step = event.shiftKey ? 64 : 16

    if (event.altKey) move.resizeBy(arrow[0] * step, arrow[1] * step)
    else move.moveBy(arrow[0] * step, arrow[1] * step)
  }
  // La barra de título (violeta): el asa, sin fase ni turno; en escritorio, la pregunta en un renglón (entera en su `title`) y el contador. Minimizada, la pregunta, que la sube.
  const bar = (
    <div
      {...move.head}
      role="toolbar"
      tabIndex={0}
      aria-label={t('auto.window.move')}
      aria-description={t('auto.window.help')}
      aria-keyshortcuts={WINDOW_KEYS}
      title={t('auto.window.help')}
      data-window-bar=""
      className="flex min-h-11 min-w-0 shrink-0 cursor-grab touch-none select-none items-center bg-primary text-white focus-visible:outline-none focus-visible:shadow-focus active:cursor-grabbing"
      onKeyDown={onBarKey}
    >
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center [&_svg]:size-5">
        <Icon name="grip" />
      </span>
      {minimized ? (
        <HitArea layout="flow" data-panel-show="" aria-label={t('duel.prompt.show')} title={t('duel.prompt.show')} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 font-semibold" onClick={restore}>
          {strip ?? <span className="min-w-0 truncate">{label}</span>}
        </HitArea>
      ) : (
        <>
          {/* La pregunta entera en hasta dos renglones (nunca «…» en uno: Gastón, 2026-11-12); entera, también en su `title`. */}
          <h2 id={titleId} title={label} className={cx('m-0 min-w-0 flex-1 py-1 text-body font-semibold leading-snug', desk ? 'line-clamp-2' : 'line-clamp-3')}>
            {label}
          </h2>
          {aside ? <span className="ml-2 flex shrink-0">{aside}</span> : null}
        </>
      )}
      {onDismiss && !minimized ? <CloseButton size="lg" tone="raised" aria-label={t('common.close')} onClick={onDismiss} /> : null}
      {/* Minimizar con el mouse o el dedo (antes, sólo Escape): un botón de 44 px a la derecha de la barra; la tira que queda se sube tocándola. */}
      {!onDismiss && !minimized ? (
        <IconButton tone="raised" size="lg" data-window-minimize="" aria-label={t('duel.prompt.minimize')} title={t('duel.prompt.minimize')} onClick={() => minimize()}>
          <Icon name="chevron-down" />
        </IconButton>
      ) : null}
    </div>
  )
  // Los agarres para estirar: el borde derecho, el de abajo y la esquina (con su marca). Sólo el mouse o el lápiz; el teclado, Alt + flechas en la barra.
  const grips = (
    <>
      <span aria-hidden="true" title={t('auto.window.resize')} className="absolute inset-y-0 -right-1 w-2 cursor-ew-resize touch-none" {...move.stretch(true, false)} />
      <span aria-hidden="true" title={t('auto.window.resize')} className="absolute inset-x-0 -bottom-1 h-2 cursor-ns-resize touch-none" {...move.stretch(false, true)} />
      <span
        aria-hidden="true"
        title={t('auto.window.resize')}
        data-window-corner=""
        className="absolute -right-1 -bottom-1 size-4 cursor-nwse-resize touch-none after:absolute after:right-1.5 after:bottom-1.5 after:size-2 after:border-r-2 after:border-b-2 after:border-primary pointer-coarse:size-9 pointer-coarse:after:right-2.5 pointer-coarse:after:bottom-2.5"
        {...move.stretch(true, true)}
      />
    </>
  )

  // «Volver» (una sola hoja en el celular): en la ficha, un botón que la cierra y deja a la vista lo que tapaba; en una pregunta, sólo qué vuelve al contestarla.
  const back = crumb ? (
    <Button variant="tertiary" size="sm" icon="chevron-left" data-layer-back="" aria-label={t('auto.layer.back', { place: crumb.label })} className="min-h-11! justify-self-start px-0! text-info group-data-[auto-panel=docked]/panel:-mt-1" onClick={crumb.onBack}>
      {crumb.label}
    </Button>
  ) : saved && !onDismiss ? (
    <p data-layer-back="" className="m-0 flex min-w-0 items-center gap-1 text-micro font-semibold text-info">
      <Icon name="chevron-left" size={14} strokeWidth={2} className="shrink-0" />
      <span className="sr-only">{t('auto.layer.after')}</span>
      <span className="truncate">{saved}</span>
    </p>
  ) : null
  const heading = (
    <div className="grid min-w-0 flex-1 gap-1">
      {back}
      {top}
      {/* En la ventana el título va en la barra. */}
      {head ?? (floating ? null : (
        <h2 id={titleId} className="m-0 text-body font-semibold break-words">
          {label}
        </h2>
      ))}
    </div>
  )
  // Lo de arriba del cuerpo: en escritorio, sólo si hay algo más que el título (que ya está en la barra, con el contador). Con poco alto bajo el campo (la ficha sin el panel de detalle) se
  // desliza él: los botones de abajo quedan enteros y con su aire.
  // En la ventana, centrado sobre la carta («Efecto de X» en una línea chica, entera).
  // Con la ventana más baja que su contenido (un tamaño guardado chico, el mínimo), cede esto (se desliza) y no los botones, que quedan enteros al pie.
  const lead = floating ? (back || top || head ? <div className="min-h-0 min-w-0 overflow-y-auto overscroll-contain *:justify-items-center *:text-center">{heading}</div> : null) : (
    <div className="flex min-w-0 shrink-0 items-start gap-2">
      {heading}
      {aside}
    </div>
  )
  const close = onDismiss ? <CloseButton size="lg" tone="ghost" className="-my-1 shrink-0" aria-label={t('common.close')} onClick={onDismiss} /> : null
  // En la ficha del celular no hay X a la vista (se cierra deslizándola o tocando afuera): para el teclado y los lectores, el mismo botón aparece arriba al medio cuando se enfoca.
  const hiddenClose = onDismiss ? <CloseButton size="lg" tone="raised" data-sheet-close="" className="pointer-events-none absolute left-1/2 top-0 z-2 -translate-x-1/2 opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100" aria-label={t('common.close')} onClick={onDismiss} /> : null
  // Cerrada, deslizarla hacia abajo la cierra: sigue al dedo y, soltada lejos, sale desde ahí (`closing`: la vuelta a su lugar no corre); soltada cerca, vuelve deslizándose.
  const closing = useRef(false)
  const followClose = (dy: number | null) => {
    const panel = ref.current

    if (!panel) return
    if (dy !== null) {
      panel.style.translate = `0 ${dy}px`
      dragged.current = dy
      return
    }
    const from = dragged.current

    dragged.current = 0
    requestAnimationFrame(() => {
      if (closing.current) return
      panel.style.translate = ''
      slide.settle(from)
    })
  }
  const closeFrom = () => {
    closing.current = true
    onDismiss?.()
  }
  const row = actions ? <div ref={rowRef} className={ACTIONS}>{actions}</div> : null
  // Minimizado: tocar cualquier lugar de la tira que no sea uno de sus botones la sube (el texto es el botón para el teclado).
  const raiseFrom = (event: ReactMouseEvent<HTMLElement>) => {
    if (!(event.target as Element).closest('button:not([data-panel-show]), a, [role="option"]')) restore()
  }

  const view = floating ? (
    minimized ? (
      // La tira: la barra con la pregunta y sus botones, en el mismo lugar y con el mismo ancho (el alto, el suyo).
      <div ref={panelEnter} {...attrs} className={cx(windowSurface, windowPlace, 'flex h-auto! min-w-0 flex-col', className)}>
        {bar}
        {row ? <div className="px-2 py-1">{row}</div> : null}
      </div>
    ) : (
      <div ref={panelEnter} {...attrs} className={cx(windowSurface, windowPlace, 'flex min-h-0 min-w-0 flex-col', className)}>
        {bar}
        {/* Una sola disposición (Gastón, 2026-11-12): la pregunta en la barra; de qué carta es, la carta (o las cartas) al medio, a lo ancho y a lo alto; los botones al pie, a la derecha. */}
        <div className={cx('flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3', !row && 'pointer-coarse:pb-7')}>
          {lead}
          {children ? (
            <div data-panel-body="" className="-mx-2 flex min-h-0 flex-1 flex-col justify-center-safe overflow-y-auto overscroll-contain px-2 py-0.5">
              {children}
            </div>
          ) : null}
          {row}
        </div>
        {grips}
      </div>
    )
  ) : sheet ? (
    // La ficha del celular, cerrada o abierta: **un solo** cascarón, así la fila de botones es siempre la misma, pegada abajo y sobre el área segura, y no se mueve ni al abrir ni al cerrar el
    // detalle. Lo que cambia es el detalle (`detailRef`, arriba de la fila): cerrada, la miniatura y el nombre; abierta, la carta grande y su texto entero, que se desplaza adentro si no entra
    // (el techo es el de siempre). Al abrir, el detalle sube desde detrás de la fila; al cerrarlo, baja detrás de ella (la fila va encima, con su fondo: el cascarón no lleva fondo propio).
    // El gesto va sólo en el agarre y la cabecera (`touch-none`); el texto se desplaza con el dedo sin pelear con él.
    <div ref={panelEnter} {...attrs} className={cx('group/panel mat-square pointer-events-auto flex min-h-0 min-w-0 flex-col text-body text-foreground', inline ? 'relative mx-auto w-full max-w-155 border border-primary/60' : 'fixed inset-x-0 bottom-0 z-[130] mx-auto max-h-[calc(100dvh-var(--panel-ceiling,50dvh))] max-w-155', className)}>
      <div ref={detailRef} data-sheet-detail="" className={cx('flex min-h-0 min-w-0 flex-col gap-2 bg-card-background px-2 pb-2', !inline && 'border-t border-primary/60 shadow-overlay min-[640px]:border-x')}>
        {minimized ? (
          // Cerrada: tocar el nombre (o deslizar hacia arriba) la abre, hacia abajo la cierra; la miniatura abre la carta en grande (`peek`).
          <Swipe key="closed" dir="down" onFold={closeFrom} follow={followClose} onOpposite={expand} className="relative grid min-w-0 shrink-0 touch-none select-none gap-1 pt-3">
            <span aria-hidden="true" className="absolute left-1/2 top-1 h-1 w-10 -translate-x-1/2 bg-muted/50" />
            {back}
            <div className="flex min-w-0 items-start gap-2">
              <div className="min-w-0 flex-1 cursor-pointer" onClick={expand}>
                {peek}
              </div>
              <Button variant="tertiary" size="sm" icon="chevron-up" data-panel-toggle="" aria-expanded={false} aria-label={t('auto.sheet.more')} title={t('auto.sheet.more')} className="-mt-2 -mr-1 min-h-11! shrink-0 px-2! text-micro! text-muted" onClick={expand}>
                {t('auto.sheet.detail')}
              </Button>
            </div>
          </Swipe>
        ) : (
          <Swipe key="open" dir="down" onFold={collapse} follow={follow} className="relative h-3 shrink-0 touch-none select-none">
            <HitArea layout="bare" data-panel-toggle="" aria-expanded={true} aria-label={t('auto.sheet.less')} title={t('auto.sheet.less')} className="absolute left-1/2 top-0 z-1 grid h-11 w-16 -translate-x-1/2 content-start justify-items-center pt-1" onClick={() => collapse()}>
              <span aria-hidden="true" className="h-1 w-10 bg-muted/50" />
            </HitArea>
          </Swipe>
        )}
        {/* Abierta, la carta entera: lo único que se desplaza. */}
        {minimized ? null : (
          <div data-panel-body="" className="-mx-2 grid min-h-0 gap-2 overflow-y-auto overscroll-contain px-2">
            {back}
            {top}
            {head}
          </div>
        )}
      </div>
      {hiddenClose}
      {/* El pie, quieto y encima del detalle: las jugadas o, sin jugadas, el porqué (`empty`), a la vista en los dos estados. */}
      <div data-sheet-foot="" className={cx('relative z-1 grid shrink-0 gap-2 bg-card-background px-2', !inline && 'border-primary/60 min-[640px]:border-x', fixedDock ? 'pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]' : 'pb-2')}>
        {children}
        {row}
      </div>
    </div>
  ) : minimized ? (
    // La tira (M-07): la pregunta y sus botones, a la vista; tocarla entera (o arrastrarla para arriba) la sube.
    <div ref={panelEnter} {...attrs} className={cx(surface, place, 'flex min-w-0 cursor-pointer items-center gap-2 px-2 pt-1', fixedDock ? 'pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))]' : 'pb-1', className)} onClick={raiseFrom}>
      <Swipe dir="up" onFold={restore} className="flex min-w-0 flex-1 touch-none">
        <HitArea layout="flow" data-panel-show="" aria-label={t('duel.prompt.show')} title={t('duel.prompt.show')} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-1 font-semibold" onClick={restore}>
          {strip ?? <span className="min-w-0 truncate">{label}</span>}
          <Icon name="chevron-up" size={16} strokeWidth={2} className="ml-auto shrink-0 text-muted" />
        </HitArea>
      </Swipe>
      {row}
    </div>
  ) : (
    <div ref={panelEnter} {...attrs} className={cx(surface, place, 'flex min-h-0 min-w-0 flex-col gap-2 px-2', fixedDock ? 'pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]' : 'pb-2', className)}>
      {/* La franja de arriba es el asa: arrastrarla hacia abajo lo minimiza; el asa misma es un botón («Minimizar», para el teclado). No suma alto (va sobre el aire de arriba, que cede 4 px a los 8 de abajo). */}
      <Swipe dir="down" onFold={minimize} follow={follow} className="relative flex min-w-0 touch-none select-none items-start gap-2 pt-2">
        <HitArea
          layout="bare"
          data-panel-grip=""
          aria-label={t('duel.prompt.minimize')}
          title={t('duel.prompt.minimize')}
          // El dibujo, fino arriba; el toque, de 44 px de alto (sobre el centro del título, que no se toca).
          className="absolute left-1/2 top-0 grid h-11 w-16 -translate-x-1/2 content-start justify-items-center pt-0.5"
          onClick={() => minimize()}
        >
          <span aria-hidden="true" className="h-1 w-10 bg-muted/50" />
        </HitArea>
        {heading}
        {aside}
        {close}
      </Swipe>
      {children ? (
        <div data-panel-body="" className="-mx-2 min-h-0 overflow-y-auto overscroll-contain px-2 py-0.5">
          {children}
        </div>
      ) : null}
      {row}
    </div>
  )

  // La ventana del celular va en un marco del techo (`--panel-ceiling`) al piso (`--panel-floor`: tu chapa y la botonera) que la recorta: `useDraggableOffset` acota a él el lugar y el tamaño
  // (arrastrada o con un tamaño guardado nunca pasa del piso ni tapa la chapa, como pasaba con la pantalla entera de área).
  const frame = phoneWindow ? <div className="pointer-events-none fixed inset-x-0 top-[var(--panel-ceiling,50dvh)] bottom-[var(--panel-floor,0px)] z-[130] overflow-hidden">{view}</div> : view
  const content =
    onDismiss && !inline ? (
      <>
        {/* Tocar afuera cierra (no en la tira: ahí la mesa sigue viva; la ficha del celular, cerrada también). */}
        {minimized && !sheet ? null : <div aria-hidden="true" className="fixed inset-0 z-[129]" onClick={() => performance.now() - openedAt.current >= GHOST_CLICK_MS && onDismiss()} />}
        {frame}
      </>
    ) : (
      frame
    )

  return usePresence(!leaving, inline ? content : typeof document === 'undefined' ? null : createPortal(content, document.body), () => [ref.current])
}

/** La franja que se arrastra (`useSwipeFold`): un componente por estado, así lo que recuerda un arrastre (el clic que lo sigue se descarta) no pasa a la tira ni al cartel abierto. */
function Swipe({ dir, onFold, follow, onOpposite, className, children }: { dir: 'down' | 'up'; onFold: (from: number) => void; follow?: (dy: number | null) => void; onOpposite?: () => void; className: string; children: ReactNode }) {
  const swipe = useSwipeFold({ dir, onFold, ...(follow ? { follow } : {}), ...(onOpposite ? { onOpposite } : {}) })

  return (
    <div {...swipe} className={className}>
      {children}
    </div>
  )
}

/** Todas las jugadas de una vez: «Activar efecto» de una carta con varios efectos da un botón por efecto (sin segundo paso ni submenú). */
function flatPlays(items: readonly MenuItem[]): MenuItem[] {
  return items.flatMap((item) => item.children ?? [item])
}

export interface AutoCardSheetProps {
  name: string
  /** Dónde está la carta o de quién es. No se dibuja (M-01: ya la tocaste ahí); la mesa lo sigue pasando. */
  kicker?: string
  art: string | null
  /** Sin imagen (una carta del rival que no mostró): el dorso. */
  back?: boolean
  apiCard?: ApiCardReference | null
  /** Las jugadas que ofrece el núcleo para esta carta (`duel.auto.itemsFor`), en su orden. */
  items: readonly MenuItem[]
  /** Sin jugadas: por qué (`NoPlays`). «Seguir en modo manual» no va en la ficha: vive en Opciones (decisión del Jefe, 2026-11-19). */
  empty?: ReactNode
  /** «Ver carta»: el texto entero. */
  onInspect?: () => void
  onClose: () => void
  /** En el celular, el visor de una pila que la ficha tapa («GY · 2»): arriba, su «volver» (`AutoPanel.crumb`). */
  crumb?: { label: string; onBack: () => void }
  /** Sólo el catálogo lo fuerza (la ventana a 1440 px en su marco); en la mesa, según el ancho. */
  variant?: AutoPanelVariant
  /** Sólo el catálogo: la ficha del celular sale abierta (la carta entera), para mostrar los dos estados lado a lado. */
  initialOpen?: boolean
}

/**
 * La ficha de una carta en el duelo automático (M-01): la miniatura, el nombre, el chip de su tipo con el color de su marco (`frameKindOf`) y su nivel y ATK/DEF; debajo, **todas** las jugadas que
 * ofrece el núcleo (`menuitem`, botones de 44 px con el texto en un renglón, «…» si no entra), la principal (la primera del núcleo que se puede) al final, abajo a la derecha y en lima. Sin «Más», sin
 * «⋯» y sin submenús (`flatPlays`). Reemplaza a `CardSheet`/`CardMenu` sólo con `duel.auto` (la mesa manual no cambia).
 * - **Celular** (hasta 1100 px, también con «Menús flotantes»; Gastón, 2026-12-13): una hoja baja pegada abajo (`AutoPanel.peek`) que deja a la vista el campo y lo de arriba de tu mano. Cerrada: la
 *   miniatura de 44 × 64 (se toca para verla en grande), el nombre, el chip y el nivel, «⌃ detalle» y **una** fila con las jugadas, todas del mismo alto, con su nombre corto («Invocar», «Efecto»: `shortPlayLabel`; el entero, en su
 *   nombre accesible y su `title`). Abierta (deslizarla hacia arriba o tocarla): la carta de 112 × 163, que se toca para verla en grande, el tipo, el ATK/DEF y el efecto entero, sin aire de más
 *   entre el texto y los botones, que no se mueven. Se cierra deslizándola hacia abajo, tocando afuera o con Escape.
 * - **Escritorio:** la ventana, con el nombre en la barra; con el panel de detalle a la vista (desde 1440 px) no repite lo que él muestra. Filas de a dos, a su ancho y a la derecha. Se cierra con la X,
 *   Escape o tocando afuera; el foco vuelve a la carta.
 */
export function AutoCardSheet({ name, art, back = false, apiCard = null, items, empty, onInspect, onClose, crumb, variant, initialOpen = false }: AutoCardSheetProps) {
  const nameId = useId()
  const [armed, setArmed] = useState(false)
  // Con el panel de detalle a la vista (desde 1440 px, `data-card-dock`) la ficha no repite lo que él muestra (la miniatura, el tipo, los números, el texto): queda el nombre en la barra y las jugadas.
  const host = useSheetHost()
  const [docked] = useState(() => host?.phone !== true && typeof document !== 'undefined' && Boolean(document.querySelector('[data-card-dock]')?.getClientRects().length))
  // El celular (y el marco del catálogo): la hoja baja, aun con «Menús flotantes» (la ventana tapaba la mitad de abajo de la mesa).
  const desktop = useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY) && host?.phone !== true
  const phone = variant === undefined ? !desktop : variant === 'docked'
  // Dos botones de una ficha nunca dicen lo mismo: los del mismo nombre se numeran en el orden del núcleo, antes de pasar la principal al final (`distinctLabels`).
  const numbered = distinctLabels(items)
  const plays = flatPlays(numbered)
  // La principal, al final: las demás jugadas en su orden y ella abajo a la derecha. Los efectos de una misma jugada («Efecto 2», «Efecto 3») van juntos y en su orden.
  const groups = numbered.map((item) => item.children ?? [item])
  const first = groups.findIndex((group) => group.some((play) => !play.disabled))
  const ordered = (first < 0 ? groups : [...groups.filter((_, index) => index !== first), groups[first]!]).flat()
  // Sin imagen, la carta sobre el color de su tipo (lámina T), como el chip.
  const frame = apiCard ? frameKindOf(apiCard.frameType, apiCard.cardType) : null
  const stats = apiCard?.atk != null ? [`${t('duel.dock.atk')} ${apiCard.atk}`, ...(apiCard.def != null ? [`${t('duel.dock.def')} ${apiCard.def}`] : [])].join(' / ') : null
  // Sin jugadas, el porqué queda solo en el cuerpo y la ficha no lleva fila de botones.
  const bare = plays.length === 0
  // En el celular, una fila: hasta cuatro, del mismo ancho; con más, de a tres y la primera ocupa lo que falta, así la principal queda abajo a la derecha.
  const rest = ordered.length % 3
  const wide = ordered.length > 4

  // Las jugadas son los botones de la ficha: la fila de abajo, que no se desplaza. En escritorio, filas de a dos (con una suelta, la primera ocupa su fila: la principal queda con pareja, abajo a la
  // derecha) y en la ventana, a su ancho y a la derecha.
  const menu = (
    <div role="menu" aria-label={name} className="w-full min-w-0">
      <div className={cx(phone ? (wide ? 'grid grid-cols-3 gap-2' : 'grid grid-flow-col auto-cols-fr gap-2') : 'grid grid-cols-2 gap-2 group-data-[auto-panel=floating]/panel:flex', !phone && WRAP_RIGHT)}>
        {ordered.map((item, index) => {
          const main = index === ordered.length - 1 && first >= 0 && !item.disabled
          const short = phone ? shortPlayLabel(item.label) : item.label

          return (
            <Button
              key={`${index}|${item.label}`}
              role="menuitem"
              variant={main ? 'primary' : 'secondary'}
              aria-disabled={item.disabled || undefined}
              // El nombre entero de la jugada («Invocación Normal»), aunque el botón diga el corto.
              {...(short === item.label ? {} : { 'aria-label': item.label })}
              title={item.hint ?? item.label}
              // En la ventana de escritorio, todas de 8 rem; en la del celular, de su ancho para arriba y rellenando el renglón.
              className={cx(
                'min-w-0 whitespace-nowrap px-3! group-data-[auto-panel=floating]/panel:grow min-[1101px]:group-data-[auto-panel=floating]/panel:min-w-32 min-[1101px]:group-data-[auto-panel=floating]/panel:grow-0',
                main && PANEL_LIME,
                phone ? wide && index === 0 && rest > 0 && (rest === 1 ? 'col-span-3' : 'col-span-2') : (ordered.length % 2 === 1 && index === 0 && ordered.length > 1) || ordered.length === 1 ? 'col-span-2' : false,
                item.disabled && 'cursor-default opacity-40',
              )}
              onClick={item.disabled ? undefined : item.onSelect}
            >
              <span className="min-w-0 truncate">{short}</span>
            </Button>
          )
        })}
      </div>
    </div>
  )

  // La ficha sale al levantar el dedo de la carta: el clic que el celular manda después caería en una jugada. Un instante no atiende toques.
  useEffect(() => {
    const timer = window.setTimeout(() => setArmed(true), GHOST_CLICK_MS)

    return () => window.clearTimeout(timer)
  }, [])
  // Cerrada, el foco vuelve a la carta que se tocó, si se perdió (si lo tomó una pregunta del núcleo que la tapó, se queda ahí).
  useEffect(() => {
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null

    return () => {
      const active = document.activeElement

      if (!active || active === document.body) back?.focus({ preventScroll: true })
    }
  }, [])

  const cardArt = back ? <span className={CARD_BACK} /> : <CardArt remoteUrl={art} name={name} {...(frame ? { frame } : {})} className="block h-full w-full object-cover" />
  // El tipo, en un chip del color de su marco (lámina T).
  const chip = apiCard ? (
    <span data-type-chip="" className={cx('relative shrink-0 px-1.5 font-semibold', frame && frameTextClass(frame))}>
      {cardTypeLabel(apiCard)}
    </span>
  ) : null

  // En la ventana de escritorio el nombre va en la barra (el de acá queda para nombrar la ficha). Estirada la ventana, la miniatura crece con su alto (`--win-h`, menos la barra y el aire, 5,75 rem
  // (con el «‹ Extra · 9» del celular arriba y la barra en dos renglones, 9 rem), y lo que miden las jugadas, `--actions-h`: en dos renglones la carta pasaba por debajo de los botones y quedaba
  // cortada) hasta 7 rem y sin pasar un tercio del ancho; de fábrica, 2,75 rem.
  const head = (
    <div className={cx('grid grid-cols-[2.75rem_minmax(0,1fr)] items-start gap-2', crumb ? 'group-data-[window]/panel:grid-cols-[min(7rem,33cqw,max(2.75rem,calc((var(--win-h,0px)_-_9rem_-_var(--actions-h,2.75rem))*421/614)))_minmax(0,1fr)]' : 'group-data-[window]/panel:grid-cols-[min(7rem,33cqw,max(2.75rem,calc((var(--win-h,0px)_-_5.75rem_-_var(--actions-h,2.75rem))*421/614)))_minmax(0,1fr)]')}>
      <figure className="relative m-0 aspect-[421/614] w-full overflow-hidden bg-input">
        {cardArt}
        {/* La carta se toca: la abre en grande, con su detalle (sin botón «Ver carta»; con el panel de detalle a la vista, la mesa no pasa `onInspect`). */}
        {onInspect ? (
          <HitArea aria-label={t('practice.dialog.viewCard')} title={t('practice.dialog.viewCard')} className="grid place-items-end justify-items-end p-0.5 text-white" onClick={onInspect}>
            <span className="grid size-5 place-items-center border border-border-subtle bg-background/85">
              <Icon name="search" size={12} />
            </span>
          </HitArea>
        ) : null}
      </figure>
      <div className="grid min-w-0 gap-0.5">
        <h2 id={nameId} className="m-0 line-clamp-2 text-body font-bold text-foreground group-data-[window]/panel:hidden">
          {name}
        </h2>
        {apiCard ? (
          <p className="m-0 flex min-w-0 items-center gap-1.5 text-micro text-muted">
            {chip}
            <span className="min-w-0 truncate">{[levelText(apiCard), stats].filter(Boolean).join(' · ')}</span>
          </p>
        ) : null}
        {apiCard?.description ? <p className="m-0 line-clamp-2 text-micro text-muted">{apiCard.description}</p> : null}
      </div>
    </div>
  )

  // El celular, cerrada: la miniatura de 44 × 64, el nombre en un renglón y el chip con el nivel y el ATK/DEF cortos («Nv 4 · 1900 / 1600»: a 360 px entran enteros). Tocarla la abre (`AutoPanel`).
  const badge = printedBadge(apiCard)
  const brief = [badge?.kind === 'level' ? t('auto.sheet.level', { value: badge.value }) : levelText(apiCard), apiCard?.atk != null ? [apiCard.atk, ...(apiCard.def != null ? [apiCard.def] : [])].join(' / ') : null].filter(Boolean).join(' · ')
  // La miniatura (44 × 64) se toca para ver la carta en grande, como la de la ficha abierta (con su lupa); tocar el nombre abre el detalle (el clic no le llega).
  const peek = (
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-2">
      <figure className="relative m-0 aspect-[421/614] w-full overflow-hidden bg-input">
        {cardArt}
        {onInspect ? (
          <HitArea
            aria-label={t('practice.dialog.viewCard')}
            title={t('practice.dialog.viewCard')}
            className="grid place-items-end justify-items-end p-0.5 text-white"
            onClick={(event) => {
              event.stopPropagation()
              onInspect()
            }}
          >
            <span className="grid size-5 place-items-center border border-border-subtle bg-background/85">
              <Icon name="search" size={12} />
            </span>
          </HitArea>
        ) : null}
      </figure>
      <div className="grid min-w-0 gap-1">
        <h2 id={nameId} className="m-0 truncate text-body font-bold text-foreground">
          {name}
        </h2>
        {apiCard ? (
          <p className="m-0 flex min-w-0 items-center gap-1.5 text-micro text-muted">
            {chip}
            <span className="min-w-0 truncate tabular-nums">{brief}</span>
          </p>
        ) : null}
      </div>
    </div>
  )
  // Abierta: la carta de 112 × 163 (se toca para verla en grande), el nombre, el tipo (con el nivel y la clase del monstruo), el ATK/DEF y el efecto entero. Mide lo que tiene: sin aire de más.
  const subtype = apiCard && frame && frame.kind !== 'spell' && frame.kind !== 'trap' ? apiCard.race : null
  const full = (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-3">
      <figure className="relative m-0 aspect-[421/614] w-full overflow-hidden bg-input">
        {cardArt}
        {onInspect ? (
          <HitArea aria-label={t('practice.dialog.viewCard')} title={t('practice.dialog.viewCard')} className="grid place-items-end justify-items-end p-1 text-white" onClick={onInspect}>
            <span className="grid size-6 place-items-center border border-border-subtle bg-background/85">
              <Icon name="search" size={14} />
            </span>
          </HitArea>
        ) : null}
      </figure>
      <div className="grid min-w-0 gap-1">
        <h2 id={nameId} className="m-0 text-body font-bold text-foreground">
          {name}
        </h2>
        {apiCard ? (
          <p className="m-0 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-micro text-muted">
            {chip}
            <span className="min-w-0">{[levelText(apiCard), subtype].filter(Boolean).join(' · ')}</span>
          </p>
        ) : null}
        {stats ? <p className="m-0 text-micro font-semibold tabular-nums text-foreground">{stats}</p> : null}
        {apiCard?.description ? <CardEffectText text={apiCard.description.trim()} className="pt-0.5 text-micro text-muted" /> : null}
      </div>
    </div>
  )

  return (
    <AutoPanel
      kind="card"
      role="region"
      label={name}
      focus='[role="menuitem"]'
      onDismiss={onClose}
      {...(crumb ? { crumb } : {})}
      variant={phone ? 'docked' : variant}
      className={armed ? undefined : 'pointer-events-none'}
      actions={bare ? undefined : menu}
      {...(phone ? { labelledBy: nameId, head: full, peek, ...(initialOpen ? { peekOpen: true } : {}) } : docked ? {} : { labelledBy: nameId, head })}
    >
      {bare ? <div role="menu" aria-label={name}>{empty ?? <p className="m-0 text-micro text-muted">{t('practice.dialog.empty')}</p>}</div> : null}
    </AutoPanel>
  )
}
