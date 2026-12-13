import { useEffect, useState } from 'react'

import { formatDataLoaded, loadFormatData } from './format-data'

/**
 * Si ya están las tablas de Edison y Genesys (`format-data.ts`). Con `needed`, las baja (una vez por página) y avisa cuando llegan: hasta entonces no se sabe si un deck
 * cumple esos formatos, así que quien revisa espera en vez de decir que cumple. La sala y el inicio de Online revisan el deck con ellas.
 */
export function useFormatTables(needed: boolean): boolean {
  const [loaded, setLoaded] = useState(formatDataLoaded)

  useEffect(() => {
    if (!needed || loaded) {
      return
    }

    let alive = true

    loadFormatData().then(
      () => alive && setLoaded(true),
      () => undefined,
    )

    return () => {
      alive = false
    }
  }, [needed, loaded])

  return loaded
}
