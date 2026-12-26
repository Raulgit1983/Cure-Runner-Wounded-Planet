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
  small speaker keeps.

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

Sizes, gzip as the build prints them on the joined branch: shared sound chunk
35.62 kB of 36; planet 21.97, moon 24.40, forest 24.91, Chomper 22.86 of 25
each; first chunk of the page 16.02. **There is almost no room left in the
shared chunk, nor in the forest's.** When Raúl has chosen a planet band, taking out the other two gives
room again.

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
- En el altavoz del teléfono, según las medidas, se pierden algunos tiempos del
  tambor en las respuestas y la melodía de la luna pierde cuerpo.

## Earlier versions

Raúl asked to keep them ("Conserva las versiones anteriores"). The December
scene with its first sound is the version published before this one (the public
December page, and the history of the repository before the 3D journey). The
bare-oscillator voices of the first 3D journey are in the history of the branch
before the palettes (`src/planet3d/audio/voices.ts` before `palette.ts` existed).
