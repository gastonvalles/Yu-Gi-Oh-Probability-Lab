import { lazy } from 'react'

import { assetUrlsOf, pageLeaving, refreshAssets, untilStaying } from '../../app/asset-recovery'
import { loadFinderDecks } from '../shell/finder-decks-loader'

/**
 * Pasos y paneles pesados: se bajan recién cuando se usan (el builder es lo primero que se ve).
 * `preloadHeavySteps` los trae en un momento ocioso para que cambiar de paso sea instantáneo.
 */
const loaders = {
  inicio: () => import('../landing/InicioScreen'),
  roles: () => import('../DeckRolesPanel'),
  probability: () => import('../ProbabilityPanel'),
  exportDeck: () => import('../ExportDeckPanel'),
  comparison: () => import('../comparison/ComparisonScreen'),
  practice: () => import('../probability/PracticeSection'),
  solo: () => import('../duel/SoloScreen'),
  duel: () => import('../duel/DuelScreen'),
  tierLists: () => import('../meta/TierListsScreen'),
  tournaments: () => import('../meta/TournamentDecksScreen'),
  replays: () => import('../replays/ReplaysScreen'),
  expansions: () => import('../expansions/ExpansionsScreen'),
  banlists: () => import('../banlists/BanlistsScreen'),
  life: () => import('../life/LifeCalculatorScreen'),
  novedades: () => import('../novedades/NovedadesScreen'),
  reportar: () => import('../reportar/ReportarScreen'),
}

/** Lo que se precarga de fondo, en este orden: primero los decks y replays del buscador de la app (se abre desde cualquier pantalla) y después los pasos. */
const PRELOADS = [loadFinderDecks, ...Object.values(loaders)]

const RELOAD_FLAG = 'ygo-lab:chunk-reload'

function readFlag(): boolean {
  try {
    return sessionStorage.getItem(RELOAD_FLAG) !== null
  } catch {
    return true
  }
}

function writeFlag(on: boolean): void {
  try {
    if (on) {
      sessionStorage.setItem(RELOAD_FLAG, '1')
    } else {
      sessionStorage.removeItem(RELOAD_FLAG)
    }
  } catch {
    // Sin storage no se puede marcar: se deja que el error siga su curso.
  }
}

/**
 * Tras un deploy, un HTML viejo puede pedir un chunk que ya no existe. La primera vez se recarga la
 * página (trae el HTML nuevo); si vuelve a fallar, el error sigue hasta la pantalla de "Algo salió mal".
 * Antes de recargar se vuelven a bajar los archivos que fallaron salteando el caché: un 404 de justo después de un deploy queda guardado
 * como "inmutable" y una recarga común lo reusaría (ver public/recover.js). Si falló porque la página se está yendo (`pageLeaving`), no hace nada.
 */
export function orReload<T>(load: () => Promise<T>): () => Promise<T> {
  const attempt = async (): Promise<T> => {
    try {
      const loaded = await load()
      writeFlag(false)
      return loaded
    } catch (error) {
      // La página se está yendo (una recarga a mitad de la carga): la navegación ya trae todo de nuevo. Ni se marca ni se recarga otra vez. Si al final no se fue
      // (una navegación cancelada), se vuelve a intentar desde el principio: la pantalla no queda cargando para siempre.
      if (pageLeaving()) {
        await untilStaying()
        return attempt()
      }
      if (readFlag()) {
        throw error
      }

      writeFlag(true)
      await refreshAssets(assetUrlsOf(error))
      window.location.reload()
      // Mientras recarga, la promesa queda pendiente: así no se alcanza a dibujar el error.
      return new Promise<T>(() => {})
    }
  }

  return attempt
}

export const LazyInicioScreen = lazy(orReload(() => loaders.inicio().then((m) => ({ default: m.InicioScreen }))))
export const LazyDeckRolesPanel = lazy(orReload(() => loaders.roles().then((m) => ({ default: m.DeckRolesPanel }))))
export const LazyProbabilityPanel = lazy(orReload(() => loaders.probability().then((m) => ({ default: m.ProbabilityPanel }))))
export const LazyExportDeckPanel = lazy(orReload(() => loaders.exportDeck().then((m) => ({ default: m.ExportDeckPanel }))))
export const LazyComparisonScreen = lazy(orReload(() => loaders.comparison().then((m) => ({ default: m.ComparisonScreen }))))
export const LazyPracticeSection = lazy(orReload(() => loaders.practice().then((m) => ({ default: m.PracticeSection }))))
export const LazySoloScreen = lazy(orReload(() => loaders.solo().then((m) => ({ default: m.SoloScreen }))))
export const LazyDuelScreen = lazy(orReload(() => loaders.duel().then((m) => ({ default: m.DuelScreen }))))
export const LazyTierListsScreen = lazy(orReload(() => loaders.tierLists().then((m) => ({ default: m.TierListsScreen }))))
export const LazyTournamentDecksScreen = lazy(orReload(() => loaders.tournaments().then((m) => ({ default: m.TournamentDecksScreen }))))
export const LazyReplaysScreen = lazy(orReload(() => loaders.replays().then((m) => ({ default: m.ReplaysScreen }))))
export const LazyExpansionsScreen = lazy(orReload(() => loaders.expansions().then((m) => ({ default: m.ExpansionsScreen }))))
export const LazyBanlistsScreen = lazy(orReload(() => loaders.banlists().then((m) => ({ default: m.BanlistsScreen }))))
export const LazyLifeCalculatorScreen = lazy(orReload(() => loaders.life().then((m) => ({ default: m.LifeCalculatorScreen }))))
export const LazyNovedadesScreen = lazy(orReload(() => loaders.novedades().then((m) => ({ default: m.NovedadesScreen }))))
export const LazyReportarScreen = lazy(orReload(() => loaders.reportar().then((m) => ({ default: m.ReportarScreen }))))

/**
 * De a una carga por vez, cada una en un momento ocioso y recién cuando terminó la anterior. Si una falla de fondo (p. ej. sin red) no pasa nada: se sigue
 * con el resto y ésa se vuelve a intentar al abrir el paso.
 */
export function preloadOneByOne(loads: ReadonlyArray<() => Promise<unknown>>, idle: (callback: () => void) => void): void {
  const queue = [...loads]
  const next = () => {
    const load = queue.shift()

    if (load) idle(() => void load().catch(() => {}).then(next))
  }

  next()
}

/**
 * Los trece pasos juntos eran ~40 archivos a la vez justo después del primer pintado: en un celular con red lenta le sacaban la red a lo que la pantalla
 * muestra (las imágenes del deck, el catálogo). De a uno, cambiar de paso sigue siendo instantáneo y lo de la pantalla llega primero.
 */
export function preloadHeavySteps(): void {
  preloadOneByOne(PRELOADS, (callback) => (window.requestIdleCallback ? window.requestIdleCallback(callback) : window.setTimeout(callback, 1500)))
}
