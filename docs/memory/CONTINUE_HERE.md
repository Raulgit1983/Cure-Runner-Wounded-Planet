# Continúa aquí — instrucción vigente de Raúl, 2026-12-25

## Relevo de la noche del 25 al 26 de diciembre (leer primero)

Raúl se fue a dormir y dejó a Claude a cargo: «tú encárgate de terminar todo por
nuestra parte y terminar todo lo que podamos, lo mejor posible siempre»; «no quiero
escuchar la música sola antes, sino con el juego integrada». Sus frases y las
decisiones tomadas están en [december-2026/journey3d-brief.md](december-2026/journey3d-brief.md)
(«Quinto aviso»). Esta nota es el estado a las 08:00 UTC del 26; si la sesión se
cortó, aquí está lo que falta.

**En la rama `claude/keen-keller-vv7m60` (subido, `59e2002` o posterior):** el viaje
3D entero con la reunión de los amigos en la orilla, el encaje en pantallas, el pase
de rendimiento, el motor nuevo de la banda (primer paso: paletas de timbre como
datos; borradores A, B y C del primer planeta; un borrador para luna, bosque y
Chomper) y **los arreglos de los cinco críticos**: cuatro áreas (`j3d/f1` a `f4`)
comprobaron y corrigieron unos noventa hallazgos, cada una con su revisor, y están
unidas con los seis parches que se pidieron entre sí. Después entraron **el segundo
paso del motor de sonido** (`j3d/md` hasta `780d8a3`: la respuesta del mundo con su
hueco, las tres bandas igual de fuertes a −19,9 LUFS, `?banda=` también en la versión
construida) y **la revisión de costuras** (`j3d/v1` a `v3`: tres revisores miraron el
juego ya unido, encontraron 15 cosas —una grave— y tres arregladores las corrigieron,
cada uno con su comprobador). Puertas sobre el árbol unido: `npm run check` limpio,
884 pruebas, `npm run build` pasa; un recorrido por los botones reales, de la primera
página al cartel final, sin errores de página. Trozos (gzip): planeta 21,97 kB,
montaña 24,39, bosque 24,91, Chomper 22,86 y la reunión 3,47 en su propio archivo
(límite 25 por mundo); primer trozo de la página 16,02 (no debe crecer); sonido
compartido 31,86 (límite 36).
Nadie ha escuchado el sonido nuevo ni lo ha probado en un teléfono de verdad.

Lo que arregló la revisión de costuras: un navegador sin sonido ya no dice «no puede
abrir el 3D» (juega en silencio, también el 2D); un iPhone anterior a iOS 15.4 abre
el juego 2D en vez de una página oscura sin salida; tocar al ritmo sobre «Inicio» ya
no cierra el viaje (pregunta, y la pregunta no queda bajo el mismo dedo); tras
«Seguir» en la pausa, Chomper no puede golpear durante 1,5 s y la burbuja lo enseña;
con el teléfono tumbado o muy corto la primera página enseña «Jugar»; Tiburoncín se
aparta a la izquierda cuando llega un silencio; el mundo pequeño de Chomper en el
vuelo es la orilla donde se aterriza.

**Página privada de revisión (solo de Raúl):**
<https://claude.ai/artifact/HBmKaRiG8bxjV3SjYkSwwq> — el juego completo de esta rama.
Al abrirla pregunta qué banda toca en el primer planeta (A, B o C: las mismas notas,
otro timbre) y una letra pequeña en la esquina dice cuál suena. En la versión
construida `?banda=a|b|c` cambia la banda de verdad (comprobado: sin valor o con un
valor desconocido suena A).
Se actualiza con `make-artifact-bands.py` (copia `dist/`, quita la CSP del juego
porque el visor pone la suya, añade el selector de bandas) y se vuelve a subir a la
misma página. La página pública de diciembre **no se toca**: es la versión anterior
que Raúl pidió conservar.

**Lo que está en marcha (ramas locales `j3d/*`, no subidas hasta que se unen):**

1. *Sonido del primer planeta.* El segundo paso del motor ya está unido. Tres
   orquestadores afinan ahora cada banda en `j3d/pa`, `j3d/pb` y `j3d/pc` (A banda de
   cámara, B caja de música y mecanismo, C orgánico y mecánico = el camino elegido
   por Astra); después se igualan dentro del juego, se revisan y se entregan en
   `j3d/md`. Mapa para el equipo:
   [december-2026/escucha/contraste-claude.md](december-2026/escucha/contraste-claude.md).
   Dos peticiones pequeñas de los equipos de arreglos van en el encargo del
   integrador de los otros mundos: en `audio/proof/render.ts` usar `noteBeat` y
   `songStart` de `chapters/chomper/arenaSpace`, y un suelo de duración para la nota
   rápida que se toca tarde. Una más, de la revisión de costuras: dar 30 s de límite
   a la prueba «makes nothing in the middle of a run» de
   `audio/chapterMusic.test.ts`, que con la máquina cargada pasa de 5 s (no es un
   resultado malo, es lentitud).
2. *Los otros mundos.* En `j3d/wm` (luna: vidrio y aliento), `j3d/wf` (bosque:
   madera, lengüeta y piel) y `j3d/wc` (Chomper: una lengüeta grave con dos voces, y
   la canción final que reúne los colores); un integrador los une en `j3d/w`, iguala
   el volumen de todo el viaje y dos revisores miden. Guion:
   `scratchpad/sound/wf/worlds-run.js` (no está en el repositorio).
3. *Después:* unir `j3d/md` (las tres bandas terminadas) y `j3d/w` a la rama,
   verificación final y actualizar la página de revisión.

**Decisiones que esperan a Raúl:**

- **Subir a `main`.** Está autorizado una vez («Súbela directa») para la versión
  completa. No se hizo de noche: es la página que Mateo puede abrir y una sorpresa
  estropeada no se deshace. Espera su palabra.
- **Qué banda suena por defecto** en el primer planeta (se elige jugando).
- **Cuánto regala la canción.** Sin tocar la pantalla se recogen 113 de 126 notas
  en el planeta (90 %), 82 de 97 en la montaña y 133 de 142 en el bosque. Propuesta
  del equipo: bajar un poco el alcance del héroe (1,98 → 1,9) para que las notas
  altas pidan un salto. No se cambió.
- **El doble salto** nunca hace falta (la nota más alta está a 2,70 y un salto llega
  a 3,33). Propuesta: dejarlo como placer libre, o colgar chispas de luz (no notas)
  donde solo llega el doble salto. No se cambió.
- **«Seguidas»**: el contador de notas seguidas ya estaba en diciembre. Propuesta:
  quitarlo (desaparece tras un fallo y la partitura ya enseña lo recogido).
- **El final** canta siempre las frases A1 a A4; un crítico propone que vuelva una
  frase B si se guardó entera.
- **Ajustes revisables de esta noche** (regla del proyecto: piedad y reintento):
  tras perder con Chomper, «Reintentar» conserva las notas ya atrapadas; «¡Ahora!»
  llega 0,25 s antes del ataque; el cartel final y los paneles esperan un toque
  nuevo antes de responder; la última canción no se salta tocando (un dedo quieto
  la adelanta). Los números están en `cue.ts`, `touchGuard.ts`, `hud/arming.ts` y
  `POSTER_WAITS` de `src/ui/JourneyPoster.ts`.
- **De la revisión de costuras:** «Salir» en la pausa e «Inicio» en la tarjeta del
  final preguntan ahora «¿Volver al inicio?» antes de cerrar el viaje (un toque más
  para quien de verdad quiere salir). En teléfonos cortos en vertical (menos de
  640 px visibles) la primera página no enseña la línea pequeña «De un dibujo a un
  mundo», para que quepan el nombre, las palabras y «Jugar». Pausar en cada ataque de
  Chomper deja pasar cada uno sin daño (la misma piedad que en los mundos).
  Tiburoncín se ve un cuarto más pequeño mientras llega un silencio (`HUSH.off` en
  `run/runMode.ts`).
- **El aspecto de Chomper** (S larga y fina, cabeza roja arriba y dorada abajo) y
  **la montaña azul y violeta** siguen los dibujos de Mateo; conviene ponerlos al
  lado de sus hojas.
- **Palabras que cambiaron de sitio o son nuevas** (ninguna inventa historia):
  «En el aire, toca otra vez.» en «Cómo jugar»; «Abriendo el mundo…» (antes
  «Abriendo el siguiente mundo…»); la tarjeta del primer mundo ya no repite su
  título; «Sonido» (solo leído en voz alta, botón del altavoz de la pausa);
  «corchea y dos semicorcheas» y «dos semicorcheas y corchea» en la página de notas;
  «Este dispositivo no puede abrir el planeta en 3D.» también en la primera página.

**No hacer:** sobrescribir la página pública de diciembre (se conserva como versión
anterior); tocar `src/assets` o `public`; añadir palabras en pantalla sin Raúl.

## Estado vigente — pase de diciembre, 2026-12-25 (hecho en rama; pendiente de Raúl)

Raúl abrió él mismo una sesión de Claude Code y pidió llevar el juego a su mejor
estado visual y de jugabilidad como sorpresa para Mateo, con una escena 3D
jugable. **Claude vuelve a estar activo cuando Raúl lo invoca**; Raúl confirmó
que paga Claude Max, así que el veto a Fable por coste queda retirado. Todo lo
que más abajo diga «no activar Claude» o «Codex/Astra único escritor» es
histórico (septiembre).

**Dónde está.** Rama `claude/keen-keller-vv7m60`, sobre `18a4e1f` (main), subida
a origin. `main` no se ha tocado: no hay fusión, PR ni despliegue. Raúl tiene una
página privada de revisión con el build jugable, creada desde la sesión.
Informe completo: [december-pass-2026-12-25.md](december-pass-2026-12-25.md).
Encargos originales: [december-2026/](december-2026/).

**En curso: «El viaje en 3D».** «Jugar» abre un viaje en 3D por los cuatro mundos
hasta el cartel final; el juego 2D sigue entero en «Jugar en 2D». La puerta se
cambia con una palabra en `src/app/primaryDoor.ts`. El recorrido completo ya
funciona con canciones, reglas y textos definitivos; las figuras y los mundos 2, 3
y 4 son todavía provisionales. Diseño y reparto de trabajo, única referencia:
[december-2026/journey3d-design.md](december-2026/journey3d-design.md). Sustituye lo
que el punto 1 de abajo dice sobre la escena 3D (ahora guarda el mundo alcanzado y
usa los objetos y frases del 2D). Pendiente de Raúl: sección 9 de ese archivo.

**Qué existe ahora (no rehacer).**

1. **«Vuelta al planeta», escena 3D jugable** (`src/planet3d/`). Se abre desde
   la portada (botón «Planeta 3D») y desde el cartel final. El planeta de Mateo
   está modelado por código a partir de su dibujo; el personaje elegido y
   Tiburoncín son sus dibujos sin modificar, sobre planos que miran a la cámara.
   Un toque salta; cada nota despierta una luz o una planta y hace sonar la
   siguiente nota de una melodía original; no se puede perder; tras dos golpes
   Tiburoncín protege. Termina con «El planeta aún respira.». Es un regalo
   aparte: no entra en la cadena de mundos, no da ingrediente, no escribe
   progreso y no afirma ningún final.
2. **Nitidez (HiDPI)** (`src/game/config/renderScale.ts`). El lienzo se pinta a
   k × 360×640 (k sigue al `devicePixelRatio`, máx. 3; máx. 2 en móviles de poca
   memoria o pocos núcleos). Con k = 1 es idéntico píxel a píxel a lo anterior.
3. **Jugabilidad y sonido.** La primera nota ya no congela la carrera; una pausa
   no gasta la gracia; «Inicio» pide confirmación en todos los paneles; las
   pistas salen cuando el obstáculo entra en pantalla; las notas responden al
   cogerlas y se apagan al perderlas; polvo al aterrizar y anillos al saltar en
   el aire; mezcla más alta tras un limitador; la carrera se pausa sola si la
   pestaña se oculta.
4. **Acabado visual 2D.** Suelo que viaja, marco a sangre en móviles altos,
   brillos suaves, un único telón para las transiciones, entrada de nivel
   recompuesta, paneles que no tapan al personaje ni a Chomper, portada que se
   funde en vez de cortar.
5. **Robustez.** El juego arranca y funciona aunque el navegador bloquee el
   almacenamiento (antes no arrancaba).

**Reglas nuevas que un agente debe respetar.**

- Escena Phaser nueva → `applyRenderScale(this)` en `init()`, y `openCurtain()`
  más `showStageAmbience()` en `create()` (sin `openCurtain()` la pantalla se
  queda oscura). Zoom y temblor de cámara por `scaledZoom` / `scaledShake`;
  gestos por `logicalPointer`; medidas por `journeyConfig.logicalSize`, nunca
  `scene.scale.width/height`.
- Brillo nuevo → `addSoftGlow`, nunca un disco aditivo plano. Un solo botón
  `primary` por panel; los paneles acaban por encima de y ≈ 405.
- `src/planet3d/` es un `<dialog>` con su propio lienzo y bucle, **no** una
  escena Phaser. three.js va en su propio trozo (`three-core`) y solo se
  descarga al pulsar el botón: el trozo de entrada no debe importarlo, y los
  trozos del planeta no deben importar `phaser-core`. La cáscara ligera
  (`src/planet3d/index.ts` y su CSS) sí viaja con la página, a propósito: es la
  que explica una descarga fallida y ofrece «Reintentar».
- `importWithRecovery` no recarga la página si el dispositivo dice estar sin
  conexión. No recargar nunca por una descarga fallida sin esa comprobación.
- Trazos de tinta nuevos → `strokeInk` (remates de diez lados). No usar
  `fillCircle` en objetos `Graphics` que estén vivos durante la carrera:
  Phaser vuelve a triangular cada círculo en cada imagen.
- El sonido de la escena 3D sale por `getSharedAudioOutput()`
  (`sharedAudioOutput.ts`); no cambiar ese contrato.
- Todo acceso a `localStorage` / `sessionStorage` va protegido con `try/catch`.
- `window.__planet3d`, `?scene=planet3d` y `?dpr=` existen solo en DEV.
- `three` se añadió con npm 10 desde un directorio limpio; `npm ci --dry-run`
  verificado en linux/x64 y darwin/arm64 (ocho paquetes añadidos, ninguno
  quitado). La nota antigua «esperar 152 paquetes» ya no vale: son 160.

**Comprobado** (solo en Chromium emulado, con WebGL por software): `npm run
check`, `npm test` (296), `npm run build` y `git diff --check` en verde; una
revisión final independiente (cuatro revisores, cada hallazgo contrastado por
un verificador) encontró once fallos, todos corregidos y vueltos a probar;
recorrido
táctil de la portada a Chomper; la escena 3D de principio a fin con los tres
personajes; abrir y cerrar cinco veces sin fugas; movimiento reducido; 320, 360
y 390 px de ancho; almacenamiento bloqueado; build de producción sin errores de
consola ni peticiones a otros dominios. Los dibujos de Mateo no se han
modificado (`git diff 18a4e1f -- src/assets public` está vacío).

**No comprobado.** Nada se ha probado en un móvil físico: fluidez, calor, tacto
y vibración son desconocidos, y k = 3 pinta nueve veces más píxeles que antes.
Nadie ha escuchado todavía la música de la escena 3D ni la mezcla nueva; se
verificaron por código y por niveles medidos. Ni Raúl ni Mateo lo han visto.

**Para la mirada de Raúl.**

- Textos nuevos: «Planeta 3D», «Vuelta al planeta», «Abriendo el planeta…»,
  «Toca para saltar», «Luz», «Seguidas», «Notas», «Otra vuelta», «Volver»,
  «Seguir», «Salir», «Pausa» (solo lector de pantalla), «Este dispositivo no
  puede abrir el planeta en 3D.», «No se pudo descargar el planeta.»,
  «Reintentar», y en el HUD del juego «Sigue las notas.» (sustituye al panel).
  La escena 3D reutiliza «El planeta aún respira.».
- Siguen siendo decisión suya y no se han tocado: ingrediente y mensaje del
  Bosque Negro, significado de Chomper, final.
- Dejado a propósito: el primer golpe aún abre su panel explicativo; el salto
  más justo del mundo 1 (barro bajo seguido de sabueso alto) no se ha retocado;
  una reserva sin gastar se pierde al entrar en el mundo siguiente.

**Siguiente paso seguro.** Raúl lo prueba en un móvil real con sonido. Si le
convence, fusionar a `main` y desplegar es decisión suya; si algo va lento,
bajar `MAX_RENDER_SCALE` en `renderScale.ts` es el primer ajuste.

## Histórico — cierre y publicación, 2026-09-06

Raúl autorizó terminar, guardar y publicar para Mateo. Está confirmado el correo
`lamanigua.ca@gmail.com`: el usuario aportó la recepción del mensaje técnico.
Los formularios se envían dentro del juego y siguen al capítulo que corresponde;
Inicio desde pausa pide confirmación. El final permite empezar desde el primer
mundo. Se han afinado las preguntas y el tono; luna completa y cristales según
la referencia elegida, con brillo vinculado al sonido real. Chomper v4 aprobado
se incorpora a la secuencia pública mediante carga diferida.

Base: `b6be6472a0ff0fbc0e4efc1f3587c06aaf1612af`; rama de trabajo
`visual/world-01-carlitos-drive`. Se preserva el pase anterior completo.
232 pruebas / 22 archivos, check y build correctos; 210 capturas en 5 formatos.
Estado de publicación y recibo exacto: [release-2026-09-06.md](release-2026-09-06.md).
La publicación está preparada y autorizada; comprobar el recibo antes de
presentarla como completada. URL:
https://raulgit1983.github.io/Cure-Runner-Wounded-Planet/

Codex/Astra continúa como único escritor. No activar Claude, reiniciar el pase,
limpiar originales/art-lab ni modificar el lockfile por rutina. La revisión real
de Mateo sigue pendiente; las pruebas emuladas no equivalen a Safari físico.

## Histórico — pase editorial inicial, 2026-09-05

Base comprobada antes de editar: rama `visual/world-01-carlitos-drive`, HEAD
`b6be6472a0ff0fbc0e4efc1f3587c06aaf1612af`, árbol limpio. El pase actual es
**trabajo local sin commit**, posterior al checkpoint Chomper v4 aprobado.

- Tipografía nativa del navegador sincronizada con Phaser, cuerpos y controles
  mayores, paneles recompuestos y HUD oculto durante cierres/ayudas.
- Cierres propios de cada capítulo e invitaciones opcionales a imaginar sonido,
  gesto y voz. La historia y el ingrediente del bosque siguen abiertos.
- Moonlight conserva escala uniforme, luna centrada durante todo el recorrido y
  «Shine to the beat» centrado. Terreno auxiliar independiente del dibujo.
- Suelo candidato del bosque integrado localmente para revisión, sin modificar
  la composición original del ojo y la boca. Es una propuesta, no aprobación física.
- Galería de cinco dibujos originales completos desde portada y cartel final.
  Invitación a compartir las creaciones tal como estén, cualquiera que sea su acabado.
- Cartel final de pantalla completa, borrador opcional de mensaje y copia manual.
  No hay un servicio de envío ni se transmiten creaciones automáticamente.
- **Alfredito** sustituye el nombre anterior en el juego. Cualquiera de los tres
  Devilz adopta su figura completa con borde de luz mientras queden reservas;
  al consumir la última vuelve al personaje elegido. No se añade duración,
  ventaja, botón, colisión ni regla de obtención.
- `check`, `build`, **220 tests / 20 archivos** y `diff --check` correctos.
  QA móvil y límites detallados en [informe del pase](editorial-mobile-2026-09-05.md).
- Sigue pendiente la revisión física de Raúl de este pase. Chomper continúa
  sólo en DEV, con su v4 previamente aprobada. Sin commit, push ni deploy.

Revisión local: `http://192.168.1.138:5174/?chomperArt=rig`.
Capturas: `http://192.168.1.138:5174/art-lab/2026-09-05-editorial-mobile/`.
Build servido localmente: `http://192.168.1.138:4321/` (termina en el bosque).
Los servidores dependen de esta máquina; comprobar que siguen activos al reanudar.

Dirección educativa: [criterios de Raúl](editorial-direction-2026-09-05.md).
La investigación de maestría/doctorado está abierta; los propósitos del diseño
no son efectos educativos demostrados.

### Próximo paso

Presentar el juego y las capturas para revisión física en móvil. Atender sus
observaciones antes de cualquier publicación. Preservar este WIP y los
materiales ignorados en `art-lab/`; no repetir el pase desde cero.

## Antecedentes conservados — el estado anterior queda sustituido por el pase vigente

## Encargo activo

Codex/Astra implementa directamente; Claude ya no forma parte del equipo.
Mejorar el juego sin perder la esencia de los diseños de Mateo. Raúl aclara
que notas, premios, plataformas y elementos auxiliares no son dibujos de
Mateo y autoriza rediseñarlos. Autoriza **una cuarta escena propia para
Chomper y sus ataques, después de las tres escenas existentes**.

Este mandato sustituye la antigua espera para comenzar el jefe; no autoriza
inventar los ingredientes o el cierre emocional, publicar, gastar dinero,
borrar trabajo o hacer commits sin su gate correspondiente.

## Ya implementado y comprobado — no rehacer

### Continuación con Astra — 2026-09-05

- Preflight real: rama `visual/world-01-carlitos-drive`, HEAD
  `bc8ed3178684dad65952e8dcd57f8f7b0380f036`, árbol limpio al iniciar.
  La tanda anterior ya estaba en ese commit; la referencia a WIP/e1480b0
  que figuraba aquí estaba desactualizada.
- Raúl respondió **«Apruebo»** a la arena `chomper-arena-v1.webp` mostrada en
  esta conversación. Acabado aprobado; esto no selecciona automáticamente
  el suelo del bosque ni movimientos que aún no se habían mostrado.
- Ante otra salida de imagegen con cuadrícula pintada (RGB opaco), Raúl
  respondió **«Usa la mejor solución»** a la propuesta de máscaras y recorte
  convencional. Se recortaron cuerpo/cabezas desde la arena aprobada,
  conservando RGB y proporciones. Imagegen solo aporta el relleno de fondo
  bajo las piezas retiradas; las fuentes no se sobrescriben.
- Raúl probó la primera variante animada en su móvil y la consideró demasiado
  básica: movimiento discreto y cuerpo tieso. Esa versión **no está aprobada**.
  Después pidió una embestida de mordisco. Rechazó también dos decisiones del
  pase intermedio: debía morder la cabeza roja superior, con apertura/cierre y
  un gesto de negación, y la trayectoria no podía caer casi verticalmente sobre
  el personaje porque así el salto no se leía como evasión.
- Variante animada v4 **opt-in DEV**:
  `http://127.0.0.1:5174/?encounter=chomper&chomperArt=rig`.
  El cuerpo respira, oscila y reacciona desde la espiral inferior; las cabezas
  anticipan/liberan con mayor amplitud. En `bite-lunge`, la cabeza roja niega
  dos veces y abre sus tres mandíbulas; la silueta baja por el borde izquierdo,
  barre el carril del suelo de izquierda a derecha, cierra la boca en contacto
  y se retira por debajo/izquierda antes de subir. El collider comparte esa
  misma curva; el salto pasa por encima del tramo peligroso.
- Nueva separación visual candidata: claro de bosque localizado detrás del
  cuerpo y borde frío derivado de las mismas piezas. Ambos acompañan la pose y
  aumentan con el aviso/ataque, sin recolorear ni sustituir el dibujo aprobado.
- Comparativa interactiva, sin necesidad de jugar:
  `http://127.0.0.1:5174/art-lab/2026-09-05-chomper-rig/`.
  Permite reproducir/pausar, elegir cabeza/estado y recorrer la postura.
- 7 WebP candidatos cargados, **438720 bytes**: fondo, cuerpo, cabeza dorada y
  cuatro piezas de la cabeza roja con alpha real. Su recomposición en reposo es
  idéntica píxel a píxel al recorte rojo anterior.
  En `art-lab/2026-09-05-chomper-rig/` (ignorado por Git) quedan máscaras,
  exportador, manifiesto, prompts, capturas y QA. No promover el cuerpo
  generado rechazado: contiene cuadrícula pintada.
- `check`, **216 tests / 19 archivos**, `build`, `diff --check`: PASS.
  Chrome 360×640 DPR2: 12 posturas, 9 hitos de la curva del mordisco, pausa,
  reduced-motion, contraste y carga opcional PASS; encuentro con victoria de
  6 notas/3 vidas saltando, retry/ruta/audio PASS. La boca y el collider van de
  x=82,y=520 a x=278,y=530 en el barrido peligroso. Producción sigue sin chunk
  Chomper ni rutas art-lab.
- Raúl revisó esta v4 en el móvil y respondió **«Muy bien»**. Autoriza salvar
  el estado como checkpoint antes de abrir una tarea nueva. Esto valida el pase
  para continuar trabajando; no autoriza todavía push, deploy o publicación.
- Esta continuación se guarda en un checkpoint Git local antes del relevo; no
  se ha hecho push o deploy. Informe:
  [chomper-rig-2026-09-05.md](chomper-rig-2026-09-05.md).

### Tanda anterior conservada

- Bosque: composición opaca + velo final; pausa: destrucción síncrona,
  idempotente, teclas repetidas ignoradas y paneles sin botones fuera.
- Notas conectadas, plataformas de apoyo plano y dos premios con dibujo propio.
  Son propuestas de arte integradas localmente, no selección final de Raúl.
- Chomper: modelo aislado a 120 pasos/s, avisos de 1,3 s, onda baja/descarga alta,
  tres vidas, seis notas en recuperación, doble salto, pausa, retry y salida.
  Esta afinación es un prototipo de Codex, no una anotación atribuida a Mateo.
- Cuarta escena **solo DEV** tras Black Forest. Acceso directo de prueba:
  `http://127.0.0.1:5174/?encounter=chomper`. No llega al build de producción.
- `check`, `test` (199/199, 17 archivos), `build`, `diff --check` correctos.
  Chrome emulado 360×640 DPR 2: tres niveles, pausa/ayuda/restart, contacto de
  los dos premios, boss victoria 6 notas/3 vidas, derrota/retry/ruta y eventos
  de audio. No se ha hecho prueba física ni escucha en un móvil.

## Encargo editorial recibido — implementado en el pase vigente

1. Hacer una **auditoría móvil integral de lectura y dirección editorial** antes
   de cualquier deploy: todos los textos, paneles, ayudas, avisos, botones,
   cierres y estados de las cuatro escenas. La tipografía actual se ve borrosa y
   obliga a esforzarse. Elegir una familia adecuada, asegurar render nítido,
   tamaños, interlineado, jerarquía, ancho de línea, composición y paleta con
   rigor; resolverlo de forma sistémica y comprobar cada pantalla real.
2. Dar un cierre propio y menos parco a cada capítulo, coherente con su mundo y
   con el recorrido general. Revisar el copy completo usando la información ya
   existente en el proyecto; Raúl pide avanzar sin preguntas rutinarias.
3. Reencuadrar **Moonlight Mountain**: la ilustración actual está demasiado
   estirada y la luna casi desaparece. La luna debe permanecer visible y
   centrada, con `Shine to the beat` también centrado. Componer el área jugable
   y extender sólo el terreno/entorno necesario como candidato integrado con el
   lenguaje de Mateo, preservando la ilustración focal y sus proporciones.
4. Resolver el suelo de **Black Forest**: hoy el carril se percibe como un camino
   negro desligado del dibujo. Partir del material candidato existente o crear
   una versión mejor, integrarla con la escena y revisarla en móvil.
5. Rediseñar el final como cartel a pantalla completa. Mantener la información
   útil actual y añadir una invitación cálida a Mateo y a cualquier jugador para
   enviar un mensaje con lo que añadirían, cambiarían o imaginarían. Debe sonar
   a seguir construyendo juntos, sin usar la palabra «prompt» ni tono técnico.
6. Auditar el conjunto con capturas móviles, contraste, desbordamientos,
   legibilidad y coherencia entre capítulos. Después presentar el pase a Raúl.
   **No desplegar** hasta que esa revisión esté terminada y él lo autorice.

## Estado que comprobar al reanudar (no reiniciar de cero)

- La base de la tanda Chomper fue `bc8ed3178684dad65952e8dcd57f8f7b0380f036`,
  rama `visual/world-01-carlitos-drive`. Releer el HEAD y estado Git reales: el
  checkpoint v4 se crea inmediatamente después de actualizar este relevo.
- Leer `project-current-state.md`, `next-agent-brief.md` y el diff real.
- `art-lab/2026-09-05-forest-polish/` conserva textura, capturas y QA reproducible.
  La textura del suelo se ha integrado localmente como candidata en el pase vigente.
- El ensayo Claude anterior no hizo inferencia ni editó. Su worktree queda
  conservado como baseline; no invocarlo ni limpiarlo automáticamente.
- La primera salida de Chomper tenía una cuadrícula pintada: **NO es alpha**.
  La segunda añadió fondo/halo. No promover ninguna como sprite transparente.
  La primera arena tenía una descarga estática; ya está corregida en
  `chomper-arena-v1.webp` (111840 bytes), que usa el preview DEV. No es alpha.
  Siempre contrastar con `Imagenes/Chomper.jpg`,
  no tratar las antiguas hojas generadas como decisiones de Mateo.
- El commit `bc8ed31` ya existía al reanudar. Esta continuación no ejecuta
  otro commit, push, deploy, instalación de paquetes ni pago.
- Informes, límites y lista de archivos: [polish-2026-09-05.md](polish-2026-09-05.md).
  Revisión visual: `art-lab/2026-09-05-forest-polish/REVIEW.md`.

Si la sesión se interrumpe, continuar desde el último cambio comprobado y
actualizar este archivo con pruebas/pendientes; no prometer ejecución mientras
la app o la sesión no pueden correr.
