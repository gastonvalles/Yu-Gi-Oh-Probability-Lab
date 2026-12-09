import { useSyncExternalStore } from 'react'

import { PHONE_LANDSCAPE_MEDIA_QUERY } from './use-media-query'

/** El menú lateral abierto es de 15 rem (240 px); contraído, una columna de íconos de 4.75 rem (76 px). */
export const SIDEBAR_PX = { expanded: 240, collapsed: 76 } as const

/** Desde este ancho de ventana hay menú lateral fijo; más angosta, barra de arriba con cajón (es el mismo corte de `DESKTOP_DECK_BUILDER_MEDIA_QUERY`). */
const DESKTOP_MIN_PX = 1101
/** Sin haber elegido todavía, en una ventana más angosta que esto el menú arranca contraído: las pantallas no quedan apretadas. */
const COMPACT_BELOW_PX = 1400
/**
 * Lo que ocupa la barra de abajo del celular (`MobileTabBar`, sin contar el borde seguro del teléfono): 4 rem de barra y 0,75 rem más, lo que asoma el círculo de Jugar por arriba.
 * 76 px con la letra de siempre. `AppShell` deja ese alto libre abajo (`pb-[calc(4.75rem+…)]`) y los botones flotantes no bajan de ahí.
 */
export const TAB_BAR_PX = 76
const TAB_BAR_REM = 4.75
/**
 * Con el celular acostado (`PHONE_LANDSCAPE_MEDIA_QUERY`) la barra de abajo es de 2,75 rem, sólo íconos y con el círculo adentro: con 320 px de alto, las dos barras de siempre se
 * comían 120 (el 37 %); así, con la de arriba también de 2,75 rem, son 88. `AppShell` reserva eso con la misma consulta.
 */
export const TAB_BAR_LANDSCAPE_PX = 44
const TAB_BAR_LANDSCAPE_REM = 2.75

/** Lo que ocupa la barra de abajo ahora: en rem, así que crece con la letra del navegador agrandada (sin ventana, o sin un tamaño legible, vale `TAB_BAR_PX` o `TAB_BAR_LANDSCAPE_PX`). */
export function tabBarPx(landscape = false): number {
  const fallback = landscape ? TAB_BAR_LANDSCAPE_PX : TAB_BAR_PX

  if (typeof window === 'undefined') return fallback

  const rem = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize)

  return Number.isFinite(rem) && rem > 0 ? Math.round((landscape ? TAB_BAR_LANDSCAPE_REM : TAB_BAR_REM) * rem) : fallback
}
const SIDEBAR_KEY = 'ygo-lab:sidebar-collapsed'

export function readSidebarCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(SIDEBAR_KEY)

    if (stored !== null) return stored === '1'
  } catch {
    // Sin almacenamiento: decide el ancho de la ventana.
  }

  return window.innerWidth < COMPACT_BELOW_PX
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0')
  } catch {
    // Sin almacenamiento: el menú se queda como esté hasta recargar.
  }
}

/** Lo que el armazón deja ocupado en la pantalla (px): el menú lateral a la izquierda y, en el celular, la barra de abajo. */
interface ShellInsets {
  left: number
  bottom: number
}

export const NO_SHELL_INSETS: ShellInsets = { left: 0, bottom: 0 }

/**
 * En escritorio sólo está el menú lateral (no hay pie); en el celular no hay menú fijo: sólo queda reservada la barra de abajo (que la mesa a pantalla completa esconde), más baja
 * con el celular acostado (`landscape`).
 */
export function shellInsetsFor(collapsed: boolean, desktop: boolean, tabBar = true, landscape = false): ShellInsets {
  if (desktop) return { left: collapsed ? SIDEBAR_PX.collapsed : SIDEBAR_PX.expanded, bottom: 0 }

  return tabBar ? { left: 0, bottom: tabBarPx(landscape) } : NO_SHELL_INSETS
}

const phoneLandscapeNow = () => typeof window.matchMedia === 'function' && window.matchMedia(PHONE_LANDSCAPE_MEDIA_QUERY).matches

// Arranca ya con lo que va a ocupar al dibujarse (no hay que esperar a que el armazón avise): así los botones flotantes y la mascota
// nacen en su lugar y no saltan en el primer cuadro.
let insets = typeof window === 'undefined' ? NO_SHELL_INSETS : shellInsetsFor(readSidebarCollapsed(), window.innerWidth >= DESKTOP_MIN_PX, true, phoneLandscapeNow())
const listeners = new Set<() => void>()

/** El armazón avisa cuánto ocupa: los botones flotantes se llevan sólo por el espacio que queda libre, y las mascotas arrancan ahí (después se las puede dejar en cualquier lugar). */
export function setShellInsets(next: ShellInsets): void {
  if (next.left === insets.left && next.bottom === insets.bottom) {
    return
  }

  insets = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useShellInsets(): ShellInsets {
  return useSyncExternalStore(
    subscribe,
    () => insets,
    () => NO_SHELL_INSETS,
  )
}
