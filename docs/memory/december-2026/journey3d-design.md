# El viaje en 3D: design, single source of truth

2026-12-25. Builders work from this file and from the code it names. It joins three
specialist designs (music, art, systems) and settles where they disagreed.
**Precedence: `journey3d-brief.md`, then the rulings in section 1, then sections 2 to 8,
then parts A, B and C.** If the code and this file differ on an interface, the code
(`src/planet3d/contracts.ts`) is right and this file gets corrected.

In one paragraph: "Jugar" opens a 3D journey. Four worlds follow each other: Wounded
Planet, Moonlight Mountain, The Black Forest and Chomper. In the first three the hero
runs along a written tune; every head he touches sounds for exactly its written value,
and what he collects comes back as the song of that world. Each world ends with the
object and the words the 2D game already has. Chomper keeps his 2D rules. The existing
poster closes the journey. The 2D game stays one button away.

Contents: 1 rulings · 2 what is built · 3 who owns what · 4 interfaces · 5 rules for
every builder · 6 integration order · 7 budgets and test plan · 8 DEV handle ·
A music and notation · B art build sheets · C flow, encounter, loading, performance.
Inside a part, "section 5" means that part's own (A5, B5, C5). Paths under `/tmp` are
reference pictures and prototypes on the build machine; nothing depends on them.

---

## 1. Rulings

Each line settles a contradiction. Parts A to C are already edited to match; if a
sentence there still says otherwise, this list wins.

| # | Question | Ruling |
| --- | --- | --- |
| 1 | Names, directories, signatures | The systems design's. The music design is the content behind them |
| 2 | Meter | `3 \| 4` per song. A phrase is always two bars |
| 3 | Values | negra, blanca, blanca con puntillo, redonda, corchea, semicorchea; only the quarter rest. A lone corchea appears only inside `e q e` |
| 4 | Tempo | One per world (112, 120, 104, and 97.96 for Chomper). No ladder. A stumble still bends it for up to 0.75 s |
| 5 | Beats per lap | 30, 30, 28. Radius 10 everywhere |
| 6 | Ledge | Top at 1.04, four scale steps: one held jump lands on it. Never required |
| 7 | Chomper's space | One linear scale, `S = 1.6/88`, for distance and height (`arenaSpace.ts`). What the eye judges is what the rule tests. The art design's larger numbers are not used |
| 8 | High hazards | The rules count from 1.85. The lowest thing drawn is at 2.2 or higher |
| 9 | Choosing the character | On the entry card of each world, standing on the track. No separate stage |
| 10 | Last scene | Only existing words and objects. The gathering at the shore (B7.4) waits for Raúl |
| 11 | Reach of a note | 0.62 units before its beat, 0.22 beats after. Early touches sound on the written beat |
| 12 | Camera and radius | The chase shot and radius 10 stay. The music design asked for a more lateral camera and radius 16; open tuning, not now |
| 13 | Staff | Repainted on events only, one bar at a time, no playhead |
| 14 | When the card appears | At 8.4 s, or sooner with one tap after 2 s. The song goes on under it |
| 15 | A phrase without notes (`R`) | The world answers with the last phrase caught whole. No hazards in it |
| 16 | Difficulty adapts? | Only downwards, silently: three hits in 18 s remove the hazards of the next phrase, never its notes |
| 17 | 3D code does not download | A message with three buttons, not an automatic jump to 2D. A device that cannot do WebGL2 goes to 2D by itself |

## 2. What is built

The journey runs from the welcome screen to the poster with final rules, songs, flow and
words, and with placeholder pictures where the table in section 3 says so.

```
src/app/primaryDoor.ts        the ONE constant: PRIMARY_DOOR = '3d' | '2d'
src/main.ts                   both doors through openDoor()
src/planet3d/
  index.ts                    openJourney3D(); travels with the page; no three here
  contracts.ts                every interface between directories
  runtime.ts                  renderer, camera, clock, hero, shark; mount(chapter) / unmount()
  debugHandle.ts              window.__planet3d, DEV only (section 8)
  shell/                      <dialog>, loader, messages; bindInput (tap, keys, back)
  journey/                    journeyMachine (pure), flow, progress, words
  hud/                        entryCard, runBar, pausePanel, endCard, travelVeil
  run/runMode.ts              the three runs: events of the rules -> light, sound, marks
  game/                       pure rules: notation, course, jumpPhysics, runModel, autopilot
  scores/                     songs (the four songs as data), songMemory
  audio/                      arrangement (pure), chapterMusic (WebAudio)
  notation/                   noteField (3D symbols), shapes, staffHud (canvas)
  characters/                 hero and shark: today Mateo's drawings standing in 3D
  chapters/registry.ts        order and lazy imports
  chapters/<id>/              one world each
  play/                       effects; placeholderHazards, placeholderFound
  world/                      the planet of world 1, reused with other skins by 2, 3 and 4
  render/ camera/ core/ content/
```

How a run flows: `scores/songs.ts` is laid out by `createCourse` as notes, rests, hazards
and ledges on beats. `createRunModel` steps the hero through it and returns events.
`runMode.react` turns each event into light (`world.setLight`), plants that answer
(`world.answers`), sound (`music.note`, on the written beat) and ink on the staff. At the
last bar the model emits `complete`, then `finale`; the mode tells the flow `finale`,
`line` and `card` through `host.reached`. The flow owns every screen and all progress.

Beats are the only clock: `travel = beats * 2π / beatsPerLap`, and the music places every
sound with `at(beat) = here + (beat - beatsNow) * 60 / tempo`.

## 3. Who owns what

One owner per directory. **Create and edit files only inside your own directories.** A
change needed elsewhere goes into your hand-over note as an exact diff.

| Builder | Owns | Must keep exporting | Placeholder there now |
| --- | --- | --- | --- |
| **a. characters** | `characters/`, `chapters/wounded-planet/hazards/` | `createHero: CreateHero`, `createShark: CreateShark` from `characters/index.ts`; `createHazards(kit, world): HazardField` from `hazards/index.ts` | The drawings as billboards (`HeroBillboard.ts`, `SharkBillboard.ts`); thorns, snag, hanging crown |
| **b. notation** | `notation/`, `chapters/wounded-planet/found/` | `createNoteField: CreateNoteField`, `createStaffHud: CreateStaffHud` from `notation/index.ts`; `createFound(kit): FoundObject` | Real symbols, first version; the Nota Sol is a flat cut-out |
| **c. music** | `audio/`, `scores/` | `createChapterMusic(score, context, destination): ChapterMusic`; `songs: Record<ChapterId, WrittenScore>`; `createSongMemory(score): SongMemory` | All songs, answers and endings sound; voices are a first version |
| **d. mountain** | `chapters/moonlight-mountain/` | `chapter: ChapterModule` from `index.ts` | World 1's ball in slate and moonlight; final mood tables in `skin.ts` |
| **e. forest** | `chapters/black-forest/` | `chapter: ChapterModule` | World 1's ball in earth and pine; final mood tables in `skin.ts`; pale ring as found object |
| **f. Chomper** | `chapters/chomper/` | `chapter: ChapterModule` with `createMode` and `shot` | Real rules, song, cues, panels, bot; the figure is boxes (`figure.ts`) |
| **g. flow** (integrator) | everything else: `journey/`, `hud/`, `run/`, `game/`, `play/`, `world/`, `render/`, `camera/`, `core/`, `content/`, `shell/`, `planet3d.css`, `contracts.ts`, `runtime.ts`, `index.ts`, `debugHandle.ts`, `chapters/registry.ts`, `chapters/wounded-planet/index.ts`, `src/main.ts`, `src/app/`, `src/ui/`, `src/game/`, `docs/` | | Entry card names the three heroes but does not show them together yet |

Files each builder will want to create (names are suggestions, directories are not):

- **a** `characters/rig/` (block, loft, patch, stroke, gem, bone uniform; part B1.1, B3.1),
  `characters/hero/{devi,lovu,divu}.ts`, `characters/shark/`, `characters/poses.test.ts`;
  `hazards/{sludge,hound,warden}.ts`.
- **b** `notation/engrave.ts` (pure layout) and `engrave.test.ts`, `found/notaSol.ts`.
- **c** `audio/voices.ts`, `audio/chapterMusic.test.ts` with a fake context, and the
  symbols page's sounds if that page is built.
- **d**, **e** `world.ts` (a `World`), `ground.ts`, `landmarks.ts`, `props.ts`,
  `hazards/`, `found/`.
- **f** `figure.ts` or `model/`, `arena.ts`.

Shared code d, e, f may import but not edit: `world/planetWorld.ts` (`createPlanetWorld(kit, skin)`),
`world/sky.ts`, `world/drift.ts`, `render/*` (`createToonMaterial`, `GeometryBuilder`,
`windowed` arc window, `createMoodBlender`), `characters/groundShadow.ts`, `play/effects.ts`.

## 4. Interfaces

`src/planet3d/contracts.ts`, as committed with this file:

```ts
import type { Group, Object3D, PerspectiveCamera, Texture, Vector3 } from 'three';
import type { PlayableCharacterId } from '@/game/content/playableCharacters';
import type { CharacterPoseState } from '@/game/systems/character/characterPoseState';
import type { CameraRig } from './camera/cameraRig';
import type { Mood } from './content/worldConfig';
import type { BeatClock } from './core/beatClock';
import type { Disposer } from './render/disposer';
import type { WorldUniforms } from './render/worldUniforms';

/**
 * Every boundary of the 3D journey, types only. The rules behind them are in
 * docs/memory/december-2026/journey3d-design.md. Only the integrator edits this.
 */

// ---------------------------------------------------------------- chapters
export type ChapterId = 'wounded-planet' | 'moonlight-mountain' | 'black-forest' | 'chomper';
export type Direction = readonly [number, number, number];

/** Light: imported by the flow. The heavy part hides behind `load`. */
export interface ChapterDefinition {
  readonly id: ChapterId;
  readonly kind: 'run' | 'encounter';
  readonly next: ChapterId | 'poster';
  load(): Promise<ChapterModule>;
}

/** What `chapters/<id>/index.ts` exports as `chapter`. */
export interface ChapterModule {
  /** Drawings to download before anything is built. Usually none. */
  readonly drawings: readonly string[];
  readonly music: ChapterMusicModule;
  createWorld(kit: Kit): World | Promise<World>;
  /** Runs only. */
  readonly run?: {
    createHazards(kit: Kit, world: World): HazardField;
    createFound(kit: Kit): FoundObject;
  };
  /** Encounters only: replaces the shared run mode. */
  createMode?(host: ModeHost): ChapterMode;
  /** Replaces the two chase framings while this chapter is on. */
  readonly shot?: CameraShot;
}

/** What a builder of GPU things receives. `disposer` dies with its owner. */
export interface Kit {
  readonly uniforms: WorldUniforms;
  readonly disposer: Disposer;
  readonly anisotropy: number;
  /** 'light' on phones with little memory: about half the segments. */
  readonly detail: 'full' | 'light';
  loadTexture(url: string): Promise<Texture>;
}

export interface Framing {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
}
export interface CameraShot {
  portrait: Framing;
  landscape: Framing;
}

// ------------------------------------------------------------------- world
export interface MoodTrack {
  readonly moods: Readonly<Record<string, Mood>>;
  /** Light of the world at which each mood is complete, ascending from 0 to 1. */
  readonly stops: ReadonlyArray<readonly [number, string]>;
}

export interface WorldFrame {
  time: number;
  /** 0 between two fixed steps. */
  seconds: number;
  pulse: number;
  /** Reduced motion. */
  calm: boolean;
  /** 0..1 share of particles the ladder allows. */
  particles: number;
  heroHeight: number;
  rig: CameraRig;
}

/** Things beside the path that answer a note when no light is in sight. */
export interface Answers {
  readonly sites: ReadonlyArray<{ direction: Direction; angle: number; latitude: number }>;
  claim(travel: number): number | null;
  wake(index: number): void;
  wakeAll(): void;
  sleep(): void;
}

export interface World {
  /** Everything: ground, sky, drift. The runtime adds and removes only this. */
  readonly node: Group;
  /** Turns under the hero. Hazards and ledges are parented here. */
  readonly ground: Group;
  /** At most LIGHT_SLOTS (96), in the ground's own frame. */
  readonly lights: readonly Direction[];
  /** The light that breathes in the opening shot. */
  readonly heart: number;
  readonly moods: MoodTrack;
  readonly answers: Answers;
  /** Radians run so far. The hero stands on this track angle. */
  travel: number;
  /** Opening only: radians added to the turn, so the shot can be composed. */
  spin: number;
  /** Mean light, 0..1. */
  readonly awake: number;
  setLight(index: number, value: number, immediate?: boolean): void;
  setProgress(progress: number, immediate?: boolean): void;
  emitWave(angle: number, lateral?: number, power?: number): void;
  placeOnTrack(object: Object3D, angle: number, height?: number, lateral?: number): void;
  /** Fixed step: eases lights and waves. */
  update(seconds: number): void;
  /** Every picture, after the camera has moved: sky, drift, draw windows. */
  place(frame: WorldFrame): void;
  /** Quality ladder, 0 = everything. 1 drops far ink, 2 drops extras. */
  setDetail(level: 0 | 1 | 2): void;
}

// ------------------------------------------------------- written music, pure
export type NoteValue = 'whole' | 'dotted-half' | 'half' | 'quarter' | 'eighth' | 'sixteenth';
/** One written symbol. See `game/notation.ts` for what each one is worth. */
export type SymbolId = 'q' | 'h' | 'H' | 'w' | 'e' | 'ee' | 'ssss' | 'ess' | 'sse' | 'r';
export type Meter = 3 | 4;

export interface Mark {
  symbol: SymbolId;
  /** Beats from the start of the phrase. */
  at: number;
  /** One scale step per head; empty for a rest. */
  steps: readonly number[];
}
export interface WrittenNote {
  /** Beats from the start of the phrase; always a multiple of 0.25. */
  at: number;
  beats: number;
  value: NoteValue;
  /** Step of the world's scale, 0 = its home note. Pitch AND height. */
  step: number;
  /** Index in `marks`, and of this head inside that mark. */
  mark: number;
  head: number;
}
export interface PlannedLeap {
  /** Beat of the highest point. */
  top: number;
  /** What is under it, if anything. */
  hazard?: 'thorns' | 'snag';
}
export interface WrittenPhrase {
  id: string;
  /** 'A1' for both A1 and its variation a1. */
  slot: string;
  marks: readonly Mark[];
  notes: readonly WrittenNote[];
  /** Beats of the quarter rests. */
  rests: readonly number[];
  /** Triad degrees per bar (0 = home), one or two of them. */
  chords: readonly (readonly number[])[];
  leaps: readonly PlannedLeap[];
  /** Beats where something hangs overhead: stay on the ground. */
  crowns: readonly number[];
  /** An optional upper route: from, to. */
  ledge?: readonly [number, number];
}
export interface WrittenScore {
  readonly chapter: ChapterId;
  readonly meter: Meter;
  readonly bpm: number;
  readonly beatsPerLap: number;
  /** White-key mode: 0 ionian, 1 dorian, 2 phrygian, 3 lydian. */
  readonly mode: 0 | 1 | 2 | 3;
  /** MIDI number of the home note. */
  readonly root: number;
  readonly phrases: Readonly<Record<string, WrittenPhrase>>;
  /** The whole chapter in order. 'R' is an answer: two bars without notes. */
  readonly form: readonly string[];
  /** The tune that plays whole at the end. */
  readonly theme: readonly string[];
}

// --------------------------------------------------------------- the course
export interface CourseNote {
  id: number;
  /** Absolute beat of the head. */
  beat: number;
  beats: number;
  value: NoteValue;
  symbol: SymbolId;
  step: number;
  midi: number;
  /** Centre of the head above the ground. */
  height: number;
  /** Index in `form`, in that phrase's `notes`, in its `marks`, in that mark. */
  phrase: number;
  index: number;
  mark: number;
  head: number;
  /** Comes right after a hazard: it must not outshine it from afar. */
  quiet: boolean;
  state: 'waiting' | 'collected' | 'missed';
}
export interface CourseRest {
  id: number;
  beat: number;
}
export type HazardForm = 'low' | 'high';
export interface CourseHazard {
  id: number;
  beat: number;
  form: HazardForm;
  /** Low: 0 narrow, 1 wide. A skin with more drawings uses `id` to alternate. */
  variant: number;
  state: 'waiting' | 'cleared' | 'touched';
}
export interface CourseLedge {
  id: number;
  from: number;
  to: number;
  height: number;
  /** `folded`: the hero came by on the ground, so it lies down before him. */
  state: 'waiting' | 'mounted' | 'folded';
}
/** What the fields that draw the course may read. Lists reach the horizon only. */
export interface CourseView {
  readonly notes: readonly CourseNote[];
  readonly rests: readonly CourseRest[];
  readonly hazards: readonly CourseHazard[];
  readonly ledges: readonly CourseLedge[];
  /** Radians of ground per beat in this chapter. */
  readonly beatAngle: number;
  /** Beat of the first bar line, and of the last one. */
  readonly start: number;
  readonly end: number;
}

export interface HazardField {
  /** `retreat` 0..1: the finale sends everything home. */
  update(course: CourseView, seconds: number, retreat: number): void;
}

/** Nota Sol, mountain fragment, neutral light. Origin at its centre. */
export interface FoundObject {
  readonly node: Group;
  /** 0 = not there, 1 = there. Eased by whoever drives it. */
  shown: number;
  glow: number;
  update(time: number, seconds: number, camera: PerspectiveCamera, calm: boolean): void;
}

// --------------------------------------------------------------- the notes
export interface NoteField {
  readonly node: Group;
  /** 0..1: the spiral of notes around the world, for opening and finale. */
  spiral: number;
  spiralCount: number;
  update(
    course: CourseView,
    travel: number,
    time: number,
    pulse: number,
    camera: PerspectiveCamera,
    calm: boolean
  ): void;
  /** Where the head of a note is drawn right now. */
  locate(note: CourseNote, travel: number, out: Vector3): Vector3;
}
export type CreateNoteField = (kit: Kit) => NoteField;

export interface StaffHud {
  readonly node: HTMLElement;
  /** Shows one bar of a phrase. `caught` holds indices into its `notes`. */
  show(score: WrittenScore, phrase: WrittenPhrase | null, bar: 0 | 1, caught: ReadonlySet<number>): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}
export type CreateStaffHud = () => StaffHud;

// --------------------------------------------------------------- the music
/** A sound on the grid. `beat` is absolute; it may be up to a lookahead away. */
export interface Sounding {
  beat: number;
  beats: number;
  midi: number;
}
export interface EndingNote extends Sounding {
  /** False where the memory voice sings what was never collected. */
  lead: boolean;
}
export interface SongMemory {
  caught(phrase: WrittenPhrase, index: number): void;
  /** That pass of the phrase is over; the next one starts from nothing. */
  passed(phrase: WrittenPhrase): void;
  isKept(slot: string): boolean;
  readonly keptCount: number;
  /** Most recent kept phrase since the last answer, or null. */
  takeAnswer(): WrittenPhrase | null;
  /** The home theme from beat 0, always complete. */
  ending(): readonly EndingNote[];
}

export interface MusicFrame {
  /** Simulated seconds, only used to steady the audio clock. */
  time: number;
  beats: number;
  tempo: number;
  light: number;
}
export interface ChapterMusic {
  /** Once per live picture. */
  frame(frame: MusicFrame): void;
  /** The song starts on `start`; before it only the heart is heard. */
  begin(start: number, memory: SongMemory): void;
  /** Sounds on its beat for its value. The mode has already passed `soundingOf`. */
  note(sound: Sounding, inARow: number): void;
  /** Entry `index` of the form is about to start: answers and kept phrases. */
  phrase(index: number, start: number): void;
  cue(kind: 'stumble' | 'shield-ready' | 'shielded' | 'found'): void;
  /** The home theme starts on `start`. */
  finale(start: number, notes: readonly EndingNote[]): void;
  /** Silence within a tenth of a second; `frame` brings the sound back. */
  quiet(): void;
  dispose(): void;
}
export interface ChapterMusicModule {
  readonly written: WrittenScore;
  create(context: BaseAudioContext, destination: AudioNode): ChapterMusic;
}

// -------------------------------------------------------------- characters
export interface HeroMotion {
  height: number;
  /** The 2D game's pixels per second, negative = rising (shared pose resolver). */
  velocityY: number;
  grounded: boolean;
  hitLockSeconds: number;
  landingLockSeconds: number;
  finished: boolean;
  /** Ground beats: two bounces per beat, so the feet keep time. */
  beats: number;
  /** 0 = standing and breathing, 1 = running. */
  pace: number;
}
export interface HeroActor {
  readonly id: PlayableCharacterId;
  /** The runtime places nothing: the actor stands at (0, PLANET_RADIUS, 0). */
  readonly node: Group;
  readonly motion: HeroMotion;
  readonly pose: CharacterPoseState;
  castShadow: boolean;
  /** 1 = solid; a little less in the moment after a hit. Never blinking. */
  opacity: number;
  /** Seen from far away he is drawn larger, growing from the feet. */
  scale: number;
  update(time: number, seconds: number, camera: PerspectiveCamera, calm: boolean): void;
}
export type CreateHero = (id: PlayableCharacterId, kit: Kit) => HeroActor | Promise<HeroActor>;

export interface SharkActor {
  readonly node: Group;
  /** 0 = free flight, 1 = at the hero's shoulder, guarding him. */
  closeness: number;
  cheer: number;
  /** Finale only: one round trip about the hero, 0..1. */
  loop: number;
  scale: number;
  readonly position: Vector3;
  update(time: number, seconds: number, heroHeight: number, camera: PerspectiveCamera, calm: boolean): void;
}
export type CreateShark = (kit: Kit) => SharkActor | Promise<SharkActor>;

// ------------------------------------------------------- what plays a chapter
/** How far the ground has turned, in beats, and how fast it goes. */
export interface GroundDrive {
  beats: number;
  perSecond: number;
}
/** The part of the runtime a mode may touch. */
export interface Stage {
  readonly world: World;
  /** Can change in the entry screen: read it each time, never keep it. */
  readonly hero: HeroActor;
  readonly shark: SharkActor;
  readonly rig: CameraRig;
  readonly clock: BeatClock;
  readonly time: number;
  readonly running: boolean;
  readonly particles: number;
  ground: GroundDrive | null;
}
export type ModeMoment = 'finale' | 'line' | 'card';
export interface ModeHost {
  readonly stage: Stage;
  readonly kit: Kit;
  readonly chapter: ChapterModule;
  /** Empty DOM layer; the mode fills it and empties it. */
  readonly layer: HTMLElement;
  readonly calm: () => boolean;
  /** The chapter's music, or null while the browser allows no sound. */
  music(): ChapterMusic | null;
  audible(): boolean;
  /** Pauses the game, for a pause button drawn by the mode. */
  pause(): void;
  /** Asks and goes out, for a panel drawn by the mode. */
  leave(): void;
  /** After a button took the keyboard focus and the game goes on. */
  refocus(): void;
  /**
   * `finale`: the chapter is done (progress is saved). `line`: the lit world may
   * be named. `card`: the words and buttons may come. Each once per play.
   */
  reached(moment: ModeMoment): void;
}
export interface ModeState {
  phase: string;
  collected: number;
  [key: string]: unknown;
}
export interface ChapterMode {
  /** The player pressed the button of the entry screen. */
  begin(): void;
  /** False on panels of its own and after the end. */
  readonly canPause: boolean;
  press(): void;
  release(): void;
  /** Fixed step, before anything is placed. */
  step(seconds: number): void;
  /** After every placement; `seconds` is 0 between two steps. */
  place(seconds: number): void;
  /** Once per live picture: feeds the music. */
  frame(): void;
  setPaused(paused: boolean): void;
  /** The same chapter again without rebuilding the world. */
  again(): void;
  autoplay(on: boolean): void;
  getState(): ModeState;
  /** DEV: names of the moments the handle can run to. */
  readonly moments: Readonly<Record<string, (state: ModeState) => boolean>>;
  dispose(): void;
}
```

What the types do not say:

- **Kit.** Everything you allocate goes to `kit.disposer`. A chapter's kit dies with the
  chapter; the hero's dies when another hero is chosen. `kit.uniforms` is one object shared
  by reference: write only the uniforms that are yours.
- **World.** At most 96 lights (`LIGHT_SLOTS`); the runs map notes to lights, so any number
  works. `heart` is the light that breathes in the opening. `ground` is the group that
  turns with `travel + spin`; things that must turn with it (hazards, decals) go inside.
  `place(frame)` is called after the camera has moved, once per picture; `update` once per
  fixed step. `answers.sites` are places beside the path that react to a light waking out
  of sight; return an empty list if a world has none.
- **CourseHazard.** `form` is the rule (`low`: jump; `high`: stay down), `variant` picks
  the picture, `state` is `waiting`, `cleared` (he got past) or
  `touched`. A picture must be told by its
  form alone, in silhouette.
- **CourseNote.** `beat` and `height` place the centre of the *head*. `quiet` notes glow
  only when near (they hide behind a hazard). `state`: `waiting`, `collected`, `missed`.
- **HeroActor.** The mode writes `motion`; the actor only reads it. `motion.beats` drives
  the run cycle; `motion.pace` is 0 when he stands. `scale` grows from far away.
- **ModeHost.** `reached('finale')` saves progress, `'line'` shows the sentence, `'card'`
  shows the card or the poster. Each once, in that order.
- **ChapterMode.moments.** Every named moment is a test on the state; the DEV handle
  plays until it holds. Add your own.

## 5. Rules for every builder

1. three.js only inside the lazy chunk. Never import a chapter, `runtime` or `flow` from
   `index.ts`, `main.ts` or `src/game`.
2. No allocation per frame or per step. No `Math.random` in anything that decides where or
   when: use `core/random.ts`.
3. No listeners on `window` or `document` inside a chapter, and no timers that outlive it.
4. Reduced motion (`calm`): no swoops, no bounce, slower and smaller. The course and tempo
   stay the same. Nothing flashes.
5. Nothing is told by colour alone, and nothing by sound alone.
6. Every visible or spoken word lives in `content/planetText.ts` or is imported from the
   2D game. `docs/copy-lexicon.md` applies: tú, short, no praise, no lesson.
7. Mateo's drawings stay the source. Compare each model with its drawing at 60 px. Never
   edit `src/assets` or `public`.
8. Ingredients, endings and what Chomper means are Raúl's. The forest keeps the neutral ring.
9. No network, storage, analytics, accounts, chat or scores beyond the two local keys
   (`mateo.journey3d.progress.v1` and the existing character choice).

## 6. Integration order

1. **c** first: it changes what everybody sees on the path. The course tests judge it.
2. **b** on the real scores.
3. **a**, then stop downloading the pose drawings (`index.ts`, `preloadDrawings`).
4. **d**, then **e**.
5. **f**.
6. **g** last: the three heroes together on the entry card (B4), the journey seen from
   outside between worlds (B7.3), further cuts in world 1 (B5.1), the symbols page (A6).

After each merge: `npm run check`, `npm test`, `git diff --check`, a production build,
then the ledger and the triangle count of the chapters touched. Two builders editing the
same file means that somebody left his directory.

## 7. Budgets and test plan

| Per picture, chase shot, highest quality | Limit | Now (placeholders) |
| --- | --- | --- |
| triangles | 145,000 aim, 150,000 at most | 157,000 to 173,000 |
| draw calls | 80 | 60 to 68 |
| of which: hero + shark with ink and shadows | 24,000 / 8 | 4 quads |
| hazards and ledges in sight | 10,000 / 10 | about 6,000 |
| notes, beams, threads, bands, halos | 12,000 / 15 | inside |
| Chomper chapter: arena 45,000, Chomper 30,000 | 80 draws | |
| one fixed step, all rules and placement | 0.3 ms on the build machine | |
| memory per chapter | 60 geometries, 12 textures up to 1024² | 37 / 22 in all |
| code per chapter, gzip | 25 kB | 1 kB + shared world 22 kB |
| page chunk | no three.js, no chapter | 14.4 kB gzip |

World 1 is still over the triangle aim: thorns (a), garden and metal (g) hold the rest.

**Pure tests (Vitest), in the repository.** Notation and every phrase of every song
(`game/score.test.ts`); courses, single-jump playability at ±0.1 s, whole runs and their
length (`game/planetRun.test.ts`); song memory; arrangement; arc window; the chain, the
journey machine and progress (`journey/journey.test.ts`); arena, song beat and a winning
bot for Chomper (`chapters/chomper/arena.test.ts`); doors (`src/app/primaryDoor.test.ts`).

**Browser, by script with the DEV handle,** at 390×844, 360×640 and 844×390, and with
reduced motion: the walk from "Jugar" to the poster and back to world 1; pause, resume,
"Otra vuelta" from the pause and from the card; three heroes; Escape and the back gesture
everywhere; hidden tab; lost context; a world that does not download; no WebGL2; twice
through every world with an equal ledger; every moment of section 8, looked at. Scripts
abort `**/*formsubmit*` and never press a send button.

**Sound,** offline: render each song with `OfflineAudioContext` driven by the autopilot;
peak at or under −5 dBFS, nothing clipped, lead over the rest (A5, "Levels").

**Only a person can check:** real phones (frame rate, heat, sound latency), and whether
the songs are good.

## 8. DEV handle

Development server only; the production build does not contain it.

`/?scene=planet3d&chapter=<id>&hero=<devi|lovu|divu>&at=<moment>` opens a world directly
(without `chapter`, the furthest one reached). Then, in the console or a script:

```ts
const p = window.__planet3d;
await p.chapter('black-forest');   // mounts it, stopped, ready to step
await p.hero('divu');
await p.moment('ledge');           // fresh start, plays until it, draws one picture
p.moments();                       // the names for this world
await p.flow('entry');             // 'entry' | 'ending' | 'poster'
p.begin(); p.autoplay(true); p.beat(64); p.step(0.5);
p.until((s) => s.mode.collected > 20);
p.setQuality('low'); p.setProgress(0.6); p.setIntro(1.1);
p.calm(true);                      // reduced motion on; null returns it to the system
p.ledger();                        // geometries, textures, programs
p.getState();                      // chapter, flow, hero, mode, triangles, draw calls
p.resume();                        // back to the live loop
```

Moments of a run: `opening, entry, first-note, eighths, sixteenths, half, whole, rest,
jump-apex, low, high, ledge, hit, bubble, last-bar, found, finale, card`. World 1 has no
`rest`, `ledge` or `sixteenths` and says so by throwing.
Moments of Chomper: `opening, entry, ready, warning-low, attack-low, warning-high,
attack-high, warning-bite, attack-bite, note, hit, won, lost, card`.

After `moment()` wait about two seconds before a screenshot: CSS transitions run in real
time. `runtime.world.node` and the rest are reachable through `p.runtime`.

## 9. Open for Raúl

None of these stops the work.

1. The main door: "Jugar" opens 3D. One word in `src/app/primaryDoor.ts` changes it.
2. The four songs, by ear. World 2 is in 3/4 with a blanca con puntillo.
3. The ingredient and message of the forest: still pending; the neutral ring stays.
4. The gathering at the shore after Chomper (B7.4).
5. New strings: "Jugar en 2D", "El viaje en 3D", "Mundos", "Tu personaje", "Abriendo el
   siguiente mundo…", "No se pudo descargar este mundo."
6. If the symbols page is wanted, its words (A6).

---

# Part A. Music and notation

### A0. Decisions

1. **The course is the song.** The random phrase draw goes. Each world has one
   fixed list of phrases. A tune cannot be learned or assembled in random order.
2. **All worlds use only the seven natural notes**, each starting from a different
   one: C, F, D, E. No sharps, flats or key signature is ever needed, so the
   written staff is always complete and true, and the child can play every tune on
   the white keys.
3. **Height is a staff, not a jump result.** One scale step is always 0.26 units (the value the systems design uses too).
   The jump gives a window; the pitch gives the exact place.
4. **World 2 is in 3/4.** A true second meter, and one leap per bar suits the moon.
   It needs one symbol the brief does not list: the dotted half (blanca con
   puntillo, 3 beats). A redonda cannot exist in a 3/4 bar.
5. **One touch per head**, also inside a beam.
6. **Length is shown on the ground**, as a gold band, not as a ribbon in the air.
7. **One tempo per world.** The 112/120/130 ladder goes; difficulty comes from
   rhythm. Tempo only bends in the short stumble that already exists.
8. **Stems always go up on the path**; the HUD staff uses the normal stem rule.

### A1. The rhythm grid

### Units

- The unit is the **beat = one negra**. Grid = quarter of a beat (semicorchea).
  Every offset is a multiple of 0.25 and exact in binary, so comparisons are exact.
- `beat` in a phrase is relative to its first bar line. Every phrase is **2 bars**
  (8 beats in 4/4, 6 in 3/4). Songs start on a bar line.
- Place: `angle = beat * 2*PI / beatsPerLap`; `arc = beat * beatArc`.
- Time: `seconds = beat * 60 / bpm`. Speed = `beatArc * bpm / 60`.

| World | Meter | BPM | Beats per lap | beatArc | Speed | Semicorchea gap | Jump rise / air, in beats |
|---|---|---|---|---|---|---|---|
| wounded-planet | 4/4 | 112 | 30 | 2.094 | 3.91 u/s | 0.52 u | 0.65 / 1.28 |
| moonlight-mountain | 3/4 | 120 | 30 | 2.094 | 4.19 u/s | (none used) | 0.70 / 1.37 |
| black-forest | 4/4 | 104 | 28 | 2.244 | 3.89 u/s | 0.56 u | 0.61 / 1.18 |
| chomper | 4/4 | 97.96 | fixed place | n/a | n/a | n/a | encounter's own jump |

`beatsPerLap` is a per-world value (`WrittenScore.beatsPerLap`; `CourseView.beatAngle`).
World 1 keeps today's numbers. If another designer changes the radius, change
`beatsPerLap` so that beatArc stays between 2.05 and 2.45 (less: semicorcheas
touch; more: too fast).

### Height levels

`height(step) = 0.62 + 0.26 * step`, centre of the **head**, above the ground.
Step 0 is the world's home note; step 7 its octave.

| Step | Height | W1 (C) | W2 (F) | W3 (D) | How it is met |
|---|---|---|---|---|---|
| 0 | 0.62 | C4 | F4 | D4 | running |
| 1 | 0.88 | D4 | G4 | E4 | running |
| 2 | 1.14 | E4 | A4 | F4 | running |
| 3 | 1.40 | F4 | B4 | G4 | running |
| 4 | 1.66 | G4 | C5 | A4 | running, brow height |
| 5 | 1.92 | A4 | D5 | B4 | running, touched with the tip of the head (reach 1.98); or a jump |
| 6 | 2.18 | B4 | E5 | C5 | needs a jump or a ledge |
| 7 | 2.44 | C5 | F5 | D5 | single jump, at its top the hero's face |
| 8 | 2.70 | D5 | G5 | E5 | single jump |
| 9 | 2.96 | E5 | A5 | F5 | single jump, horns at the top |
| 10 | 3.22 | F5 | B5 | G5 | last one in single reach (limit 3.33); not used in the runs |
| 11+ | 3.48+ | | | | double only; **never written** |

Physics behind it (measured from `jumpPhysics.ts`): touch window is feet -0.38 to
feet + 1.98. Single jump apex 1.35 at 0.350 s, air 0.683 s. Double apex 2.53 at
0.683 s, air 1.150 s. A short tap reaches 0.99. **No note needs a double jump**:
it stays a help, not a requirement.

Height of the feet around the top of a held single jump, by offset in beats:

| BPM | -0.5 | -0.25 | 0 | +0.25 | +0.5 |
|---|---|---|---|---|---|
| 104 | 0.38 | 1.10 | 1.35 | 1.07 | 0.27 |
| 112 | 0.50 | 1.14 | 1.35 | 1.11 | 0.42 |
| 120 | 0.60 | 1.17 | 1.35 | 1.14 | 0.54 |

So a melodic arc is written as: step 4 or 5 one beat or half a beat before, step 7
at the top, step 4 to 6 after. That is the physics and the tune at once.

**Ledge**: top at 1.04 (exactly 4 steps), so one held jump (1.35) lands on it. On it, steps 4 to 9 are
"running" notes. A ledge at 1.55 would need a double jump.

### The curve hides pitch: what the renderer must do

On a planet of radius 10 the ground drops 0.22 after one beat and 0.88 after two.
On screen a rising line looks flat (visible in `music-symbols.png`). Therefore:
- each head has a **thread**: a hairline (0.018 u, cream, 35% opacity) down to the
  ground. Its length is the pitch.
- notes do not bob one by one. Only a shared pulse of at most 0.04 u is allowed
  (today: 0.045 sine + 0.09 pulse, which is up to half a step of false pitch).
- **Not adopted** (ruling 12): a camera more to the side and a larger track in worlds 2
  and 3. Radius 10 and the present chase shot stay; the staff carries pitch.

### Collected at its place, heard at its time

Two separate moments: **touch** (visual, may be early) and **sound** (always the
head's written beat).

- Touch opens 0.62 u before the head: 0.30 beat, or 158 ms at 112. So a touch
  normally knows the future note at least one audio lookahead ahead.
- On touch the model emits `{ headId, beat, midi, beats }`. The music pushes it to
  a queue; it never calls `currentTime + delay` directly.
- `ChapterMusic.frame` computes `here = time + offset`. Use **one** function
  for melody and accompaniment:

```
at(beat) = here + (beat - beatsNow) * 60 / tempo
```

  Both sound from the same line on the same clock, so melody and accompaniment
  differ by 0 at constant tempo. A step scheduled in another frame can differ by
  the clock smoothing only: at most 0.04 * 90 ms = 3.6 ms.
- Flush the queue in the same call that receives it, not on the next frame.

| Touch, relative to the head's beat | What sounds |
|---|---|
| -0.30 to 0 | on the written beat, full value |
| 0 to +0.06 beat (max 35 ms) | now, value shortened so it ends on time |
| +0.06 to +0.22 beat | on the next grid point (+0.25), ending on time. If nothing is left (a semicorchea), it is inked and silent |
| after +0.22 beat | missed |

The reach is asymmetric: 0.62 u ahead, 0.22 beat behind. The body has
visually left the head by then. In the planned line no head falls in the late rows.

**Stumble.** Tempo drops to half for up to 0.75 s. Sounds already scheduled (at most
0.16 s) stay; melody and accompaniment shift together. Do not cancel or re-time.

### A2. The vocabulary

Durations and offsets in beats.

| id | Spanish name (symbols page only) | Beats | Heads at | Each sounds | Beams or flags |
|---|---|---|---|---|---|
| `q` | negra | 1 | 0 | 1 | 0 |
| `h` | blanca | 2 | 0 | 2 | 0 |
| `H` | blanca con puntillo | 3 | 0 | 3 | 0 |
| `w` | redonda | 4 | 0 | 4 | 0, no stem |
| `e` | corchea | 0.5 | 0 | 0.5 | 1 flag |
| `ee` | dos corcheas | 1 | 0, 0.5 | 0.5, 0.5 | 1 beam |
| `ssss` | cuatro semicorcheas | 1 | 0, 0.25, 0.5, 0.75 | 0.25 each | 2 beams |
| `ess` | corchea y dos semicorcheas | 1 | 0, 0.5, 0.75 | 0.5, 0.25, 0.25 | 1 full + second beam over heads 2-3 |
| `sse` | dos semicorcheas y corchea | 1 | 0, 0.25, 0.5 | 0.25, 0.25, 0.5 | 1 full + second beam over heads 1-2 |
| `r` | silencio de negra | 1 | none | silence | |

`ess` and `sse` are included: the forest's gallop, and the clearest proof that the
second beam means "twice as fast". No other value exists. A lone `e` appears only in
the syncopation `e q e`, so eighth rests are never needed.

### Collecting

- **One touch per head, always.** A beam joins sounds, it does not merge them; four
  semicorcheas must be four sounds. On the ground the child simply runs through and
  gets a ripple; no extra tap. A group is never all-or-nothing.
- **Held notes** are caught once, at the head, and sound their full value. Nothing
  has to be held or repeated. A hit does not cut the sound.
- **Rests** are not collected and never count as missed.

### What is seen

- **Caught:** in 60 ms the head goes from gold to warm white (#fff3cf) and swells to
  1.18, then settles at 1. The hidden half of the note flies to the staff or panel as
  today. The written symbol **stays in place until its value ends**, then fades over
  0.25 beat. So a beamed group never loses heads mid-way.
- **Held value:** a gold band on the ground, 0.34 u wide, from the head's beat to the
  end of its value minus 0.12 beat (gap = "it ends"). Pencil edge, a small cross
  tick at each beat. It is 25% bright before; after the catch it fills under the feet
  exactly as the sound lasts, and goes dark if the head was missed. On a ledge it
  lies on the ledge. Only `h`, `H`, `w` have it.
- **Missed:** the head turns to a hollow lavender-grey contour (#8f9bc0), its stem and
  beam keep their colour if any sister was caught, and it slides behind in place. No
  drift, no sound, no shake. Its band goes dark. The beat is simply silent.
- **Rest:** passing through it dims the thread lights for its beat and it fades. No
  sparkle and no reward: silence is part of the bar, not a prize.

### A3. Drawing the symbols

Unit **W = head width = 0.46 u** in worlds and 9 px in the HUD. **Origin = centre of
the head**, not of the drawing: this is what sits on the grid point. Points are
(x, y) in W, y up. Keep the existing `buildNote`: extrusion half depth 0.16 W, worn
edge, 4.5% wobble on heads, gold shader, ink hull. The coordinates below were
rendered (`music-symbols.png`).

- **Filled head:** ellipse, half axes 0.50 x 0.35, tilted +0.36 rad (20 degrees, right
  side up). 22 points with the existing wobble.
- **Open head (blanca):** same outline, with a hole: ellipse 0.39 x 0.19, tilted
  +0.60 rad. The thicker walls at upper left and lower right are the engraving look.
  Real hole (pass it to `triangulateShape` as a hole; add its inner wall).
- **Redonda:** outer ellipse 0.62 x 0.37, not tilted; hole 0.30 x 0.20 tilted
  2.15 rad (leans left). No stem.
- **Dot:** circle radius 0.11 at (0.86, 0.17). In 3D scale it to 0.14 for phones.
- **Stem:** right side, from (0.32, 0.08)/(0.49, 0.14) up to y = 2.40; width 0.17.
  Standard engraving is 3.5 staff spaces; here a space is about 0.70 W, so this is
  2.40 against 2.45.
- **Flag (one corchea)**, on the right of the stem, falling:
  `(.33,2.40) (.48,2.42) (.60,2.10) (.92,1.80) (1.04,1.42) (.94,1.10) (.88,1.38) (.70,1.64) (.44,1.80)`.
- **Beam:** a parallelogram 0.26 thick from the left edge of the first stem (x + 0.32)
  to the right edge of the last (x + 0.49). Ends are vertical. Second beam: same line
  0.42 lower (top to top), leaving a gap of 0.16.
- **Beam slope:** half of the slope between first and last head, limited to 0.18
  (10 degrees). Then raise the line until every stem is at least 2.1 W long (one beam)
  or 2.5 W (two beams). Stems end at the beam's top edge.
- **Partial beam** for `ess` / `sse`: always joins the two semicorcheas; never a stub.
- **Silencio de negra** (height 2.3 W, centre at the origin):
  `(-.28,1.15) (-.16,1.15) (.34,.50) (.30,.38) (.13,.16) (.11,0) (.22,-.22) (.46,-.52) (.40,-.60) (.20,-.52) (.02,-.56) (-.07,-.72) (-.02,-.90) (.12,-1.10) (.05,-1.17) (-.27,-.93) (-.38,-.66) (-.28,-.40) (-.04,-.28) (-.30,.10) (-.35,.24) (-.28,.38) (-.05,.64) (-.05,.76) (-.30,1.06)`.
  Pale blue-grey #8f9bc0, matte, no halo. Always centred at height 1.50: a rest has
  no pitch, so it never moves up or down. Scale 0.85.

### Orientation

- The symbols are a cut-out fence standing on the path. Beamed groups lie **flat in
  the track plane** with no yaw: turning them would move heads off their beats.
- Single symbols may yaw up to 25 degrees towards the camera around the head's
  vertical, sway at most +-0.12 rad (0 with reduced motion). No roll.
- Every head sits on its own radius; stems of a group are all parallel to the up
  vector at the middle of the group.
- Today's sway of +-0.62 rad and the origin at the visual centre must go.

### How to draw it cheaply

Instanced parts sharing the two existing materials: `headFull` (also the dot, scaled),
`headOpen`, `headWhole`, `bar` (unit box: stems and beams, by scale and shear),
`flag`, `rest`. 6 parts x (body + ink) = 12 draws, bands 1, threads 1, halos 1.
Capacity: 48 heads, 96 bars, 16 of the rest. Layout of a phrase is computed once,
when it enters the horizon; the frame loop only writes matrices.
Halo: one per **head**, power 1 for ground heads, 0.6 inside beamed groups.

### A4. The songs

Token = symbol + step. `q4` = negra on step 4; `ee(0,1)` = two corcheas on steps 0
and 1; `r` = rest; the bar line separates bars. Chords are triads of the world's mode, by
degree (`i` lower case only marks minor); two chords in a 4/4 bar split it in halves.
`R` in a form = an **answer**: 2 bars without written notes (section 5).

| World | Mode, home note (MIDI) | Range | Beats | Length | Heads |
|---|---|---|---|---|---|
| wounded-planet | C major, 60 | C4 to C5 | 168 | 90 s | 126 |
| moonlight-mountain | F lydian, 65 | F4 to G5 | 156 | 78 s | 92 |
| black-forest | D dorian, 62 | D4 to D5 | 152 | 88 s | 138 |
| chomper | E phrygian, 52 | E4 to C5 written | encounter | encounter | 6 |

Before beat 0 there is one full empty bar with the heart only: the count-in.

### Motifs

- **Planet**, one breath in, one out: `q0 q1 h4 | q3 q1 h2` (C D G, F D E).
- **Moon**, a slow descent through the bright fourth: `h4 q3 | q2 q4 r` (C B, A C, silence).
- **Forest**, one step, then a rustle: `q0 ssss(0,1,2,3) h4 | q3 ee(2,1) h0` (D, D E F G, A; G F E D).
- **Chomper**, two unequal heads, question and answer: `q9 q8 h7 | q11 q12 h11` (G F E; B C B).

### Phrases

#### wounded-planet

- form: `A1 A2 A3 A4 R B1 B2 B3 B4 R a1 a2 a3 a4 R B1 B2 B3 B4 a3 a4`
home theme: `A1 A2 A3 A4`

| id | bars | chords | jumps, by beat of the top | extra |
|---|---|---|---|---|
| A1 | `q0 q1 h4 \| q3 q1 h2` | I / V I | none |  |
| A2 | `q4 q4 h7 \| w4` | I / V | 2 free |  |
| A3 | `q0 q1 h4 \| q3 q4 h7` | I / IV | 6 thorns |  |
| A4 | `q4 q4 q3 q1 \| w0` | I V / I | none |  |
| B1 | `ee(0,1) q2 ee(1,2) q3 \| h4 h2` | I V / I | none |  |
| B2 | `ee(4,3) q2 ee(3,2) q1 \| h0 h4` | I V / I V | 7 thorns |  |
| B3 | `q4 ee(5,6) h7 \| ee(5,4) q3 h2` | I / IV I | 2 thorns |  |
| B4 | `q4 ee(5,6) h7 \| ee(4,3) q1 h0` | I / V I | 2 snag |  |
| a1 | `q0 ee(0,1) h4 \| q3 ee(2,1) h2` | I / V I | 3 thorns |  |
| a2 | `ee(4,5) q4 h7 \| w4` | I / V | 2 thorns |  |
| a3 | `q0 ee(0,1) h4 \| ee(3,3) q4 h7` | I / IV | 6 snag |  |
| a4 | `q4 ee(4,5) q3 q1 \| w0` | I V / I | none |  |

#### moonlight-mountain

- form: `A1 A2 A3 A4 R C1 C2 C3 C4 R B1 B2 B3 B4 R a1 a2 a3 a4 R B1 B2 B3 B4 a3 A4`
home theme: `A1 A2 A3 A4`

| id | bars | chords | jumps, by beat of the top | extra |
|---|---|---|---|---|
| A1 | `h4 q3 \| q2 q4 r` | I / I | none |  |
| A2 | `h4 q3 \| H2` | I / iii | none |  |
| A3 | `q0 q2 q4 \| H7` | I / I | 3 thorns |  |
| A4 | `q5 q3 r \| H0` | II / I | none |  |
| C1 | `q0 q2 r \| q4 q2 r` | I / iii | 2 thorns |  |
| C2 | `q1 q3 r \| H5` | II / II | 2 thorns |  |
| C3 | `q0 q2 r \| q4 q5 r` | I / vi | 2 snag, 5 thorns |  |
| C4 | `ee(5,4) q3 q1 \| H0` | II / I | none |  |
| B1 | `e0 q2 e2 q4 \| h4 r` | I / iii | 5 thorns |  |
| B2 | `e0 q2 e2 q5 \| H4` | vi / V | none |  |
| B3 | `q7 ee(6,5) q6 \| h4 r` | vi / V | 0 thorns | ledge -0.1 to 2.8 |
| B4 | `q7 ee(8,7) q5 \| H4` | vi / V | 0 snag | ledge -0.1 to 2.8 |
| a1 | `h4 q3 \| q2 q4 r` | I / I | 5 thorns |  |
| a2 | `h4 q3 \| H2` | I / iii | none | crown at 3 |
| a3 | `q0 q2 q4 \| H7` | I / I | 3 snag |  |
| a4 | `ee(5,4) q3 r \| H0` | II / I | 2 thorns |  |

#### black-forest

- form: `A1 A2 A3 A4 R C1 C2 C3 C4 R B1 B2 B3 B4 R A1 A2 a3 A4`
home theme: `A1 A2 A3 A4`

| id | bars | chords | jumps, by beat of the top | extra |
|---|---|---|---|---|
| A1 | `q0 ssss(0,1,2,3) h4 \| q3 ee(2,1) h0` | i / VII i | none |  |
| A2 | `q0 ssss(0,1,2,3) h4 \| q3 ee(4,3) h1` | i / IV VII | 7 thorns |  |
| A3 | `ee(4,4) ee(5,6) h7 \| q5 q4 h2` | i / IV i | 2 thorns |  |
| A4 | `ssss(4,3,2,1) q0 q2 q1 \| w0` | i / i | none |  |
| C1 | `h0 h4 \| q3 q2 r q1` | i / VII | 6 snag |  |
| C2 | `h0 h7 \| w4` | i / v | 2 thorns | crown at 6 |
| C3 | `h7 ssss(7,6,5,4) q5 \| h4 h2` | i IV / i | 0 thorns | ledge -0.1 to 3.8 |
| C4 | `ee(4,2) ee(3,1) q2 q1 \| w0` | i / i | none |  |
| B1 | `ess(0,0,1) q2 ess(2,2,3) q4 \| h4 r q2` | i / v i | 6 thorns |  |
| B2 | `ess(4,4,3) q2 ess(3,3,2) q1 \| h0 h4` | i VII / i | none | crown at 4 |
| B3 | `sse(0,1,2) sse(1,2,3) sse(2,3,4) q4 \| h7 h4` | i / i | 4 snag |  |
| B4 | `ssss(4,3,2,1) ssss(3,2,1,0) q1 q3 \| w0` | i VII / i | none |  |
| a3 | `ee(4,4) ee(5,6) h7 \| q5 q4 h2` | i / IV i | 2 snag, 7 thorns |  |

`R` has one thorns on its 5th beat (4/4) or 4th beat (3/4) in worlds 2 and 3; world 1
answers are open air. Jumps marked `free` have no hazard and only feed the autopilot
and the thread; the table does not list a jump for heads that a running hero meets.

### Difficulty curve

| Section | New thing |
|---|---|
| W1 A | negras and blancas on the ground; one free jump to the octave; first thorns only in the third phrase (beat 22, 12 s in); first redonda |
| W1 B | pairs of corcheas; melodic arcs that need a jump |
| W1 a | the same tune with corcheas inside; one hazard per phrase; first snag |
| W2 A | 3/4, dotted blanca, first rest |
| W2 C | jump inside the silence: the rest is the leap |
| W2 B | syncopation `e q e`, always on the same easy steps; then the ledge |
| W3 A | four semicorcheas, stepwise and on flat ground |
| W3 C | long notes and crowns: calm |
| W3 B | gallops; fast scales; jump at the bar line |
| last 2 phrases of each | home: known tune, all layers |

Rule: a new value first appears on the ground, stepwise, with no hazard within
2 beats. World 3's semicorcheas always move by step or repeat.

### Chomper on the grid

The existing rules are not touched. Their cycle (1.3 + 1.1 + 2.5 = 4.9 s) is exactly
8 beats at 60 * 8 / 4.9 = **97.96 BPM**, so two bars of 4/4 fit every cycle for ever.
Align the bar to the **attack**, not to the warning: song beat 2 (the third beat) is
the start of the attack.

```
songBeat = cycle * 8 + 2 + (elapsedInCycle - 1.3) * 8 / 4.9
```

| Beats of the 2 bars | What happens |
|---|---|
| just before 1 | warning begins (0.12 beat early, 75 ms: a small upbeat) |
| **3** | «¡Ahora!», every cycle, exactly on the beat |
| 3.9 | the wave reaches the hero |
| about 4.8 | recovery begins; the note appears |
| to the end | open air for the jump and the note |

The song's first bar starts 75 ms after the first warning. Pausing the encounter
pauses the beat.

The six notes are the six heads of the motif, in order. The rule has one note position
(1.93 u); the **drawing** hangs at `1.93 + 0.26 * (step - 7)`, 1.93 to 3.23, so height is
still pitch, and a jumping hero's head reaches 3.45. The contact rule stays where it is.
Because the hero chooses when to jump, each catch sounds on the **next semicorchea
grid point** (wait at most 0.153 s). In the first bar of the next cycle the memory voice plays the
notes recovered so far, in their written rhythm. At the sixth, the whole motif
plays once and lands on a C major chord. This says nothing about what Chomper means.

### The finale (before the poster)

"The four songs": negra = 100, no pause. Planet motif (2 bars 4/4), moon motif
(2 bars 3/4), forest motif (2 bars 4/4), Chomper motif (2 bars 4/4), then W1 `A4`
with every layer, home in C. 38 beats, 22.8 s. Always skippable. The existing poster
arrives on the last redonda. With no Chomper played, its 2 bars are omitted.

### A5. How the song assembles itself

### Layers

| Layer | Plays | Enters |
|---|---|---|
| pulse (heart) | every beat; strong on 1, medium on 3 (4/4), light elsewhere | from the count-in |
| melody | exactly the heads collected | with the first head |
| pad | the chord, held | 1st whole phrase, or phrase 3 at the latest |
| bass | root on each chord change, held | 2nd whole phrase, or phrase 5 |
| memory | kept phrases (below) | when one exists |
| figure (corcheas) | broken chord | only in answers and the ending |
| bell | home note on bar 1 of each section | second half |

"Or at the latest" means nobody hears an unfinished song for playing badly. The old
continuous sixteenth ticks, claps and running figure are **removed from the run**:
the only quick rhythm heard is the one written on the path.

**In a rest** the melody, bass, pad and memory are silent for that beat (fade 25 ms at
the beat, back on the next); only the heart goes on, so the silence can be counted.
One constant, `HEART_IN_RESTS`, turns that off too.

### "A phrase collected whole stays in the song"

- **Whole** = every head of the phrase was caught, early or late. Rests and hazards do
  not count; being hit does not count.
- A whole phrase is **kept** until the world ends. It is never lost afterwards.
- It is heard again in three places:
  1. **The next answer (`R`)**: the world sings the most recent kept phrase of the
     section complete, on the same beats, with the figure and full chords, while the
     path is open. If none was kept, the answer is accompaniment only.
  2. **Every later return** of the same phrase id: the memory voice sings it an octave
     lower from the first beat, under the player's own notes.
  3. **The ending.**
- Answers use the chords of the phrase they sing.
- No counter, message or mark explains this. It is heard.

### The ending of a world

1. Last note of the form. The hero reaches the found object on that redonda.
2. One bar of heart only, while the world lights begin (4/4: 2.1 s).
3. The **home theme** (`A1 A2 A3 A4`) plays whole with every layer: 17.1 s in world 1,
   12.0 s in world 2, 18.5 s in world 3. The world lights one sector per bar.
4. Heads that were caught in **any** pass of the theme are sung by the lead. Any that
   never were are sung by the memory voice, so the tune is always complete.
   Phrases A1/a1 etc. count by slot: catching all of `a2` also keeps `A2`.
5. The words and "Seguir" appear at step 3, so nobody has to wait; pressing it fades
   the music in 0.4 s. The final chord rings 2 beats.

### Voices (WebAudio, through `getSharedAudioOutput()`)

Level = envelope peak before the master. Times in seconds.

| Voice | Oscillators | Envelope |
|---|---|---|
| **lead** | triangle f 0.32; sine 2f 0.10; sine 3f 0.03; click sine 5.4f 0.03 for 0.05 s | attack 0.006; falls to 55% (2f 35%, 3f 20%) with time constant 0.07; holds; release starts 0.040 before the end of the value, time constant 0.012 |
| **memory** | sine f/2 0.075; sine f 0.030 | attack 0.020; sustain 50% and 30%; same release |
| **heart** | today's two tones: sine 137 to 47 Hz 0.42, triangle 327 to 170 Hz 0.09 | 0.26 and 0.09. Scale 1 / 0.8 / 0.4 by beat |
| **bass** | triangle f 0.20; square 2f 0.07 through lowpass 420 | attack 0.014, decays over 90% of the chord, at most 1.9 beats |
| **pad** | today's 3 pairs, detuned -5/+6 cents; gain 0.10 to 0.16; lowpass 240 to 2140 with light | glide 0.09 |
| **figure** | triangle 0.045 | 0.22 |
| **bell** | today's | today's |

- A semicorchea at 104 BPM is 144 ms: the release fits, and two repeated notes stay
  two notes.
- **The rhythmic echo leaves the melody.** It repeats at 0.75 beat, which would sound
  notes nobody wrote. Lead and memory use a small room instead: two delays, 0.031 and
  0.047 s, feedback 0.25, lowpass 2400, send 0.10. Mute the send in rests. Bells keep
  the long echo, only in the ending.
- Phone speakers: the 2f and 3f partials carry the low notes.
- Jump cue: keep it at least 9 dB under the lead. Stumble and shield as today.

### Levels

Master gain **0.44** (today 0.5) into the existing compressor. Measured on an offline
render of the W1 theme, peak / RMS in dBFS, before the compressor:

| lead | memory | heart | bass | pad | figure |
|---|---|---|---|---|---|
| -14 / -26 | -27 / -38 | -14 / -36 | -19 / -39 | -21 / -31 | -34 / -51 |

Whole mix after the compressor: **-5.7 peak, -19.9 RMS** (worlds 2 and 3 within
0.5 dB). For reference, my rebuild of today's pluck and bed through today's chain at
the same master gives -6.1 / -24.2: same peaks, fuller because notes now last their
value. Accept: peak at or under -5 dBFS with everything sounding, lead at least
10 dB RMS over memory and 4 dB over the pad. The runtime rebuild must be re-measured:
the render omits the room, bell and stumble.

### A6. The written staff

**Yes, build it**, in portrait: on the curve the path shows rhythm well and pitch less
well; the staff shows both, and it is where the collected music is "written down".
One bar at a time, never scrolling.

For a 360 x 640 or larger portrait viewport:

- Canvas 2D (device pixel ratio up to 2), **248 x 66 CSS px**, centred, top = top bar
  bottom + 6 px (about 66 to 72 px from the top). Inside the sky, above the action.
  `pointer-events: none`, `aria-hidden="true"`.
- Backing: #1c1e33 at 55%, radius 14, no border. Lines cream #fff5ea at 45%, 1 px.
- Five lines 7 px apart (28 px), top line at y = 20. Bottom line = E4. One diatonic
  step = 3.5 px. C4 gets its ledger line, 14 px long.
- x: clef 8 to 28 (own drawn path; the full Nota Sol reward stays the big gold one),
  meter digits 32 to 42 (two stacked 13 px digits), notes from 54 to 238. A beat is
  184/4 = 46 px in 4/4 and 61 px in 3/4. Semicorcheas are then 11.5 px apart with
  9 px heads: clear.
- Heads 9 px wide, stems 1.4 px and 22 px long, beams 3 px, second beam 5 px away.
- Stems: heads on B4 or higher go **down from the left side**, lower ones up from the
  right. A group follows its head farthest from the middle line.
- Written but not collected: contour at 38%. Collected: solid gold #ffbd38 at 100%,
  filled on its beat (not on touch) with a 90 ms swell. Missed: stays at 38%.
- Changes to the next bar 0.25 beat before the bar line, 120 ms cross-fade (cut with
  reduced motion). In answers it shows the kept phrase in cream as it sounds.
- Repaint only on events (head, bar), never every frame.
- Chomper: shows the motif; its two bars at 23 px per beat, no meter digits.
- **Hidden** if height is under 600 px or in landscape under 520 px high: the path
  matters more. Then collected notes fly to the light meter as today.

### The symbols page (outside the run)

Opened from the pause panel and the welcome quick actions. DOM + one canvas, no WebGL.
Title and labels (for Raúl to review, in the text file):

- `Así se escribe`
- `negra · un pulso`
- `corcheas · dos en un pulso`
- `semicorcheas · cuatro en un pulso`
- `blanca · dos pulsos`
- `blanca con puntillo · tres pulsos`
- `redonda · cuatro pulsos`
- `silencio · un pulso callado`
- `Volver`

At 360 px: 2 columns of 160 x 132 px buttons, 12 px gap, symbol 72 px tall, label 14 px
below; scrolls. The lone corchea sits next to the pair on the same card.
Tapping plays **one 4-beat bar at 88 BPM**: soft heart on the four beats, the symbol
sounding on step 4 of C (G4), repeated to fill the bar (one blanca con puntillo, then
one beat of silence; `silencio` card: negra, silence, negra, silence). Four dots under
the symbol light with the beats and the head lights while it sounds; that also works
with sound off. A new tap replaces the old one. No quiz, order, completion mark or
progress.

### A7. Hazards on the grid

- A **low hazard** (thorns, snag) sits on a beat, exactly under the top of the jump. Its
  head, if any, is the bar's high note: **tap on the off-beat, sing on the beat**. The
  ideal tap is 0.61 to 0.70 beat before; tapping exactly half a beat before also clears.
- Real tolerance around the ideal tap (held jump): thorns -0.15 to +0.16 s, snag
  -0.12 to +0.13 s, in all worlds.
- Allowed beats: 4/4 beats 1, 3 and 4 (the last under a held note, or as a pickup);
  3/4 beats 1 and 3. **Never** on a half or quarter beat.
- At least **3 beats** between low hazards, also across phrases and answers. 2 beats
  between any two jump tops.
- No head at step 4 or lower within less than 1 beat of a low hazard. At exactly 1 beat
  is fine.
- **Under a held note**, the hazard goes in its last beat: the child leaps while the
  note is still singing. The ground band passes behind the hazard's foot.
- **In a rest**: the leap is the gesture of the silence. The rest sign floats above.
- A **crown** (high; pass under it running) has its underside at 1.85 u, on a strong
  beat, with the melody at step 3 or lower and no jump top within 2 beats. It is
  collidable only when the feet are above 0.25.
- **Ledge** phrases need the leap at beat 0; without it the high notes are still
  reachable with one jump each, except some of the quick ones. Nothing is blocked.
- The current last note at +0.65 beat behind a hazard is removed (off the grid). Its
  purpose is kept by dimming: halo off until 1.2 beats away.
- A hit does not remove notes from the kept music. The gentle mode after 3 hits removes
  the **hazards** of the next phrase, never its notes.

### A8. What the tests of the songs must keep proving


For every world and phrase (table-driven):

1. **Values:** heads of each symbol sum to its `beats`; `heads[i].at + beats` equals the
   next `at`; a rest has no heads.
2. **Bars:** marks fill each bar exactly; no mark crosses a bar line.
3. **Grid:** every head beat is a multiple of 0.25; `(beat difference) * beatArc` equals
   the distance between drawn head positions (tolerance 1e-9).
4. **Beams:** every beamed mark starts on an integer beat and lasts 1 beat; the number
   of beams over a head is `log2(1 / its beats)`; `e` appears only within `e q e`.
5. **Pitch:** for any two heads of a world, `height a > height b` if and only if
   `midi a > midi b`; equal if and only if equal. All pitches are white keys.
6. **Reach:** with the planned leaps shifted by -0.10, -0.05, 0, +0.05, +0.10 s, every
   head's window is entered. With no shift, none is entered later than its beat + 0.06.
7. **No double needed:** test 6 with `singleJump` only. No step above 9 in a run.
8. **Hazards:** rules of section 7 (integer beat, 3 beats apart, 1 beat from low heads,
   2 from a crown to a leap), checked on the laid song, across phrases and answers.
9. **Sound time:** `soundingOf` returns the written beat and value for any early touch;
   never a beat before the touch when late; always ends at `beat + beats`; every quantized
   start is on the grid; a late semicorchea returns null.
10. **Schedule:** with a fake AudioContext at constant tempo, a head and a heart on the same
    beat start at the same time (under 1 ms); at 30 fps and 60 fps alike.
11. **Rests:** `accompanimentAt` gives only the heart in a rest beat, and nothing held
    lasts into it.
12. **Memory:** one missed head and the phrase is not kept; kept phrases survive later
    misses; `ending()` always contains every head of the theme, for zero catches too.
13. **Difficulty:** no corchea before W1 `B1`; no rest before W2; no semicorchea before W3.
14. **Beam layout:** stems not shorter than the minimum; slope within 0.18; second beam
    0.42 below. **Staff:** E4 to 0, B4 to 4 (down), A4 to 3 (up).
15. **Text:** no name of a note value in any HUD string shown during play.

Tests 2, 4 (start), 6, 7 and most of 8 already pass on the data above in
`music-check.mjs`. It also lists 8 strong-beat notes outside the triad: 7 are F over
G in W1 (the seventh of G7, intended) and one is C over D minor in W2 (its seventh).


Names in these tests come from the specialist's sketch. In the repository: `soundingOf`,
`parsePhrase`, `heightOfStep` in `game/notation.ts`; `createSongMemory` in
`scores/songMemory.ts`; `chordAt`, `phraseUnder` in `audio/arrangement.ts`. Tests 1 to 9,
12 and 13 exist in `game/score.test.ts`, `game/planetRun.test.ts` and
`scores/songMemory.test.ts`. **c** adds 10 and 11, **b** adds 14.


---

# Part B. Art

### B0. Two facts that shape everything

1. **The camera sits behind and beside the runner** (from the hero: 7.3 back, 6.75 to the side). A hero facing +X would show his back for the whole game, and Mateo's characters *are* their faces. So the hero **runs with his face to us**, as in the drawings: root yaw **−0.45 rad** while running. Zero yaw faces +Z; the lens is at −0.82 rad; so the face is about 21° off the lens, turned toward the travel direction. Tested: at 43° off the lens the open eye slips over the edge and Mateo's rule "the X eye and the open eye visible together" breaks. **Never exceed 28° off the lens during play.** Direction of travel is told by lean, horns and the off-lens turn.
2. **World 1 was over budget** (274,000–280,000 triangles). The arc window (`render/arcWindow.ts`) is built and brings the chase shot to 157,000–173,000 with 60–68 draw calls and no pixel changed at 16 positions. Section B5.1 has further cuts that would bring it under 145k.

---

### B1. The shared look: "juguete dibujado"

A toy cut from soft foam and coloured with Mateo's pencils. Three ideas make it ours:

- **Pressed blocks, not cubes and not balls.** Every body is a *superellipsoid*: `|x/a|^n + |y/b|^n + |z/c|^n = 1`. The exponent **n is personality**: Divu 2.1 (round, "no flat edges anywhere"), Devi 2.9, Lovu 3.1 (the squared one), Chomper's vertebrae 3.0, the warden 3.4. No sharp cube, no pixel texture, no studs, no square limbs: nothing that quotes another game.
- **The face is made of cut-outs.** Eyes, mouth, fangs and cheeks are flat drawn shapes laid on the curved body and lifted 0.02–0.05 B, each on a slightly larger ink-coloured shape. They stay sharp at any resolution, cost no texture, take light, and look *applied by hand*.
- **Gems and blades are cut** (flat-shaded facets, one value per face): forehead diamond, crystals, mountain. Soft = alive, cut = mineral. Keep that rule.

#### B1.1 Kit (one new file, about 200 lines; prototype `kit.ts`)

| Piece | Definition | Use |
|---|---|---|
| `block(se, N, colour)` | cube faces N×N, tangent-spaced (`tan((2t−1)·π/4)`), pushed on the superellipsoid; normal = gradient `sign(v)|v/r|^(n−1)/r` | bodies, hands, canopy. `12·N²` triangles |
| `loft(points, profile, sides, colour, facets)` | rings on a path; profile returns half width and half depth; `facets=true` duplicates vertices for flat faces but keeps the smooth outward direction in `aHull`, or the outline cracks | horns, fins, trunks, crystals, claws |
| `patch(se, polygon, colour, lift, border)` | densify the outline to ≤ 0.13 B; concentric rings toward the centroid, one per 0.24 B of extent (fewer and the chord sinks through the body: seen on the big mouths); z = `c·(1−…)^(1/n)`; push out by `lift`; skirt down to −0.01; same shape grown by `border` = 0.018 B beneath, in ink, at `lift − .010` (the prototype used half the lift, which is why black shows through beside Devi's right fang) | eyes, mouths, fangs, cheeks |
| `stroke(se, points, width(t), colour, lift)` | tapered ribbon on the surface, both windings | the X, mouth lines, Divu's brow scratch |
| `gem` | 4 facets: top, bottom, left, right around one raised front point | forehead diamonds |

**Stacking lifts inside one face (B units): body 0 → mouth 0.022 → teeth base/lip 0.042 → eye 0.035 → fangs 0.05.** An ink underlay must also clear the piece below it: fang underlay 0.040 over mouth 0.022. Anything closer than 0.008 fights in depth.

#### B1.2 Ink outline

Inverted hull, exactly today's technique (`createInkHullMaterial`): BackSide, pushed along `aHull` by `thickness + distance × 0.0011`. Thickness: heroes **0.020**, Tiburoncín 0.014, hazards 0.020, Chomper 0.028, trees 0.030–0.035, mountain 0.05. Ink `#1a0f12` on characters, `planetPalette.ink #2b2630` on worlds. Cut-outs get no hull (their ink border is the underlay): build one vertex buffer with two index lists, `all` and `hull`.

#### B1.3 Light, pencil, shadow

Same `pencilLight` and `uDetail` as the planet, with three changes for characters so they keep Mateo's colours in every mood:

```glsl
vec3 marks  = texture2D(uDetail, vMark * 1.1).rgb;           // 1.1 per B on heroes, 0.7 Chomper, 0.5 trees
vec3 albedo = vColour * (1.06 - marks.x * 0.34);             // strokes clearly visible, as in the drawings
albedo      = max(vec3(0.), mix(vec3(dot(albedo, vec3(.3,.59,.11))), albedo, 1.10));
vec3 lit    = pencilLight(albedo, n, view, marks);
lit         = mix(lit, albedo * 1.04, 0.5);                  // half self-lit: night never turns Devi brown
lit        += vColour * vGlow * uGlow;                       // only eyes, embers, tree mouth
```

Characters do not read `uPatina` (no rust or blotches on them). Yellow `#dbe510` must never bloom in play: keep `vGlow` 0 on face pieces until the finish.
Shadow: keep `groundShadow.ts`. Blob on all tiers; the cast shadow needs a silhouette: draw each character once at start into a 128×128 alpha target (front view, 4 poses: run, rise, fall, landing, one 256×256 atlas) and feed it where the drawing's texture went. No shadow map.

#### B1.4 Palette discipline

- **Yellow-green `#dbe510` belongs to the Devilz** (eyes, fangs, horns, gem). No scenery or hazard uses it.
- **Gold `#e7bd66` belongs to notes.** Chomper's gold is browner (`#c7a22f`); no other gold objects near the path.
- **Danger = pointed + dark + ember tip `#ff6a4a…#ff8a4a`**, or pointed + ice-white tip in the mountain.
- **Red-coral light `#ff7b72` = something watching you** (hound, warden).
- Each world owns one hue and one accent: planet green/amber, mountain teal/ice, forest indigo/ember, arena near-black/purple.

---

### B2. Character sheets

Triangle numbers are **what the GPU draws, outline included**, measured in the prototype. Limits: hero 2,500, Tiburoncín 2,500, Chomper 6,000. Two draw calls each (solid + ink) thanks to the rig in 3.1.

All face coordinates are in B, origin at the body's centre, front view. Points go straight into `patch`/`stroke`. The drawings are deliberately asymmetrical; **do not mirror anything.**

#### B2.1 DEVI — "the loud one"

Must read: long swept horns first; huge open mouth with two unequal fangs; heavy scribbled X; squinting open eye.

| Colour | Hex |
|---|---|
| body light / mid / low | `#f95b3f` / `#f34533` / `#c93a2b` (gradient: up and toward viewer's right is lighter) |
| horn tip / base / outer underside stripe | `#fb9a7a` / `#e14c36` / `#c6cc18` |
| fangs, eye, gem | `#dbe510`; gem facets `#e8f21e #c3cf12 #cfda12 #a3ac12` |
| mouth top → bottom | `#c84b48` → `#5a1f22`; lower lip `#fb8a62` |

| Part | Geometry (B units) |
|---|---|
| body | block a .53, b .50, c .46, n 2.9, N 7; centre at y .50 |
| horn L | pivot (−.36,.30,0). Quadratic curve (.02,−.06,0) → (−.42,.20,0) → (−.07,.68,.02), base r .17, `r(1−t)^.8`, depth ×.85, 6 rings × 7 sides |
| horn R (shorter, tip further out) | pivot (.36,.30,0). (−.02,−.06,0) → (.42,.14,0) → (.28,.58,.02), r .165 |
| cheek spikes ×2 | (±.45,.12) → (±.55,.16) → (±.65,.30), r .075, first half yellow |
| hands ×2 | wrist loft r .075 from (±.50,−.22,.06), then block .125 at ±.15 out. **No legs: he has none in any drawing** |
| gem | centre (.08,.40), half width .06, half height .135, depth .075 |

Face: X heavy stroke (−.35,.27)(−.19,.14)(−.03,0) half width .034 swelling mid-stroke; thin stroke (.03,.25)(−.16,.16)(−.35,.07) half width .020 tapering. Open eye (.12,.05)(.25,.12)(.39,.15)(.42,.04)(.29,0)(.19,−.03). Mouth outline (−.42,−.08)(−.29,0)(−.18,−.03)(0,−.13)(.18,−.10)(.36,−.01)(.47,−.07)(.46,−.22)(.38,−.39)(.24,−.38)(.13,−.33)(−.05,−.33)(−.21,−.38)(−.34,−.38)(−.41,−.24). Fang L (−.39,−.07)(−.28,−.01)(−.18,−.04)(−.20,−.18)(−.21,−.34)(−.31,−.21); fang R (.29,−.08)(.41,−.04)(.40,−.16)(.35,−.30)(.31,−.19).

Size: total height with horns 1.48 B, scale so the total is 1.6 u. Measured **2,822** triangles; bring to 2,500 with body N 6 and hands N 2.

```
 FRONT  /\          /|        SIDE   /|
       ( \  __◆__  / )              ( |___
        \_)/ X  ▰\(_/               /  ▰ |\
       >  | ▼▔▔▼ |  <              |   ▼ |●
       (●)|  ▂▂  |(●)               \____|/
           \____/
```

#### B2.2 LOVU — "the stubborn one"

Must read: squared head, flat mouth line with one tooth, big calm eye. **The mouth line is never thickened and never bends into a smile.**

Colours: body `#fdb31a` upper right → `#fa9f0b` → `#e85a18` lower left (strong diagonal gradient, his signature); horns `#a9b40e` → `#e6ec14`; hands `#fda91c` → `#ee7a1c`; eye, tooth and gem yellow as above; finish horns `#c5f335`.

| Part | Geometry |
|---|---|
| body | a .54, b .50, c .44, **n 3.1**, N 7 |
| horn L (large) | pivot (−.39,.32,0): (0,−.08,0) → (−.17,.16,0) → (0,.40,.02), r .145 |
| horn R (small) | pivot (.39,.32,0): (0,−.08,0) → (.15,.12,0) → (−.01,.31,.02), r .125 |
| arms (mitten paddles) | pivot (±.53,−.04,.04); block .095×.17×.095, n 2.3, centre (±.07,−.13,.03), tilted ±.30 rad outward |
| gem | (.05,.29), .06 × .125, depth .07 |

Face: X (−.34,.05)(−.18,−.01)(−.03,−.08) hw .020, and (−.02,.08)(−.19,0)(−.33,−.09) hw .018. Eye (.13,0)(.24,.05)(.43,.08)(.43,−.05)(.25,−.09)(.17,−.07). Mouth (−.33,−.30)(−.25,−.28)(−.05,−.29)(.14,−.28)(.29,−.28)(.43,−.30) hw .013. Tooth, pointing **up**, (.27,−.27)(.36,−.20)(.42,−.30).

Total height 1.26 B = 1.6 u. **2,120** triangles.

```
 FRONT /|   ◆    |\     SIDE  /|
      ( |________|/           ( |____
      | \/     ▰▰ |           |    ▰ |
     (| /\        |)          | ( )  |
     (|  ______▲_ |)          |     ▲|
       \________/              \____/
```

#### B2.3 DIVU — "the giggle"

Must read: a ball; three small horns; a closed laughing crescent eye; two big yellow cheeks; a side smile with one tooth. **The only smile in the cast.**

Colours: body `#f4567a` upper right → `#df3467` → `#a01f55` lower left; purple shade `#71223c`; cheeks `#dbe61a` → `#a8b414`; horns yellow `#d4de12` with a `#8a2a55` base.

| Part | Geometry |
|---|---|
| body | a .575, b .50, c .50, **n 2.1**, N 8 |
| side horns | pivots (−.36,.36,0), (.39,.34,0); height .20 / .17, r .085 / .080, 5 rings × 6 |
| middle horn = the gem | centre (.02,.385), .072 × **.20**, depth .10; it breaks the top silhouette |
| hands | **none** (none in the drawings) |

Face: X (−.45,.13)(−.27,.07)(−.10,−.04) hw .017 and (−.13,.14)(−.27,.06)(−.41,−.03) hw .016. Crescent stroke centreline (.10,−.10)(.15,0)(.25,.06)(.36,.06)(.43,0)(.46,−.05), half width `.075·sin(π(.1+.8t))`, ink below .02 wider. Brow scratch (.23,.32)(.37,.25)(.44,.15). Cheeks: ellipse (−.33,−.235) .125×.12; (.38,−.23) .112×.105. Smile (−.13,−.20)(−.05,−.27)(.07,−.29)(.20,−.36), tooth (.07,−.29)(.14,−.19)(.19,−.35).

Total height 1.2 B. The 2D game draws him smaller (96 px against 128): in 3D total **1.38 u** (Lovu 1.5, Devi 1.6). The hitbox stays shared and unchanged. **2,194** triangles.

```
 FRONT   /\  ◆  /\      SIDE   /\ ◆
        ( \/   ⌒ \            (   ⌒\
        | /\  ⌒⌒ |            |    ●|
        |●   ▼  ●|             \   ▼/
         \______/               \__/
```

#### B2.4 TIBURONCÍN — "the friend who can't keep still"

Source: `tiburoncin-ok.png`. Must read: enormous baby eyes, open laughing mouth, blue back / white belly, pink blush.

Colours: back `#6fb6d1` (light `#7cc4dc`, low `#5fa6c6`), belly `#fbfcf4`, underside and lower tail `#adb7df`, ink and eyes `#150112`, tongue `#f98f90`, blush `#f9a5a0`, mouth `#25061f`.

Local units = world units; nose +Z.

| Part | Geometry |
|---|---|
| body | block a .42, b .41, c .56, n 2.4, N 8; behind z=0 narrow x,y by `1−.5(z/c)²`. **The colour edge must be a clean curve:** split vertices along y = .10+.18·max(0,z), snapping the nearest ring to it. The prototype colours by cell and shows steps; do not ship that |
| tail stalk | 4 rings, r .20 → .09, z −.40 → −.84 |
| tail fin | up lobe height .52, down lobe .30 (lilac); thickness .035 |
| dorsal fin | base at (0,.34,−.10), height .36, swept back .24, half length .19 |
| side fins | pivots (±.33,−.12,.08), reach .36, droop .24 |
| gills | 3 ink strokes each side at z .02, −.06, −.14, length .16 |

Face: eyes (±.245,.13) .062×.078 with highlights r .022 at (−.018,+.032) and r .011 at (+.02,−.03) — both highlights on the same side in both eyes. Mouth: a wide D from (−.27,−.02) across to (.27,−.02) and down to (0,−.265); tongue inside; 6 white triangular teeth hanging from the top edge, .075 tall; they are toy teeth, never longer. Two nostril ticks. Blush (±.325,0).

3,200 triangles measured with the hull on every fin; drop to 2,500 with body N 6 and 5-ring fins.

```
 FRONT    /\           SIDE   |\        /|
        /‾‾‾‾\               | \______/ |__
       |●    ●|               \ blue    ●  \
     <--\▼▼▼▼/-->             / white  ⌣▼▼▼/
         \__/                 |/ ‾‾\/‾‾‾‾‾‾
```

#### B2.5 CHOMPER — two unequal heads on one body

Source: `chomper-original-v1.webp`. There is no tail: one body, a head at each end, resting on its lowest coil. **Tall red three-petalled head at the left, lower gold claw head at the right.** Never equalise them. Purple marker drips and spray are in Mateo's drawing: purple is its breath.

Colours, corrected for the photo's grey light: scales `#1f8a88` / `#2f9d9a` alternating by vertebra, shade `#17464f`; belly plates `#d9b53c` / `#c7a22f`, seams ink; dorsal spines `#2a6a72` → tip `#8ea3a4`; red petals inside `#c9262b`, back `#1f6b73`; red head's hub `#8d8b8a`; fangs and claws `#d9b53c` → `#f3dc7a`; purple breath `#6b3f86`, light `#a06cc0`.

**Body = 30 instanced vertebrae** on a Catmull-Rom curve, evenly spaced by length. It turns a scaly snake into a chain of toy blocks and lets the body really bend. One vertebra: block r .30, half height .21, n 3, N 2 (48 tris) + belly plate N 1 (12) on the **inner side of the U all the way** + a dorsal spine on every second one. Thickness factor `.78 + .34·sin(πt)`. Rest curve (x, y; coil at the origin, units):

`(-1.45,6.49) (-2.07,6.63) (-2.47,6.26) (-2.53,5.67) (-2.18,5.20) (-1.76,4.79) (-1.65,4.15) (-1.89,3.44) (-2.24,2.84) (-2.36,2.26) (-2.12,1.73) (-1.60,1.49) (-.76,1.53) (-.29,1.20) (-.06,.62) (.35,.26) (.82,.55) (.88,1.20) (.58,2.02) (.11,2.67) (-.24,3.20) (-.24,3.67) (.11,3.89) (.45,3.88)`

with z = `.9·sin(πt) − .3`, plus up to .8 forward at both ends so the heads come toward us.

| Head | Geometry |
|---|---|
| Red | hub block .24; three petals on hinges .12 from the hub at angles −.35, 2.25, −2.6 rad (up, lower left, lower right); lengths **1.25, 1.00, 1.15**; half width .37; section 8 sides, front red, back teal; 3 pairs of fangs per petal + one at the tip |
| Gold | hub block .19; three crescent claws at .55, −1.0, −2.7 rad; lengths 1.05, 1.10, .95; each has 3 saw teeth on its inner edge |

`open` (0..1) drives all three hinges together: hinge angle `lerp(1.30, .10, open)` for red (closed = a pointed bud, open = the flower of the drawing); gold `lerp(1.05, .25, open)`.

Total **5,376** triangles, 2 draws for heads + 2 instanced for the body.

```
        _/\_
   ,--<(_*_)     red, high           height 6.6 u + petal = 7.7 u
  (     \/       three petals        width 5 u
   \  )                              hero = 1.6 u
   /  /        ,-⟨ gold, low, three claws
  (  (___     (  (
   \_____\___  \  \
          \  \_/  /
           \_____/   <- coil on the ground, pivot
```

#### B2.6 Hazard creatures (names from `entityCatalog.ts`)

Heights are in world units. A single jump lifts the feet 1.35, a double 2.53; hero 1.6 tall. **Low things: drawn ≤ 1.1, touch box as in `game/course.ts` (`LOW_SHAPES`: thorns .74, snag .85). High things: lowest drawn point ≥ 2.2 seen from the front; the rules count from 1.85** (`HIGH_SHAPE`), so nobody is touched by air he can see: the last .35 is the swing and the danger glow under the tip.
Every high hazard **visibly hangs from something rooted on the far side of the path** (z −2.1). Nothing floats.

| Name | World | Action | Build | Colours | Tris |
|---|---|---|---|---|---|
| `thorns`, `snag` | 1 | jump | exist; keep | plum, ember tips | 2,344 / 1,344 each: go to 6 rings × 6 sides, ≤ 900 |
| `sludge` | 1 | jump | squashed block .62×.30×.42 with three lumps (.62, .80, .58) and two slanted glints. Wobbles x/y ±6 % on the beat | `#1b2128`→`#59616c`, glints `#c7e39a` | 734 |
| `hound` | 1 | jump | body block .50×.22×.24, wedge head, two ears, one back spike, tail spike, 4 stub legs, one coral eye, three teeth. **Stands guard; never leaps**; paws alternate on the beat, ears drop 0.5 beat before contact. Runs on after being jumped | `#1b242d`→`#52616e`, eye `#ff7b72`, teeth `#ece0d6` | 1,068 |
| `warden` | 1 | pass under | a lantern with pointed cap and three hanging points, on a chain from a bent metal post; one round coral light. Swings ±.10 rad over 2 beats. An object, not a person | `#251f27`→`#5a434c`, post `#39424a`→`#79858c` | 764 |
| `shard` | 2 | jump | four cut crystals, heights 1.0, .66, .72, .48 | `#f4ffff #95c5d8 #6da0b8 #c9ecf2 #7db3c9` | 160 |
| `mirror` | 2 | pass under | one long hanging crystal, tip at 2.35, on a dark crystal gallows. One face truly mirrors: section 5.2 | as shard; gallows `#2f4a5c`–`#4f7488` | 120 |
| `crown` | 2 | pass under | three hanging crystals in a fan, tips 2.85 centre, 3.1 sides | as above | 200 |
| `shard` → **espinos** | 3 | jump | the plate's grass spears grown in ember: 5 leaning spears ≤ 1.02 | `#241a33` → `#ff8a4a` | 300 |
| `mirror`/`crown` → **rama** | 3 | pass under | a bent trunk reaching over with four hanging splinters, tips 2.35 | bark `#2f2627`→`#6b5650`, splinters → `#ff8a4a` | 512 |
| ledge | all | land on | planet: a lifted hexagonal panel; mountain: a flat crystal slab; forest: a shelf mushroom. Bright flat lip `#d4dda6` / `#d8eff1` / `#9fd8c4`, .10 thick; underside dark; a visible stalk to the ground | — | ≤ 300 |

After a hazard is passed its danger colour drains to the world's accent in .3 s (today's rule for thorns), and it never hurts again.

#### B2.7 ALFREDITO — not in this pass, kept for later

He is the reserve ("El Latido de Alfredito") and stands on the cover; the 3D scene has no reserve today. If Raúl wants him: block a .53, b .50, c .50, n 2.0; body `#fc534c`, low `#83212b`; **horns black `#201a17` outside, `#c7d10d` inside**; X as two equal brush strokes (−.18,+.02), half size .13; one round bulging eye: sphere r .16 at (.27,.13), `#b9d516`, iris r .08 `#8a7a1e`, pupil r .04; sad arched mouth with one tooth; arms with three fingers; two small feet. ≤ 2,500.

---

### B3. Motion

#### B3.1 Rig

A hierarchy of `Object3D` pivots, **but only two draw calls**: every vertex carries `aBone`; the vertex shader reads `uniform mat4 uBone[16]`, filled with each pivot's `matrixWorld` after the pose is written. One vertex, one bone, no weights. (Separate meshes would cost 12–16 draws per hero.) Divide the normal by the squared column lengths of the bone matrix or squash lights wrong. No allocation: matrices and pose numbers are created once.

```
root (track position, yaw)
└ hop (vertical bounce, lean)
  └ body (squash; pivot at the FEET, y=0, so squash never lifts or sinks him)
    ├ hornL  ├ hornR  ├ handL  ├ handR   (Divu: middle gem on the body)
    └ eye (blink: scaleY about its centre)
```

The body scale keeps volume: `sx = sz = 1/√sy`. The horns cancel half of it (`scaleY = 1/√sy`), so they never look melted.

Every animated value goes through a critically damped spring (`x += v; v += (target−x)·ω²·dt − 2ωv·dt`): body ω 22, hands ω 16, horns ω 13 with damping ratio .45 (they overshoot once).

#### B3.2 Run cycle — tied to ground, therefore to the beat

They have no legs: **they run by bouncing on their chin**, as the drawings do (contact, pass, push). Phase `φ = beats · 2 mod 1`: two bounces per beat, landing on the beat and the half beat, at every tempo. Drive by `beats`, never by time.

| φ | pose | hop height | sy | lean toward travel |
|---|---|---|---|---|
| 0 | contact | 0 | .90 | .04 |
| .25 | push | .06 | 1.07 | .12 |
| .5 | pass (top) | .10 | 1.02 | .09 |
| .9 | reach | .03 | .97 | .06 |

Curves: hop `= A·4φ(1−φ)`; `sy = 1 + S·sin(2πφ − 1.9)`. Every second bounce is 25 % lower and rolls ±.05 the other way: left, right.

| | Devi | Lovu | Divu |
|---|---|---|---|
| hop A | .10 | **.055** | **.16** |
| squash S | .07 | .035 | .12 |
| lean | **.14** (charges) | .05 (marches) | .08 |
| roll | .04 | **.09** (waddles) | .05 |
| hands | swing ±.5, opposite | hang, lag .12 beat, ±.25 | — |
| idea | a small bull | a crate with opinions | a rubber ball |

Lean is in screen terms: rotate around the axis from hero to camera, so it reads as "toward the right of the picture".

#### B3.3 Jump, landing, hit, finish, idle

The physics are `jumpPhysics.ts`; only the pose changes. State = existing `resolveCharacterPoseState`; blend between poses in 70 ms.

| State | Devi | Lovu | Divu |
|---|---|---|---|
| take-off, first 50 ms | sy .84 | .90 | .74 |
| rise | sy 1.20, horns swept back .12 rad, hands down (±.9) | 1.10, paddles pinned down | 1.26 |
| apex (`|vy|` < 120 px/s) | sy 1.0, **horns open outward .25**, turns .15 rad toward the lens | nothing moves but the brow gem tilts .1 | a full **360° roll** on double and triple jumps only |
| fall | .97, horns up, hands up | arms up at 1.2 rad like the drawing | .95, cheeks lag down .02 |
| landing: hold → recover | sy **.72** for 60 ms → 160 ms, one overshoot 1.06 | **.86** for 80 ms → 120 ms, no overshoot, 4 dust puffs | **.62** for 40 ms → 260 ms, two overshoots |
| hit (.45 s) | whole body shears back .22, mouth stays open | tilts back .12, one arm rises to his cheek | spins .5 rad sideways, X eye stays visible |

Landing squash scales with `landed / 900 px/s`, clamped .4–1. Hit: opacity .6 dither for the invulnerable time, never flashing.

**Finish** (`awakened` drawings): face to the lens exactly in .4 s, two beats of hop then rest. Devi: the mouth lights from inside, `#e0ec19`, glow 0→.9 on the next downbeat, horns wide. Lovu: horns, gem and eye glow `#c5f335`, and he stays serious. Divu: squash hop on every beat, cheeks glow .5, side to side ±.2.

**Idle** (choice screen, waiting): breath sy ±.018 at .30 Hz (Lovu .22, Divu .42); horns follow with .15 s lag; look around: yaw ±.12, one glance every 4–7 s.

**Blink**: open eye scaleY 1 → .08 → 1 in 60 + 90 ms, every 2.8–6 s (own PRNG, not `Math.random`), 1 in 5 double. The X never blinks. Divu's eye is already closed: instead the crescent squeezes to .7 as a laugh.

**Tiburoncín**: keep the flight path of `SharkBillboard`. Real yaw follows heading, clamped so the face stays within 65° of the lens; bank up to .35 into turns. Tail yaw ±.45 at 1.6 Hz, tip ±.35 with a 90° phase lag, side fins ±.25 at half that rate, dorsal lag .06. Speeding up (cheer) = tail 3.2 Hz. Mouth opens (tongue + jaw scale 1→1.15) on collected phrases. Guarding: swims backward in front of the hero, fins spread. He nibbles the air (jaw closes twice) when a phrase is completed, never the hero.

**Reduced motion**: same poses, blended over 180 ms; hop A ×.25; no squash beyond ±4 %, no rolls, no camera shake, springs critically damped (no overshoot), blink stays, secondary motion ×.3. Chomper keeps every warning pose: they are information.

---

### B4. Choosing the character

**Ruling 9:** the choice happens on the entry card of every world, on the track, not on a separate slab. Build the look below there: the chosen one in front, the other two half a step behind. The slab, the wide camera and the 'Jugar' button of this section are not built; gestures, reactions and the idle life are.

- **Set**: a round slab of planet metal, r 2.4, height .35 (hub ring of `metalwork`), on the night sky with the moon at the upper right. The three stand on it at 120°; the slab turns .55 s ease-in-out to bring the chosen one to the front. Front one at scale 1.0, the others .82 and shaded ×.55 (`uDim`), facing us, blinking.
- **Camera**: fov 30, 7.5 away, .5 above the face. The chosen one fills 38 % of the height on a 390×780 phone.
- **Gestures**: swipe or arrows move one place; tapping a side character selects it; tapping the front one makes him jump (his real jump). Dragging him turns him ±.6 rad and he springs back. Drag must exceed 12 px.
- **On select**: run in place for 2 beats, then jump, land, finish pose for 1 s, idle. Personality in three seconds, no text or stats.
- **DOM over the canvas** (accessible, not painted): the name as heading (`displayName`), radio group of three buttons 56×56 with the existing drawing as thumbnail (Mateo's art stays present), main button with the existing "Jugar" wording. Tiburoncín circles behind the group. Reuse the saved character key.
- **Cost**: 3 heroes + shark + slab + sky, under 20k triangles.

Alternative rejected: a free orbit turntable. It shows the backs, which Mateo never drew.
Backs, when seen in passing: same body colour, horns, no invented detail.

---

### B5. Worlds

Shared engine (ruling 12): **every world is a ball of radius 10 with the same track**, so physics, camera, notes, shadows and finale keep working. A world module supplies: ground, landmarks (fixed in the world frame, they do not turn), props (on the ball, instanced), hazards, moods, wake rule. Load one at a time and dispose the last.

Per-frame ceilings, outlines included:

| Group | Triangles | Draws |
|---|---|---|
| ground + surface drawings | 24k | 8 |
| landmarks | 8k | 6 |
| instanced props, ≤ 5 kinds, solid + ink | 60k | 10 |
| hazards visible (≤ 4 near) | 4k | 12 |
| notes, instanced | 12k | 8 |
| hero + Tiburoncín + shadows | 5.5k | 8 |
| sky, moon, particles, effects | 5k | 10 |
| post-processing | — | 10 |
| **Total** | **≤ 120k** | **≤ 72** |

Medium: props ×.7. Low: props ×.45, no ink on props beyond 12 u.
Hazards: today `POOL = 6` separate groups per kind. Cull those beyond the horizon (angle > 1.2 rad from the hero): saves about 9k.

#### B5.1 World 1 — El planeta herido (exists)

**Cut first** (measured → target): metalwork 84k → 34k (solid+ink; strut tubes 6 sides, half the rings, ink only on hubs and strut silhouettes); roots 68k → 28k (6 sides, −40 % rings); garden 52k → 26k (5-sided stems; no ink on stems, ink on leaves); crack ink 15k → 8k; lens 9.4k → 3k; cuffs 13.5k → 6k. Result about 135k with the new hero.

**Gains with a 3D hero**: he sits *in* the light: a contact glow of the panel's green on his underside (`fillGround` lerped .35 to `#b1fbb7` × light of the panel beneath him). Landing presses the panel: `emitWave` with power = landing strength. Nearest garden plants bow away from him (extra `aSway`, radius 1.2, .25 rad). Hazards gain `sludge`, `hound` and `warden`, so world 1 also teaches "pass under" as its 2D version does. Moods stay.

#### B5.2 World 2 — La montaña de la luna

From Mateo's sheet: the huge moon behind a double peak, a front of leaning crystals, his notes **"MIRROR"** and **"shines to the beat"**. Both are rules here, not decoration.

| Mood | sleeping (0) | waking (.5) | awake (1) |
|---|---|---|---|
| skyTop | `#1b2e31` | `#21405a` | `#3a3f7a` |
| skyMid | `#395054` | `#3f6f7c` | `#5f6fae` |
| skyLow | `#577475` | `#7ea29f` | `#adb8dd` |
| skyGlow | `#728f8c` | `#c1dedb` | `#e8ddc9` |
| key | `#d6e6e2` ×.9 | `#e4f4ee` ×.95 | `#fff6e2` ×1.0 |
| rim (moon) | `#e8ddc9` ×.7 | ×.9 | ×1.1 |
| fill sky / ground | `#64817f` / `#1b2e31` | `#7ea29f` / `#2d3d43` | `#92a6d0` / `#45466a` |

The awake violet comes from Mateo's own coloured plate (`moonlight-mountain-bg-main`).

- **Ground**: slate `#35454b`, low `#2d3d43`, scratches `#1b2e31`: a ball of 40 large flat plates (icosphere detail 2, vertices jittered .15, flat normals) within .06 of radius 10 in the track band, so the feet stay true. 1.3k triangles. The cracks between plates carry `uLight`.
- **Moon**: today's disc and texture, but **angular radius .24** (planet world .14), placed exactly behind the peak: direction (.85, .20, −.48). `uMoon` brightens 12 % on every downbeat and 5 % on the others, decaying over 60 % of a beat. Reduced motion: 5 %, slow.
- **Mountain** (landmark, 252 triangles): three faceted lofts, 7 sides. Main peak height 24, r 11; left shoulder height 17, r 6.5, x −6 (**the double tip is the silhouette: keep the notch**); right horn 11, r 4. Placed at (62,−6,−38), scale 1.35. Faces `#3f585c #2d3d43 #1b2e31 #496769 #35454b`. Ink .05.
- **Crystal**: 5-sided loft: base 72 % wide, shoulder at 62 % of its length, point; depth 68 % of width; one tone per face `#dff3f1 #9cc0c0 #6fa3ad #b7e6d2 #88ada9`. 20 triangles, 40 with ink. **They lean, always, 10–35°, crossing each other as in the sheet.** Clusters of 4 (heights 3.4, 2.3, 1.7, 1.4).
  Placement: far row z −4 to −5.5, a cluster every .22 rad (wall behind the path); near row z +4 to +5.5, scale .4, every .5 rad (foreground, never above .9 u). 60 clusters = 9.6k triangles.
- **"Mirror"**: on faces with aLight ≥ 0, add a fake reflection: sample sky colour by reflected ray (`mix(uSkyLow, uSkyTop, r.y)`) and the moon as `smoothstep(.95,.985,dot(r, moonDir))·uMoon`. As the hero passes, a moving bar of light crosses each crystal. In the big far crystals also show his colour: a soft blob of `uHeroTint` where the mirrored point is within .5 u. No second render.
- **Wake**: each note lights the next crystal cluster **ahead** from its base up (.5 s, `aAlong`), it stays lit (`vGlow` .35, accent `#8ff0cf`) and answers at each downbeat with the moon. At 25/50/75/100 % collected the light crosses one more plane of the mountain. Fully awake: every crystal lit, the ridge drawn in `#e8ddc9`.
- **Hazards**: `shard`, `mirror`, `crown`. Danger crystals are icy white-blue with a dark base and stand upright and symmetrical; scenery crystals are green-tinted, lean, and never stand within 1.6 u of the path centre.
- **Air**: 40 slow glints; the drift shards of world 1 belong here too.

Measured: this set, without ground detail, is about 15k triangles. There is room; spend it on crystals, not on polygons per crystal.

#### B5.3 World 3 — El bosque negro

From the sheet: a giant cloud-canopied tree with a mouth ("Yawns Randomly"), a round tree with one eye ("Follows The Player"), a bent mushroom tree with a jagged wound, a front of spiky grass.

| Mood | asleep (0) | listening (.5) | awake (1) |
|---|---|---|---|
| skyTop | `#030e27` | `#08152e` | `#132a5c` |
| skyMid | `#08152e` | `#0f2a4a` | `#1f4d78` |
| skyLow | `#0f1f39` | `#1f4a5e` | `#3f8a8a` |
| skyGlow | `#294449` | `#3f7a72` | `#ffb070` (ember, low band only) |
| key | `#a9c4d8` ×.75 | `#b9dcd8` ×.85 | `#dff0dc` ×.95 |
| rim | `#5d7375` ×.7 | `#79c0a8` ×.8 | `#ffbe86` ×.95 |
| fill sky / ground | `#2c4a5c` / `#131b2c` | `#3a6a70` / `#1a2a38` | `#4f8a86` / `#33304a` |

The 2D plate is much darker (mean `#0f1f39`); lift it this far or a phone outdoors shows nothing. **The path band is always lighter than the forest**: ground `#1b3440`, band `#2a4a52`, plus the pale contact pool under the hero that the 2D game uses.

- **Ground**: earth ball, displacement ±.05 outside the band, root ridges as flat ink ribbons in `#3c3a3a`/`#6b5650`, fallen leaves `#6b3d1c` (instanced quads, 60).
- **Great tree** (3 on the ball, z −6.5, scale .95; the last one is the goal): flared trunk 11 sides, radii 2.0/1.55/1.2/1.15/1.3/1.75 over height 5.2; canopy of three blocks (half sizes 2.4×1.5×1.7 at (−2.5,.5), 2.6×1.9×1.9 at (.3,1.3), 2.0×1.2×1.5 at (2.8,.2)), n 2.3, `#17393f` → `#3f8078`, with five small almond bark eyes `#c9d29a` on it, as drawn. Mouth: a block 1.12×1.05×1.12 set in the trunk at y 2.6; lips `#7a5f66`, inside `#1d120e` → `#ff7a22` at the bottom (glow .55); seven teeth above, **the second one a long fang**, seven below, `#e6d8b8`. ≤ 5,000 triangles.
- **Yawn**: Mateo's rule, from `blackForestYawn.ts` unchanged (5–9 s apart; .26 open, .72 hold, .34 close). Closed = mouth scaleY .12, a line of teeth. While open, warm light falls on the path beside it (emissive lerp in the ground shader, radius 3). **A yawn never coincides with a hazard's last beat.**
- **Eye tree** (4 on the ball, z −5.5, scale .8): leaning trunk with a broken spur at the neck, egg canopy 1.45×1.65×1.3, `#16343b` → `#40726f`; lids `#4f5f5c`, white `#e9e4d2`, iris `#2f78c4`, pupil `#050911`, one white glint. **The iris follows the hero**: slide it on the surface toward him, up to .30 sideways and .10 up, damped at 6/s; lids blink every 5–8 s. It is curious, never angry: no slanted lid, no red. ≤ 2,700 triangles.
- **Mushroom tree** (instanced, 10): bent trunk, two flat canopy blocks, dark jagged wound (star patch `#050911` with five teeth of bark). 900.
- **Grass spears** (instanced clumps of 4, 160 triangles): 1.6/1.2/1.1/.8 tall, `#12303a` → `#4f9189`. Both edges of the path, z ±3 to ±4; near row ≤ .9 tall so it never hides a hazard. 90 clumps. In a clump the spears lean apart like the sheet's zigzag.
- **Wake**: the forest is asleep, not evil. Each note opens something: small eyes in the canopies open in pairs, fungi light up at the foot of trees (`#8ff0cf`), grass tips glow teal. Notes in a row make the grass lean *toward* the path as he passes. At 50 % the eye trees' lids lift from half to fully open. Fully awake: all eyes open and soft, mouths exhale embers instead of dark, breathing in 4-beat cycles (canopy scale ±1.5 %).
- **Hazards**: espinos (low) and ramas (high). Ember tips; eyes and fungi are always teal, so ember means danger. The tree's mouth is ember too, but stays at z −6.5, never on the path.

---

### B6. The Chomper arena

- **Place**: the forest's far shore. Ball `#11222c` with long brush lines `#254048`, as still dark water; sky `#02040d` → `#0c1a33` → a low band `#1f3550` at the horizon; two trees at the left edge, one clump of grass. No moon. A faint pool of cold light around the hero and one around the coil, so both silhouettes stand clear. Rule: Chomper's outline always against sky.
- **Staging**: Chomper **ahead** of the runner (attacks travel toward the hero, like every hazard learned so far), coil at 6.5 u ahead, z −1.6, yaw −.75, scale 1.0. Camera: `shot` in `chapters/chomper/index.ts` (more from the side, so distance ahead can be judged). f may retune it; the red head's rest height must fit 390×780. The ground stands still; the hero bounces in place on the beat; rings of water spread from him.
- **Mapping from `ChomperEncounter`** (rules untouched, ruling 7): `chapters/chomper/arenaSpace.ts`, one scale `S = 1.6/88` for both directions. Low wave .27 u, high burst 2.09 u, note 1.93 u; a shot is born 2.29 u ahead and leaves 2.31 behind. The simulation snapshot is the only clock. The coil may lie farther away: let the purple travel from the mouth to 2.29 during the last .25 s of the warning, so it arrives where the rule begins.
- **Rest**: both heads sway in slow counterphase (.32 Hz), the body breathes as a wave along the vertebrae (`r × (1 + .03 sin(4t − i·.4))`). Heads half closed (`open` .35).
- **Who attacks is told before how**: in the first .25 s of every warning the head that will act **lifts and brightens** (`uGlow` .35 on it), the other lowers 15 % and dims to ×.7. One head, one verb: gold = low, red = high and bite.

| Attack | Warning, 1.3 s | Attack, 1.1 s | Recovery, 2.5 s |
|---|---|---|---|
| **low-wave** (jump) | Gold head draws back .9 u and **dips to the ground**; claws close, purple gathers between them; a flat purple line lies along the path to the hero's feet, filling with progress | Claws snap open and sweep forward: a low rolling wave, .7 tall, pointed purple crests `#6b3f86`/`#a06cc0` with ember rim. Arrives when the simulation says | Gold head droops, claws open, out of breath |
| **high-burst** (stay down) | Red head **rears to its full height**, neck straight, petals shut as a bud, throat vertebrae light one by one from the coil up (30 lights, 1.3 s); the line is drawn **high**, at 2.09 u, and a pale band on the ground marks the calm | Petals burst open; the purple spray of the drawing flies over the head as long tapered strokes, with the clear air the rule gives (.29 u) kept visible: draw the spray upward from the rule's line, never below it | Red head hangs, petals loose |
| **bite-lunge** (jump at «¡Ahora!») | Red head swings down to the far side, petals **wide open facing us**: the full red flower. Two "no" shakes. The hub blinks twice, .9 and 1.15 s | Follows `resolveChomperBitePoint`: down, then flat along the path; petals shut (`open` 1 → 0) at progress .46–.58. The head's visible stop is 1.0 u short of the hero; the neck curve must reach it: move the curve's last 8 control points, keep vertebra spacing, let the body lean 15° | Head slides back under, tangled for a moment; **the note rises over the coil's open space** |

- «¡Ahora!» keeps its DOM cue; in 3D the path line turns from purple to white for its 120 ms, visible without sound and without colour vision because it also **doubles in width**.
- **Three readings per attack**: which head (place), line height (ground or overhead), and shape (wave, spray, flower). Colour is never the only one.
- **Notes won**: six. With each, one sixth of the body takes light from the coil outward (belly plates glow `#ffe08a` .35). On the sixth both heads turn toward us, close, and Chomper lowers itself and coils to rest: it is not defeated, broken or explained. No blood, no fall, no meaning added.
- **Energy** (3): the hero's own gem and eyes dim one step per hit.
- **Budget**: Chomper 5.4k + hero 2.5k + arena 20k + effects 6k; ≤ 40 draws.

---

### B7. Endings: "llegar al final"

One grammar in all three worlds, so the child learns to look forward to it. Words are the existing `STAGE_OVERLAY_COPY`; objects are the existing ingredients.

#### B7.1 The last stretch (16 beats before the end; no hazards in the last 8)

- **The destination is visible from far away.** From 60 % of the course a thin column of light stands on the horizon where the object waits, and grows.
- The ground lights itself ahead: one panel, crystal or tree per beat, running to the goal.
- The last 8 beats carry only notes, in one rising line (a scale climbing to the tonic). The camera drops .4 and closes in 8 %; Tiburoncín flies side by side with the hero.
- The object waits 1.9 u high on the tonic's beat. The last note *is* the jump that reaches it. Whoever misses the jump gets it anyway: it comes down to him.

#### B7.2 The payoff (skippable with one tap after 2 s: built)

Built today: the shorter shot of the first world (line at 6.1 s, card at 8.4 s, the song goes on under the card). The table is the target; the constants are at the top of `run/runMode.ts`.

| t (s) | picture |
|---|---|
| 0–.7 | object and hero meet at the top; world holds its breath: motion slows to 25 % for one beat, all lights dim to 60 % |
| .7–2.5 | he lands; the phrase he assembled begins. A ring of light leaves his feet (`emitWave` power 2). Finish pose |
| 2.5–5.6 | the camera leaves as today (half way, Tiburoncín circles, all out). **Every collected note comes out of the ground where it was picked and joins an orbit in playing order**, each flashing as it sounds; missed ones are simply not there, with no gap shown |
| 5–8 | the world's own gesture (below) |
| 8–12 | words, then the existing card |

World gestures:
1. **Planet — la Nota Sol**: gold clef, one drawn line: loft r .07 on the curve of `rewardArt.ts` (18 points ÷ 40), `#b58236` with light edge `#fff0b1`, on an oval paper medal `#f0e0bc` with five staff lines, .75 u tall. The wave crosses the planet, climbs the roots, buds open (exists). The medal settles in the great hub, whose glow turns gold.
2. **Mountain — el fragmento**: the hexagonal shard of `rewardArt.ts` (faces `#afd4de #608ea7 #80b9c5 #426886`) with a crescent `#ffecc0` cut inside, .8 u. He lifts it: all crystals tip their mirrors to the moon, light goes crystal to crystal around the ball, meets at the peak, and the notch of the double tip fills with moonlight. The moon rises .06 and beats.
3. **Forest — the neutral placeholder** (pending Raúl; do not design one): the same pale ring of light the 2D game uses, plain `#dfe8e0`, .6 u, no symbol, no name. Gesture: every eye opens, the great tree gives one long yawn and breathes out embers that rise as stars. Then the horizon darkens at one point, where Chomper waits, which is what the existing text says.

#### B7.3 Between worlds

No loading page: from the pulled-back view the ball shrinks to a lit bead, Tiburoncín and the hero jump off its horizon to the next bead (3 s; hero in rise pose with the notes as his trail). The finished worlds stay in the sky as beads: 1, then 2, then 3 lit. That is the journey's only progress display, and it replaces a menu for the remembered world.

#### B7.4 The end of the journey

**Ruling 10: needs Raúl's yes before it is built.** It stages a meaning (friends gathering, looking at healed worlds). Until then: Chomper rests, the camera draws back, the poster opens (built).

After the sixth note, no fight ends: a place becomes quiet.
0–2 s Chomper coils and rests. 2–6 s the three lit beads rise behind it, each playing its phrase; the third time they sound together. 6–10 s camera back: the hero, Tiburoncín and the two other Devilz standing with him on the shore (they walk in from the left, each with his own run), small, backs three-quarters to us for the only time in the game, looking at three small lit worlds in one sky. 10–14 s they turn to face us, finish poses on the downbeat, last chord. Then the **existing poster** opens (`JourneyPoster`, with Mateo's drawings as its cast): the 3D figures give way to the drawings they came from. No new words, no cure shown, no claim that all is healed.

Reduced motion: same shots as cross-fades, no flight, no orbit, notes appear in place.

---

### B8. Build order and checks

1. World 1 cuts (5.1), then kit + rig + Devi in the existing lap. Compare on one screen with `devi-run-pass.webp`: covering the horns, you must still know him.
2. Lovu, Divu, Tiburoncín, choice screen.
3. Mountain, forest, arena; Chomper last.

**Accept a character only if:** at 60 px tall on a phone he is told from the other two in greyscale; both eyes are visible in every run frame; no face piece flickers at 12 u; the yellow does not bloom; total triangles are within the limits above.

**Known flaws in the prototype, to fix while porting:** hull spikes at loft tips (close the last ring to one vertex with the axis as its hull direction); a hairline where a horn enters the body (sink its base .06 deeper); the ring of horns and trunks is open at the bottom (hide it inside or cap it); stepped colour edge on the shark; steep `patch` points close to a body's rim (keep every face point within `|x/a|^n+|y/b|^n < .92`); purple spray, arms' poses, wake effects and endings are specified here but **not** prototyped.


---

# Part C. Flow, encounter, loading and performance

### C4. The flow

#### C4.1 States (`journey/journeyMachine.ts`, pure)

```
loading → arrive → entry → play → ending → moving → arrive …
                                      └ (after Chomper) → poster
any → failed        play/arrive ⇄ paused (a flag, not a state)
```

- **arrive**: the opening shot of the world with its title (exists today: 1.9 s hold, 3.1 s swoop). A tap hurries it.
- **entry**: the camera rests close to the hero (`rig.entry`, 0..1, a third framing next to chase and wide). Chapter title, one line, characters, one button. Same content as the 2D `LevelEntryScene`, so no extra step is invented.
- **play**: `mode.begin()`; the camera eases to the chase shot.
- **ending**: the mode keeps celebrating; the flow draws the line and the card on `host.reached('line' | 'card')`.
- **moving**: section 1.3.
- **poster**: runtime stopped, last picture kept, DOM poster on top.

The machine is a pure reducer `nextState(state, event)`. `flow.ts` does the work around it. Every double tap is refused by the reducer, because the event is not valid in the new state.

#### C4.2 Characters

In `entry` the three are standing on the track, the chosen one in front and larger, the other two half a step behind. Swipe, the arrow keys, or a tap on one changes it. `localPreferenceStore.saveCharacterId` is reused, so 2D and 3D share the choice. Accessible form: a `radiogroup` of three real buttons with the display names; the canvas stays `aria-hidden`. On `begin` the other two leave and their disposers run. `setHero` is allowed only in `entry`.

#### C4.3 Words: where each comes from

| Moment | Source, used by reference |
| --- | --- |
| Title, line and button of each world | `journeyStages[id].entry.title`, `.framing`, `.detail`, `.cta` |
| Line over the lit world | `STAGE_OVERLAY_COPY[id].finishLabel`: "El planeta aún respira." / "La música sigue contigo." / "Cruzaste entre los pinos." |
| Card title and body | `STAGE_OVERLAY_COPY[id].finishTitle`, `.finishBody` |
| Question and its button | `STAGE_OVERLAY_COPY[id].invitation`, and "Contar mi idea" (`openCollaborationMessage(id)` already works without a Phaser scene) |
| Forward | `FINISH_CONTINUE_BUTTON_LABEL` ("Seguir") |
| Again | `planetText.again` ("Otra vuelta") |
| Out | `HOME_BUTTON_LABEL` ("Inicio") |
| Pause | `PAUSE_TITLE`, `PAUSE_BODY`; `planetText.resume`, `.again`, `.leave` |
| Chomper panels and cues | literals in `ChomperScene.ts`, moved unchanged to `src/game/content/chomperText.ts` and imported by both games |
| Poster line | "Has reunido las seis notas de Chomper.", moved to the same file |

Found objects: Nota Sol, `moonlight-shard`, and for the forest a neutral light (`traits.ingredient === 'pending-neutral'`, still Raúl's). The 3D shapes follow `createRewardArt` and `FinishFlow.createPendingIngredient`. The 2D "fail" texts are not used in the runs, because a 3D run cannot be lost.

#### C4.4 After Chomper: the existing poster

`JourneyPoster` needs Phaser only to confirm leaving, to disable input, and to learn about shutdown. Its constructor changes to:

```ts
export interface JourneyPosterHost {
  parent: HTMLElement;                    // '.game-frame', or the 3D <dialog>
  scene?: Phaser.Scene;                   // 2D only, type import
  openJourney3D?: () => void;             // absent: the button is not drawn
  onTeardown(remove: () => void): void;
}
new JourneyPoster(host, achievement, replay, home);
```

- `src/ui/journeyPosterHost.ts` has `phaserPosterHost(scene)`, which receives today's `openPlanet()` (pause Phaser, restore on close). Its callers, `ChomperScene` and `FinishFlow`, change one line each.
- The 3D flow passes the `<dialog>` as parent. A modal dialog is in the top layer, so a poster in `.game-frame` would be hidden beneath it. `.journey-poster` is `position: absolute; inset: 0`, which fits the dialog unchanged.
- `confirmExit(scene, …)` takes `scene?: Phaser.Scene`, the way `openCollaborationMessage` already does.
- "Jugar otra vez" goes to the entry of world 1. "Inicio" closes the dialog. Neither clears the progress key.

#### C4.5 Doors

```ts
// src/app/primaryDoor.ts
/** Which game "Jugar" opens. Raúl's call: change this word and nothing else. */
export const PRIMARY_DOOR: '3d' | '2d' = '3d';
```

`main.ts` derives everything from it. The main button and the help dialog's start button open the primary door. The quick action opens the other one: with `'3d'` it reads "Jugar en 2D", with `'2d'` it reads "Planeta 3D". The 2D poster's button always opens the 3D journey.

`index.ts` exports `openJourney3D({ characterId?, chapter?, onClose?, playIn2D? })`. It calls `audioCueBus.unlockFromGesture()` in the same task as the tap, as today.

#### C4.6 When 3D cannot start

| What happens | From the primary door | From the quick action or the poster |
| --- | --- | --- |
| no `WebGL2RenderingContext`, or creating the context, the world or the shaders throws | the shell closes and `playIn2D()` runs `startGame('3d-fallback')`: the 2D game starts from the same tap | today's message |
| the 3D code or drawings do not download | the message with "Reintentar", "Volver" and "Jugar en 2D" (built this way: a lost connection would fail in 2D too, so the player chooses) | today's message with "Reintentar" |
| still loading after 8 s | the loader gains the button "Jugar en 2D" | the same |
| context lost for more than 6 s, or a later chapter fails twice | message, "Jugar en 2D" and "Volver"; never an automatic jump in the middle of a run | message and "Volver" |

`bootInFlight` is set only when the 2D boot really begins, or the fallback would be refused.

#### C4.7 New strings for Raúl (all in `planetText.ts`)

"Jugar en 2D", "El viaje en 3D" (name of the dialog for screen readers), "Abriendo el siguiente mundo…", "No se pudo descargar este mundo.", "Tu personaje" (label of the group, read aloud). The existing "Planeta 3D", "Reintentar", "Volver", "Toca para saltar" stay.

#### C4.8 Progress (`journey/progress.ts`)

Key `mateo.journey3d.progress.v1`, value `{ "reached": "<ChapterId>" }`. `read()` returns the first chapter for anything unknown, corrupt or blocked; `reach(id)` only moves forward in the chain. It is written when a world's `finale` begins, so closing on the card does not lose it. The entry screen opens at `reached`. When more than one chapter has been reached, a row of small buttons with the worlds' titles allows replaying any of them. Nothing else is stored: no notes, no counts, no times. The 2D keys are neither read nor written, except the shared character choice.

#### C4.9 Interruptions and access

- **Hidden tab, Escape, Android back, lost context**: as today; `flow.pause()` replaces `session.pause()`. In `entry` and `ending` there is nothing to pause: Escape closes the dialog. In `moving` it is ignored until the chapter is mounted.
- **Leaving during `moving`**: `closed` is checked after every await; the half-built chapter is disposed.
- **Reduced motion**: no swoop (a cut), no veil fade, poses without bounce, particles halved, no staff scrolling. Same course, same tempo.
- **Keyboard**: Space or Arrow up jump; Enter activates the focused button; focus goes to the main button of each card, back to the stage when play resumes.
- **Screen reader**: one `role="status"` line, written on entry, finale line, card, and in the encounter its instruction. Notes and counts are not announced one by one.
- Panels that appear on their own ignore input for 400 ms (`PanelArming` is free of Phaser; reuse it).

### C5. The Chomper encounter

#### C5.1 Rules, restated from `ChomperEncounter.ts` (pixels of the 2D arena, y down)

- Fixed step 1/120 s; each `advance` consumes at most 0.1 s.
- Start is explicit: `ready → warning`. Then `warning 1.3 s → attack 1.1 s → recovery 2.5 s → next cycle`, always in the order **low wave, high discharge, bite**.
- Three energy; six notes win. Reaching 0 energy is `lost`; retry starts over with everything reset.
- Hero box: 34 × 66 at x 278, ground y 552. Jump velocity −510, second −440, gravity 1280, no hold, at most two jumps until landing. Jumping is possible in warning, attack and recovery.
- Low wave and high discharge: circle of radius 11 moving evenly from x 152 to 405 in the 1.1 s, at y 537 (low) or 437 (high). The low one is jumped. The high one passes over a standing hero (38 px clear of his box, 0.29 units clear of the drawn head in 3D) and hits a jumping one.
- Bite: circle of radius 28 on `resolveChomperBitePoint`, dangerous only between 32 % and 62 % of the attack; contact point (278, 530) at 58 %. It is jumped.
- One hit per attack at most, then 1.2 s of grace.
- One note per recovery at (278, 446), radius 22; it needs a jump and disappears when the recovery ends.
- A standing player loses energy to waves and bites; a player who jumps on «¡Ahora!» can win untouched. Both are covered by existing tests.

#### C5.2 In 3D

`chapters/chomper/encounterMode.ts` holds one `ChomperEncounter` and a pure mapping, `arenaSpace.ts`:

```ts
const S = HERO_HEIGHT / 88;                 // the 2D arena draws the hero 88 px tall
const ahead  = (x: number) => (278 - x) * S; // mirrored: Chomper is in front, at +x
const height = (y: number) => (552 - y) * S;
```

So a wave is born 2.29 units ahead and leaves 2.31 behind; the note hangs at 1.93; the high discharge passes at 2.09. The mapping is linear, so what the eye judges is what the rule tests. Do not use the runner's jumper here: its gravity is different.

| | run | encounter |
| --- | --- | --- |
| ground | turns with the beat | still (`stage.ground.perSecond = 0`) |
| time | the score's beats | the encounter's clock: `beats = cycle * 8 + elapsedInCycle / 4.9 * 8` |
| camera | chase | its own `shot`, more from the side, so distance ahead can be read |
| hazards | on the track | one projectile, or the red head itself |
| can end badly | no | yes: its own panel "Una vez más", "Reintentar" |
| HUD | light, staff | energy, notes, one instruction line |

The warning begins 75 ms before the bar, the attack is exactly on beat 2 of 8, the space for the note is the second bar; keep the rules. The bar is aligned to the attack (A4, "Chomper on the grid"), so «¡Ahora!» is exactly on the third beat. The collected note sounds on the next sixteenth (at most 0.153 s later).

The two heads: the lower mouth emits the low wave, the red upper head the high discharge and the bite, as `emissionPaths` and `ChomperArtRenderer.mouth` do. The warning is shown by three things at once: the head's pose, a mark on the ground lane, and the line of text. Colour alone never says it.

A win calls `host.reached('card')`; the flow goes to the poster with no card in between, as in 2D.

#### C5.3 Tests as pure logic

The twelve cases of `ChomperEncounter.test.ts` stay untouched and keep guarding both games. Built: `chapters/chomper/arena.test.ts` (mapping and heights, the beat formula, a cue-following bot that wins untouched in six cycles).

### C6. Loading and performance

#### C6.1 What arrives when

| Moment | Files | Size now (gzip, measured in `dist`) |
| --- | --- | --- |
| page | shell and its css | inside the page chunk |
| tap on "Jugar" | `three-core`, runtime, flow, run, characters, notation, world 1 | 141 kB + about 50 kB for today's own code |
| idle, once world *n* has played 10 s | chapter *n + 1* code only | target ≤ 25 kB each |
| veil | GPU build of *n + 1* | no download expected |

- Preload with a plain `import()` inside `requestIdleCallback` (timer fallback), skipped with `navigator.connection?.saveData`. A failure is silent. On "Seguir" the import is tried again; the visible "Reintentar" goes through `importWithRecovery`, whose one reload is safe because progress is already saved.
- `three/examples` stays in `three-core`. No change to `manualChunks` is needed; check after the build that no chapter chunk contains three and that the page chunk contains neither.
- Once the 3D heroes land, the ten pose images per character are no longer downloaded or uploaded by the 3D game (about 10 MB of texture memory by arithmetic: 10 × 512 × 512 × 4).

#### C6.2 Budget per frame

Measured now at full quality in a chase shot: **274k triangles, 60 draw calls**, of which metal and roots with their ink are about 172k and the garden 52k. That is over the brief's 150k before anything is added.

**Arc window (integrator, in the foundation).** The camera sees only a cap of the planet. Sort the index buffer of each large ground mesh by angle along the track in 5° sectors, append a copy of itself for the wrap, and each frame set `geometry.drawRange` to the sectors from 75° behind to 80° ahead of the hero. No extra draw calls, no allocation. I tried it on the running scene by filtering the indices at one position of the lap:

| Window behind/ahead | Triangles | Pixels that change, 390×844 and 844×390 |
| --- | --- | --- |
| all | 274,588 | 0 |
| 90 / 90 | 172,457 | 0 |
| **75 / 80** | **155,239** | **0** |
| 50 / 65 | 129,024 | 733 and 187 |

The same window on the two garden batches (not in the figures) should bring it to roughly 130k. Verify at 12 positions of the lap before trusting it. While `rig.away > 0` or `opening > 0`, draw everything: those are short shots.

Targets per chapter in the chase shot at level 0:

| Part | Triangles | Draw calls |
| --- | --- | --- |
| ground, sky, plants, drift | 95k | 34 |
| hero 8k, shark 4k, both with ink and shadow | 24k | 8 |
| hazards and ledges in sight | 10k | 10 |
| notes, beams, held trails, halos | 10k | 8 |
| effects, found object | 5k | 8 |
| post (allowance) | – | 12 |
| **total** | **≤ 145k** | **≤ 80** |

Chomper's chapter: arena 45k, Chomper 30k with ink. Instancing is required for notes and hazards; the note field uses one instanced batch per part (filled head, open head, stem, flag, beam, rest), not one mesh per glyph.

**CPU.** The rules and placement of one fixed step cost 0.046 ms here (measured in a loop of 600). Budget: 0.3 ms per step here for any mode; a step over that is a regression. GPU time cannot be measured here: use triangles, draw calls, target sizes and shader length as proxies, and say so.

#### C6.3 Ladder with more content

Same five levels and logic. `QualitySettings` gains `detail: 0 | 1 | 2`, passed to `world.setDetail`: levels 0–1 → 0, level 2 → 1 (no ink on small distant parts), levels 3–4 → 2 (no drift, half the plants, no crack drawings). Ink on heroes, notes, hazards and Chomper is never dropped, because reading them is the game.

Starting level: as now, plus level 1 for touch devices that do not state their memory (iPhones never do).

Two geometry sets are not kept in memory. `kit.detail = 'light'` when `deviceMemory <= 2`, decided once.

#### C6.4 Memory

Estimate for 390×844 at ratio 2, half-float with 4 samples: about 95 MB of render targets; at level 3 about 20 MB. The targets, not the worlds, are what a small phone notices, so level 3 stays the start for 2 GB. Per chapter: at most 60 geometries, 12 textures, no texture above 1024², 24 MB of its own. Audio: at most 40 live oscillators; the music test counts them on a fake context.
