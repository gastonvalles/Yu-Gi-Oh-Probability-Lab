import { lazy, Suspense, useEffect, type ComponentType, type LazyExoticComponent } from 'react'

export type ProtoState = 'vacio' | 'cargando' | 'error' | 'lleno' | 'borde'

type Proto = ComponentType<{ state: ProtoState }>

/**
 * Los prototipos de las cards de diseño (`docs/tablero.md`): `proto-<id>.tsx` se abre en `/playground#proto-<id>?state=lleno` y sale en `npm run mockup -- <id>`.
 * Viven sólo en la rama `diseno/<id>`: nunca llegan a main (`protos-fuera-de-main.test.ts`) ni al build (`App.tsx` los carga sólo en `npm run dev`).
 */
const views: Record<string, LazyExoticComponent<Proto>> = Object.fromEntries(
  Object.entries(import.meta.glob<{ default: Proto }>('./proto-*.tsx')).map(([path, load]) => [path, lazy(load)]),
)

/** La señal para `npm run mockup`: el prototipo montó, cargaron las fuentes y pasaron dos cuadros. */
function Ready() {
  useEffect(() => {
    let frame = 0

    void document.fonts.ready.then(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => document.body.setAttribute('data-proto-ready', ''))
      })
    })

    return () => cancelAnimationFrame(frame)
  }, [])

  return null
}

export default function ProtoHost() {
  const [id = '', query = ''] = window.location.hash.replace(/^#proto-/, '').split('?')
  const state = (new URLSearchParams(query).get('state') ?? 'lleno') as ProtoState
  const View = views[`./proto-${id}.tsx`]

  if (!View) return <p className="p-6 text-body text-danger">No existe proto-{id}.tsx</p>

  return (
    <main className="mx-auto w-full max-w-content px-gutter py-6">
      <Suspense fallback={null}>
        <View state={state} />
        <Ready />
      </Suspense>
    </main>
  )
}
