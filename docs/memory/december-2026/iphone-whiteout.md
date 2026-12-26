# El blanco del iPhone — qué pasó y cómo se cerró (26 de diciembre de 2026)

## Lo que vio Raúl

Jugó la versión subida a `main` en su iPhone 11 Pro, en Safari. «Empiezas a jugar bien,
pero hay un momento en que empiezas a hacer este tipo de relámpago y se queda así durante
mucho rato la cosa.» En la captura el juego entero está lavado a blanco, con una nube de
puntos negros y blancos. También: «la sombra del héroe o su reflejo no se ven».

## La causa

Safari dibuja WebGL con Metal y compila los sombreadores con «fast math». Allí varias
operaciones de GLSL que la norma deja sin definir dan un valor que no es un número (NaN),
donde el ordenador de comprobación (Chromium sin tarjeta gráfica) da uno corriente:

- `pow(x, y)` con `x` negativo;
- `smoothstep(a, b, x)` con `a >= b`;
- `sqrt` de un negativo, `normalize` de un vector nulo, `acos` fuera de −1..1, dividir
  entre cero.

Con suavizado de bordes (4x MSAA, niveles de calidad 0 a 2) un valor interpolado se lee
**fuera** de su triángulo en los bordes, así que algo como `pow(1.0 - vAt.y, 0.8)` recibe
una base negativa aunque `vAt.y` nunca pase de 1 en los vértices.

Dos sitios lo hacían en el primer mundo:

- los **postes de luz del último tramo** (`run/lastStretch.ts`), desde el pulso 145 hasta
  el final: el blanco largo;
- la **estrella fugaz** (`world/sky.ts`), un segundo cada once: los relámpagos.

Un solo píxel así basta. La imagen se dibuja en coma flotante; el primer paso del
resplandor de three.js convierte infinito (y NaN en algunas tarjetas) en 65504, el
desenfoque lo reparte por toda la pantalla y el grano de la pasada final, que no tenía
tope, hacía los puntos. El héroe y su sombra estaban debajo de ese blanco.

Reproducido aquí forzando solo `pow(negativo) = NaN`: con los sombreadores de `main`,
286 156 píxeles perdidos en 162 de 216 imágenes del primer mundo, desde el pulso 145;
ocultando los postes de luz desaparece.

## El arreglo, en dos capas

**1. Ningún sombreador pide un resultado sin definir** (seis commits, uno por zona).
Reglas, vigiladas desde ahora por `src/planet3d/render/shaderRules.test.ts`, que lee todo
el GLSL de `src/planet3d`:

- un `smoothstep` siempre con bordes que suben; el que bajaba se escribe
  `1.0 - smoothstep(b, a, x)`, que es exactamente lo mismo;
- `pow`, `sqrt`, `log` con el argumento dentro de `max(…, 0.0)`, `clamp(…)` o `abs(…)`
  (la prueba mira el suelo, no solo el nombre), o el cuadrado escrito como producto;
- `acos`/`asin` dentro de `clamp`;
- un punto que no debe verse se saca de la pantalla, nunca `gl_PointSize = 0.0`
  (se dibuja igual, de un píxel);
- lo que se mezcla con alfa lleva el alfa entre 0 y 1.

Lo que la prueba no puede ver (`normalize`, `atan`, bordes que son expresiones, divisores)
lo leyeron a mano los autores y los revisores: 124 líneas, juzgadas seguras.

**2. Un píxel malo ya no puede lavar la imagen** (`render/pipeline.ts`). Al copiar la
escena a la imagen de trabajo, y otra vez al leerla para el resplandor y para la pasada
final, `finite()` deja en negro lo que no es un número y recorta el resto a `CEILING`
(32; lo más brillante que la escena escribe de verdad es 16 a 33, en un puñado de
píxeles). La prueba se hace sobre los **bits** del número, que es lo único que «fast
math» no puede plegar; `isnan`/`isinf` van además en las dos pasadas pequeñas (en Safari
18.2 o posterior apagan «fast math» para ese programa) y **no** en la pasada final, cuyo
bucle de doce muestras iría más lento. El desenfoque de miniatura confía en lo que lee y
por eso solo corre donde hay suavizado (`setSize`). El grano se detiene al llegar al
blanco en vez de crecer con él.

## La sombra y el reflejo

- Durante el blanco estaban enterrados, como todo.
- Sin blanco, la sombra se dibujaba pero casi no se veía, en cualquier aparato: su parte
  oscura quedaba tapada por el cuerpo y sobre el suelo claro del planeta ya sano quitaba
  un 15 % de luz. Ahora la mancha es algo más ancha que el cuerpo, oscura hasta cerca del
  borde, y se apaga más despacio cuando salta (`characters/groundShadow.ts`). Es la
  misma tinta; no hay forma nueva. Raúl juzga si le gusta.
- **Reflejo** del héroe solo hay en la montaña de la luna (en la pizarra y en los
  espejos), y solo en los niveles de calidad altos. En el planeta y el bosque no existe.
- La sombra con la silueta del dibujo se apaga en los niveles 3 y 4 (teléfonos lentos);
  la mancha queda siempre.

## Comprobado

Todo lo de abajo, en Chromium sin tarjeta gráfica: aquí no hay ningún iPhone.

**En el teléfono de Raúl** (iPhone 11 Pro, Safari, desde la página privada de revisión,
26 de diciembre): «Se ve muy bien». Es su frase entera; no dijo hasta dónde jugó ni
nombró la sombra, así que el último tramo del primer mundo y la sombra quedan vistos
por él solo en la medida en que esa frase los cubre.

- Con `pow(negativo) = NaN` en todos los sombreadores y 4x MSAA, partidas enteras:
  antes, 286 156 píxeles perdidos en el primer mundo; después, **cero** en los cuatro
  capítulos (números al final de esta página).
- Metiendo a mano NaN, infinito o un alfa absurdo en la sombra del héroe: la imagen sale
  normal, o con un brillo pequeño a sus pies; en `main` era el blanco entero.
- Con `isnan`/`isinf` plegados, con la prueba de bits quitada, y con ninguna de las dos:
  las dos primeras salen limpias; la tercera, un brillo local.
- Posiciones de vértice capturadas en los cuatro capítulos: ningún NaN ni infinito.
- Imagen de antes y de después, juego corriente: el mundo es idéntico. Lo que cambia
  entre dos partidas (también de la misma versión) es lo que corre en tiempo real:
  la postura de Tiburoncín, la barra de luz, el aviso «Toca para saltar».
- Cuatro revisores independientes leyeron el arreglo buscando cómo romperlo: nada que
  rompa el teléfono. Sus mejoras están aplicadas (la pasada final sin `isnan`, la prueba
  más estricta, el alfa de la columna de luz, la sombra).

## La subida

Raúl, 26 de diciembre: «Si va a tardar mucho publica lo que hay». El arreglo y la sombra
fueron a `main` ese día, sin el sonido del salto y del choque, que seguía en
construcción. Antes de subir, el juego ya construido (el mismo que construye el
despliegue) se sirvió bajo su ruta de la web y se jugó solo con toques desde la primera
página hasta «El planeta aún respira.»: sin errores de página, sin peticiones fallidas y
sin pedir nada a otro servidor.

## Para quien siga

- `window.__planet3d.light()` (solo en build de desarrollo) mide lo que la escena escribió
  de verdad: lo más brillante, lo más oscuro y cuántos píxeles no son números.
- Un sombreador nuevo que rompa las reglas hace fallar `shaderRules.test.ts` con archivo
  y línea.
- No quitar la prueba de bits de `finite()` creyendo que `isnan` basta: antes de Safari
  18.2 se puede plegar.
- Si un nivel de calidad futuro tuviera desenfoque de miniatura sin suavizado, el bucle
  de la pasada final necesitaría `finite()` otra vez; hoy `setSize` lo impide.
- Los colores interpolados que nadie recorta (`vColour`, `vGlow`…) todavía pueden dar un
  píxel suelto equivocado pero finito en un borde; el tope lo deja en 0..32.

## Números (build de desarrollo del commit del arreglo, 390×844, 4x MSAA)

Partida entera con el jugador automático, una medida cada medio segundo, con
`pow(negativo) = NaN` forzado en todos los sombreadores:

| Capítulo | Imágenes | Píxeles perdidos | Lo más brillante | Lo más oscuro | Sobre el tope (32) |
|---|---|---|---|---|---|
| Planeta herido | 216 | 0 | 24,1 (final) | −0,12 | 0 |
| Montaña de la luna | 181 | 0 | 12,3 | −0,17 | 0 |
| Bosque negro | 215 | 0 | 16,4 | −1,48 | 0 |
| Chomper | 230 | 0 | 4,3 | −0,26 | 0 |

Con los sombreadores de `main` y la misma prueba: 286 156 píxeles perdidos en 162 de 216
imágenes del planeta herido. La montaña, además, escribía −32 752 en imágenes sueltas
(un borrón oscuro que ya estaba en `main`); ahora lo más oscuro es −0,17.

`npm run check` limpio; 979 pruebas; `npm run build` pasa. Trozos (gzip): bosque 24,98,
montaña 24,57, Chomper 22,99, planeta 22,04 (límite 25); sonido 35,62; primer trozo
16,02; `runtime` 20,36 (antes 20,01).
