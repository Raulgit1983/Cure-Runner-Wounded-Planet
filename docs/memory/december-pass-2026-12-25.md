# Pase de diciembre — 2026-12-25

Informe del pase que Raúl pidió directamente a Claude: llevar el juego a su
mejor estado visual y de jugabilidad como sorpresa para Mateo, con una escena 3D
jugable. Resume qué existe, cómo está hecho, qué se comprobó y qué no.

- Rama: `claude/keen-keller-vv7m60`, sobre `18a4e1f` (main). Subida a origin.
- `main` sin tocar. Sin PR, sin fusión, sin despliegue: son decisiones de Raúl.
- Encargos que guiaron el trabajo: [december-2026/](december-2026/).

## 1. «Vuelta al planeta» — escena 3D jugable

**Qué es.** Una vuelta corriendo sobre el planeta de Mateo. Se abre con el botón
«Planeta 3D» de la portada o del cartel final. Un toque salta (mantener salta
más alto, hay salto en el aire). Cada nota despierta una de las 73 luces del
planeta o una de las 60 plantas del camino y hace sonar la siguiente nota de una
melodía original en do mayor pentatónica. El cielo pasa por noche, turquesa,
lila y amanecer. Las espinas quitan como mucho dos luces y nunca terminan la
vuelta; tras dos golpes seguidos Tiburoncín envuelve al personaje en una
burbuja. Una vuelta limpia dura entre 75 y 92 segundos; quien no salte nunca
también llega al final. Cierra con el planeta encendido y «El planeta aún
respira.».

**Qué no es.** No es un mundo de la cadena, no da ingrediente, no escribe
progreso y no afirma ningún final ni ninguna cura.

**Fidelidad a Mateo.** El planeta está modelado por código a partir de su dibujo
(`planet-original-v1.webp`, `planet-home.webp`): paneles menta con trama de
lápiz, aros con lente, puntales, grietas, musgo, sus tiritas cruzadas y raíces
retorcidas con manguitos acanalados. El personaje y Tiburoncín son sus dibujos
sin modificar, sobre planos que miran a la cámara, con las poses reales. La luna
es un recorte en tiempo de ejecución del fondo aprobado de Moonlight. Las
plantas siguen los helechos de la portada. Ningún archivo de arte cambió.

**Cómo está hecho** (`src/planet3d/`):

| Carpeta | Contenido |
| --- | --- |
| `index.ts`, `shell/` | `openPlanet3D()`, el `<dialog>`, carga, cierre y entrada táctil y de teclado |
| `runtime.ts`, `session.ts` | bucle de dibujo y controlador de la partida |
| `game/` | reglas puras y probadas: física del salto (escalada desde `runnerConfig.jump`), patrones, recorrido, modelo de carrera, piloto automático |
| `world/` | planeta, paneles, metal, raíces, jardín, cielo, luna |
| `actors/` | planos del personaje y de Tiburoncín, sombras |
| `play/` | notas, espinas, efectos |
| `render/` | materiales de tinta y lápiz, cadena de postproceso propia (una resolución de escena + bloom) |
| `audio/` | partitura (datos) y música sintetizada sobre el contexto de audio compartido |
| `core/` | reloj de compás, escalera de calidad adaptativa, espacio de pista |
| `hud/`, `content/` | HUD en DOM y todos los textos (`planetText.ts`) |

- Es un `<dialog>` con su propio lienzo y bucle, no una escena Phaser. Desde el
  cartel, Phaser se pausa y deja de escuchar mientras la escena está abierta.
- three.js (0.188) va en su propio trozo `three-core` (≈ 141 kB gzip) y solo se
  descarga al pulsar el botón. La cáscara ligera (`index.ts` y su CSS, unos
  5 kB gzip) viaja con la página a propósito: así el aviso de descarga fallida
  nunca depende de una descarga.
- La escalera de calidad baja resolución, desenfoque, multimuestreo, sombra y
  bloom por ese orden, y devuelve la calidad si bajar no ayuda (móviles
  limitados a 30 imágenes por segundo).
- Sin WebGL2 muestra «Este dispositivo no puede abrir el planeta en 3D.»; si
  falla la descarga (código o dibujos), «No se pudo descargar el planeta.» con
  «Reintentar». Los dibujos se piden antes de crear el contexto WebGL para que
  ese reintento sea posible. Sin conexión, reintentar no recarga la página.
- Solo en DEV: `window.__planet3d` (`step`, `until`, `autoplay`, `setIntro`,
  `setProgress`, `setQuality`, `getState`) y `?scene=planet3d`.

## 2. Juego 2D

**Nitidez (HiDPI).** El lienzo era de 360×640 y el navegador lo estiraba. Ahora
es k × 360×640 y cada cámara hace zoom k sobre el centro lógico, así que las
coordenadas de autor, las zonas táctiles y el texto DOM no cambian de
significado. k sigue al `devicePixelRatio` en cuartos, máximo 3, y máximo 2 si
el dispositivo declara 4 GB o menos, o 4 núcleos o menos. Todo vive en
`src/game/config/renderScale.ts`. Con k = 1 las capturas son idénticas píxel a
píxel a las anteriores.

**Jugabilidad y justicia.**

- La introducción de notas ya no congela la carrera: es una línea del HUD.
- Una pausa no gasta la gracia; cada reanudación da al menos 0,8 s.
- «Inicio» pide confirmación en los paneles de descubrimiento, fallo y final, en
  el cartel y en Chomper. Los paneles que aparecen solos ignoran toques durante
  400 ms. En el panel de fallo, «Inicio» reiniciaba la carrera por una capa
  invisible encima de los botones; corregido.
- Las pistas aparecen cuando su obstáculo entra en pantalla.
- Una nota recogida salta y deja motas; una perdida se apaga. La primera nota
  de la carrera siempre es alcanzable.
- Polvo al aterrizar, anillos en los saltos en el aire, vibración corta opcional
  en los golpes. Con movimiento reducido no hay polvo, anillos ni motas.
- La carrera se pausa sola cuando la pestaña o la app se ocultan.
- La etiqueta de la reserva ya no dice «USADA» al empezar un mundo.

**Sonido.** Las voces de cada señal están en `cueVoices.ts` (probado). El nivel
general sube tras un limitador (antes rondaba −40 dBFS; ahora el pico con todo
sonando a la vez mide −14 dBFS). Saltos doble y triple distintos, señal de
carrera fallida, latido de la reserva, señales viejas descartadas y salida
suspendida con la pestaña oculta. Solo las notas encienden la luna de Moonlight.

**Acabado visual.**

- Marcas de lápiz y el borde del suelo viajan a la velocidad de la carrera en
  los tres mundos (quietas con movimiento reducido). Las láminas de Mateo no se
  mueven.
- En móviles altos desaparecen las bandas oscuras: en el mundo 1 continúa el
  papel (su lámina, reflejada y desenfocada) y en los otros su tono de noche.
- Todos los brillos usan un único degradado suave (`addSoftGlow`).
- Un único telón DOM cubre lienzo, texto y HUD en las transiciones.
- Entrada de nivel recompuesta; nada se solapa a 320, 360 ni 390 px.
- Los paneles terminan por encima del personaje; los de Chomper lo dejan ver.
- La portada se funde en vez de cortar y un fallo de carga muestra un estado
  legible que se recarga con un toque.
- Las notas auxiliares se entintan antes de rellenar, con uniones redondas.

**Robustez.** Con el almacenamiento bloqueado (cookies desactivadas, algunos
modos privados, un marco incrustado) leer `sessionStorage` lanza un error;
`importWithRecovery` lo hacía después de cada carga correcta, así que el juego no
arrancaba. Ahora todo acceso está protegido y el progreso dura solo la visita.

## 3. Comprobaciones

- `npm run check`, `npm test` (296 pruebas), `npm run build`, `git diff --check`:
  en verde en la rama integrada.
- Recorrido táctil con reloj real de la portada a Chomper (390×844 y 360×640
  con movimiento reducido), más ayuda, galería, carrusel, pausa, confirmación de
  salida, fallo y reintento, cierres, editor de mensajes (sin enviar), Chomper
  ganado y perdido, y cartel.
- Escena 3D: vuelta completa con el piloto automático, los tres personajes,
  movimiento reducido, abrir y cerrar cinco veces (0 diálogos, 0 contextos
  WebGL vivos, mismos oyentes), contexto perdido y recuperado, descarga fallida
  y reintento.
- Build de producción: sin errores de consola, sin peticiones a otros dominios,
  three solo en su trozo diferido, sin `__planet3d` ni `?dpr=` en el código.
- Almacenamiento bloqueado: arrancan el juego y la escena 3D.
- `git diff 18a4e1f -- src/assets public` vacío: el arte de Mateo no cambió.

Todo ello en Chromium emulado con WebGL por software. Las imágenes son
correctas; las cifras de fluidez de ese entorno no significan nada.

### Revisión final

Cuatro revisores independientes examinaron el conjunto integrado (juego 2D,
escena 3D, plataforma y privacidad, y un recorrido conjunto en navegador) y un
verificador intentó refutar cada hallazgo. Se confirmaron once, que eran siete
problemas distintos. Todos están corregidos y vueltos a probar en navegador:

1. **Coste de las notas.** Cada unión redonda de tinta era un círculo de unos
   cien puntos que Phaser triangulaba de nuevo en cada imagen: unos 5 ms por
   imagen con una docena de notas, unos 20 ms con la CPU frenada a un cuarto
   (más que una imagen entera en un móvil medio). Ahora son remates de diez
   lados y el coste vuelve al de antes del acabado visual. Era el hallazgo más
   importante para la fluidez real.
2. **Sin conexión, «Planeta 3D» no hacía nada**, y un segundo toque abría la
   escena sin estilos. El aviso ahora siempre aparece.
3. **«Reintentar» sin conexión sustituía el juego por la página de error del
   navegador.** Ya no se recarga sin red.
4. **Un dibujo que no llegaba se anunciaba como «este dispositivo no puede».**
   Ahora es una descarga fallida, con reintento.
5. **«Otra vuelta» hacía saltar el planeta entero a otro ángulo.** La vuelta
   nueva empieza donde se paró el suelo.
6. **Con movimiento reducido el foco no llegaba a «Otra vuelta» ni a
   «Reintentar»**, y Escape tras perder el contexto WebGL reanudaba la carrera
   sobre un lienzo muerto.
7. **Si Chomper no se podía descargar, «Seguir» parecía muerto**: el aviso se
   escribía en un HUD transparente.

La revisión dio por buenos, entre otros: la política CSP (cero infracciones en
el build de producción), ninguna petición a otros dominios, las claves de
almacenamiento (solo progreso y personaje), los ganchos de depuración ausentes
en producción, el arte de Mateo sin cambios, las reglas de texto en todas las
frases nuevas, y el ciclo de vida de escenas, telón, pausa automática y audio.

## 4. Lo que no está comprobado

- Ningún móvil físico: fluidez, calor, latencia del toque, vibración, desbloqueo
  de sonido en iOS, botón atrás de Android. k = 3 pinta nueve veces más píxeles
  que antes; la escena 3D dibuja unos 270–280 mil triángulos por imagen.
- Nadie ha escuchado la música de la escena 3D ni la mezcla nueva.
- Ni Raúl ni Mateo lo han visto todavía.

Si algo va lento en un móvil real, los primeros ajustes son `MAX_RENDER_SCALE`
(2D) y el nivel inicial de `qualityLadder.ts` (3D).

## 5. Dejado a propósito

- El primer golpe sigue abriendo su panel explicativo, que congela la carrera.
- Barro bajo seguido de sabueso alto es el salto más justo del mundo 1; no se
  retocó porque la dificultad no era parte del encargo.
- Una reserva sin gastar se pierde al entrar en el mundo siguiente.
- «Encontraste la Nota Sol» aparece dos veces en el cierre del mundo 1.
- El arte de Chomper termina en un escalón suave bajo su cabecera.
- `docs/copy-lexicon.md` dice que el tiburón no tiene nombre en la interfaz,
  pero el texto publicado ya nombra a Tiburoncín; falta que Raúl decida cuál
  vale.
- Ingrediente y mensaje del Bosque Negro, significado de Chomper y final:
  sin cambios, siguen pendientes de Raúl.

## 6. Textos nuevos, para revisión de Raúl

Escena 3D (`src/planet3d/content/planetText.ts`): «Planeta 3D», «Abriendo el
planeta…», «Vuelta al planeta», «Toca para saltar», «Luz», «Notas», «Seguidas»,
«Otra vuelta», «Volver», «Seguir», «Salir», «Pausa» (solo lector de pantalla),
«Este dispositivo no puede abrir el planeta en 3D.», «No se pudo descargar el
planeta.», «Reintentar». Reutiliza «El planeta aún respira.».

Juego 2D: «Sigue las notas.» (línea del HUD que sustituye al panel de tres
frases). «Error / No se abrió. / Toca para recargar.» ya existía pero nunca
llegaba a verse.

## 7. Cómo se hizo

Auditoría en paralelo (mecánicas, render, flujo, sonido, restricciones), dos
encargos escritos, dos equipos en copias de trabajo aisladas (3D: mundo → juego
→ crítica con ojos frescos → pulido; 2D: nitidez → jugabilidad y sonido →
acabado → recorrido completo con arreglos), integración en la rama de la sesión
y una revisión final contrastada por verificadores independientes. Claude
revisó las capturas de cada etapa antes de integrarla.
