# The sound of the 3D journey — state on 2026-12-26

This page replaces the tables under "Voices" and "Levels" in
[journey3d-design.md](journey3d-design.md) (section A5), which describe the first,
bare-oscillator voices that Raúl found poor ("los timbres son muy pobres"). The
rules of written music in that document still hold: a note sounds what it is
worth, where the beat puts it.

**Nobody has heard any of this.** Every statement below is a measurement of an
offline render in Chromium. Raúl's ear decides, by playing the game.

## What Raúl asked for

- Recover the delicacy and the pentatonic harmony of the December scene for the
  first world; later worlds may be more complex.
- A rich timbre: a small living band of winds, strings, mallets and gentle
  electronics. Tomáš Dvořák (Floex) is the reference for timbre only. Nothing of
  his is quoted and there are no recorded samples: every instrument is built in
  code.
- Each world with its own instrumental personality, and an ending that gathers
  them.
- The player's melody must be clear, and coherent with the written figures.
- He judges it inside the game, not as audio files ("no quiero escuchar la
  música sola antes, sino con el juego integrada").

Astra's listening reports and the two sets of adjustments (31 and 16) are in
[escucha/](escucha/); how they were weighed is in
[escucha/contraste-claude.md](escucha/contraste-claude.md). They were starting
points, not approvals.

## What plays

| World | Player's note | What answers and accompanies |
|---|---|---|
| Planet, band **A** (default) | struck wood with a reed inside each note | a chamber band: clarinet, kalimba, strings |
| Planet, band **B** | the tine of a music box | small bellows answer; its works tick; echo only at phrase ends |
| Planet, band **C** | a struck bar with electronic tones | a flute holds the tune behind it |
| Moon | a bar of glass that flashes, a soft flute tone inside it | a light waltz on a small harp; the moon answers with breath, and only it has an echo |
| Forest | hard wood on a hollow log, a dark reed inside it | near and dry: slit block, skin drum, strings; seeds and brushes wake with the light |
| Chomper | a low reed with a second tone an octave below that dies first | a soft horn that finds clarinet and cello round by round |
| Closing song | each world plays two bars of its own tune with its own player | then the planet's tune, with Chomper's horn under it, the forest's wood in the gaps and the moon's glass answering; the rim of a glass rings on |

The first planet has three bands because Raúl asked for three alternatives with
the same melody. They are chosen by the address and nothing on screen shows it:
no value or `?banda=a` plays A, `?banda=b` plays B, `?banda=c` plays C, anything
else plays A. This works in the published build. The closing song takes the
planet's part from the band that was chosen.

## Where it lives

All under `src/planet3d/audio/`:

- `palette.ts` and `palettes/` — a band is data: which instrument plays each
  part, at what level, where in the room. One file per world (`planet-a.ts`,
  `planet-b.ts`, `planet-c.ts`, `moon.ts`, `forest.ts`, `chomper.ts`) and
  `closing.ts`, which takes each part from its own world's band.
- `instruments/` — the instruments themselves (winds, strings, strung, keys,
  mallets, percussion, electronics, the works of a music box, the bars of the
  worlds). `kit.ts` creates every volume closed, so nothing spikes when born.
- `voices.ts` — makes the instrument a palette names.
- `chapterMusic.ts` — plays a song from what was collected. `stumble.ts` keeps
  beats and lengths true while the song recovers its speed after a stumble.
- `answerRoom.ts` — the gap the band opens when the world answers.
- `space.ts`, `strip.ts` — the room and the channel strip.
- `proof/` — the offline proof. With the dev server running (`npm run dev`, port
  5174; Playwright and `ffmpeg` must be on the machine, they are not dependencies):
  `PORT=5174 OUT=<folder> VARIANT=a|b|c node src/planet3d/audio/proof/measure.mjs [chapter...]`
  renders each song faster than real time and prints loudness, peaks, tune
  against band, the fall of the player's note, sources and tables. `CHILD=1`
  renders it as a child plays (misses, stumbles, begins again), `PHONE=1` what a
  small speaker keeps. The jumps and the hits of whoever plays are in every
  render; `MOVES=1` prints only one line for each player, with how they stand
  against the tune.

Limits the engine keeps: under about 48 sources at once, tables of at most
12 MB per world, nothing made in the middle of a run, no worklet, no wasm, no
samples, the same result every time.

## Numbers at the merge (commit `476b54a` of the sound branch)

Wanted: every world within 0.3 LU of the others, true peak at most −3 dBTP, the
tune 6 to 14 dB over the band between 500 Hz and 4 kHz.

| | LUFS | peak dBTP | tune over band | child, five runs: tallest peak | sources, median / most | tables |
|---|---|---|---|---|---|---|
| planet A | −19.4 | −4.1 | 9.3 | −3.3 | 24 / 45 | 10.0 MB |
| planet B | −19.5 | **−1.8** | 7.9 | **−1.9** | 22 / 42 | 7.8 |
| planet C | −19.5 | **−1.8** | 10.2 | **−1.7** | 27 / 46 | 8.6 |
| moon | −19.6 | −3.2 | 11.7 | −3.5 | 26 / 39 | 9.1 |
| forest | −19.5 | −3.5 | 12.6 | **−2.8** | 21 / 46 | 6.6 |
| Chomper and closing, with A | −19.6 | −3.8 | 10.3 | **−2.9** | 20 / 42 | 11.1 |
| the same, with B | −19.5 | −3.1 | 9.4 | **−1.8** | 20 / 37 | 10.3 |
| the same, with C | −19.7 | **−2.3** | 9.8 | **−2.1** | 20 / 38 | 9.8 |

Bold is over the limit that was wanted. None of them clips.

Sizes, gzip as the build prints them, with the jump and the hit in: shared sound
chunk 36.98 kB of 38 (it was 35.62 of 36; see "El salto y el choque"); planet
22.04, moon 24.57, forest 24.98, Chomper 22.97 of 25 each; first chunk of the page
16.02. **There is about 1 kB left in the shared chunk and nothing in the forest's.** When Raúl has chosen a planet band, taking out the other two gives
room again.

## El salto y el choque

Pedido por Raúl después de jugar en su teléfono: «el salto debería tener su
instrumento, así como cada vez que choque puede ser un elemento percutivo, un
brake o un splash de platillos o unas semillas que caen como un chequeré». Para el
salto señaló la cuíca: «hace como una suerte de grito a la vez que un escape de
aire, como una U». Y puso la condición: «que se adapte como al tema y a los
instrumentos, a la banda, a la paleta de instrumentos que está sonando». Son ideas
suyas para orientar, no una receta.

Antes, el salto pedía en 3D el sonido del juego 2D, tan bajo que casi seguro no se
oía. Ya no lo pide. El juego 2D conserva el suyo.

| Mundo | Al saltar | Al chocar |
|---|---|---|
| Planeta A | una caña que grita | chequeré: la palma en la calabaza y semillas que caen |
| Planeta B | el fuelle apretado una vez; es el que menos se dobla | el resorte resbala: palanca y cinco tics que se van abriendo |
| Planeta C | un tono electrónico limpio, el que más se dobla | un break de piel y madera que acaba en un platillo pequeño |
| Luna | el borde de un vaso frotado, con aire | un splash fino y escobillas |
| Bosque | piel y tronco, lo más cercano a la cuíca | un break de piel y madera, y unas pocas semillas |
| Chomper | caña grave y trompa, lo más oscuro | una ola suave: piel, escobilla, semillas |
| Canción final y reunión | nada | nada |

**El grito** (`cry`, en `percussion.ts`) dura entre 0,16 y 0,33 s desde el suelo y
entre 0,08 y 0,19 s en el aire: baja
hasta su nota, gira y vuelve a subir, por una boca que se abre entre 540 y
1200 Hz, con aire que escapa en cada roce. Gira en una voz del acorde que suena en
ese momento, la misma que sostiene el colchón. En el aire solo sube, siempre más
alto que el salto anterior. No se queda en una altura el tiempo de una nota. Sale
en cuanto se toca, nunca espera al pulso.

**El choque** (`fall`) es una lista de golpes de manos que la banda ya tenía; lo
único nuevo es el platillo (`splash`). Todos empiezan antes de 0,4 s. Sustituye a
los tres saltitos de madera que antes eran iguales en todos los mundos.

**Modales.** Nunca suenan dos gritos: el nuevo cierra el anterior en unos 12 ms.
Primero la nota, luego el choque, luego el salto: junto a una nota de la melodía
(o hasta 0,1 s después de que empiece) el grito baja 6 dB, y un choque lo calla.
Si se salta muchas veces seguidas baja hasta el 60 % y se recupera al parar.
También baja al 60 % mientras el mundo contesta o donde hay un silencio escrito.
Saltar no gasta el azar de la banda: con 0 o con 200 saltos, lo demás suena igual.

**Medido** el 2026-12-26, antes → después, con `MOVES=1 CHILD=1`. «Melodía sobre
banda» es la mediana entre 500 Hz y 4 kHz con saltos y choques dentro; es una
medida nueva y no se compara con la columna de la tabla de arriba. Salto (0,2 s) y
choque (0,5 s) van en dB contra una nota de la melodía, en la misma zona.

| | LUFS | pico dBTP | fuentes | tablas MB | melodía sobre banda | salto | choque |
|---|---|---|---|---|---|---|---|
| A, perfecto | −19,4 → −19,4 | −4,1 → −4,1 | 45 → 45 | 10,00 → 9,99 | 8,5 → 8,5 | −15,2 | – |
| A, niño | −20,6 → −20,6 | −3,3 → −3,6 | 47 → 47 | igual | 8,7 → 8,5 | −17,6 | −14,4 → −19,3 |
| B, perfecto | −19,5 → −19,5 | −1,8 → −1,8 | 42 → 42 | 7,75 → 7,73 | 7,9 → 7,9 | −18,4 | – |
| B, niño | −20,6 → −20,6 | −2,2 → −2,2 | 42 → 42 | igual | 8,8 → 8,5 | −20,7 | −10,5 → −12,1 |
| C, perfecto | −19,5 → −19,5 | −1,8 → −1,8 | 46 → 46 | 8,56 → 8,65 | 8,8 → 8,6 | −16,6 | – |
| C, niño | −20,4 → −20,4 | −1,7 → −1,7 | 46 → 46 | igual | 12,0 → 11,1 | −18,7 | −13,0 → −16,1 |
| Luna, perfecto | −19,6 → −19,6 | −3,2 → −3,2 | 39 → 39 | 9,14 → 9,25 | 11,4 → 11,2 | −15,5 | – |
| Luna, niño | −20,5 → −20,6 | −3,9 → −3,9 | 39 → 39 | igual | 14,0 → 12,9 | −19,5 | −12,2 → −16,1 |
| Bosque, perfecto | −19,5 → −19,5 | −3,5 → −3,5 | 46 → 46 | 6,62 → 6,60 | 12,1 → 12,0 | −16,9 | – |
| Bosque, niño | −20,7 → −20,7 | −4,1 → −4,1 | 46 → 46 | igual | 13,2 → 12,7 | −20,6 | −15,3 → −16,6 |
| Chomper, perfecto | −19,6 → −19,6 | −3,4 → −3,4 | 42 → 42 | 11,09 → 11,09 | 8,9 → 8,9 | −14,6 | – |
| Chomper, niño | −19,9 → −20,0 | −3,5 → −3,5 | 41 → 41 | igual | 8,8 → 8,8 | −14,4 | −13,5 → −15,6 |

El niño salta entre 119 y 134 veces en cada mundo de carrera; quien juega perfecto,
de 13 a 19. En el instante de cada salto la melodía queda más justa: en la partida
perfecta baja de 8,5 a 6,2 dB sobre la banda en la luna, el caso más ajustado. En la
banda B bajaba de 9,2 a 4,8, por debajo de los 6 dB que se piden; por eso su grito
quedó 3 dB más bajo que en el diseño (`level` 0,056) y ahora mide 7,1 (7,4 con el
niño). Las filas de B de la tabla ya llevan ese nivel. Con otros niños por mundo el
pico sube como mucho 0,1 dB en alguna partida (una del bosque, −3,3 → −3,2; una de la
luna, 0,03 dB) y nunca en B ni en C. Uno de los del planeta A llega a 49 fuentes a la
vez, igual que antes del cambio.

**Lo que dos revisores midieron y leyeron por su cuenta.** Los números de arriba
salieron iguales con sus propios filtros. Sus avisos, para el oído de Raúl: en el
planeta A y en la luna el choque puede quedar escondido en el altavoz de un teléfono
(está 3 dB más lejos de lo demás que el tropiezo de antes); si no se nota, subir
`level` de `stumble` 3 dB en esos dos y volver a medir. En la luna el grito es el más
cercano a la melodía. Lo demás fueron pruebas que faltaban (que el grito suene en la
altura pedida, que en el aire sea otro grito, que el choque caiga golpe a golpe, que
se cierre sin clic, que la tabla dibuje de verdad una U) y están añadidas; y las
tablas del salto se preparan ahora las primeras, porque saltar es lo primero que hace
un niño.

**Peso.** El trozo compartido del sonido pasa de 35,62 a 36,98 kB y su límite de 36
a 38, porque ya no cabía nada y esto es un instrumento nuevo con su paleta en los
seis mundos. Los trozos de los mundos no crecen.

**Nadie lo ha oído.** Que parezca una cuíca, que no canse y que el choque no suene a
castigo son conjeturas que decide Raúl jugando. Tampoco se ha probado en un teléfono.
Raúl pidió subirlo así («Sube», 26 de diciembre) para oírlo en el juego; lo que diga
después de jugar manda sobre todo lo escrito aquí.

**Si cansa o molesta:** primero bajar `level` en `jump` (o en `stumble`) de la paleta
de ese mundo, unos 3 dB, es decir, multiplicar por 0,7. Si lo que sobra es el gesto,
reducir `bend`. Para que se esconda más al repetirse, bajar `LEAST` en
`percussion.ts`.

## What the two reviewers found, and what became of it

A producer and a music teacher measured the joined journey. Cured: the click
when starting again soon after a pause; long last notes of the moon and the
forest sinking under the band; notes that lasted too long after a stumble (none
of 13,933 now ends more than 40 ms late); spikes in the forest's noise; the
moon's harp and the forest's slit block standing too near the tune; Chomper's
stumble being too loud; a volume that fell asleep half way in Chromium and left
one side of the moon's harp 5 dB too loud.

Only better, not cured: the beats that can be counted in the answers on a small
speaker (moon 4, 5, 5, 4 of 6; forest 7, 5, 7 of 8); the first beat of the waltz
on a small speaker; the last round against the home song with band C.

Not cured:

- **Planet B and C** peak at about −1.8 dBTP instead of −3, and their last long
  notes are level with the band or under it (B, the C4 at 109.3 s, −0.9 dB; C,
  the C4 at 90.0 s, 0.7 dB). Band A is the only one inside every limit, which is
  one reason it is the default.
- One child run of five reaches −2.8 dBTP in the forest and −2.9 with Chomper.
- The moon's first answer is 14.4 dB brighter above 5 kHz than the bars before
  it (2.8 was wanted).
- The forest's player and planet band A are the two voices most alike, about
  4 dB apart at the strike.
- Chomper's note has a tone an octave below that nobody wrote. It is there on
  purpose, so that he sounds large. Raúl decides whether it stays.
- After a stumble, 37 of 13,933 notes still begin more than 10 ms off, because
  they were asked for just before the stumble.

Not tried by anybody: a real phone, real Safari, a phone's loudspeaker.

## Para Raúl

Se juzga jugando; estas son las preguntas que solo tu oído puede contestar.

- **Planeta.** Tres bandas con las mismas notas. A es madera y cañas; B, una
  caja de música; C, barras, tonos electrónicos y una flauta. Cuando el planeta
  contesta, ¿es otra voz o solo una copia más suave?
- **Luna.** El cristal brilla un instante y dentro queda un soplo que se inclina
  en las notas largas. ¿Es luna o es frío? ¿Se puede contar tres con el arpa? En
  la primera respuesta la luna se vuelve mucho más brillante: ¿se abre demasiado
  de golpe?
- **Bosque.** Todo está cerca y seco. Su voz y la de la banda A del planeta son
  las que más se parecen. Al llegar la luz despiertan semillas y escobillas:
  ¿es vida o es ruido?
- **Chomper.** Debajo de tu nota suena otra más grave que se apaga antes. Tiene
  que sonar solo y grande, nunca malo.
- **Canción final.** Pasan los cuatro mundos, dos compases cada uno, y después
  todos acompañan la melodía del planeta. Al callar la banda queda el borde de
  un vaso: ¿es un final o sobra?
- **Salto y choque.** Cuando saltas muchas veces seguidas, ¿el gritito te acompaña o
  te cansa? Al chocar, ¿algún mundo te suena a castigo o fuera de su banda?
- En el altavoz del teléfono, según las medidas, se pierden algunos tiempos del
  tambor en las respuestas y la melodía de la luna pierde cuerpo.

## Earlier versions

Raúl asked to keep them ("Conserva las versiones anteriores"). The December
scene with its first sound is the version published before this one (the public
December page, and the history of the repository before the 3D journey). The
bare-oscillator voices of the first 3D journey are in the history of the branch
before the palettes (`src/planet3d/audio/voices.ts` before `palette.ts` existed).
