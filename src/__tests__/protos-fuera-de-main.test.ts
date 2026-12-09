import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

/**
 * Los prototipos de las cards de diseño (`src/components/playground/protos/proto-<id>.tsx`, `docs/tablero.md`) viven sólo en la rama `diseno/<id>`, que no se mergea:
 * en main la carpeta lleva únicamente el anfitrión. Si un prototipo llega a una PR, el gate lo frena acá; `ti-frontend` reconstruye con las piezas de `ui/`.
 */
it('protos/ sólo lleva el anfitrión: un prototipo de diseño no llega a main', () => {
  expect(readdirSync(fileURLToPath(new URL('../components/playground/protos', import.meta.url)))).toEqual(['ProtoHost.tsx'])
})
