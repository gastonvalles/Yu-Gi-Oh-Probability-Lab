# Tablero

El tablero «YGO UltraLab» de Trello es la **única fuente de verdad** del trabajo. Lo escribe sólo el Jefe de TI (`docs/departamento-ti.md`):
los agentes reportan y el Jefe lo pega en la card; así no hay carreras. El chat se compacta; el tablero no.

## Ritmo

Sprint de hasta 7 días con una meta en una línea: el Jefe propone la meta y las cards, Gastón da un sí por meta. Daily: el tablero,
sin ritual. Review: capturas y notas del parche. Retro: 5 líneas (qué anduvo, qué no, qué cambiamos). El reporte a Gastón dice
hecho, en curso y bloqueado, con a lo sumo 3 decisiones pendientes.

## Columnas

Entrada → Refinada → **Diseño / Prototipo** → **Aprobación Visual (Gastón)** → Sprint → En curso (WIP 6) → Revisión → Gate →
Mergeada → QA producción → Hecho. Carriles: **Expedite** (lo roto en producción, pasa por delante), **Bloqueada** (dice qué espera
y de quién) y Wishlist. **Hecho = mergeada y verificada en producción.**

- **Entrada:** todo lo que aparece, una card por cosa. **Refinada:** el `ti-tech-lead` la deja con la plantilla completa, tamaño,
  archivos y `Visual: sí/no`. Sin eso no sale.
- **Diseño / Prototipo (WIP 3):** `ti-diseno` arma el prototipo y la Ficha de Handoff. **Aprobación Visual:** Gastón mira las
  capturas y las decisiones abiertas; sin su «dale» escrito en un comentario de la card, no pasa. Si después cambia lo aprobado, la
  card vuelve a Diseño.
- **Sprint → En curso:** una card empieza sólo si sus archivos no se pisan con otra en curso (candados; puntos calientes
  `PracticeMat.tsx`, `DuelScreen.tsx`, `src/index.css`, `DeckModeScreen.tsx`).
- **Revisión:** el Jefe lee el diff contra la Ficha de Handoff y contra los criterios. **Gate:** `npm run gate`, una vez.

## Quién salta Diseño

Cambio visual es lo que cambia el layout, la jerarquía, el color, el texto o el movimiento de una pantalla **más allá de restaurar
lo que el sistema de diseño ya dice**. El Tech Lead lo marca en la card (`Visual: sí/no`) y Gastón puede corregirlo.

| Etiqueta | Va por Diseño |
|---|---|
| Rojo `[Bug]` | no, si lo arregla hacia la regla ya escrita (ej. «el campo se mueve»); sí, si hay que decidir cómo se ve |
| Violeta `[Bots]`, amarillo `[Datos]`, naranja `[Proceso]` | no |
| Azul `[Responsive]` | no, si sólo cumple una regla medida (sin scroll horizontal, 44 px); sí, si inventa un layout (ej. el duelo acostado) |
| Verde `[Mejora]` y `[UI]` (comparten color: el tablero tiene seis; lo que manda es `Visual:` en la card) | sí, si cambia lo que se ve |

## Plantilla de card

Los bloques con ★ son obligatorios; sin ellos la card no sale de Refinada. Una card = una PR, salvo que Gastón diga otra cosa.

```
Tipo: [Bug|Mejora|Responsive|Bots|Datos|UI|Proceso]   Tamaño: S|M|L   Visual: sí|no
★ Pedido: con las palabras de Gastón y la fecha.
★ Hoy: cómo está, medido (archivo:línea, px, tiempos). Lo descartado va en comentarios.
★ Propuesta / Handoff visual: «No aplica: <motivo>» o la Ficha de Handoff (ver abajo) con la ruta de las capturas.
★ Archivos / Candados: rutas o globs que toca y con qué otra card se pisa.
★ Criterios de aceptación: medibles; QA los pasa a E2E.
  Tests: cuáles se adaptan y cuáles son nuevos.   Nota del parche: borrador para usuarios, en voseo.
```

**Ficha de Handoff** (la escribe `ti-diseno`, la aprueba Gastón, la construye `ti-frontend`): objetivo y la ley de UX que manda ·
jerarquía (1º, 2º, 3º) · componentes de `ui/` con su variante (y cuáles faltan, con su muestra en `/playground`) · comportamiento
a 390, acostado (844×390), 1101 y 1440 px · los cuatro estados con su texto es/en · leyes que cumple y cuáles paga · contraste AA
con los pares medidos · decisiones abiertas.

**Checklist de Design Gate** (una checklist de Trello en cada card visual; el Jefe la tilda):

- Prototipo `#proto-<id>` con vacío, cargando, error y lleno, y capturas a 390, 844×390, 1101 y 1440.
- Handoff completo, con los componentes y tokens que existen (o una variante nueva con su muestra).
- Leyes de UX dichas, contraste AA medido, pasada anti-IA y la lista de `docs/critica-visual.md`.
- Textos es/en en voseo, revisados por `ti-contenido`.
- Gastón aprobó (comentario con fecha).

## Prototipos y capturas

`ti-diseno` trabaja en una rama `diseno/<id>` que **nunca se mergea ni se sube**: el prototipo vive en
`src/components/playground/protos/proto-<id>.tsx` (sólo en `npm run dev`; el build no lo lleva y `protos-fuera-de-main.test.ts`
lo frena si llega a un PR). `npm run mockup -- <id>` levanta el servidor, captura cada estado y tamaño en
`.claude/mockups/<id>/` (ignorado por git) y arma una hoja de contacto. `ti-frontend` parte de `origin/main`, nunca de esa rama.
Un prototipo es liviano: componentes de `ui/` y datos de muestra, sin la mesa, workers ni el núcleo.

## Lo que pasa fuera del tablero

- **QA en producción:** si falla, el Jefe abre la card en Expedite con la traza y la captura. El issue `qa-prod-fallo` de GitHub
  sigue siendo la alarma diaria; el Jefe lo refleja en Expedite.
- **Notas del parche y Novedades:** como en `CLAUDE.md`; el borrador vive en la card hasta el merge.
