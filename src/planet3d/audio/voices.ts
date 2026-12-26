import type { ChapterId } from '../contracts';
import { createAnswerRoom, type Answer } from './answerRoom';
import { createAir, createDust, createPad, createSub, type Bed } from './instruments/electronics';
import { createInstrumentKit, midiToHz, shut, type Air, type Body, type Closing, type Instrument, type InstrumentKit, type Prepared } from './instruments/kit';
import { createFeltPiano } from './instruments/keys';
import {
  createBell,
  createCelesta,
  createGlockenspiel,
  createKalimba,
  createMarimba,
  createMusicBox,
  createVibraphone
} from './instruments/mallets';
import { createPercussion, type DrumPart, type Percussion, type Table } from './instruments/percussion';
import { seeded } from './instruments/seeded';
import { createCello, createHarp, createPizzicato, createStringEnsemble } from './instruments/strings';
import { createGlass, createSlitBlock, createWoodBar } from './instruments/worldBars';
import { createComb, createPin, createWorks, type Work, type Works } from './instruments/works';
import { createBassClarinet, createClarinet, createFlute, createReedOrgan, createSoftBrass, type Reed } from './instruments/winds';
import {
  isHeld,
  isStruck,
  shareAt,
  volumeOf,
  type Breath,
  type Gesture,
  type HandLayer,
  type HeldLayer,
  type Layer,
  type PadLayer,
  type Palette,
  type Role,
  type StruckLayer
} from './palette';
import { paletteOf } from './palettes';
import { closingLightOf, closingPaletteOf, type ClosingPart } from './palettes/closing';
import { createSpace, type Space } from './space';
import { createStrip, type Passing, type Strip } from './strip';

/**
 * The band. It is told what to play and when (`chapterMusic.ts`), looks up in
 * the palette of the world who plays that and how (`palettes/`), and hands each
 * note to its instruments. Nothing about the song or the colours is decided here.
 */
export type Part = 'lead' | 'memory' | 'bass' | 'figure' | 'bell' | 'pad' | 'heart' | 'brush' | 'jump' | 'cue' | 'bed';
export const PARTS: readonly Part[] = ['lead', 'memory', 'bass', 'figure', 'bell', 'pad', 'heart', 'brush', 'jump', 'cue', 'bed'];
/** How much of each part is let through. For the proofs, which listen to them one by one. */
export type Mix = Partial<Record<Part, number>>;
export type Brush = 'shake' | 'knock' | 'swell';
export type Cue = 'stumble' | 'shield' | 'found';

/** A note of a tune. */
export interface Sung {
  at: number;
  /** What it is worth, in seconds. */
  seconds: number;
  midi: number;
  /** 0..1, from its place in the bar. */
  accent: number;
  /** The first one of its phrase, or the last. */
  begins?: boolean;
  ends?: boolean;
}
/** Everything a world can ask for, so that it can be got ready before the run. */
export interface Pitches {
  lead: readonly number[];
  /** What the memory sings under the player, and what it sings by itself. */
  shadow: readonly number[];
  alone: readonly number[];
  bass: readonly number[];
  figure: readonly number[];
  bell: readonly number[];
  pad: readonly number[];
  /** The last note of its last song. */
  exit?: readonly number[];
}

export interface Voices {
  lead(note: Sung): void;
  /** The song sings by itself. `share`: 1 under the player; from 1.5 on it sings alone. */
  memory(note: Sung, share: number): void;
  /** `first`: on the first beat of a bar. */
  bass(at: number, seconds: number, midi: number, first: boolean): void;
  /** `most`: seconds until the next written silence, where nothing may ring on. */
  figure(at: number, midi: number, most?: number): void;
  /** `far`: there is time for its long echo. */
  bell(at: number, midi: number, level: number, far: boolean, most?: number): void;
  heart(at: number, level: number): void;
  /** A swell ends at `at`: ask for it two beats before. */
  brush(at: number, kind: Brush, level: number): void;
  /** `ground`: he leaves it now; otherwise he is already in the air. */
  jump(at: number, midi: number, ground: boolean, level: number): void;
  cue(at: number, kind: Cue, midi?: number, level?: number): void;
  /**
   * The world answers alone from `at` on, or it is over: the band makes room as
   * its palette says, and is back where it was when the next beat falls.
   */
  answer(at: number, answer: Answer): void;
  /** The last note of the last song. The band stops at `until`; one thing goes on. */
  exit(at: number, until: number, midi: number): void;
  readonly pad: {
    /** `seconds`: until the next chord or the next written silence. */
    chord(at: number, midis: readonly number[], seconds: number): void;
    open(at: number): void;
    /** At once for a written silence; `ringing` for the end of a song. */
    close(at: number, ringing: boolean): void;
  };
  /** The light of the world, 0..1. Cheap to call with every picture. */
  light(now: number, light: number): void;
  tempo(now: number, beatSeconds: number): void;
  /** A written silence: what still rings in the room steps aside. */
  rest(at: number, seconds: number): void;
  /**
   * Whose instruments play whatever is asked for from now on. `part`: in the
   * song that closes the journey, where a world only passes or all are together.
   */
  palette(id: ChapterId, part?: ClosingPart): void;
  /** Small pieces of work, to be done before the run: no instrument has to be made in the middle of it. */
  prepare(id: ChapterId, pitches: Pitches, part?: ClosingPart): Array<() => void>;
  /** Everything that sounds ends at `at`. */
  hush(at: number): void;
  dispose(): void;
}
export interface VoicesOptions {
  mix?: Mix;
  world?: ChapterId;
  /** Which of the palettes of a world, when it has several. */
  variant?: string;
  /** Takes the slow work of the rooms, to do it in a better moment. Without it, it is done at once. */
  later?: (work: () => void) => void;
  /** For the proofs: nobody makes room for the answers. */
  flat?: boolean;
  /** For the proofs: is told every volume that an answer moves, and where it stands otherwise. */
  watch?: (volume: AudioParam, stands: number) => void;
}

/** High notes a little softer: this many semitones halve them. */
const SOFTER_BY = 48;
const PLAIN = 67;
/** The least and the most a written place makes a note lean (`accentAt`). */
const LEANS = [0.76, 1] as const;
/** In beats: from here on a note is long. */
const LONG = 1.45;
/** From this share on nobody sings over the memory. */
const ALONE = 1.5;
/** How long a breath takes to grow, in beats. */
const BREATH = 2;
/** Below this a layer is not there. */
const NOTHING = 0.004;
const LONGEST_PUFF = 0.85;
/** A finger needs this long to come down on what was struck. */
const TOUCHED = 0.012;
/** A tone that dies has died when this is left of it: 66 dB less. */
const GONE = 5e-4;
/** What has no written value sounds as long as its palette says, and never longer than this. */
const FREE = 4;

/** The last thing heard of a world is played like any other. */
type Seat = Role | 'exit';
const partOf: Record<Seat, Part> = {
  exit: 'bell', lead: 'lead', memory: 'memory', bass: 'bass', figure: 'figure', bell: 'bell', heart: 'heart',
  shake: 'brush', knock: 'brush', swell: 'brush', jump: 'jump', stumble: 'cue', shield: 'cue', found: 'cue'
};
const bodyOf = (gesture?: Gesture): Body | undefined =>
  gesture && {
    rest: gesture.rest,
    settle: gesture.settle / 1000,
    swell: gesture.swell ?? 0,
    ...(gesture.attack ? { attack: gesture.attack / 1000 } : {}),
    ...(gesture.trembles === undefined ? {} : { trembles: gesture.trembles === false ? Number.POSITIVE_INFINITY : gesture.trembles / 1000 }),
    ...(gesture.bright ? { bright: gesture.bright } : {})
  };
const airOf = (breath: Breath | false | undefined): Air | false | undefined => {
  if (!breath) return breath;
  const { through: [hertz, q], peak, shape: [rises, settles, stays, goes] } = breath;
  return { hertz, q, peak, stays, rises: rises / 1000, settles: settles / 1000, goes: goes / 1000 };
};
/** Below this touch the edge of a wind is a detail that nobody can tell. */
const SOFT = 0.4;
const reedOf = ({ partials, force }: { partials?: readonly number[]; force?: HeldLayer['force'] }): Reed =>
  ({ partials, plain: force !== undefined && Math.max(...[force].flat() as number[]) <= SOFT });
/** Which tables a hand plays from. */
const TABLES: Record<HandLayer['plays'], Table | Work> = {
  tick: 'tick', lever: 'lever', key: 'key',
  frameDrum: 'all', drumLow: 'low', drumSkin: 'skin', shaker: 'shake', brush: 'brush', knock: 'knock', swell: 'swell', bubble: 'shield', splash: 'splash'
};

/** What a role is asked for, before any layer has made it its own. */
interface Call {
  at: number;
  /** The written value; for what has none, the time it has. */
  seconds: number;
  midi: number;
  level: number;
  accent?: number;
  /** The tune is never uneven. */
  tune?: boolean;
  /** The heart is uneven in loudness, never in time. */
  steady?: boolean;
  begins?: boolean;
  ends?: boolean;
  far?: boolean;
  first?: boolean;
  alone?: boolean;
  /** How deep the breath is, in seconds. */
  grows?: number;
}
type Player = (call: Call) => void;

/** The makers of the instruments. Those that keep tables are made once for the whole band. */
const createStand = (kit: InstrumentKit) => {
  const shared = new Map<string, Prepared>();
  const once = (name: string, make: () => Prepared) => {
    let instrument = shared.get(name);
    if (!instrument) shared.set(name, (instrument = make()));
    return instrument;
  };
  let hands: Percussion | null = null;
  const handsOf = () => (hands ??= createPercussion(kit));
  let works: Works | null = null;
  const worksOf = () => (works ??= createWorks(kit));
  return {
    hands: handsOf,
    works: worksOf,
    /** Computes one of the tables of either. */
    table(name: Table | Work) {
      if (name === 'tick' || name === 'lever' || name === 'key') worksOf().steps[name]();
      else handsOf().steps[name]();
    },
    /** Whoever blows or bows has his own breath: a new one for each layer. */
    held(name: HeldLayer['plays'], reed: Reed = {}): Prepared {
      switch (name) {
        case 'clarinet': return createClarinet(kit, reed);
        case 'bassClarinet': return createBassClarinet(kit, reed);
        case 'flute': return createFlute(kit, reed);
        case 'brass': return createSoftBrass(kit);
        case 'organ': return once(`${name} ${reed.partials ?? ''}`, () => createReedOrgan(kit, reed));
        case 'cello': return createCello(kit);
        case 'sub': return createSub(kit);
      }
    },
    struck({ plays, motor, third = 'major' }: StruckLayer): Prepared {
      switch (plays) {
        case 'kalimba': return once(plays, () => createKalimba(kit));
        case 'marimba': return once(plays, () => createMarimba(kit));
        case 'vibraphone':
          return once(`${plays} ${motor?.join(' ') ?? ''}`, () => createVibraphone(kit, motor && { hz: motor[0], depth: motor[1] }));
        case 'musicBox': return once(plays, () => createMusicBox(kit));
        case 'celesta': return once(plays, () => createCelesta(kit));
        case 'glockenspiel': return once(plays, () => createGlockenspiel(kit));
        case 'bell': return once(`${plays} ${third}`, () => createBell(kit, third));
        case 'pizzicato': return once(plays, () => createPizzicato(kit));
        case 'harp': return once(plays, () => createHarp(kit));
        case 'piano': return once(plays, () => createFeltPiano(kit));
        case 'glass': return once(plays, () => createGlass(kit));
        case 'woodBar': return once(plays, () => createWoodBar(kit));
        case 'slitBlock': return once(plays, () => createSlitBlock(kit));
        case 'comb': return once(plays, () => createComb(kit));
        case 'pin': return once(plays, () => createPin(kit));
      }
    }
  };
};
type Stand = ReturnType<typeof createStand>;

/** The band of one world. Its players are seated the first time they are asked for something. */
const createBand = (kit: InstrumentKit, space: Space, stand: Stand, palette: Palette, mix: Mix, { flat = false, watch }: VoicesOptions) => {
  const { context } = kit;
  const next = seeded(0x51c7);
  let beat = 0.5;
  let light = 0;

  const strips: Strip[] = [];
  const room = palette.answer && !flat ? createAnswerRoom(context, palette.answer) : null;
  /** `answers`: dB it moves while the world answers. */
  const stripOf = (layer: Parameters<typeof createStrip>[3], part: Part, answers = 0) => {
    const strip = createStrip(kit, space, palette, layer, (mix[part] ?? 1) * volumeOf(palette), light);
    if (strip.light) strips.push(strip);
    if (room && answers) {
      for (const [volume, stands] of strip.volumes) {
        room.add(volume, stands, 10 ** (answers / 20));
        watch?.(volume, stands);
      }
    }
    return strip;
  };
  const answersOf = (role: Seat | 'pad', { answers }: { answers?: number }) =>
    answers ?? (palette.answer?.by as Partial<Record<Seat | 'pad', number>> | undefined)?.[role];

  /** Pure tones, struck together, each dying at its own time. */
  const tones = (layer: Extract<Layer, { plays: 'tones' }>): Instrument => (to, { at, seconds, midi, level }) => {
    const start = kit.soon(at);
    for (const [ratio, gain, attack, end] of layer.tones) {
      const hertz = (layer.hertz ?? midiToHz(midi)) * ratio;
      if (hertz > context.sampleRate * 0.42) continue;
      const lasts = Math.min(seconds, end / 1000);
      const source = context.createOscillator();
      const envelope = shut(context);
      source.frequency.value = hertz;
      const top = level * gain;
      envelope.gain.setValueAtTime(top * GONE, start);
      envelope.gain.exponentialRampToValueAtTime(top, start + Math.min(attack / 1000, lasts * 0.5));
      envelope.gain.exponentialRampToValueAtTime(top * GONE, start + lasts);
      source.connect(envelope).connect(to);
      kit.run(source, start, start + lasts + 0.01, [envelope]);
    }
  };
  /** A puff of the one noise everybody shares. */
  const air = ({ air: [hertz, q, gain, attack, end] }: Extract<Layer, { plays: 'air' }>): Instrument => {
    // Its own chance: a tune with air in it, caught or missed, does not move the hands of the band.
    const breaths = seeded(Math.round(hertz));
    return (to, { at, seconds, level }) => {
      const start = kit.soon(at);
      const lasts = Math.max(0.012, Math.min(end / 1000, seconds * LONGEST_PUFF));
      const source = context.createBufferSource();
      const band = context.createBiquadFilter();
      const envelope = shut(context);
      source.buffer = kit.noise;
      source.loop = true;
      // The noise always starts at its beginning: another speed is another breath.
      source.playbackRate.value = 1 + 0.18 * breaths();
      band.type = 'bandpass';
      band.frequency.value = hertz;
      band.Q.value = q;
      const top = level * gain;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(top, start + Math.min(attack / 1000, lasts * 0.5));
      envelope.gain.exponentialRampToValueAtTime(top * GONE, start + lasts);
      source.connect(band).connect(envelope).connect(to);
      kit.run(source, start, start + lasts + 0.01, [band, envelope]);
    };
  };
  /**
   * A finger on what still rings: the note goes through a volume of its own.
   * Two of them take turns, so that no note is let go by the next.
   */
  const fingersOf = (side: Strip, { rest, settle }: Pick<Gesture, 'rest' | 'settle'>): Strip => {
    const ways = [0, 1].map(() => kit.keep(context.createGain()));
    let turn = 0;
    return {
      ...side,
      enter(note) {
        const volume = ways[(turn = 1 - turn)];
        const start = kit.soon(note.at);
        volume.disconnect();
        volume.connect(side.enter(note));
        volume.gain.setValueAtTime(1, start);
        volume.gain.setTargetAtTime(rest, start + TOUCHED, settle / 1000);
        return volume;
      }
    };
  };
  const hand = ({ plays }: Pick<HandLayer, 'plays'>) => (to: AudioNode, at: number, level: number, { grows = 1, level: firm }: Call) => {
    if (plays === 'tick' || plays === 'lever') return stand.works()[plays](to, at, level);
    if (plays === 'key') return stand.works().key(to, at, level, grows);
    const hands = stand.hands();
    const drum: DrumPart | null = plays === 'frameDrum' ? 'all' : plays === 'drumLow' ? 'low' : plays === 'drumSkin' ? 'skin' : null;
    if (drum) hands.heart(to, at, level, firm, drum);
    else if (plays === 'swell') hands.swell(to, at, level, grows);
    else if (plays === 'splash') hands.splash(to, at, level);
    else if (plays === 'bubble') hands.shield(to, at, level);
    else if (plays === 'shaker') hands.shake(to, at, level);
    else if (plays === 'brush') hands.brush(to, at, level);
    else hands.knock(to, at, level);
  };

  const seat = (role: Seat, layer: Layer): { play: Player; prepare(midi: number): void } => {
    const share = mix[partOf[role]] ?? 1;
    const touched = isStruck(layer) && layer.touched;
    const sides = (layer.swings ? [1, -1] : [1]).map((side) => {
      const strip = stripOf({ ...layer, pan: (layer.pan ?? 0) * side }, partOf[role], answersOf(role, layer));
      return touched ? fingersOf(strip, touched) : strip;
    });
    const body = isHeld(layer) ? bodyOf(layer.body) : undefined;
    const inner = isHeld(layer) && layer.breath ? (layer.breath.inner ?? 1) : 1;
    const breath = isHeld(layer) ? airOf(layer.breath) : undefined;
    const pitched = isHeld(layer) ? stand.held(layer.plays, reedOf(layer)) : isStruck(layer) ? stand.struck(layer) : null;
    const instrument = pitched ?? (layer.plays === 'tones' ? tones(layer) : layer.plays === 'air' ? air(layer) : null);
    const up = 12 * (layer.octave ?? 0);
    const cry = layer.plays === 'cry' ? stand.hands().cry(layer) : null;
    const struck: ReturnType<typeof hand> | null = instrument ? null
      : cry ? (to, at, level, { midi, first = false }) => cry.play(to, at, level, midi + up, first)
      : layer.plays === 'fall' ? (to, at, level, call) => {
        for (const [who, after, part] of layer.falls) hand({ plays: who })(to, at + after / 1000, level * part, call);
      } : hand(layer as HandLayer);
    const rings = isStruck(layer) && layer.rings ? layer.rings / 1000 : Number.POSITIVE_INFINITY;
    const { force } = layer;
    let turn = 0;

    const play: Player = (call) => {
      const { tune = false, steady = false, alone = false, first = false, begins = true, ends = false, far = false, accent } = call;
      const long = call.seconds >= LONG * beat;
      const here = shareAt(layer.light, light);
      // Chance and people are asked in every case, so that the same song has always the same hands.
      const [uneven, slow] = tune ? [0, 0] : [palette.loose.level * next(), (palette.loose.late / 2000) * (1 + next())];
      const absent =
        (layer.only === 'long' && !long) ||
        (layer.only === 'bar' && !first) ||
        (layer.only === 'shadow' && alone) ||
        (layer.only === 'alone' && !alone) ||
        (layer.keys && !layer.keys.includes(call.midi % 12)) ||
        (layer.odds !== undefined && (next() + 1) / 2 > layer.odds);
      if (absent || here < NOTHING || !share) return;

      const late = steady ? 0 : slow;
      const at = call.at + late + (layer.after ?? 0) * beat;
      const seconds = Math.min(rings, call.seconds - late);
      const level = layer.level * here * call.level * (1 + uneven);
      const strip = sides[(turn = (turn + 1) % sides.length)];
      const to = strip.enter({ at, seconds, long, ends, far } satisfies Passing);
      if (struck) return struck(to, at, level, call);
      const lean = accent === undefined ? 1 : Math.min(1, Math.max(0, (accent - LEANS[0]) / (LEANS[1] - LEANS[0])));
      const hard = force === undefined || typeof force === 'number' ? force : force[0] + (force[1] - force[0]) * lean;
      const air = breath && (begins || ends || inner === 1 ? breath : { ...breath, peak: breath.peak * inner });
      instrument?.(to, { at, seconds, midi: call.midi + up, level, accent, force: hard, body, air });
    };
    return {
      play,
      prepare: (midi) => (cry ? cry.prepare() : pitched?.prepare?.([midi + up]))
    };
  };

  const layersOf = (role: Seat): readonly Layer[] => (role === 'exit' ? (palette.exit ? [palette.exit.layer] : []) : palette[role]);
  const seats = new Map<Seat, Array<ReturnType<typeof seat>>>();
  const seatsOf = (role: Seat) => {
    let players = seats.get(role);
    if (!players) seats.set(role, (players = layersOf(role).map((layer) => seat(role, layer))));
    return players;
  };

  /** Pad and beds: they stay for as long as the world lasts. */
  interface Standing {
    light(now: number, light: number): void;
    chord(at: number, midis: readonly number[], seconds: number): void;
    open(at: number): void;
    close(at: number, how: Closing): void;
    hush(): void;
    dispose(): void;
    prepare?(midis: readonly number[]): void;
  }
  const dips: AudioParam[] = [];
  const nothing = () => undefined;
  const holder = (layer: PadLayer): Standing => {
    const strip = stripOf(layer, 'pad', answersOf('pad', layer));
    // Two hands on its volume: the light, and the tune in front of it.
    const dip = kit.keep(context.createGain());
    const lit = kit.keep(context.createGain());
    lit.gain.value = shareAt(layer.light, light);
    lit.connect(dip).connect(strip.inlet);
    dips.push(dip.gain);
    let shown = lit.gain.value;
    const follow = (now: number, value: number) => {
      const share = shareAt(layer.light, value);
      if (Math.abs(share - shown) < 0.01) return;
      shown = share;
      lit.gain.setTargetAtTime(share, now, 0.4);
    };
    const up = 12 * (layer.octave ?? 0);
    const higher = (midis: readonly number[]) => (up ? midis.map((midi) => midi + up) : midis);
    const { opens, closes, tone, seats: places } = layer;
    const manner = {
      ...(opens === undefined ? {} : { opens: opens / 1000 }),
      ...(closes === undefined ? {} : { closes: closes / 1000 }),
      ...(tone ? { tone } : {}),
      ...(places ? { seats: places } : {})
    };
    if (layer.plays === 'analogue') {
      const pad = createPad(kit, lit, layer.level, manner);
      return {
        light(now, value) {
          follow(now, value);
          pad.brightness(now, value);
        },
        chord: (at, midis) => pad.chord(at, higher(midis)),
        open: pad.open,
        close: pad.close,
        hush: nothing,
        dispose: pad.dispose
      };
    }
    if (layer.plays === 'strings') {
      const strings = createStringEnsemble(kit, lit, layer.level, manner);
      return {
        light(now, value) {
          follow(now, value);
          strings.light(now, value);
        },
        chord: (at, midis) => strings.chord(at, higher(midis)),
        open: strings.open,
        close: strings.close,
        hush: strings.hush,
        dispose: strings.dispose,
        prepare: (midis) => strings.prepare(higher(midis))
      };
    }
    const instrument = stand.held(layer.plays, reedOf(layer));
    const body = bodyOf(layer.body);
    const air = airOf(layer.breath);
    const voices = layer.voices;
    return {
      light: follow,
      chord(at, midis, seconds) {
        if (shareAt(layer.light, light) < NOTHING) return;
        higher(midis).forEach((midi, index) => {
          if (voices && !voices.includes(index)) return;
          const force = typeof layer.force === 'number' ? layer.force : undefined;
          instrument(lit, { at, seconds, midi, level: layer.level, force, body, air });
        });
      },
      open: nothing,
      close: nothing,
      hush: nothing,
      dispose: nothing,
      prepare: instrument.prepare && ((midis) => instrument.prepare?.(higher(midis)))
    };
  };
  let standing: Standing[] | null = null;
  const standingOf = () => (standing ??= palette.pad.map(holder));
  let beds: Array<{ bed: Bed; layer: Palette['beds'][number]; shown: number }> | null = null;
  /** On its feet: its beds are heard. */
  let awake = false;
  const bedsOf = () =>
    (beds ??= palette.beds.map((layer) => {
      const { inlet } = stripOf(layer, 'bed');
      if (layer.plays === 'dust') return { bed: createDust(kit, inlet), layer, shown: 0 };
      const bed = createAir(kit, inlet, layer.plays);
      bed.tune(context.currentTime, layer.sings ?? 60);
      return { bed, layer, shown: 0 };
    }));
  const makeBeds = (now: number) => {
    if (!beds || (mix.bed ?? 1) === 0) return;
    for (const item of beds) {
      const share = awake ? item.layer.level * shareAt(item.layer.light, light) : 0;
      if (Math.abs(share - item.shown) < item.layer.level * 0.02) continue;
      item.shown = share;
      // A world that is left takes its weather with it.
      item.bed.level(now, share, awake ? 2 : 0.6);
    }
  };

  return {
    play(role: Seat, call: Call) {
      for (const { play } of seatsOf(role)) play(call);
    },
    answer(at: number, answer: Answer) {
      room?.move(at, answer);
    },
    exit(at: number, until: number, midi: number) {
      const seconds = until - at + (palette.exit?.after ?? 0) / 1000;
      for (const { play } of seatsOf('exit')) play({ at, seconds, midi, level: 1, steady: true, ends: true, far: true });
    },
    /** The song is over and its last chord with it, instead of dying away. */
    cuts: palette.exit?.cuts === true,
    pad: {
      chord(at: number, midis: readonly number[], seconds: number) {
        for (const one of standingOf()) one.chord(at, midis, seconds);
      },
      open(at: number) {
        for (const one of standingOf()) one.open(at);
      },
      close(at: number, how: Closing) {
        for (const one of standing ?? []) one.close(at, how);
      },
      /** The tune is in front: the pad takes one step back, and returns when it is over. */
      dip(at: number, seconds: number) {
        if (!palette.dips) return;
        for (const gain of dips) {
          gain.cancelScheduledValues(at);
          gain.setTargetAtTime(10 ** (-palette.dips.by / 20), at, 0.03);
          gain.setTargetAtTime(1, at + seconds + 0.01, palette.dips.back / 1000);
        }
      }
    },
    light(now: number, value: number) {
      light = value;
      for (const strip of strips) strip.light?.(now, value);
      for (const one of standing ?? []) one.light(now, value);
      makeBeds(now);
    },
    tempo(beatSeconds: number) {
      beat = beatSeconds;
    },
    stands(now: number, up: boolean) {
      awake = up;
      if (up) bedsOf();
      makeBeds(now);
    },
    prepare(pitches: Pitches): Array<() => void> {
      const work: Array<() => void> = [];
      const { heart, shake, knock, swell, stumble, shield } = palette;
      const table = ({ plays }: { plays: string }) => TABLES[plays as HandLayer['plays']];
      const roles: Array<[Seat, readonly number[]]> = [
        ['jump', [PLAIN]], ['lead', pitches.lead], ['memory', []], ['bass', pitches.bass], ['figure', pitches.figure],
        ['bell', pitches.bell], ['found', pitches.bell], ['exit', pitches.exit ?? []], ['heart', []], ['shake', []], ['knock', []],
        ['swell', []], ['stumble', []], ['shield', []]
      ];
      for (const [role, midis] of roles) {
        work.push(() => {
          seatsOf(role);
        });
        layersOf(role).forEach(({ only }, index) => {
          const { shadow, alone } = pitches;
          const remembered = only === 'shadow' ? shadow : only === 'alone' ? alone : [...shadow, ...alone];
          for (const midi of role === 'memory' ? remembered : midis) work.push(() => seatsOf(role)[index].prepare(midi));
        });
      }
      const played = new Set([heart, shake, knock, swell, stumble, shield].flat()
        .flatMap((layer) => (layer.plays === 'fall' ? layer.falls.map(([plays]) => table({ plays })) : table(layer))));
      for (const table of played) if (table) work.push(() => stand.table(table));
      work.push(() => {
        standingOf();
      });
      palette.pad.forEach((_, index) => {
        for (const midi of pitches.pad) work.push(() => standingOf()[index].prepare?.([midi]));
      });
      palette.beds.forEach((_, index) => work.push(() => bedsOf()[index].bed.prepare?.()));
      return work;
    },
    hush(at: number) {
      room?.rest(at);
      for (const one of standing ?? []) one.hush();
    },
    dispose() {
      room?.rest(context.currentTime);
      for (const one of standing ?? []) one.dispose();
      for (const { bed } of beds ?? []) bed.dispose();
    }
  };
};
type Band = ReturnType<typeof createBand>;

export const createVoices = (
  context: BaseAudioContext,
  destination: AudioNode,
  options: VoicesOptions = {}
): Voices => {
  const { mix = {}, world = 'wounded-planet', variant, later } = options;
  const kit = createInstrumentKit(context);
  const space = createSpace(context, destination, later, paletteOf(world, variant).warm);
  const stand = createStand(kit);
  const bands = new Map<string, Band>();
  let beat = 0.5;
  let light = 0;
  /** In the last song every world has a small band, and a light of its own. */
  const bandOf = (id: ChapterId, part?: ClosingPart) => {
    const name = part ? `${id} ${part}` : id;
    let band = bands.get(name);
    if (!band) {
      const made = createBand(kit, space, stand, part ? closingPaletteOf(id, part, variant) : paletteOf(id, variant), mix, options);
      const most = part ? closingLightOf(id, part) : 1;
      band = most === 1 ? made : { ...made, light: (now, value) => made.light(now, value * most) };
      bands.set(name, band);
      band.tempo(beat);
      band.light(context.currentTime, light);
    }
    return band;
  };
  let band = bandOf(world);
  /** Who holds the chord: a world that leaves lets it go when the next one takes it. */
  let holding: Band | null = null;
  /** The last note of all is sounding. */
  let leaving = false;
  const lean = (midi: number) => 2 ** ((PLAIN - midi) / SOFTER_BY);
  const sung = ({ at, seconds, midi, accent, begins, ends }: Sung, share: number): Call =>
    ({ at, seconds, midi, accent, begins, ends, level: share * accent * lean(midi) });

  return {
    lead(note) {
      band.play('lead', { ...sung(note, 1), tune: true });
      band.pad.dip(note.at, note.seconds);
      stand.hands().yields(note.at);
    },
    memory(note, share) {
      band.play('memory', { ...sung(note, share), alone: share >= ALONE });
    },
    bass(at, seconds, midi, first) {
      band.play('bass', { at, seconds, midi, level: 1, first });
    },
    figure(at, midi, most = FREE) {
      band.play('figure', { at, seconds: most, midi, level: 1 });
    },
    bell(at, midi, level, far, most = FREE) {
      band.play('bell', { at, seconds: most, midi, level, far });
    },
    heart(at, level) {
      band.play('heart', { at, seconds: beat, midi: PLAIN, level, steady: true });
    },
    brush(at, kind, level) {
      band.play(kind, { at, seconds: beat, midi: PLAIN, level, grows: BREATH * beat, steady: kind === 'swell' });
    },
    jump(at, midi, ground, level) {
      // Like the tune, it asks nobody's chance: whoever jumps more has the same band.
      band.play('jump', { at, seconds: FREE, midi, level, first: ground, tune: true, steady: true });
    },
    cue(at, kind, midi = PLAIN, level = 1) {
      if (kind === 'stumble') stand.hands().stifle(at);
      band.play(kind, { at, seconds: FREE, midi, level, far: kind === 'found', steady: true });
    },
    answer(at, answer) {
      band.answer(at, answer);
    },
    exit(at, until, midi) {
      leaving = true;
      band.exit(at, until, midi);
    },
    pad: {
      chord(at, midis, seconds) {
        leaving = false;
        if (holding && holding !== band) {
          holding.pad.close(at, 'leaves');
          band.pad.chord(at, midis, seconds);
          band.pad.open(at);
        } else band.pad.chord(at, midis, seconds);
        holding = band;
      },
      open(at) {
        band.pad.open(at);
      },
      close(at, ringing) {
        const last = holding ?? band;
        last.pad.close(at, !ringing ? 'cut' : leaving && last.cuts ? 'stops' : 'rings');
        leaving = false;
      }
    },
    light(now, value) {
      light = value;
      band.light(now, value);
    },
    tempo(now, beatSeconds) {
      beat = beatSeconds;
      space.tempo(now, beatSeconds);
      band.tempo(beatSeconds);
    },
    rest: space.rest,
    palette(id, part) {
      const now = context.currentTime;
      const before = band;
      band = bandOf(id, part);
      if (band === before) return;
      band.tempo(beat);
      band.light(now, light);
      before.answer(now, 'over');
      before.stands(now, false);
      band.stands(now, true);
    },
    prepare(id, pitches, part) {
      return [
        ...bandOf(id, part).prepare(pitches),
        () => {
          if (bandOf(id, part) === band) band.stands(context.currentTime, true);
        }
      ];
    },
    hush(at) {
      kit.hush(at);
      for (const one of bands.values()) one.hush(at);
    },
    dispose() {
      for (const one of bands.values()) one.dispose();
      bands.clear();
      kit.dispose();
      space.dispose();
    }
  };
};
