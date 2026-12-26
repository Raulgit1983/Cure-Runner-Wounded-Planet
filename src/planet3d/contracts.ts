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

/** What the game tells the world, so that it can answer. Written by the mode. */
export interface WorldCues {
  /** Seconds into the ending, -1 before it. The world's own gesture hangs on this. */
  finale: number;
  /** Beats until the next hazard, Infinity if none is near. */
  hazardIn: number;
  /** Notes caught in a row. */
  inARow: number;
}

/** One object, reused: read it, never keep it. */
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
  heroId: PlayableCharacterId;
  /** The clock of the song. Bars start on multiples of `meter`. */
  beats: number;
  meter: Meter;
  readonly cues: Readonly<WorldCues>;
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

/** Draws the hazards AND the ledges of its world. */
export interface HazardField {
  /**
   * `retreat` 0..1: the finale sends everything home. `beats` is the hero's
   * place on the course, for whatever moves in time. `calm`: reduced motion.
   */
  update(course: CourseView, seconds: number, retreat: number, beats: number, calm: boolean): void;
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

/** For the symbols page. Must work without three.js: the page is plain DOM. */
export interface SymbolLook {
  /** Head widths in pixels. */
  size: number;
  colour: string;
  /** Colour of the head that is sounding, and which one; -1 for none. */
  litColour: string;
  lit: number;
  /** 1 as that head is struck, down to 0 a moment later: it swells with it. */
  struck?: number;
}
/** Draws one symbol with its first head's centre at x, y. */
export type DrawSymbol = (pen: CanvasRenderingContext2D, symbol: SymbolId, x: number, y: number, look: SymbolLook) => void;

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
  /** `count`, for a jump: 1 from the ground, 2 and 3 in the air. */
  cue(kind: 'jump' | 'stumble' | 'shield-ready' | 'shielded' | 'found', count?: number): void;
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
/** One bar of four beats with that symbol, for the symbols page. */
export interface SymbolPlayer {
  /**
   * A new bar replaces the old one. `onStep` comes with every quarter of a beat
   * (0..15) as it is heard, with the head sounding then or -1; and once with 16.
   */
  play(symbol: SymbolId, onStep: (step: number, head: number) => void): void;
  stop(): void;
  dispose(): void;
}
export type CreateSymbolPlayer = (context: BaseAudioContext, destination: AudioNode) => SymbolPlayer;

// -------------------------------------------------------------- characters
export interface HeroMotion {
  height: number;
  /** Top of what is under him: 0, or a ledge. His shadow lies there. */
  floor: number;
  /** Jumps since he left the ground, 0..3. */
  jumps: number;
  /** Chomper only: share of energy left, 1 = all. */
  energy: number;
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
  /**
   * The actor stands at (0, PLANET_RADIUS, 0) inside this node. On the entry
   * card three of them stand together, so the node itself may be moved, turned
   * and scaled from outside: everything drawn must follow it.
   */
  readonly node: Group;
  readonly motion: HeroMotion;
  readonly pose: CharacterPoseState;
  castShadow: boolean;
  /** 1 = solid; a little less in the moment after a hit. Never blinking. */
  opacity: number;
  /** Seen from far away he is drawn larger, growing from the feet. */
  scale: number;
  /** 1 = full light; less for the two who are not chosen. */
  shade: number;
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
  /**
   * What is written over him, as heights in the picture from -1 to 1 (its top edge):
   * he flies under `bar`, and under `paper` from `left` on. From the other edges he
   * keeps clear by himself.
   */
  readonly roof: { bar: number; paper: number; left: number };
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
  readonly cues: WorldCues;
  ground: GroundDrive | null;
  /**
   * Call it before changing the shot: what is on screen now fades out over what
   * comes next. For cuts, above all with reduced motion.
   */
  dissolve?(seconds: number): void;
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
