import type { ChapterId, ChapterMusic, SongMemory, Sounding, WrittenPhrase, WrittenScore } from '../contracts';
import { midiOf, phraseBeats } from '../game/notation';
import { endingOf } from '../scores/fourSongs';
import type { HeadMemory } from '../scores/songMemory';
import { voicingOf } from '../scores/band';
import {
  accentAt,
  chordAt,
  heartLevel,
  isRest,
  pitchesOf,
  placeInEnding,
  placeInSong,
  playersDue,
  plays,
  STEPS_PER_BEAT,
  strokesAt,
  untilRest,
  type Place
} from './arrangement';
import type { Answer } from './answerRoom';
import type { ClosingPart } from './palettes/closing';
import { secondsUntil } from './stumble';
import { createVoices, type VoicesOptions } from './voices';

/**
 * Plays one world's song on the app's one AudioContext. The picture leads: the
 * simulation says which beat it is, and everything, tune and accompaniment, is
 * placed on the audio clock by the same line, `at(beat)`. If a phone hitches,
 * the song waits for the hero instead of drifting away from him.
 *
 * Which notes sound is decided by the player (`note`), by what he has put into
 * the song (`phrase`, `finale`) and by the chords written under it.
 */
const LOOKAHEAD = 0.16;
/** The brushes breathe in for this long before a new part, in beats. */
const BREATH = 2;
/** How loud the memory sings: under the player, in Chomper's rounds, filling a gap at the end, beside him there, alone. */
const UNDER = 1;
const ROUNDS = 1.7;
const FILLING = 2;
const SHADOW = 1.1;
const ALONE = 3;
/** Some phones say a sound this much after it is asked for; heads are touched earlier than that. */
const MOST_LATENCY = 0.08;

/** The limiter at the way out looks this far ahead, in every browser. The grid counts it in. */
export const ENGINE_DELAY = 0.006;
/** The band gets ready in slices of about this many ms, so that no picture waits for it. */
const SLICE_MS = 6;
/** Seconds from a pause until whatever still sounds behind the closed door is cut. */
const CUT = 0.18;
/** Being ready for a shield is a smaller piece of news than having found something. */
const SMALL_NEWS = 0.6;
/** A jump while the world answers, or where a silence is written. */
const TIPTOE = 0.6;

export interface MusicOptions extends Pick<VoicesOptions, 'mix' | 'variant' | 'watch' | 'flat'> {
  /** The band is ready when this returns, however long it takes. For the proofs. */
  atOnce?: boolean;
}

type Remembering = SongMemory & Partial<HeadMemory>;

export const createChapterMusic = (
  score: WrittenScore,
  context: BaseAudioContext,
  destination: AudioNode,
  { atOnce = false, ...asked }: MusicOptions = {}
): ChapterMusic => {
  // The band brings its own limiter; this only opens and closes the door.
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(destination);
  /** Everything that has to be computed before it can sound. */
  const chores: Array<() => void> = [];
  const voices = createVoices(context, master, {
    ...asked, world: score.chapter, ...(atOnce ? {} : { later: (work) => chores.push(work) })
  });

  interface Waiting extends Sounding {
    voice: 'lead' | 'memory';
    share: number;
  }
  /** Notes that are known but too far ahead to hand over to the audio clock. */
  const waiting: Waiting[] = [];
  const parts = endingOf(score);
  const length = phraseBeats(score);
  const goesRound = score.chapter === 'chomper';

  let sounding = false;
  /** The way out stays shut until here: what a pause cut has to be gone. */
  let cutAt = 0;
  let nextStep = 0;
  let offset = 0;
  let latency = 0;
  let steady = false;
  /** One line places every sound: `at(beat)`. Set by `frame`. */
  let here = 0;
  let beatsNow = 0;
  const beatSeconds = 60 / score.bpm;
  let songStart = Number.POSITIVE_INFINITY;
  /** A song that has been announced and waits for the clock to come to it. */
  let nextSong = Number.POSITIVE_INFINITY;
  /** Pictures seen since it was announced. */
  let pictures = 0;
  let endingStart = Number.POSITIVE_INFINITY;
  let memory: Remembering | null = null;
  let answer: WrittenPhrase | null = null;
  /** What the pad is holding: a chord that began in a rest waits for its end. */
  let padChord = -1;
  let padOpen = false;
  /** Whether the world is answering, as far as the band has been told. */
  let answering: Answer = 'over';
  /** Players of the band that have come in, and at which entry the last one did. */
  let players = 0;
  let joinedAt = -1;
  let light = 0;
  /** Jumps from the ground in this run: two on one voice of the chord, two on the next. */
  let jumps = 0;
  /** Where the last one turned: in the air he goes on from there. */
  let leapt = 0;
  /** Whose instruments are playing: the closing song passes through all four worlds. */
  let wearing: string = score.chapter;
  /** The last note he sang: a pause in the middle of it does not take it away. */
  let singing: Waiting | null = null;
  /** A stumble slows the clock down for less than a second: `at` knows how it comes back. */
  let speed = 1;
  const at = (beat: number) => here + secondsUntil((beat - beatsNow) * beatSeconds, speed);
  /** A value is as long as the way from its beat to its end, slow moments and all. */
  const lasting = (from: number, beats: number) => at(from + beats) - at(from);

  // The world's own notes first; then the first phrase of each world that visits the ending.
  const home = parts[parts.length - 1];
  const last = home.phrase.notes[home.phrase.notes.length - 1];
  const exit = [midiOf(home.score, last.step)];
  chores.push(...voices.prepare(score.chapter, { ...pitchesOf(score), ...(goesRound ? {} : { exit }) }));
  if (goesRound) {
    for (const part of parts) {
      chores.push(...voices.prepare(part.score.chapter, {
        ...pitchesOf({ ...part.score, phrases: { only: part.phrase } }), ...(part === home ? { exit } : {})
      }, part === home ? 'gathers' : 'passes'));
    }
  }
  let slice = 0;
  const work = () => {
    slice = 0;
    const from = performance.now();
    while (chores.length && (atOnce || performance.now() - from < SLICE_MS)) chores.shift()?.();
    if (chores.length) slice = setTimeout(work) as unknown as number;
  };
  if (atOnce) work();
  else slice = setTimeout(work) as unknown as number;

  const sound = (note: Waiting) => {
    const { voice, share, beat, beats, midi } = note;
    // Songs and endings start on a bar line; in the four songs the bar changes.
    const ending = beat >= endingStart ? placeInEnding(parts, beat - endingStart) : null;
    const accent = ending ? accentAt(ending.at % ending.score.meter, beats) : accentAt(beat % score.meter, beats);
    const place = placeOf(beat);
    const heads = place?.phrase.notes ?? [];
    const begins = place !== null && place.at < heads[0].at + 0.01;
    const ends = place !== null && place.at > heads[heads.length - 1].at - 0.01;
    const sung = { at: at(beat), seconds: lasting(beat, beats), midi, accent, begins, ends };
    if (voice === 'lead') {
      singing = note;
      voices.lead(sung);
    } else voices.memory(sung, share);
  };
  const wear = (id: ChapterId, part?: ClosingPart) => {
    const who = part ? `${id} ${part}` : id;
    if (who === wearing) return;
    wearing = who;
    voices.palette(id, part);
  };
  /** By the event in the score, never by the clock: every answer, in every lap. */
  const hearAnswer = (start: number, next: Answer) => {
    if (next === answering) return;
    answering = next;
    voices.answer(start, next);
  };
  /** Back to the heart alone, until the next `begin`. */
  const forget = () => {
    hearAnswer(context.currentTime, 'over');
    songStart = Number.POSITIVE_INFINITY;
    endingStart = Number.POSITIVE_INFINITY;
    waiting.length = 0;
    answer = null;
    singing = null;
    padChord = joinedAt = -1;
    players = jumps = 0;
    wear(score.chapter);
  };
  /** After a pause: what is left of the note that was cut, if it is worth hearing. */
  const takeUp = (beats: number) => {
    if (!singing || beats < singing.beat - 0.5) return;
    const beat = Math.max(singing.beat, beats);
    const left = singing.beat + singing.beats - beat;
    if (left >= 0.25) sound({ ...singing, beat, beats: left });
  };
  const closePad = (start: number, ringing: boolean) => {
    if (!padOpen) return;
    padOpen = false;
    voices.pad.close(start, ringing);
  };

  /** Phrases kept whole; in the encounter, heads that have come back. */
  const gathered = () => {
    if (!memory) return 0;
    if (!goesRound) return memory.keptCount;
    const { M } = score.phrases;
    return M.notes.filter((_, index) => memory?.hasHead?.(M, index)).length;
  };

  const placeOf = (beat: number): Place | null => {
    if (beat >= endingStart) return placeInEnding(parts, beat - endingStart);
    return beat >= songStart ? placeInSong(score, beat - songStart, answer) : null;
  };

  /** How deep the brushes breathe in towards that beat: 0 if no part begins there. */
  const breathInto = (beat: number) => {
    if (beat === endingStart) return 0.9;
    if (beat > endingStart) return goesRound && parts.some(({ from }) => from === beat - endingStart) ? 0.5 : 0;
    // The first swell comes out of the empty bar, before anything has sounded.
    if (beat === songStart) return 0.4;
    if (beat < songStart || (beat - songStart) % length) return 0;
    // In the encounter it is his breath, before each round.
    if (goesRound) return 0.35;
    const entry = (beat - songStart) / length;
    return score.form[entry] && score.form[entry - 1] === 'R' ? 0.5 + 0.4 * light : 0;
  };

  /** One at a time, when a phrase begins; nobody leaves before the song is over. */
  const letIn = (entry: number) => {
    if (entry === joinedAt) return;
    // Where sound begins in the middle of a song, those before it are already there.
    const more = joinedAt < 0 ? entry + 1 : 1;
    joinedAt = entry;
    players = Math.min(players + more, Math.max(players, playersDue(score, gathered(), light, entry)));
  };

  /** Everything that is not a tune, a quarter of a beat at a time. */
  const accompany = (step: number) => {
    const beat = step / STEPS_PER_BEAT;
    const start = at(beat);
    const whole = step % STEPS_PER_BEAT === 0;
    const ending = beat >= endingStart;
    const place = placeOf(beat);
    hearAnswer(start, place?.answering ? (place.open ? 'open' : 'sung') : 'over');

    // The swell needs time to grow, so it is asked for well before its beat.
    const breath = whole ? breathInto(beat + BREATH) : 0;
    const clear = !place || (!isRest(place.phrase, place.at) && untilRest(place.score, place.phrase, place.at) >= BREATH);
    if (breath && clear) voices.brush(at(beat + BREATH), 'swell', breath);

    if (!place) {
      // Before the song, between it and its ending, and after: the heart alone.
      const origin = ending ? endingStart : Number.isFinite(songStart) ? songStart : 0;
      const inBar = (((beat - origin) % score.meter) + score.meter) % score.meter;
      if (whole) voices.heart(start, heartLevel(inBar, score.meter));
      // The last chord of a song dies away; only a written silence cuts.
      closePad(start, true);
      return;
    }

    const { score: written, phrase, at: inside, entry } = place;
    if (ending && goesRound) wear(written.chapter, entry === parts.length - 1 ? 'gathers' : 'passes');
    else wear(written.chapter);
    if (ending) players = Number.POSITIVE_INFINITY;
    else letIn(entry);

    // Whatever rings is damped where a silence is written.
    const silence = Math.min(...phrase.rests.filter((rest) => rest > inside)) - inside;
    const most = Number.isFinite(silence) ? lasting(beat, silence) : undefined;
    for (const stroke of strokesAt(place, players, light)) {
      if (stroke.role === 'heart') voices.heart(start, stroke.level);
      else if (stroke.role === 'bass') voices.bass(start, lasting(beat, stroke.beats), stroke.midi, inside % written.meter === 0);
      else if (stroke.role === 'figure') voices.figure(start, stroke.midi, most);
      else if (stroke.role === 'bell') voices.bell(start, stroke.midi, 0.8, stroke.far, most);
      else voices.brush(start, stroke.role, stroke.level);
    }

    if (isRest(phrase, inside)) {
      closePad(start, false);
      if (whole) {
        // One silence after another is one long silence.
        let beats = 1;
        while (isRest(phrase, inside + beats)) beats += 1;
        if (!inside || !isRest(phrase, inside - 1)) voices.rest(start, lasting(beat, beats));
      }
    } else if (plays(written, players, 'pad')) {
      const chord = chordAt(written, phrase, inside);
      const chordStart = beat - (inside - chord.from);
      if (padChord !== chordStart) {
        const left = Math.min(chord.to - inside, untilRest(written, phrase, inside));
        voices.pad.chord(start, voicingOf(written, chord.degree).pad, lasting(beat, left));
      }
      padChord = chordStart;
      if (!padOpen) voices.pad.open(start);
      padOpen = true;
    }

    if (inside === 0 && !ending && goesRound) repeatWhatCameBack(beat);
    if (ending && entry === parts.length - 1 && inside === written.meter) {
      // Home: the last bar opens like a small harp. Quietly: it falls together with the tune, and in most worlds with its last note.
      [0, 2, 4, 7].forEach((rung, index) =>
        voices.bell(start + index * 0.05, midiOf(written, rung) + 12, 0.65, index === 3)
      );
    }
    if (ending && entry === parts.length - 1 && inside === last.at) voices.exit(start, at(beat + last.beats), exit[0]);
  };

  const sing = (phrase: WrittenPhrase, start: number, midiShift: number, share: number, only?: (index: number) => boolean) => {
    phrase.notes.forEach((note, index) => {
      if (only && !only(index)) return;
      waiting.push({
        beat: start + note.at, beats: note.beats, midi: midiOf(score, note.step) + midiShift, voice: 'memory', share
      });
    });
  };
  /** The encounter has no phrases to tell apart: each round sings what there is. */
  const repeatWhatCameBack = (beat: number) => {
    if (Number.isFinite(endingStart)) return;
    const { M } = score.phrases;
    sing(M, beat, 0, ROUNDS, (index) => memory?.hasHead?.(M, index) === true);
  };

  /**
   * Hands over what is due soon and begins before `until`. Values end on time
   * even if a hitch ate their start.
   */
  const flush = (now: number, until = Number.POSITIVE_INFINITY) => {
    const isDue = ({ beat }: Waiting) => beat < until && at(beat) <= now + LOOKAHEAD;
    const due = waiting.filter(isDue);
    if (!due.length) return;
    waiting.splice(0, waiting.length, ...waiting.filter((note) => !isDue(note)));
    due.sort((a, b) => a.beat - b.beat);
    for (const note of due) if (note.beat + note.beats > beatsNow + 0.1) sound(note);
  };

  return {
    frame({ time, beats, tempo, light: lightNow }) {
      const now = context.currentTime;
      const drift = now - time - offset;
      if (!steady || Math.abs(drift) > 0.09) offset = now - time;
      else offset += drift * 0.04;
      const { outputLatency = 0 } = context as Partial<AudioContext>;
      const wanted = Math.min(MOST_LATENCY, Math.max(0, outputLatency));
      latency = steady ? latency + (wanted - latency) * 0.02 : wanted;
      // A new run starts its beats over. If the clock goes back into a song, that
      // song is the one before: it is not heard while the world turns back.
      const startsOver = steady && beats < beatsNow - 0.5;
      if (startsOver && beats > songStart) forget();
      // The clock may be set to the new run one picture after `begin`. From the
      // second one on it is right, however far the run has gone without a sound.
      if (Number.isFinite(nextSong) && (beats < nextSong + 1 || pictures++ > 0)) {
        songStart = nextSong;
        nextSong = Number.POSITIVE_INFINITY;
      }
      if (!sounding || startsOver) nextStep = Math.ceil(beats * STEPS_PER_BEAT);
      const back = !sounding;
      if (back) {
        sounding = true;
        // A pause ended the pad: let its chord come back at once.
        padChord = -1;
        // What was cut is over before the door opens again, however soon that is.
        master.gain.setTargetAtTime(1, Math.max(now, cutAt), steady ? 0.05 : 0.5);
      }
      steady = true;
      speed = Math.max(0.25, tempo / score.bpm);
      beatsNow = beats;
      here = time + offset - latency - ENGINE_DELAY;
      if (back) takeUp(beats);
      voices.tempo(now, beatSeconds);
      light = lightNow;
      voices.light(now, light);

      // Steps already gone by (a hitch) are skipped, never bunched up.
      nextStep = Math.max(nextStep, Math.floor((beats - (0.06 * speed) / beatSeconds) * STEPS_PER_BEAT));
      while (at(nextStep / STEPS_PER_BEAT) <= now + LOOKAHEAD) {
        // What was written before this step is still played by the world before it.
        flush(now, nextStep / STEPS_PER_BEAT);
        accompany(nextStep++);
      }
      flush(now);
    },
    begin(start, songMemory: Remembering) {
      forget();
      memory = songMemory;
      nextSong = start;
      pictures = 0;
    },
    note(note) {
      // In the encounter he may answer in the middle of a round: it lets him sing.
      if (goesRound && !Number.isFinite(endingStart)) waiting.length = 0;
      sound({ ...note, voice: 'lead', share: 1 });
    },
    phrase(index, start) {
      const id = score.form[index];
      if (id === 'R') {
        answer = memory?.takeAnswer() ?? null;
        if (answer) sing(answer, start, 0, ALONE);
      } else if (memory?.isKept(score.phrases[id].slot)) {
        sing(score.phrases[id], start, -12, UNDER);
      }
    },
    cue(kind, count = 1) {
      const now = context.currentTime;
      if (kind === 'jump') {
        if (count < 2) jumps += 1;
        // The chord he jumps into, not the one that is ending.
        const place = placeOf(beatsNow + 0.15);
        const { pad } = place ? voicingOf(place.score, chordAt(place.score, place.phrase, place.at).degree) : voicingOf(score, 0);
        const higher = [...pad, ...pad.map((midi) => midi + 12)].find((midi) => midi > leapt + 1);
        leapt = count > 1 && higher ? higher : pad[(jumps >> 1) % 2];
        const hushed = place && (place.answering || isRest(place.phrase, place.at));
        voices.jump(now, leapt, count < 2, hushed ? TIPTOE : 1);
        return;
      }
      if (kind === 'stumble') {
        voices.cue(now, 'stumble');
        return;
      }
      if (kind === 'shielded') {
        voices.cue(now, 'shield');
        return;
      }
      // Good news can wait for the grid: home, fifth and octave, in corcheas.
      const found = kind === 'found';
      const grid = found ? 2 : 4;
      const from = Math.ceil((beatsNow + 0.05) * grid) / grid;
      [0, 4, 7].forEach((step, index) =>
        voices.cue(at(from + index / grid), 'found', midiOf(score, step) + 12, found ? 1 : SMALL_NEWS)
      );
    },
    finale(start, notes) {
      endingStart = start;
      waiting.length = 0;
      for (const { beat, beats, midi, lead } of notes) {
        waiting.push({ beat: start + beat, beats, midi, voice: lead ? 'lead' : 'memory', share: FILLING });
        // What he gave to the song comes home with him, an octave below.
        if (lead) waiting.push({ beat: start + beat, beats, midi: midi - 12, voice: 'memory', share: SHADOW });
      }
    },
    quiet() {
      // Asked twice in a row: it was not a pause, that run is over.
      if (!sounding) {
        forget();
        return;
      }
      sounding = false;
      // If it was only a pause, the answer it cut is told again when it goes on.
      answering = 'over';
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, 0.03);
      voices.hush(now + CUT);
      cutAt = now + CUT + 0.01;
    },
    dispose() {
      clearTimeout(slice);
      chores.length = waiting.length = 0;
      voices.dispose();
      master.disconnect();
    }
  };
};
