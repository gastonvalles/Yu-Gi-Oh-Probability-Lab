import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { replayMat, type MatAction, type MatState } from './practice-mat'
import { clearPracticeSession, readPracticeSession, writePracticeSession } from './practice-session-store'

/**
 * Una partida en la mesa: la mesa inicial y las jugadas. `cursor` dice hasta qué jugada se ve:
 * igual a la cantidad de jugadas es "en vivo"; menos, se está reproduciendo un combo.
 */
export interface MatSession {
  initial: MatState
  actions: MatAction[]
  cursor: number
  /** Nombres de las cartas de un combo cargado (por si alguna ya no está en el deck). */
  names: Record<string, string>
  /** Se está viendo un combo guardado (la mesa arrancó con jugadas): sólo entonces se muestran los controles de replay. */
  replay: boolean
  /** El combo que se repasa trae marcas seguras (`SavedCombo.sure`): la mesa le cree el Péndulo (`surePendulum`). */
  sure?: boolean
}

const clamp = (value: number, max: number) => Math.min(Math.max(0, Math.trunc(value)), max)

/**
 * Con `persist`, la partida se guarda en el navegador (`practice-session-store.ts`) en cada cambio y `restore` la retoma tras recargar: `deckKey`, la huella del deck con que se
 * juega (la de la partida es la del deck al empezarla); `paused`, no se guarda mientras tanto (un combo que llegó por enlace); `manual`, se guarda que se jugaba en la mesa manual.
 * Sin `persist` (las pruebas de la mesa), sólo vive en memoria.
 */
interface MatSessionPersist {
  deckKey: string
  paused?: boolean
  manual?: boolean
}

export function useMatSession(persist?: MatSessionPersist) {
  const [session, setSession] = useState<MatSession | null>(null)
  const state = useMemo(() => (session ? replayMat(session.initial, session.actions, session.cursor) : null), [session])
  const deckKey = persist?.deckKey ?? null
  const deckKeyRef = useRef(deckKey)
  // El deck de la partida en curso: se fija al empezarla (o al retomarla), así un deck que cambió después no se le pega.
  const owner = useRef<string | null>(null)

  useEffect(() => {
    deckKeyRef.current = deckKey
  }, [deckKey])

  const enabled = persist !== undefined
  const paused = persist?.paused === true
  const manual = persist?.manual === true

  useEffect(() => {
    if (enabled && session && !paused && owner.current !== null) writePracticeSession(owner.current, session, { manual })
  }, [enabled, session, paused, manual])

  /** Nueva mesa; con jugadas (un combo cargado) arranca en el paso 0 para reproducirlo. `live`: sigue en vivo después de la última (la partida que viene del automático). `sure`: `MatSession.sure`. */
  const start = useCallback((initial: MatState, actions: MatAction[] = [], names: Record<string, string> = {}, live = false, sure = false) => {
    owner.current = deckKeyRef.current
    setSession({ initial, actions, cursor: live ? actions.length : 0, names, replay: !live && actions.length > 0, sure })
  }, [])

  /** Retoma la partida guardada para el deck de ahora (true si había una); una de otro deck se borra. */
  const restore = useCallback((): boolean => {
    const key = deckKeyRef.current
    const stored = enabled && key !== null ? readPracticeSession(key) : null

    if (!stored) return false
    owner.current = key
    setSession(stored.session)
    return true
  }, [enabled])

  /** Una jugada nueva: lo que seguía en una reproducción se descarta (el combo guardado no cambia). */
  const dispatch = useCallback((action: MatAction) => {
    setSession((current) => current && { ...current, actions: [...current.actions.slice(0, current.cursor), action], cursor: current.cursor + 1 })
  }, [])

  const seek = useCallback((step: number) => {
    setSession((current) => current && { ...current, cursor: clamp(step, current.actions.length) })
  }, [])

  /** En vivo borra la última jugada; reproduciendo, vuelve un paso. */
  const undo = useCallback(() => {
    setSession((current) => {
      if (!current || current.cursor === 0) {
        return current
      }

      const live = current.cursor === current.actions.length
      return { ...current, actions: live ? current.actions.slice(0, -1) : current.actions, cursor: current.cursor - 1 }
    })
  }, [])

  const clear = useCallback(() => {
    setSession(null)
    if (enabled) clearPracticeSession()
  }, [enabled])

  return { session, state, start, dispatch, seek, undo, clear, restore }
}
