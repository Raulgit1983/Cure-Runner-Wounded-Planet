# Continúa aquí — instrucción vigente de Raúl, 2026-12-25

## Después de la subida — el blanco del iPhone (26 de diciembre, leer primero)

Raúl jugó la versión subida en su iPhone 11 Pro (Safari) y el primer mundo se le lavó a
blanco «durante mucho rato», con relámpagos antes; tampoco veía la sombra del héroe. La
causa (operaciones de sombreador sin definir que en Metal dan «no es un número»), el
arreglo en dos capas, lo comprobado y lo que nadie ha podido comprobar (no hay iPhone
aquí) están en [december-2026/iphone-whiteout.md](december-2026/iphone-whiteout.md).

- Raúl lo probó en su iPhone desde la página privada («Se ve muy bien»). A la pregunta de
  si subirlo ya respondió primero «Espera a que esté el sonido» y poco después «Si va a
  tardar mucho publica lo que hay». El sonido del salto y del choque iba a tardar más de
  una hora, así que **el arreglo del iPhone y la sombra se subieron a `main` el 26 de
  diciembre** con esa palabra. **Si lees esto en `main`, esa subida se hizo.** Fue otra
  subida única, de esto y nada más: el salto y el choque no van en ella y esperan su
  propia palabra.
- Regla nueva para todo sombreador de `src/planet3d`: nada sin definir (la vigila
  `render/shaderRules.test.ts`).
- El mismo día Raúl pidió que **el salto tenga su instrumento** (el gesto de la cuíca, un
  grito en forma de «U» con aire, hecho por la banda de cada mundo) y que **el choque sea
  un elemento percutivo** de esa banda (semillas como un chequeré, un platillo, un break).
  Está construido, medido y revisado. A la pregunta de si subirlo o probarlo antes en la
  página privada, Raúl respondió «Sube»: **fue a `main` el 26 de diciembre**, otra subida
  única de eso y nada más. **Si lees esto en `main`, esa subida se hizo.** Nadie lo había
  oído antes de subir: Raúl lo juzga jugando en la dirección del juego, y lo que pida
  cambiar vuelve a la rama. Qué toca cada banda, las medidas y cómo bajarlo si cansa:
  [december-2026/journey3d-sound.md](december-2026/journey3d-sound.md), «El salto y el
  choque».

## Estado al 26 de diciembre de 2026 — el viaje 3D completo

**La palabra de Raúl.** La mañana del 26 escribió: «Súbelo cuando esté para poder verlo
escuchar y jugarlo como lo haría mateo». Es la subida que «Súbela directa» autorizó una
sola vez: la versión completa va a `main`, que es lo que publica la dirección del juego
(<https://raulgit1983.github.io/Cure-Runner-Wounded-Planet/>). **Si lees esto en `main`,
esa subida se hizo.** No es un permiso permanente: lo que venga después vuelve a una rama
`claude/*` y espera otra palabra suya. Sus frases y cómo se aplicaron están en
[december-2026/journey3d-brief.md](december-2026/journey3d-brief.md) (del primer al sexto
aviso). Todo lo que más abajo diga «`main` no se ha tocado» es anterior a esta subida.

**Qué contiene.** El juego 2D entero, como estaba, y «Jugar» abre el viaje en 3D: el
planeta herido, la montaña de la luna, el bosque negro, el encuentro con Chomper, la
reunión de los amigos en la orilla, la canción final y el cartel. Personajes y mundos en
3D hechos por código a partir de los dibujos de Mateo; sus dibujos no se tocaron (ningún
archivo bajo `src/assets` cambió). La música escrita es verdadera: cada figura suena lo
que vale, donde la pone el pulso, y la canción se arma con lo que se recoge.

- Diseño completo: [december-2026/journey3d-design.md](december-2026/journey3d-design.md).
- **El sonido** es una banda construida por código, una paleta por mundo, sin muestras
  grabadas: [december-2026/journey3d-sound.md](december-2026/journey3d-sound.md). Las
  medidas para Astra están en
  [december-2026/escucha/2026-12-26-claude/](december-2026/escucha/2026-12-26-claude/).

**Las tres bandas del primer planeta.** Raúl pidió tres alternativas con la misma
melodía y juzgarlas jugando, no como archivos de audio. Se eligen con la dirección y nada
en pantalla lo dice: sin nada suena la A (madera y cañas, la más clara de leer);
`?banda=b` al final de la dirección toca la B (caja de música); `?banda=c`, la C (barras,
tonos electrónicos y una flauta). Cualquier otro valor toca la A. **La elección es de
Raúl.** Cuando elija, quitar las otras dos devuelve sitio al trozo de sonido compartido,
que está a 36,98 kB de un límite de 38 desde que el salto y el choque tienen su sonido
(antes, 35,62 de 36).

**Comprobado antes de subir (26 de diciembre, commit de la subida).**

- `npm run check` limpio, 973 pruebas, `npm run build` pasa. Ensayo del despliegue: copia
  limpia, Node 20, `npm ci`, `npm run build`; el resultado es idéntico byte a byte.
- Trozos (gzip, como los imprime el build): primer trozo de la página 16,02 kB (no debe
  crecer); planeta 21,97, montaña 24,40, bosque 24,91, Chomper 22,86 (límite 25 por
  mundo); sonido compartido 35,62 (límite 36).
- El juego ya construido (el mismo que construye el despliegue), servido bajo la misma
  ruta que tiene en la web y recorrido en tiempo real solo con toques, en 390×844 y con
  la banda A: primera página, los tres mundos, Chomper (perdió una vez, «Reintentar»,
  ganó), la reunión, el cartel, «Inicio», «Sí, volver al inicio» y otra vez la primera
  página. Sin errores de página, sin peticiones fallidas, sin pedir nada a otro
  servidor, sin avisos de la política de seguridad, con sonido en cada mundo. Lo mismo
  con la banda C en 360×640. La banda B hizo el recorrido entero dos commits antes y su
  primer planeta en la versión final. Sin sonido disponible, el viaje se abre y se juega
  en silencio.
- Cuatro revisores independientes antes de subir (código de sonido frente a otros
  navegadores; todo lo que la subida publica; el juego 2D y las páginas de alrededor;
  intentos de romper el viaje con pausas, altavoz, salidas y toques a destiempo). Ningún
  bloqueo. Dos fallos importantes, corregidos y vueltos a comprobar:
  una línea nueva del juego 2D usaba un método que los iPhone anteriores a iOS 15.4 no
  tienen, y en esos teléfonos la etapa se abría vacía; y un gesto de «atrás» durante la
  reunión final dejaba la escena acelerada, cortaba la canción a la mitad y traía el
  cartel trece segundos antes. Y una red de seguridad añadida: si la banda de un mundo
  falla en mitad de la partida, calla y el mundo sigue (`journey/safeMusic.ts`).
- En la máquina de comprobación el 3D se dibuja sin tarjeta gráfica, a unas 8 imágenes
  por segundo (5 en el bosque), así que el juego va a cámara lenta allí. Por debajo de
  10 imágenes por segundo el juego se ralentiza en vez de saltar (`runtime.ts`), y la
  música suena entonces espaciada. Es de esa máquina, no del juego: se midió igual antes
  y después de unir el sonido.

**No comprobado por nadie.** Un teléfono de verdad, Safari de verdad, la fluidez, y el
sonido con oídos: todo lo del sonido son medidas. Tampoco la página ya desplegada: desde
la sesión en la nube no se alcanza `github.io`.

**Si en un iPhone no suena:** el sonido del juego respeta el interruptor de silencio del
teléfono. No se cambió (es lo que hacía ya el juego 2D).

**Página privada de revisión.** Raúl tiene una página privada con esta misma versión y un
selector de banda al abrirla; el enlace lo tiene él y no se escribe aquí. Se actualiza
desde una sesión con `dist/` ya construido. La página pública de diciembre es la versión
anterior, que Raúl pidió conservar: **no se sobrescribe.**

**Decisiones que esperan a Raúl.**

- **Qué banda suena por defecto** en el primer planeta, y si las otras dos se quitan.
- **El sonido de cada mundo**, con las preguntas para su oído en
  [december-2026/journey3d-sound.md](december-2026/journey3d-sound.md) («Para Raúl»):
  la primera respuesta de la luna se abre mucho; la voz del bosque se parece a la banda A;
  bajo la nota de Chomper suena otra más grave que nadie escribió; el borde de vaso que
  queda al final.
- **Cuánto regala la canción.** Sin tocar la pantalla se recogen 113 de 126 notas en el
  planeta (90 %), 82 de 97 en la montaña y 133 de 142 en el bosque. Propuesta: bajar un
  poco el alcance del héroe (1,98 → 1,9) para que las notas altas pidan un salto. No se
  cambió.
- **El doble salto** nunca hace falta (la nota más alta está a 2,70 y un salto llega a
  3,33). Propuesta: dejarlo como placer libre, o colgar chispas de luz (no notas) donde
  solo llega el doble salto. No se cambió.
- **«Seguidas»**: el contador de notas seguidas ya estaba en diciembre. Un revisor lo
  señala como una racha con otro nombre. Propuesta: quitarlo (desaparece tras un fallo y
  la partitura ya enseña lo recogido).
- **El final** canta siempre las frases A1 a A4; un crítico propone que vuelva una frase
  B si se guardó entera.
- **Ajustes revisables** (regla del proyecto: piedad y reintento): tras perder con
  Chomper, «Reintentar» conserva las notas ya atrapadas; «¡Ahora!» llega 0,25 s antes
  del ataque; el cartel final y los paneles esperan un toque nuevo antes de responder; la
  última canción no se salta tocando (un dedo quieto la adelanta). Los números están en
  `cue.ts`, `touchGuard.ts`, `hud/arming.ts` y `POSTER_WAITS` de
  `src/ui/JourneyPoster.ts`.
- **Salir pregunta.** «Salir» en la pausa e «Inicio» en la tarjeta del final y en el
  cartel preguntan «¿Volver al inicio?» antes de cerrar el viaje. En teléfonos cortos en
  vertical (menos de 640 px visibles) la primera página no enseña la línea pequeña «De
  un dibujo a un mundo», para que quepan el nombre, las palabras y «Jugar». Pausar en
  cada ataque de Chomper deja pasar cada uno sin daño. Tiburoncín se ve un cuarto más
  pequeño mientras llega un silencio (`HUSH.off` en `run/runMode.ts`).
- **El aspecto de Chomper** (S larga y fina, cabeza roja arriba y dorada abajo) y **la
  montaña azul y violeta** siguen los dibujos de Mateo; conviene ponerlos al lado de sus
  hojas.
- **Palabras nuevas o que cambiaron de sitio** (ninguna inventa historia): «En el aire,
  toca otra vez.» en «Cómo jugar»; «Abriendo el mundo…»; la tarjeta del primer mundo ya
  no repite su título; «Sonido» (solo leído en voz alta, botón del altavoz de la pausa);
  «corchea y dos semicorcheas» y «dos semicorcheas y corchea» en la página de notas;
  «Este dispositivo no puede abrir el planeta en 3D.» también en la primera página.
- **Lo que este repositorio público cuenta de él**: que paga una suscripción y frases
  suyas de trabajo (ninguna habla de su situación familiar más de lo que `main` ya
  decía). Si prefiere quitarlas, se recortan en un commit posterior; el historial las
  conserva.

**Riesgos conocidos.** El primer trozo de la página y el trozo de sonido compartido
están en su límite. Las bandas B y C del planeta tienen picos de −1,8 dBTP (se quería
−3; ninguna satura). En 360×640 el último silencio de la montaña roza a Tiburoncín. La
página «Contar mi idea» no devuelve a su tamaño una vista ampliada. Un iPhone anterior a
iOS 15.4 no abre «Las notas» ni «Los dibujos» (sí juega en 2D). Con el teléfono tumbado
el juego 2D es una franja estrecha. `fight.ts` escribe el campo privado
`invulnerability`.

**No hacer:** sobrescribir la página pública de diciembre; tocar `src/assets` o
`public`; añadir palabras en pantalla sin Raúl; volver a subir a `main` sin otra palabra
suya.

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
