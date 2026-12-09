# Roadmap

Lo de largo plazo y lo descartado. **Lo accionable vive en el tablero de Trello «YGO UltraLab»** (`docs/tablero.md`): cada tarea, bug,
decisión que espera a Gastón y pendiente de verificar es una card ahí, no una línea acá. Una idea que se vuelve trabajo pasa a una
card y se borra de este archivo; lo que se descarta se queda abajo con su porqué.

## Largo plazo

- **Campo del celular en vertical** (L, idea abierta): acercar, desplazar o girar el campo para cartas más grandes; el techo hoy
  es `compact-field.ts` (a 320×568 las pilas miden unos 28 px de ancho y a 360×640, unos 41). Se propone antes de construir.

## En pausa o descartado

No se vuelve a proponer sin un motivo nuevo.

- **Bots nuevos o más ejecutores:** Gastón (2026-12-09): no se suman; se mejoran los que hay (card en Trello). Sin regla quedan Contact «C» (~23 s por jugada), Shiina, Token Collector y Gnomaterial.
- **Búsqueda general para el bot:** volver a un estado cuesta ~35 ms más ~0,3 ms por respuesta en escritorio (~12× en el celular) y
  lo oculto no se puede sortear; pide copia de estado, un servidor o un modelo entrenado.

- **Espectadores en salas automáticas:** el relay reenvía todo texto de un jugador a los espectadores, que verían el deck y la
  mano del invitado; abrirlas pide cifrado entre jugadores o un flujo aparte (`docs/duelos-automaticos.md`).
- **Acortador de enlaces con servidor:** se eligió un formato compacto sin servidor.
- **El logo:** en pausa hasta que Gastón lo retome.
- **Ver juntos los disparos con su número de eslabón:** el núcleo no dice cuántos quedan por preguntar.
- **Violeta dudoso en Duelo y Jugar:** la pasada corrigió lo claro (la fase de ahora en ámbar al mirar) y lo demás se deja así: empate
  y «vas segundo» en violeta (`DuelBanner`, `DuelMedal`), victoria del piedra-papel-tijera en lila (`DuelGames`), salas que esperan
  (`ArenaPanel`), aro de la carta arrastrada (`PracticeHand`), tipo de carta (`CardSheet`), cambio de fase de Pasos
  (`PracticeMatPanel`), luz y bisel de la carta grande (`DuelCardDock`), play y «enviar» con relleno (`ReplayBar`, `DuelChat`).
- **Límites aceptados que viven en su doc:** pasar de manual a automático reinicia el turno y pierde equipos y contadores
  (`app/auto/resume.ts`); sin volver atrás tras un error en el enlace automático y el guardado que no cubre un cambio de
  `ocgcore-wasm` (`docs/duelo-automatico-enlace.md`); el reloj de turnos que hace rendirse desde el propio dispositivo
  (`docs/duelo.md`).
