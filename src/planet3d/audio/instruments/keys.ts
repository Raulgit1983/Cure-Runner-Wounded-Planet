import { midiToHz, type InstrumentKit, type Prepared } from './kit';
import { addModes, addPuff, damp, finish, forceOf, releaseOf, tablesFor, type Mode } from './strung';

/**
 * A felt piano: a small upright with a strip of felt between hammer and string,
 * and a microphone close enough to hear the wood. It remembers the tune.
 */
export const PIANO_RATE = 22050;
export const PIANO_EVERY = 3;

/** A stiff string is a little sharp, and more so the higher the partial. */
export const stiffnessOf = (midi: number) => Math.min(0.0011, Math.max(0.0002, 0.0002 * 5 ** ((midi - 48) / 36)));
export const pianoPartial = (hz: number, n: number, stiffness: number) => n * hz * Math.sqrt(1 + stiffness * n * n);
/** Seconds of the table: low strings ring longer. */
export const pianoSeconds = (midi: number) => Math.min(3.2, Math.max(1.3, 3.2 - (midi - 55) * 0.045));

const cents = (value: number) => 2 ** (value / 1200);

export const pianoTable = (midi: number, rate = PIANO_RATE) => {
  const hz = midiToHz(midi);
  const stiffness = stiffnessOf(midi);
  const table = new Float32Array(Math.round(pianoSeconds(midi) * rate));
  const modes: Mode[] = [];
  // The first fall of the note, before the strings have settled between them.
  const first = 2.6 * 2 ** ((60 - midi) / 22);
  for (let n = 1; n <= 24; n += 1) {
    const partial = pianoPartial(hz, n, stiffness);
    if (partial > 6500) break;
    // The hammer strikes at an eighth of the string; the felt swallows what swings faster than it can leave.
    const place = 0.22 + 0.78 * Math.abs(Math.sin((n * Math.PI) / 8.2)) / Math.sin(Math.PI / 8.2) / 2.2;
    const felt = 1 / Math.sqrt(1 + (partial / 1350) ** 3.8);
    const level = (place * felt) / n ** 0.35;
    const fall = first / (1 + (partial / 1300) ** 1.25 + 0.12 * (n - 1));
    // Three strings: together they give their sound away fast, against each other they keep it.
    modes.push({ hz: partial, level: level * 0.74, fall });
    modes.push({ hz: partial * cents(1.1), level: level * 0.21, fall: fall * 4.5 });
    if (n <= 8) modes.push({ hz: partial * cents(-0.8), level: level * 0.12, fall: fall * 3.2 });
  }
  addModes(table, rate, modes);
  let peak = 0;
  for (let i = 0; i < rate * 0.05; i += 1) peak = Math.max(peak, Math.abs(table[i]));
  // The action: the key lands and the wood answers, lower than any note of the tune.
  addModes(table, rate, [
    { hz: 71, level: peak * 0.07, fall: 0.16 },
    { hz: 118, level: peak * 0.08, fall: 0.12 },
    { hz: 187, level: peak * 0.05, fall: 0.08 },
    { hz: 340, level: peak * 0.025, fall: 0.05 }
  ]);
  addPuff(table, rate, peak * 0.05, 0.028, 1400, midi);
  return finish([table], rate, 0.003, 0.7)[0];
};

/** The damper comes back to the string: felt on wire, hardly a sound. */
export const damperTable = (rate = PIANO_RATE) => {
  const table = new Float32Array(Math.round(0.07 * rate));
  addPuff(table, rate, 1, 0.07, 420, 7);
  return finish([table], rate, 0.004, 0.02)[0];
};
/** Shorter notes are played by a hand that has no time to hear it. */
const DAMPER_FROM = 0.45;

export const createFeltPiano = (kit: InstrumentKit): Prepared => {
  const { context } = kit;
  const tables = tablesFor(kit, PIANO_EVERY, PIANO_RATE, (midi) => [pianoTable(midi)]);
  let damper: AudioBuffer | null = null;
  const damperOf = () => {
    if (!damper) {
      const samples = damperTable();
      damper = context.createBuffer(1, samples.length, PIANO_RATE);
      damper.getChannelData(0).set(samples);
    }
    return damper;
  };
  const play: Prepared = (to, note) => {
    const { seconds, midi, level } = note;
    const start = kit.soon(note.at);
    const force = forceOf(note);
    const { source, rate, buffer } = tables.source(midi);
    const felt = context.createBiquadFilter();
    const envelope = context.createGain();
    // Softly, the felt has time to swallow more.
    felt.type = 'lowpass';
    felt.Q.value = -2;
    felt.frequency.value = Math.min(9000, midiToHz(midi) * 1.6 + 700 + 5200 * force ** 2);
    envelope.gain.setValueAtTime(level * 1.04, start);
    source.connect(felt).connect(envelope).connect(to);
    const rings = buffer.duration / rate;
    const end = damp(envelope.gain, start, seconds, rings);
    kit.run(source, start, end, [felt, envelope]);

    if (seconds < DAMPER_FROM || rings <= seconds) return;
    const lands = context.createBufferSource();
    const quiet = context.createGain();
    lands.buffer = damperOf();
    quiet.gain.value = level * 0.012;
    lands.connect(quiet).connect(to);
    kit.run(lands, start + seconds - releaseOf(seconds), start + seconds + 0.04, [quiet]);
  };
  play.prepare = (midis) => {
    tables.prepare(midis);
    damperOf();
  };
  return play;
};
