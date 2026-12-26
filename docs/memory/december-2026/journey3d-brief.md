# Brief — "El viaje en 3D": the whole game in 3D

Second mandate of 2026-12-25. Raúl played the December pass on his own device
(the 3D lap "Vuelta al planeta" and the polished 2D game) and asked for this.
His words are the source; do not reinterpret them away.

## 1. What Raúl said

> "Me ha gustado mucho cómo quedó el diseño de 3D y cómo se juega. Yo creo que
> debemos tener la oportunidad de tener la versión de juego completa, hasta
> donde la tenemos ahora mismo, con ese tipo de solución. Los sonidos han
> mejorado mucho. […] Revisa bien el juego y proponme una versión completa.
> Súbela directa, para compartirla en cuanto la tengas con Mateo. […] lleva a un
> paso más adelante su propia idea, y ver que de una cosa se puede convertir en
> otra y seguir evolucionando es algo hermoso. La idea que acabas de encontrar
> en la versión de 3D es precisamente lo que yo te estaba buscando en un inicio,
> que la música se vaya armando y que esté a tiempo con el beat."

> "El uso de los símbolos […] deberían estar usados de manera que sea real lo
> que ocurre […] que las notas, o los patrones rítmicos de tiempo, tengan que
> ver; que la solución visual sea coherente con la sonora, de manera realista.
> Para que sirva también de aprendizaje, para saber cómo se escribe una negra,
> una semicorchea, cómo suenan cuando la coges. […] para mejorar la capa
> educativa, que también es uno de los propósitos."

> "Y los personajes también puedes hacer tu propia versión en 3D. Un 3D que sea
> como entre eso que estás proponiendo, que me gusta mucho y se juega muy bien,
> y la visualidad de un Roblox o un Minecraft, pero premium, con una mejor
> visualidad de código para que corra bien. […] versiones de todos los
> personajes en esa mecánica y con un buen movimiento y la estrategia esa de
> llegar al final, que esté bien chula."

## 2. The deliverable

**The complete game, as far as it exists today, playable in 3D** on the engine
of `src/planet3d/`: the three worlds, the Chomper encounter and the final
poster, in the order the 2D game already has
(`wounded-planet → moonlight-mountain → black-forest → chomper → poster`).

- "Jugar" on the welcome screen opens the 3D journey. If the device has no
  WebGL2 or the 3D files cannot start, "Jugar" starts the 2D game instead, so
  the button always plays. The 2D game (Mateo's drawings as they are) stays
  complete and reachable from its own quick action; nothing in it is removed.
- The single lap "Vuelta al planeta" becomes the first world of the journey.
- Each world ends the way its 2D world ends: same found object, same words
  (`journeyStages.ts`, `overlayText.ts`). World 1: the Nota Sol and "El planeta
  aún respira." World 2: its mountain fragment. World 3: the existing neutral
  closing; its ingredient is still **pending Raúl** and must stay a neutral
  placeholder. After Chomper, the existing final poster.
- The 3D journey remembers the world reached (local only, one small key).
- This is a proposal for Raúl ("proponme"): which door is primary is his call
  and must be easy to flip.

## 3. Three pillars

### 3.1 Written music that is true (the educational layer)

The run already moves one beat of ground per beat of music. So **place is
time**: what is written on the path is the rhythm that will sound.

- Collectibles are real note values, drawn as they are written, and each one
  sounds exactly what it is worth:
  - **negra** (quarter): filled head and stem — one sound, one beat;
  - **corcheas** (two beamed eighths): two heads half a beat apart under one
    beam — two sounds of half a beat; a lone corchea carries a flag;
  - **semicorcheas** (four beamed sixteenths, two beams): four heads a quarter
    of a beat apart — four quick sounds inside one beat;
  - **blanca** (half): open head and stem — one sound held two beats, and the
    path shows how long it lasts;
  - **redonda** (whole): open head, no stem — held four beats; phrase endings;
  - **silencio** (quarter rest): where the phrase is silent, nothing sounds.
- **Spacing is literal.** Heads sit on the beat grid at the distance their
  value says. A beamed group never straddles a beat it does not fill.
- **Height is pitch.** Higher on the path means higher in pitch, always, in the
  world's scale. A jump arc is a melodic arc.
- A sound is scheduled on the grid, in time with the song, never late.
- **The song assembles itself.** What the player collects is the melody; the
  accompaniment grows with it (bass, pad, pulse), and a phrase that was
  collected whole stays in the song. Each world has its own key, tempo and
  motif. Everything is synthesized; no samples, no copyrighted material.
- A small written staff may show the bar being played, with the collected
  notes inked where they belong — only if it stays readable on a phone and
  never covers the path.
- Never a lesson: no names of note values on screen during play, no quizzes,
  no scores for "correct" reading. The child learns it by doing it. (A calm
  optional page that shows each symbol and lets it be tapped to hear it is
  welcome, outside the run.)
- Sound is never required to finish.

### 3.2 The characters, in 3D

Raúl authorized **our own 3D versions of every character**: Devi, Lovu, Divu,
Tiburoncín, Chomper (two unequal heads, as Mateo drew him) and the creatures
that act as hazards.

- Each one must be recognisable at a glance as Mateo's character: silhouette,
  proportions, colours, eyes, horns, mouth, marks. Study the drawings first
  (`src/assets/devilz`, `src/assets/hero`, `src/assets/creatures`,
  `src/assets/chomper`, `src/assets/worlds`, `src/assets/gallery`,
  `src/game/content/playableCharacters.ts`, `chomperArt.ts`).
- The look: chunky, simple, toy-like volumes with clean ink edges and the
  pencil grain the 3D planet already has — "blocky, but premium". Its own
  identity: do not imitate the avatars, textures, UI or look of any existing
  game. Built in code (no downloaded models), cheap to draw.
- Movement with weight and character: run cycle, jump (rise, apex, fall),
  landing squash, hit, a finish pose; secondary motion (horns, fins, tail);
  blinking; idle breathing. Reduced motion keeps poses, drops the bounce.
- Choosing the character happens in 3D too.
- Mateo's original drawings stay in the game ("Los dibujos") and in the 2D
  game, untouched. No file under `src/assets` or `public` is modified.

### 3.3 The whole journey, and an ending worth reaching

- Three worlds with their own face, taken from Mateo's backdrops: the wounded
  planet (exists), the moonlight mountain (moon, crystals), the black forest
  (trees that watch and breathe). Hazards carry the 2D vocabulary: something
  low to jump, something high to pass under, a ledge route.
- Chomper as a 3D encounter with the 2D rules (warning, low wave, bite at
  «¡Ahora!», high discharge to let pass, then the note; six notes; energy).
  It is a reviewable prototype; it claims nothing about what Chomper means.
- "La estrategia de llegar al final": each world's last stretch and the end of
  the journey must pay off — the song the player assembled plays whole while
  the world lights up. No new ending is invented: the journey still closes on
  the existing poster.
- **Approved by Raúl the same day** ("sí, construye la escena final con los
  amigos reunidos"): after Chomper comes to rest, the three Devilz and
  Tiburoncín gather and look at the three worlds they lit, then turn to us,
  and the existing poster opens. No new words, no cure shown, no claim that
  everything is healed. The build sheet is B7.4 of `journey3d-design.md`.
- Fair and forgiving as today: readable hazards, no harsh failure, the shark
  helps, instant retry.

## 4. What does not change

- Child safety and privacy: no ads, analytics, chat, accounts, leaderboards or
  new network hosts. CSP and `no-referrer` stay. FormSubmit stays the only
  external call. Local progress only.
- Words: Spanish, tú, short. No praise, no grading, no lesson, none of the
  forbidden words (see `docs/copy-lexicon.md`). Every new string goes in one
  text file for Raúl to review. No invented story, ingredient, ending or boss
  meaning.
- Technique: three.js stays in its lazy chunk; the light shell travels with
  the page; `importWithRecovery` never reloads offline; storage access is
  guarded; DEV-only hooks stay DEV-only; everything created is disposed;
  context loss, hidden tab, reduced motion, keyboard and screen reader keep
  working. One tap to play; hold for a higher jump.
- Phones first: 30 fps phones must stay playable. Budget per frame: about 150k
  triangles and 80 draw calls at full quality; the quality ladder steps down.
  No per-frame allocation in the loop.
- Tests for every pure rule (rhythm grid, note values, scores, course
  generation, encounter rules). `npm run check`, `npm test`, `npm run build`
  and `git diff --check` green before every commit.

## 5. Process

- Work on `claude/keen-keller-vv7m60`. Commit small and often.
- Look at your own screenshots before saying something looks right.
- Raúl asked for it to be uploaded directly once it is ready and verified
  ("Súbela directa"): that step is done by the orchestrating session, not by a
  builder.

## Tercer aviso de Raúl, 2026-12-25 — el sonido

Tras oír las cuatro canciones del viaje en 3D: «las canciones de ahora no me gustan
mucho, los timbres son muy pobres». Lo que pide:

- **Respetar la primera versión** (la escena 3D del pase de diciembre, que sigue en
  su página de revisión): su calidad y su armonía pentatónica para el primer mundo.
  «También se puede complicar más hacia adelante en los otros niveles».
- **Tímbrica muy rica.** Referencia: Tomáš Dvořák (Floex; *Samorost*, *Machinarium*):
  banda con vientos y cuerdas más electrónica. «Está entre eso y esto que tú
  propusiste aquí». Solo inspiración: no se cita ninguna melodía, ritmo ni grabación,
  y no hay muestras grabadas; todo instrumento se construye en código.
- Pidió pasar la escucha fina a ChatGPT si Claude no podía. Desde la sesión en la
  nube no hay conexión con ese servicio: queda el encargo listo en
  [escucha-floex-encargo.md](escucha-floex-encargo.md) para que lo pase él.

Qué cambia en el diseño: la regla «el único ritmo rápido que se oye es el escrito
en el camino» queda sustituida. La banda vuelve a acompañar con sus capas (corazón,
bajo, percusión suave, figura corrida, campanas, eco al compás), pero nunca de modo
que se confunda con el ritmo escrito: la melodía es siempre la voz más clara.
Nadie más que Raúl puede juzgar el sonido: se le entrega en audio, con alternativas.

## Cuarto aviso de Raúl, 2026-12-25 — dirección tímbrica y tres alternativas

Astra (Codex) hizo el análisis de escucha: tres referencias de Floex, nuestras
canciones, la primera versión de diciembre y una prueba de síntesis propia. Su
informe trae un JSON con 31 ajustes (los ocho primeros ya sintetizados y oídos por
Astra). El informe y el JSON llegaron por la rama `astra/escucha-2026-12-25` y están en
[escucha/informe.md](escucha/informe.md) y [escucha/cambios.json](escucha/cambios.json);
el contraste de Claude con su implementación, ajuste por ajuste, en
[escucha/contraste-claude.md](escucha/contraste-claude.md). El 26 de diciembre llegó el segundo
informe ([escucha/2026-12-26-floex/](escucha/2026-12-26-floex/informe.md): «Mr. Handagote»,
Strahov y 16 ajustes probados); el mismo documento de contraste dice dónde corrige al primero. Ninguna variante tiene
aún la aprobación definitiva de Raúl.

Dirección artística de Raúl, en sus palabras:

- Recuperar la musicalidad, la armonía pentatónica y la delicadeza de la primera
  versión del planeta.
- Enriquecer profundamente la tímbrica siguiendo la referencia de Floex: «esa
  convivencia entre instrumentos acústicos y electrónica, entre lo orgánico y lo
  mecánico».
- Trabajar clarinetes, clarinete bajo, cuerdas, vibráfono, instrumentos de madera,
  campanas, percusiones, respiraciones, resonancias y texturas electrónicas.
- Que cada mundo tenga personalidad instrumental propia y que el final reúna esas
  identidades.
- Mantener la claridad de la melodía que interpreta el jugador y la coherencia
  musical de las figuras escritas.

Proceso que fija:

1. Primero **tres alternativas en MP3 del primer planeta**, con la misma melodía y
   la sonoridad igualada, para decidir la dirección tímbrica antes de extenderla a
   los demás mundos.
2. Se conservan las versiones anteriores.
3. Raúl pasa las propuestas a Astra, que las escucha, las mide y las valora.
4. La decisión artística final es de Raúl.

Las tres direcciones que propone Claude (mismas notas en las tres; cambia quién
toca, en qué registro, con qué espacio y con qué texturas):

| | Nombre | Idea |
|---|---|---|
| A | Banda de cámara | Polo acústico: clarinete en la melodía, clarinete bajo, cuerdas, arpa o marimba, vibráfono, percusión de mano, sala de madera; la electrónica solo como eco de cinta y polvo. |
| B | Caja de música y cinta | Polo mecánico y electrónico, la versión de diciembre hecha de verdad: lengüeta de caja de música con sombra de clarinete, colchón analógico que se abre con la luz, arpegio en el eco, sub, relojería, cielo grande. |
| C | Orgánico y mecánico | La convivencia: clarinete y vibráfono juntos en la melodía, clarinete bajo con sub, cuerdas y colchón que se relevan con la luz, marimba frente a un pulso electrónico, granos y respiraciones. |

Versiones anteriores y cómo volver a generarlas (los renders son deterministas):

| Versión | Commit | Motor |
|---|---|---|
| Primera versión (diciembre), la que le gusta | `3008149` | `src/planet3d/audio/planetMusic.ts`, `score.ts` |
| Versión anterior del viaje (la de «timbres pobres») | `3beb383` | `src/planet3d/audio/voices.ts` con osciladores |
| Banda nueva con tres paletas del planeta | rama de sonido, en curso | `src/planet3d/audio/palettes/planet-{a,b,c}.ts` |

Medición de referencia (diciembre frente a la anterior), hecha por Claude con
renders fuera de línea: la primera versión tenía el 72 % de su energía por debajo de
250 Hz (la anterior, 19 %) y dejaba casi vacía la zona de 250–500 Hz (10 % frente a
51 %); su melodía subía casi una octava durante la carrera; cada nota caía en un eco
oscuro de tres cuartos de pulso; su color se abría 2,9 veces con la luz y se movía
cuatro veces más; el ritmo de la banda crecía de unos 6 a unos 20 momentos por
compás con partes 15–20 dB por debajo de la melodía. Era mono, más baja de volumen
(−21,5 LUFS frente a −19,1) y floja en un teléfono. Conclusión de trabajo: no se
responde a la pobreza con volumen; se compara siempre a igual sonoridad.

## Quinto aviso de Raúl, noche del 2026-12-25 — terminar todo por nuestra parte

Antes de irse a dormir, tras los dos informes de Astra, Raúl dejó a Claude a cargo:

- «confío en ti que cuando me despierte tendremos un juego hermoso»
- «la música la debe escuchar Mateo y jugar. tú encárgate de terminar todo por nuestra
  parte y terminar todo lo que podamos, lo mejor posible siempre»
- «no quiero escuchar la música sola antes, sino con el juego integrada»
- Ofreció la flota (Codex, Gemini, Qwen) para delegar si hiciera falta. Desde la sesión
  en la nube no se les puede invocar: el único puente es la rama de GitHub.

Cómo lo aplica Claude (decisiones suyas, revisables por Raúl):

1. **No esperar su elección para terminar el juego.** Las tres alternativas del primer
   planeta dejan de ser tres MP3 que escuchar antes: son tres bandas del mismo juego, con
   la misma sonoridad dentro del juego, y se eligen jugando. Los MP3 se siguen generando
   para Astra, como registro. El viaje completo queda terminado con una
   dirección tímbrica por defecto, elegida por evidencia (pruebas de verdad de la música
   escrita, metas de Astra, revisión del productor y del profesor). La dirección se cambia
   con un solo valor; las tres siguen en el código.
2. **Se puede juzgar jugando.** `?banda=a|b|c` en la dirección del juego elige la banda
   del primer planeta, sin control ni palabras en pantalla.
3. **Cada mundo con su personalidad instrumental** y el final reuniéndolas, como en su
   dirección del cuarto aviso; ajustes 9–12 del primer informe de Astra y sus hipótesis
   «por mundo» del segundo como punto de partida.
4. **La subida a `main` espera su palabra.** Sigue autorizada una vez («Súbela directa»),
   pero no se hace mientras duerme: la página pública es la que Mateo podría abrir, y una
   sorpresa vista antes de tiempo no se puede deshacer. Todo queda listo para subir con
   una sola confirmación.
5. **Las versiones anteriores se conservan**: la página de diciembre no se sustituye; la
   versión completa se le enseña en una página nueva y privada.

## Sexto aviso de Raúl, mañana del 2026-12-26 — «súbelo cuando esté»

Al despertar, tras leer el aviso de la revisión de costuras, Raúl escribió:

- «Súbelo cuando esté para poder verlo, escuchar y jugarlo como lo haría Mateo»

Cómo lo aplica Claude:

1. **Es la palabra que esperaba el punto 4 del quinto aviso.** La subida a `main` de la
   versión completa se hace en cuanto el sonido de los cuatro mundos esté unido y la
   comprobación final pase (tipos, pruebas, compilación, tamaños, recorrido entero por los
   botones reales y las tres bandas en la compilación de producción). No antes: «cuando
   esté».
2. **Una subida, no un permiso permanente.** Lo que venga después de esa subida vuelve a
   la rama `claude/*` y espera otra palabra suya.
3. **«Como lo haría Mateo»** es la dirección de siempre del juego, en su teléfono. La
   banda del primer planeta que suena sin añadir nada es la A; `?banda=b` y `?banda=c`
   al final de la dirección hacen sonar las otras dos, sin nada en pantalla. La elección
   de la banda sigue siendo de Raúl, jugando.
4. **Lo que nadie ha podido hacer por él**: escuchar el sonido y probar un teléfono de
   verdad. Su primera partida es también la primera escucha.

**Cómo se cumplió (2026-12-26).** El sonido de la luna, el bosque, Chomper y la canción
final se unió a las tres bandas del planeta. La comprobación final encontró dos fallos
importantes, los dos corregidos antes de subir: el juego 2D se abría vacío en iPhones
anteriores a iOS 15.4, y un gesto de «atrás» durante la reunión final cortaba la canción
a la mitad. Si lees esto en `main`, la subida se hizo con esa versión. El detalle de lo
comprobado y de lo que queda para el oído y el teléfono de Raúl está en
[../CONTINUE_HERE.md](../CONTINUE_HERE.md).
