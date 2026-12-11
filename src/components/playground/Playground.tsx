import { useEffect, useState, type ComponentType } from 'react'

import { DESKTOP_DECK_BUILDER_MEDIA_QUERY, useMediaQuery } from '../../app/use-media-query'
import { AppToaster } from '../ui/AppToaster'
import { SheetHost } from '../ui/BottomSheet'
import { Badge } from '../ui/Badge'
import { Heading } from '../ui/Heading'
import { Icon, type IconName } from '../ui/Icon'
import { SectionHeader } from '../ui/SectionHeader'
import { supportText } from '../ui/typography'
import { AssetsSection } from './sections/AssetsSection'
import { AutoSection } from './sections/AutoSection'
import { ButtonsSection } from './sections/ButtonsSection'
import { CompareSection } from './sections/CompareSection'
import { DataSection } from './sections/DataSection'
import { DialogsSection } from './sections/DialogsSection'
import { DuelSection } from './sections/DuelSection'
import { GameFeelSamples } from './sections/GameFeelSection'
import { IconsSection } from './sections/IconsSection'
import { LabResultSection } from './sections/LabResultSection'
import { ListsSection } from './sections/ListsSection'
import { NavigationSection } from './sections/NavigationSection'
import { RulesSection } from './sections/RulesSection'
import { SurfacesSection } from './sections/SurfacesSection'
import { TitlesSection } from './sections/TitlesSection'
import { TokensSection } from './sections/TokensSection'

interface PlaygroundSection {
  id: string
  title: string
  icon: IconName
  description: string
  Component: ComponentType
}

/** Las secciones del catálogo, en orden: la tabla de arriba sale de esta lista. */
const SECTIONS: PlaygroundSection[] = [
  { id: 'botones', title: 'Botones y controles', icon: 'hand', description: 'Button, IconButton, Segmented, Switch, Stepper, pastillas y Badge: todo lo que se toca.', Component: ButtonsSection },
  { id: 'navegacion', title: 'Navegación', icon: 'list', description: 'El menú lateral, la barra de arriba del celular, el cajón y el pie: el armazón de toda la app.', Component: NavigationSection },
  { id: 'titulos', title: 'Títulos', icon: 'tag', description: 'Heading, el encabezado de cada pantalla, el de una tarjeta y el de un diálogo.', Component: TitlesSection },
  { id: 'superficies', title: 'Tarjetas, avisos y campos', icon: 'layers', description: 'Card, Callout, EmptyState, Skeleton y los campos de texto.', Component: SurfacesSection },
  { id: 'listas', title: 'Listas, atajos y carrusel', icon: 'list', description: 'ListRow y ListGroup, la grilla de atajos, el encabezado con enlace y el carrusel con la siguiente asomando.', Component: ListsSection },
  { id: 'datos', title: 'Datos', icon: 'chart', description: 'Anillos de progreso y repartidos, la fila de una tier list (también la del creador, con su engranaje y su agarre) y la explicación a pedido.', Component: DataSection },
  { id: 'lab', title: 'El Lab', icon: 'flask', description: 'El veredicto con su lente, qué robás de cada rol y el paso que falta para medir, con un deck de muestra.', Component: LabResultSection },
  { id: 'reglas', title: 'Reglas del Lab', icon: 'list', description: 'La tarjeta de reglas (Salidas | Problemas), el número en vivo, la regla en una frase, una condición, qué cuenta y el editor entero.', Component: RulesSection },
  { id: 'dialogos', title: 'Diálogos y avisos', icon: 'info', description: 'Modal en todos sus tamaños, las confirmaciones y los avisos (toast).', Component: DialogsSection },
  { id: 'comparar', title: 'Comparar', icon: 'columns', description: 'El par A/B, «Mis builds», la tarjeta del veredicto, las filas espejo, «Qué cambiaste», las dos listas y la barra de abajo.', Component: CompareSection },
  { id: 'duelo', title: 'Duelo por enlace', icon: 'layers', description: 'Los dos campos del duelo: tres formas de verlos en el celular.', Component: DuelSection },
  { id: 'juego', title: 'Sensación de juego', icon: 'play', description: 'El prototipo «Impacto Ligero», solo: se abre rápido en el celular (`#sensacion`).', Component: GameFeelSamples },
  { id: 'automatico', title: 'Duelo automático (beta)', icon: 'play', description: 'Las piezas del modo automático, fuera del campo: la pregunta del núcleo, sus opciones, elegir y ordenar cartas, y la barra de arriba.', Component: AutoSection },
  { id: 'iconos', title: 'Íconos', icon: 'cube', description: 'Todo el set, en sus tres variantes.', Component: IconsSection },
  { id: 'assets', title: 'Assets', icon: 'image', description: 'Los archivos de public/, la marca, las fuentes y las imágenes de cartas.', Component: AssetsSection },
  { id: 'tokens', title: 'Tokens del diseño', icon: 'sliders', description: 'Colores, radios, sombras y tipografías, leídos de index.css.', Component: TokensSection },
]

/** Anclas que viven dentro de una sección: `#sensacion` abre la del prototipo de sensación de juego. */
const NESTED_ANCHORS: Record<string, string> = { sensacion: 'juego' }

/** La sección que pide el `#ancla` (la suya o la que la contiene); sin ancla conocida, la primera. */
function sectionOf(hash: string) {
  const id = decodeURIComponent(hash.replace(/^#/, ''))
  return SECTIONS.some((section) => section.id === id) ? id : (NESTED_ANCHORS[id] ?? SECTIONS[0]!.id)
}

/**
 * `/playground`: el catálogo vivo de la app. Cada muestra es el componente real (no una copia), así que tocar un componente en `src/`
 * cambia acá y en toda la app a la vez: se prueba primero acá. No está linkeado desde la app ni lo indexan los buscadores.
 * Se monta **sólo la sección elegida** (la pestaña o el `#ancla`): todas juntas eran ~29 mil nodos y cientos de animaciones, y
 * el catálogo tardaba dos minutos en abrir.
 */
export default function Playground() {
  const desktop = useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY)
  const [active, setActive] = useState(() => sectionOf(window.location.hash))

  useEffect(() => {
    const sync = () => setActive(sectionOf(window.location.hash))
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  // El navegador busca el ancla antes de que la sección exista: una vez montada, se baja hasta ella.
  useEffect(() => {
    document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView?.()
  }, [active])

  useEffect(() => {
    const previousTitle = document.title
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex,nofollow'
    document.head.append(meta)
    document.title = 'Playground · YGOUltraLab'

    return () => {
      meta.remove()
      document.title = previousTitle
    }
  }, [])

  return (
    <div className="min-h-dvh w-full min-w-0 bg-transparent text-foreground">
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-background">
        <div className="mx-auto flex max-w-content flex-wrap items-center gap-x-4 gap-y-2 px-gutter py-3 min-[1101px]:px-6">
          <Icon name="sliders" size={22} className="text-primary-soft" />
          <Heading level="page" as="h1">
            Playground
          </Heading>
          <Badge tone="warning" shape="tag">
            herramienta de desarrollo
          </Badge>
          <a href="/" className="ml-auto rounded-control px-2 py-1 text-body font-medium text-primary-soft transition-colors hover:text-foreground focus-visible:outline-none focus-visible:shadow-focus">
            Volver a la app
          </a>
        </div>
        <nav aria-label="Secciones del catálogo" className="mx-auto flex max-w-content gap-1 overflow-x-auto px-gutter pb-2 min-[1101px]:px-6">
          {SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              aria-current={section.id === active ? 'page' : undefined}
              onClick={() => setActive(section.id)}
              className="flex shrink-0 items-center gap-1.5 rounded-control bg-lavender px-3 py-1.5 text-micro font-semibold text-foreground transition-colors hover:bg-lavender-hover focus-visible:outline-none focus-visible:shadow-focus aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
            >
              <Icon name={section.icon} size={14} />
              {section.title}
            </a>
          ))}
        </nav>
      </header>

      {/* Una columna `minmax(0,1fr)` y no la `auto` implícita, acá y en cada sección: la `auto` mide el ancho intrínseco de todo lo de adentro y, debajo de 1101 px, cada mesa
          del duelo (columnas en `fr`) se volvía a armar para medirse: «Duelo por enlace» tardaba 1,8 s de layout a 390 px en vez de 0,2. */}
      <main className="mx-auto grid w-full min-w-0 max-w-content grid-cols-[minmax(0,1fr)] gap-12 px-gutter pb-16 pt-6 min-[1101px]:px-6">
        <p className={`${supportText} max-w-prose`}>
          Cada muestra es el componente real, no una copia: lo que cambies en <code>src/components/</code> se ve acá y en toda la app a la vez. Probá primero
          acá, y recién después llevalo a las pantallas.
        </p>
        {/* En el celular las preguntas de la mesa son la hoja de abajo: acá van dentro del marco de su muestra, no sobre la página. */}
        <SheetHost phone={!desktop}>
          {SECTIONS.filter(({ id }) => id === active).map(({ id, title, icon, description, Component }) => (
            <section key={id} id={id} aria-labelledby={`${id}-title`} className="grid min-w-0 scroll-mt-28 grid-cols-[minmax(0,1fr)] gap-4">
              <SectionHeader as="h2" icon={icon} title={<span id={`${id}-title`}>{title}</span>} description={description} />
              <Component />
            </section>
          ))}
        </SheetHost>
      </main>
      <AppToaster />
    </div>
  )
}
