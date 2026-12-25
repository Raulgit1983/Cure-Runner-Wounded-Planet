import type {
  ChapterMusic,
  EndingNote,
  SongMemory,
  Sounding,
  WrittenPhrase,
  WrittenScore
} from '../contracts';
import { midiOf } from '../game/notation';
import { bassOf, chordAt, heartLevel, midiToHz, phraseUnder, triad } from './arrangement';

/**
 * Plays one world's song with oscillators on the app's one AudioContext. The
 * picture leads: the simulation says which beat it is, and everything, tune and
 * accompaniment, is placed on the audio clock by the same line. If a phone
 * hitches, the song waits for the hero instead of drifting away from him.
 *
 * First version by the integrator; the music builder owns it from here.
 */
const LOOKAHEAD = 0.16;
const MASTER_LEVEL = 0.44;
const STEPS_PER_BEAT = 2;

export const createChapterMusic = (
  score: WrittenScore,
  context: BaseAudioContext,
  destination: AudioNode
): ChapterMusic => {
  const nodes: AudioNode[] = [];
  const keep = <T extends AudioNode>(node: T) => {
    nodes.push(node);
    return node;
  };
  const gain = (value: number) => {
    const node = keep(context.createGain());
    node.gain.value = value;
    return node;
  };

  const master = gain(0);
  const compressor = keep(context.createDynamicsCompressor());
  compressor.threshold.value = -16;
  compressor.knee.value = 14;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.006;
  compressor.release.value = 0.2;
  master.connect(compressor).connect(destination);

  // A long echo for the bells, and only for them: it would invent notes.
  const echoIn = gain(0.26);
  const echo = keep(context.createDelay(1.2));
  echo.delayTime.value = 0.4;
  const echoTone = keep(context.createBiquadFilter());
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 2100;
  const echoBack = gain(0.34);
  echoIn.connect(echo).connect(echoTone).connect(master);
  echoTone.connect(echoBack).connect(echo);

  // The pad: three soft voices that glide between chords and open with light.
  const padFilter = keep(context.createBiquadFilter());
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 260;
  padFilter.Q.value = 0.6;
  const padLevel = gain(0);
  padFilter.connect(padLevel).connect(master);
  const padVoices = triad(score, 0).map((midi, index) => {
    const pair = [-5, 6].map((cents) => {
      const oscillator = keep(context.createOscillator());
      oscillator.type = index === 0 ? 'triangle' : 'sawtooth';
      oscillator.frequency.value = midiToHz(midi);
      oscillator.detune.value = cents;
      const level = gain(index === 0 ? 0.5 : 0.17);
      oscillator.connect(level).connect(padFilter);
      oscillator.start();
      return oscillator;
    });
    return pair;
  });

  interface Tone {
    at: number;
    from: number;
    to?: number;
    glide?: number;
    seconds: number;
    level: number;
    type?: OscillatorType;
    attack?: number;
    highpass?: number;
    lowpass?: number;
    echo?: boolean;
  }
  const tone = (options: Tone) => {
    const at = Math.max(context.currentTime + 0.002, options.at);
    const end = at + options.seconds;
    const attack = options.attack ?? 0.006;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = options.type ?? 'sine';
    oscillator.frequency.setValueAtTime(options.from, at);
    if (options.to !== undefined) {
      oscillator.frequency.exponentialRampToValueAtTime(options.to, at + (options.glide ?? options.seconds));
    }
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, options.level), at + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    let head: AudioNode = oscillator;
    const extra: AudioNode[] = [];
    if (options.highpass || options.lowpass) {
      const filter = context.createBiquadFilter();
      filter.type = options.highpass ? 'highpass' : 'lowpass';
      filter.frequency.value = options.highpass ?? options.lowpass ?? 1000;
      head = head.connect(filter);
      extra.push(filter);
    }
    head.connect(envelope).connect(master);
    if (options.echo) envelope.connect(echoIn);
    oscillator.start(at);
    oscillator.stop(end + 0.02);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
      for (const node of extra) node.disconnect();
    };
  };

  const bell = (at: number, midi: number, level: number, seconds: number) => {
    const pitch = midiToHz(midi);
    tone({ at, from: pitch, seconds, level: level * 0.09, echo: true });
    tone({ at, from: pitch * 2.76, seconds: seconds * 0.35, level: level * 0.018 });
  };

  /** A note that lasts exactly what is written: it settles, holds and ends. */
  const held = (at: number, from: number, seconds: number, level: number, type: OscillatorType, rest: number) => {
    const start = Math.max(context.currentTime + 0.002, at);
    const end = Math.max(start + 0.05, at + seconds);
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(level, start + 0.006);
    envelope.gain.setTargetAtTime(level * rest, start + 0.006, 0.07);
    envelope.gain.setTargetAtTime(0, Math.max(start + 0.02, end - 0.04), 0.012);
    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(end + 0.04);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  };
  const lead = (at: number, midi: number, seconds: number) => {
    const pitch = midiToHz(midi);
    held(at, pitch, seconds, 0.32, 'triangle', 0.55);
    held(at, pitch * 2, seconds, 0.1, 'sine', 0.35);
    held(at, pitch * 3, seconds, 0.03, 'sine', 0.2);
    tone({ at, from: pitch * 5.4, seconds: 0.05, level: 0.03, attack: 0.001 });
  };
  const remember = (at: number, midi: number, seconds: number, share = 1) => {
    held(at, midiToHz(midi), seconds, 0.075 * share, 'sine', 0.5);
    held(at, midiToHz(midi + 12), seconds, 0.03 * share, 'sine', 0.3);
  };
  const heart = (at: number, level: number) => {
    tone({ at, from: 137, to: 47, glide: 0.09, seconds: 0.26, level: level * 0.42, attack: 0.004 });
    // Phone speakers have no low end; this is the part they can say.
    tone({ at, from: 327, to: 170, glide: 0.05, seconds: 0.09, level: level * 0.09, type: 'triangle', attack: 0.003 });
  };
  const bass = (at: number, midi: number, seconds: number) => {
    const pitch = midiToHz(midi);
    tone({ at, from: pitch, seconds, level: 0.2, type: 'triangle', attack: 0.014 });
    tone({ at, from: pitch * 2, seconds: seconds * 0.7, level: 0.07, type: 'square', lowpass: 420 });
  };

  interface Waiting extends Sounding {
    voice: 'lead' | 'memory' | 'low-memory';
  }
  let sounding = false;
  let nextStep = 0;
  let offset = 0;
  let steady = false;
  /** One line places every sound: `at(beat)`. Set by `frame`. */
  let here = 0;
  let beatsNow = 0;
  let beatSeconds = 60 / score.bpm;
  let songStart = Number.POSITIVE_INFINITY;
  let endingStart = Number.POSITIVE_INFINITY;
  let memory: SongMemory | null = null;
  let answer: WrittenPhrase | null = null;
  let degree = -1;
  const waiting: Waiting[] = [];
  const at = (beat: number) => here + (beat - beatsNow) * beatSeconds;

  const sound = ({ voice, beat, beats, midi }: Waiting) => {
    const start = at(beat);
    const seconds = beats * beatSeconds;
    if (voice === 'lead') lead(start, midi, seconds);
    else remember(start, midi - (voice === 'low-memory' ? 12 : 0), seconds);
  };
  const accompany = (step: number) => {
    const beat = step / STEPS_PER_BEAT;
    const start = at(beat);
    const whole = step % STEPS_PER_BEAT === 0;
    const ending = beat >= endingStart;
    const origin = ending ? endingStart : Number.isFinite(songStart) ? songStart : 0;
    const inBar = (((beat - origin) % score.meter) + score.meter) % score.meter;
    if (whole) heart(start, heartLevel(inBar, score.meter));
    if (beat < songStart) return;
    const home = { ...score, form: score.theme };
    const under = ending ? phraseUnder(home, beat - endingStart, null) : phraseUnder(score, beat - songStart, answer);
    if (!under) return;
    const chord = chordAt(score, under.phrase, under.at);
    const resting = !under.answering && under.phrase.rests.some((rest) => under.at >= rest && under.at < rest + 1);
    // The heart goes on alone in a rest, so the silence can be counted.
    if (resting) return;
    const full = ending || under.index >= 5 || (memory?.keptCount ?? 0) >= 2;
    if (chord.begins && chord.degree !== degree) {
      degree = chord.degree;
      triad(score, degree).forEach((midi, index) => {
        for (const oscillator of padVoices[index]) {
          oscillator.frequency.setTargetAtTime(midiToHz(midi), Math.max(context.currentTime, start), 0.09);
        }
      });
    }
    if (chord.begins && full) bass(start, bassOf(score, chord.degree), Math.min(1.9, chord.beats * 0.9) * beatSeconds);
    if (ending || under.answering) {
      const notes = triad(score, chord.degree);
      tone({ at: start, from: midiToHz(notes[[0, 2, 1, 2][((step % 4) + 4) % 4]] + 12), seconds: 0.22, level: 0.045, type: 'triangle' });
    }
  };

  return {
    frame({ time, beats, tempo, light }) {
      const now = context.currentTime;
      const drift = now - time - offset;
      if (!steady || Math.abs(drift) > 0.09) offset = now - time;
      else offset += drift * 0.04;
      // A new run starts its beats over.
      if (!sounding || beats < beatsNow - 0.5) nextStep = Math.ceil(beats * STEPS_PER_BEAT);
      if (!sounding) {
        sounding = true;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(MASTER_LEVEL, now, steady ? 0.05 : 0.5);
      }
      steady = true;
      beatSeconds = 60 / Math.max(30, tempo);
      beatsNow = beats;
      here = time + offset;
      echo.delayTime.setTargetAtTime(Math.min(1.1, beatSeconds * 0.75), now, 0.4);
      padFilter.frequency.setTargetAtTime(240 + 1900 * light ** 1.3, now, 0.5);
      const singing = beats >= songStart - 0.1;
      padLevel.gain.setTargetAtTime(singing ? 0.1 + 0.06 * light : 0.05, now, 0.6);

      // Steps already gone by (a hitch) are skipped, never bunched up.
      nextStep = Math.max(nextStep, Math.floor((beats - 0.06 / beatSeconds) * STEPS_PER_BEAT));
      while (at(nextStep / STEPS_PER_BEAT) <= now + LOOKAHEAD) accompany(nextStep++);
      for (let i = waiting.length - 1; i >= 0; i -= 1) {
        if (at(waiting[i].beat) > now + LOOKAHEAD) continue;
        const [due] = waiting.splice(i, 1);
        if (due.beat + due.beats > beats) sound(due);
      }
    },
    begin(start, songMemory) {
      memory = songMemory;
      songStart = start;
      endingStart = Number.POSITIVE_INFINITY;
      waiting.length = 0;
      answer = null;
      degree = -1;
    },
    note(note) {
      sound({ ...note, voice: 'lead' });
    },
    phrase(index, start) {
      const id = score.form[index];
      const kept = id === 'R' ? memory?.takeAnswer() ?? null : null;
      if (id === 'R') answer = kept;
      const singing = kept ?? (id !== 'R' && memory?.isKept(score.phrases[id].slot) ? score.phrases[id] : null);
      singing?.notes.forEach((note) =>
        waiting.push({ beat: start + note.at, beats: note.beats, midi: midiOf(score, note.step), voice: kept ? 'memory' : 'low-memory' })
      );
    },
    cue(kind) {
      const now = context.currentTime;
      if (kind === 'stumble') {
        tone({ at: now, from: 196, to: 82, glide: 0.2, seconds: 0.34, level: 0.3, type: 'triangle', lowpass: 700 });
        tone({ at: now + 0.07, from: 98, to: 58, glide: 0.2, seconds: 0.3, level: 0.2 });
      } else if (kind === 'shield-ready') {
        [0, 4, 7].forEach((step, index) => bell(now + index * 0.085, midiOf(score, step) + 12, 1.5, 0.7));
      } else if (kind === 'shielded') {
        tone({ at: now, from: 520, to: 1046, glide: 0.12, seconds: 0.42, level: 0.16, echo: true });
        tone({ at: now + 0.06, from: 784, to: 1568, glide: 0.12, seconds: 0.4, level: 0.09, echo: true });
      } else {
        [0, 4].forEach((step, index) => bell(now + index * 0.16, midiOf(score, step) + 12, 2, 1.8));
      }
    },
    finale(start, notes: readonly EndingNote[]) {
      endingStart = start;
      waiting.length = 0;
      for (const { beat, beats, midi, lead: caught } of notes) {
        waiting.push({ beat: start + beat, beats, midi, voice: caught ? 'lead' : 'memory' });
      }
    },
    quiet() {
      if (!sounding) return;
      sounding = false;
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, 0.03);
    },
    dispose() {
      waiting.length = 0;
      for (const pair of padVoices) for (const oscillator of pair) oscillator.stop();
      for (const node of nodes) node.disconnect();
    }
  };
};
