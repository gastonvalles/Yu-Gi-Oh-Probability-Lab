/**
 * Un 404 de un archivo de /assets puede quedar guardado como "inmutable" en el navegador (ver public/recover.js): para curarlo hay que volver a bajar el archivo
 * salteando el caché. Esto es lo mismo que hace ese script, para los fallos que llegan después del arranque (pantallas que se cargan al usarlas).
 */

const ASSET_URL = /https?:\/\/[^\s"'()?#]+\/assets\/[^\s"'()?#]+\.(?:js|css)/g

/** Los archivos de /assets que nombra un error de carga ("Failed to fetch dynamically imported module: https://…/assets/X.js"). Safari no dice cuál: ahí van los que el navegador ya había pedido por adelantado. */
export function assetUrlsOf(error: unknown): string[] {
  const message = error instanceof Error ? error.message : String(error)
  const named = message.match(ASSET_URL)

  if (named) {
    return [...new Set(named)]
  }

  if (typeof document === 'undefined') {
    return []
  }

  return [...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')].map((link) => link.href).filter((href) => href.includes('/assets/'))
}

/** Vuelve a bajar esos archivos salteando el caché del navegador: pisa el 404 que haya quedado guardado. Un fallo de red no frena nada. */
export async function refreshAssets(urls: readonly string[]): Promise<void> {
  await Promise.all(urls.map((url) => fetch(url, { cache: 'reload' }).catch(() => undefined)))
}

/** Cuánto vale la marca de que la página se va: una navegación que se cancela (un enlace de descarga) no deja la recuperación apagada para siempre. */
const LEAVING_MS = 10_000
let leavingAt = 0

if (typeof window !== 'undefined') {
  const mark = () => {
    leavingAt = Date.now()
  }
  window.addEventListener('beforeunload', mark)
  window.addEventListener('pagehide', mark)
  window.addEventListener('pageshow', () => {
    leavingAt = 0
  })
}

/**
 * Si la página se está yendo (una recarga u otra navegación, hace menos de 10 s). Safari corta las cargas de la página al empezar a navegar y la pantalla
 * que estaba cargando falla: no es un archivo roto, y volver a bajarlos y recargar sólo suma una recarga más (y los cortes de esas bajadas, card #76).
 */
export function pageLeaving(now: number = Date.now()): boolean {
  return leavingAt > 0 && now - leavingAt < LEAVING_MS
}

/** Espera a que la página deje de estar «yéndose»: vuelve (`pageshow`) o pasan los 10 s. Si de verdad se fue, no termina nunca (y no importa). */
export function untilStaying(): Promise<void> {
  return new Promise((resolve) => {
    const left = Math.max(0, leavingAt + LEAVING_MS - Date.now())
    const done = () => {
      window.removeEventListener('pageshow', done)
      resolve()
    }
    window.addEventListener('pageshow', done)
    setTimeout(done, left)
  })
}
