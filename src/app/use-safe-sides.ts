import { useSyncExternalStore } from 'react'

/** Lo que el sistema se guarda en cada borde (`env(safe-area-inset-*)`): la isla y la barra de inicio del iPhone acostado, unos 47 px a cada costado y 21 abajo. En px. */
export interface SafeSides {
  left: number
  right: number
  bottom: number
}

const NONE: SafeSides = { left: 0, right: 0, bottom: 0 }
let last: SafeSides | null = null

// `env()` sólo se resuelve en una caja de la página: se mide con una sonda invisible, una vez y de nuevo al girar o cambiar el tamaño (no en cada lectura), y se guarda el mismo objeto mientras no cambie.
function measure(): SafeSides {
  if (typeof document === 'undefined' || !document.body) return NONE
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'
  document.body.append(probe)
  const style = getComputedStyle(probe)
  const next = { left: parseFloat(style.paddingLeft) || 0, right: parseFloat(style.paddingRight) || 0, bottom: parseFloat(style.paddingBottom) || 0 }
  probe.remove()
  if (!last || next.left !== last.left || next.right !== last.right || next.bottom !== last.bottom) last = next
  return last
}

const read = () => last ?? measure()

function subscribe(onChange: () => void) {
  const update = () => {
    measure()
    onChange()
  }
  window.addEventListener('resize', update)
  window.addEventListener('orientationchange', update)
  return () => {
    window.removeEventListener('resize', update)
    window.removeEventListener('orientationchange', update)
  }
}

/** Los bordes del sistema, medidos de nuevo al girar o cambiar el tamaño de la ventana (sólo los pide quien los usa: el celular acostado). */
export function useSafeSides(active: boolean): SafeSides {
  return useSyncExternalStore(active ? subscribe : noop, active ? read : none, none)
}

const noop = () => () => {}
const none = () => NONE
