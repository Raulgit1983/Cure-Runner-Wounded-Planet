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
