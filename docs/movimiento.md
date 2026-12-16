# Movimiento

Cómo animar sin trabar la app (la mesa, en un celular); regla en `CLAUDE.md`.

## Con `motion`

`animate` de `motion/mini` (`motion-liviana.test.ts`): corre en el compositor y pesa ~3 KB; `m.*` de `motion/react` suma ~37 KB y anima en el hilo principal: no sin medirlo y sin el sí de Gastón. Duración en segundos y curvas como arreglo (`bezier()` de `app/motion.ts`); cuadros armados, con `playFrames`. Una clase `anim-…`: cuadros en `named-frames.ts`, motor en `named-motion.ts` (tiempos: `data-anim-delay`/`-ms`). Lo que cambia de clase y antes iba con `transition-*`: `useTween` (`app/use-tween.ts`).

## Curvas

Nada va en `linear`, salvo el reloj, un anillo que se barre, lo que gira sin fin y el parallax. Tres curvas (uso en `app/motion.ts`): `--ease-out`, `--ease-in-out`, `--ease-snap`; aparte, gravedad, golpe, invocación y bucles. En JS, sus espejos (`EASE_*`). Rebote: sólo `--ease-out-back` y `--ease-rebote-*`.

**El campo se mueve sólo a propósito** (el impacto, `app/field-impact.ts`, termina antes de medir la mesa); sin querer, es un bug. **Lo que entra y sale barre o rebota desde su lado, nunca en diagonal** (`index.css`); con movimiento reducido, fundido.

## La mesa: nada en el hilo principal

- Los efectos de un paso se fijan en el mismo dibujo de la jugada (`nextFxStep`), nunca en un efecto: un `setState` ahí redibuja la mesa con los vuelos en el aire.
- Un número que cuenta escribe por ref (`useLifeNumber(…, ref)`); su golpe, su «−N» y su barra (`scaleX`), en el mismo cuadro; un reloj, una hoja con su tick (`RoundClock`); lo que sigue al dedo, en un `requestAnimationFrame`; medir el DOM, leer y después escribir.
- La mesa es `memo` y compara `duel` y `duel.auto` campo por campo: lo que le pasa una pantalla, con `useMemo`/`useCallback`.

## Cartas en el compositor

- Sólo se anima `transform`/`translate`/`scale`/`rotate` y `opacity`, en `replace`: `motion` no suma. Dos movimientos, en dos elementos (afuera vuela, adentro gira).
- Un aro, sombra o destello es una capa dibujada que anima `opacity`/`scale` (`fx-ring`); ninguna carta ni casilla anima `box-shadow` ni el color del borde (`filter` sí: gris y atenuado, `CARD_TRANSITION`).
- Una sola carta a la vista que cruza la mesa vuela en 3D (`app/card-lift.ts`): afuera el camino y la subida, adentro la inclinación; brillo, sombra y polvo, capas. Derechos: reparto, barajado, mano, lotes, ocultas y la que llega con dos en el aire. Reducido: fundido.
- Ningún vuelo se corta: una jugada con cartas en el aire las retoma. Una animación que termina se cancela (`motion` lo hace solo): si no, la GPU no compone lo que sigue.
- Una marca no late para siempre (dos o tres veces y queda quieta); la cadena, hasta resolver; un material elegido, mientras se elige (a 1,25 Hz).
- Lo que se mueve sin parar anima `transform` en su propio elemento, nunca una `@property` ni una variable (repinta). La estela de un ataque (`ChevronTrail`): un halo dibujado que corre con `translate`.

## Entrar y salir

- Lo que entra en tanda va con `anim-stagger`; un `fixed` adentro se corre: va por portal.
- **Lo que se abre entra con `motion`** (`enter()` o `useEnter`, en `app/use-presence.ts`) **y al cerrarse sale** al revés. Trampas: `<Presence>` sola no anima (el hijo llama a `usePresence`, o pasa por `Modal` / `SideDrawer` con `isOpen={!useLeaving()}` y ata Escape, el scroll y el foco a `!leaving`); una `key` que cambia al cerrar o un `return null` antes del `Modal` matan la salida (para esconder sin cerrar, `hidden`).
- **Invocar del Extra o un Ritual** (`app/summon-entrance.ts`) frena el duelo hasta que se va su velo (`onEntering`).
- **La cadena en grande** (`ChainNotice.tsx`), sólo al encadenar; al resolver se funde (0,2 s) y quedan los medallones (`ChainBadge`). Ritmo: `chainDwell`, que sus gestos (`CHAIN_BEAT_MS`) no alargan. **Flipbooks** (`app/flipbooks.ts`): una imagen que salta por `translate` (`flipFrames`).
- **Sin animar, a propósito:** las cubiertas del duelo, los carteles con temporizador (el turno, la moneda y el dado, los avisos), lo que despliega en el flujo (`InfoTip`, `MultiSelect`, `<details>`) y lo que cierra navegando.
