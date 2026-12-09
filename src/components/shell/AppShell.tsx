import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from 'react'

import { NO_SHELL_INSETS, readSidebarCollapsed, setShellInsets, shellInsetsFor, writeSidebarCollapsed } from '../../app/shell-layout'
import { useDuelFullscreen } from '../../app/duel-fullscreen'
import { DESKTOP_DECK_BUILDER_MEDIA_QUERY, PHONE_LANDSCAPE_MEDIA_QUERY, useMediaQuery } from '../../app/use-media-query'
import { t } from '../../i18n'
import type { ApiCardSearchResult } from '../../ygoprodeck'
import { cx } from '../ui/cx'
import { AppNavbar } from './AppNavbar'
import { AppSidebar } from './AppSidebar'
import { FeatureSearch } from './FeatureSearch'
import { GroupSheet } from './GroupSheet'
import { MobileTabBar } from './MobileTabBar'
import { MobileTopBar, TopBarToolsContext } from './MobileTopBar'
import type { NavGroup } from './nav-model'
import { NavDrawer } from './NavDrawer'
import { OfflineNotice } from './OfflineNotice'
import { ShellMenuContext, type ShellMenu } from './ShellMenu'

interface AppShellProps {
  groups: NavGroup[]
  activeKey: string | null
  /** `detail`: lo que se escribió en el buscador de la app al elegir «Buscar … entre las cartas» (el buscador de cartas se abre con eso escrito). */
  onSelect: (key: string, detail?: string) => void
  /** Abre el detalle de una carta que encontró el buscador de la app. */
  onOpenCard?: (card: ApiCardSearchResult) => void
  children: ReactNode
  /** El contenedor que scrollea en escritorio (para volver arriba al cambiar de pantalla). */
  contentScrollRef?: RefObject<HTMLDivElement | null>
  /** false: la pantalla ocupa todo el alto (el builder) y adentro tiene sus propios scrolls; true: scrollea el recuadro de la pantalla. */
  contentScrollable?: boolean
  /** Avisa al abrirse la hoja de un grupo en el celular: quien arma el menú puede releer lo que cambió desde la última vez (una sala que se dejó en pausa, las builds guardadas). */
  onSheetOpen?: (groupKey: string) => void
  /** Vista completa (la práctica): en el celular, del alto exacto de la ventana (nada de scroll de página); la pantalla se reparte ese alto. */
  immersive?: boolean
  /** En el celular, la pantalla mide justo lo que queda entre las dos barras (la calculadora de LP): sin scroll de página, se reparte ese alto con `h-full`. En escritorio ya es así sin `contentScrollable`. */
  fitScreen?: boolean
  /** Lleva la barra de arriba de escritorio (el buscador de la app, las mascotas y el idioma). Por defecto, todas las pantallas menos las de vista completa; el inicio y la sala del duelo, aunque ocupen todo el alto, la llevan: sólo la mesa no. */
  navbar?: boolean
  /** Hay buscador de cartas en esta pantalla (todas menos el builder, que ya tiene el suyo, la práctica y la sala o la mesa de un duelo; el lobby sí): aparece en el menú lateral, la barra de arriba y el cajón del celular, y abre `onSelect('search')`. */
  searchAvailable?: boolean
}

/**
 * El armazón de toda la app: en escritorio, el menú lateral a la izquierda (con la hamburguesa que lo abre y lo contrae, y al final las redes y la privacidad) y, a la derecha, la pantalla (en todas ocupa
 * el mismo alto y es ella la que scrollea); en el celular, la barra de arriba con la hamburguesa (que abre el cajón de ajustes: idioma, copia de seguridad y legales), la barra de abajo con los cuatro
 * grupos (cada uno abre una hoja con sus opciones; Jugar en el centro, en un círculo) y el buscador de la app, y la pantalla. No hay pie en ninguna vista. Se arma una sola vez: las pantallas sólo ponen su contenido adentro.
 */
export function AppShell({ groups, activeKey, onSelect, onOpenCard, children, contentScrollRef, contentScrollable = false, immersive = false, fitScreen = false, navbar = !immersive, onSheetOpen, searchAvailable = false }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed)
  // Con el duelo en ventana grande, el menú lateral no está (el duelo ocupa toda la pantalla).
  const bigWindow = useDuelFullscreen()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [openGroupKey, setOpenGroupKey] = useState<string | null>(null)
  const isDesktop = useMediaQuery(DESKTOP_DECK_BUILDER_MEDIA_QUERY)
  // En la mesa (la práctica, la mesa de un duelo: a pantalla completa y sin la barra de arriba; el lobby la lleva) el menú se pliega al riel para darle el ancho al campo.
  // Abrirlo ahí vale mientras dure la mesa y no toca la preferencia guardada: al salir, el menú vuelve como estaba.
  const onTable = isDesktop && immersive && !navbar
  const [openOnTable, setOpenOnTable] = useState(false)
  const railed = onTable ? !openOnTable : collapsed

  useEffect(() => {
    if (!onTable) setOpenOnTable(false)
  }, [onTable])

  const toggleCollapsed = useCallback(() => {
    if (onTable) {
      setOpenOnTable((current) => !current)
      return
    }

    setCollapsed((current) => {
      writeSidebarCollapsed(!current)
      return !current
    })
  }, [onTable])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  const openDrawer = useCallback(() => setDrawerOpen(true), [])
  // Una pantalla a pantalla completa puede traer su propia hamburguesa (`ShellMenuButton`): entonces la barra de arriba sobra y el alto es para la mesa.
  const [menuClaims, setMenuClaims] = useState(0)
  const claimMenu = useCallback(() => {
    setMenuClaims((count) => count + 1)

    return () => setMenuClaims((count) => count - 1)
  }, [])
  // Sin la barra de arriba (la mesa trae su hamburguesa), el contenido respeta solo la zona segura de arriba: la barra lo hacía con su `pt`.
  const ownMenu = immersive && menuClaims > 0
  const menu = useMemo<ShellMenu>(() => ({ open: openDrawer, isOpen: drawerOpen, claim: claimMenu }), [openDrawer, drawerOpen, claimMenu])
  const closeGroup = useCallback(() => setOpenGroupKey(null), [])
  const [findOpen, setFindOpen] = useState(false)
  // Donde el encabezado de la pantalla deja sus botones chicos en el celular (con la barra y su título): ver `TopBarToolsContext`.
  const [topBarTools, setTopBarTools] = useState<HTMLElement | null>(null)
  const openFind = useCallback(() => setFindOpen(true), [])
  const closeFind = useCallback(() => setFindOpen(false), [])
  // Con el celular acostado las dos barras son más bajas (lo reservado abajo también: `TAB_BAR_LANDSCAPE_PX`, y en las clases la misma consulta con `[@media(…)]`).
  const phoneLandscape = useMediaQuery(PHONE_LANDSCAPE_MEDIA_QUERY)
  // La calculadora de LP con el celular acostado es un marcador: la barra de abajo le robaría casi un cuarto del alto. Se sale por la hamburguesa de la barra de arriba, que sigue.
  const scoreboard = fitScreen && phoneLandscape
  const tabBar = !immersive && !scoreboard
  // La barra de arriba de escritorio: en las pantallas a pantalla completa (la práctica, la mesa de un duelo) no está, manda la mesa.
  const showNavbar = isDesktop && !bigWindow && navbar
  // La barra de arriba del celular dice en qué pantalla estás (como en el lienzo); en «Inicio» (`top`) o sin pantalla conocida, la marca, que lleva a «Inicio».
  const activeGroup = groups.find((group) => group.items.some((item) => item.key === activeKey))
  const screenTitle = activeGroup?.top ? undefined : activeGroup?.items.find((item) => item.key === activeKey)?.label
  const homeKey = groups.find((group) => group.top)?.items[0]?.key

  // Otra pantalla (también con el botón Atrás): la hoja y el cajón que estaban abiertos se cierran.
  useEffect(() => {
    setOpenGroupKey(null)
    setDrawerOpen(false)
    setFindOpen(false)
  }, [activeKey])

  // `/` y Ctrl/Cmd+K abren el buscador de la app (salvo escribiendo en un campo, con otro diálogo abierto o en una mesa a pantalla completa).
  useEffect(() => {
    if (!navbar) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      const typing = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !typing
      const palette = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey)

      // Un diálogo abierto se queda con el atajo; uno que ya se está yendo (inerte mientras sale, `use-presence`) no: «/» y Ctrl+K responden en cuanto se cierra.
      const modalOpen = Array.from(document.querySelectorAll('[aria-modal="true"]')).some((modal) => !modal.closest('[inert]'))

      if ((slash || palette) && !modalOpen) {
        event.preventDefault()
        setFindOpen(true)
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navbar])

  // Los botones flotantes (y las mascotas, mientras nadie las mueva) dejan libres el menú lateral (con su ancho de ahora) y el pie. En el celular no hay menú fijo.
  // Va en un layout effect para que el cambio (contraer el menú, girar la pantalla) se vea en el mismo cuadro; el valor del primer cuadro ya lo trae el módulo.
  useLayoutEffect(() => {
    setShellInsets(shellInsetsFor(railed, isDesktop && !bigWindow, tabBar, phoneLandscape))

    return () => setShellInsets(NO_SHELL_INSETS)
  }, [railed, isDesktop, bigWindow, tabBar, phoneLandscape])

  return (
    <div className={cx('min-h-dvh w-full min-w-0 overflow-x-clip min-[1101px]:grid min-[1101px]:h-dvh min-[1101px]:overflow-hidden', bigWindow ? 'min-[1101px]:grid-cols-[minmax(0,1fr)]' : 'min-[1101px]:grid-cols-[auto_minmax(0,1fr)]', showNavbar && 'min-[1101px]:grid-rows-[auto_minmax(0,1fr)]', immersive ? 'max-[1101px]:h-dvh max-[1101px]:overflow-hidden' : tabBar && 'max-[1101px]:pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] [@media(width<1101px)_and_(orientation:landscape)_and_(height<=500px)]:pb-[calc(2.75rem+env(safe-area-inset-bottom,0px))]')}>
      {/* Es un botón y no un enlace: las rutas viajan en el hash, y un `href="#contenido"` cambiaría de pantalla. */}
      <button
        type="button"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:left-3 focus-visible:top-3 focus-visible:z-300 focus-visible:rounded-control focus-visible:bg-primary focus-visible:px-4 focus-visible:py-2.5 focus-visible:text-body focus-visible:font-semibold focus-visible:text-primary-foreground focus-visible:shadow-focus focus-visible:outline-none"
        onClick={() => document.getElementById('contenido')?.focus()}
      >
        {t('shell.skipToContent')}
      </button>
      {showNavbar ? <AppNavbar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} onSearch={openFind} onMascots={() => onSelect('mascots')} className="min-[1101px]:col-span-2" /> : null}
      {bigWindow ? null : <AppSidebar groups={groups} activeKey={activeKey} onSelect={onSelect} collapsed={railed} onToggleCollapsed={toggleCollapsed} searchAvailable={searchAvailable} withNavbar={showNavbar} className="max-[1101px]:hidden" />}
      <div className={cx('flex min-w-0 flex-col min-[1101px]:min-h-0', immersive ? 'min-h-dvh max-[1101px]:h-dvh' : 'min-h-[calc(100dvh-4.75rem-env(safe-area-inset-bottom,0px))] min-[1101px]:min-h-0 [@media(width<1101px)_and_(orientation:landscape)_and_(height<=500px)]:min-h-[calc(100dvh-2.75rem-env(safe-area-inset-bottom,0px))]', fitScreen && !immersive && (tabBar ? 'max-[1101px]:h-[calc(100dvh-4.75rem-env(safe-area-inset-bottom,0px))]' : 'max-[1101px]:h-dvh'), ownMenu && 'max-[1101px]:pt-[env(safe-area-inset-top,0px)]')}>
        {ownMenu ? null : <MobileTopBar menuOpen={drawerOpen} onMenu={openDrawer} title={screenTitle} onHome={homeKey ? () => onSelect(homeKey) : undefined} toolsRef={setTopBarTools} className="min-[1101px]:hidden" />}
        {/* Sin red, el aviso va arriba de la pantalla; en la mesa no (la mesa no se mueve mientras se juega y el duelo dice solo si se cortó). */}
        {navbar ? <OfflineNotice className="shrink-0" /> : null}
        <div
          ref={contentScrollRef}
          className={cx(
            // `scrollbar-gutter`: la barra de scroll queda reservada en todas las pantallas (también en el builder, que no la usa), así el ancho
            // del contenido no cambia entre una pantalla larga y una corta y nada se corre de lugar al cambiar. Fina en todos.
            // `relative`: lo posicionado adentro (los `sr-only`) queda dentro de este recuadro; si no, se estira el alto del documento.
            'relative flex min-h-0 w-full min-w-0 flex-1 flex-col min-[1101px]:[scrollbar-gutter:stable] min-[1101px]:[scrollbar-width:thin]',
            contentScrollable ? 'min-[1101px]:overflow-y-auto' : 'min-[1101px]:overflow-hidden',
            (immersive || fitScreen) && 'max-[1101px]:overflow-hidden',
          )}
        >
          {/* En escritorio este envoltorio mide siempre lo que el recuadro (`min-h-0`: no crece con el contenido), así una pantalla puede ocupar justo ese alto con `h-full`
              y repartirlo entre columnas que scrollean por dentro; una pantalla más larga lo desborda y es el recuadro el que scrollea. En el celular crece con el contenido. */}
          <div id="contenido" tabIndex={-1} className={cx('w-full min-w-0 flex-1 outline-none min-[1101px]:min-h-0 [&>*]:min-w-0', !contentScrollable && 'min-h-0')}>
            <ShellMenuContext.Provider value={menu}>
              <TopBarToolsContext.Provider value={topBarTools}>{children}</TopBarToolsContext.Provider>
            </ShellMenuContext.Provider>
          </div>
        </div>
      </div>
      {/* La mesa a pantalla completa (práctica y duelo) trae sus propios controles abajo: sin barra. */}
      {!tabBar ? null : <MobileTabBar groups={groups} activeKey={activeKey} openKey={openGroupKey} onSearch={openFind} searchOpen={findOpen} onOpen={(key) => {
          if (openGroupKey !== key) onSheetOpen?.(key)
          setOpenGroupKey((current) => (current === key ? null : key))
        }} className="min-[1101px]:hidden" />}
      <GroupSheet
        group={groups.find((group) => group.key === openGroupKey) ?? null}
        activeKey={activeKey}
        onClose={closeGroup}
        onSelect={(key) => {
          onSelect(key)
          closeGroup()
        }}
      />
      {/* La hamburguesa abre el menú entero: los destinos (también con la barra de abajo a la vista, que a veces el navegador tapa) y, abajo, los ajustes. */}
      <NavDrawer isOpen={drawerOpen} onClose={closeDrawer} nav={{ groups, activeKey, onSelect }} />
      {/* El buscador de la app: pantallas, herramientas y (donde hay buscador) cartas. */}
      <FeatureSearch isOpen={findOpen} onClose={closeFind} groups={groups} activeKey={activeKey} cardsAvailable={searchAvailable} onSelect={onSelect} onOpenCard={onOpenCard} />
    </div>
  )
}
