# Checklist de crítica visual

Para criticar una pantalla o un prototipo sin depender de ninguna skill local. La pasa `ti-diseno` antes de entregar y el Jefe en
Revisión. Se mira a 390 y a 1440 px, en los cuatro estados (vacío, cargando, error, lleno). Un hallazgo es una nota, no una regla:
si choca con `docs/design-system.md`, gana él. Cada punto se contesta con un dato (un componente, un token, una medida).

1. **Jerarquía:** ¿un solo elemento domina, y es el número que decide? ¿Una acción principal por grupo?
2. **Cajas:** ¿hay más de dos niveles, un borde dentro de otro o una franja de color a un costado?
3. **Ritmo:** ¿la distancia sale de 4 · 8 · 16 · 24 y lo que va junto está junto?
4. **Color:** ¿significa algo (`ui/tone.ts`)? ¿El violeta es sólo de lo tuyo? ¿Texto blanco sobre todo relleno?
5. **Texto:** ¿hasta tres tamaños por bloque, sólo tokens, sin `text-[…]`? ¿Aguanta el largo del inglés?
6. **Contraste AA:** 4,5:1 el texto y 3:1 desde 24 px, también apagado y sobre arte.
7. **Delatores de IA** (`docs/design-system.md` regla 9 y `PRODUCT.md`): degradados, manchas, sombras que caen, vidrio, zoom al
   pasar el mouse, «chispas», guiones largos, rótulo en mayúsculas sobre un título, eslóganes y tríadas, grilla de tarjetas iguales
   con ícono en círculo. Con la skill local, además, `detect src public`.
8. **Tacto:** 44 px, lo más usado al alcance del pulgar, abrir algo no enfoca un campo de texto.
9. **Estados:** el error aparece tras un intento; lo vacío es una pista neutra; cargar es un `Skeleton` del alto final.
10. **Ancho:** sin scroll horizontal de 320 a 1440 px, el corte de 1101 y el celular acostado.
11. **Movimiento:** sólo `transform` y `opacity`; con movimiento reducido, un fundido; el campo no se mueve solo.
