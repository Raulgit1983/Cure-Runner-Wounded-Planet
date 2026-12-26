/**
 * What an engineer who can hear measured in the first songs, done again by a
 * machine so that every render can be compared with his numbers. Plain
 * arithmetic on samples; no browser and nothing of the game.
 *
 * A sound is `{ rate, left, right }`, two Float32Arrays.
 */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const db = (power) => 10 * Math.log10(Math.max(power, 1e-20));
const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length ? (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2 : Number.NaN;
};
export const round = (value, digits = 1) => (Number.isFinite(value) ? Number(value.toFixed(digits)) : null);

/** A WAV of 16 bit or 32 bit float, one or two channels. */
export const readWav = (path) => {
  const file = openSync(path, 'r');
  const bytes = Buffer.alloc(fstatSync(file).size);
  readSync(file, bytes, 0, bytes.length, 0);
  closeSync(file);
  let [format, channels, rate, bits] = [1, 1, 44100, 16];
  for (let at = 12; at + 8 <= bytes.length;) {
    const name = bytes.toString('latin1', at, at + 4);
    const size = Math.min(bytes.readUInt32LE(at + 4), bytes.length - at - 8);
    if (name === 'fmt ') {
      [format, channels] = [bytes.readUInt16LE(at + 8), bytes.readUInt16LE(at + 10)];
      [rate, bits] = [bytes.readUInt32LE(at + 12), bytes.readUInt16LE(at + 22)];
    } else if (name === 'data') {
      const frames = Math.floor(size / channels / (bits / 8));
      const sides = Array.from({ length: channels }, () => new Float32Array(frames));
      const read = format === 3 ? (p) => bytes.readFloatLE(p) : (p) => bytes.readInt16LE(p) / 32768;
      for (let i = 0, p = at + 8; i < frames; i += 1) for (const side of sides) (side[i] = read(p)), (p += bits / 8);
      return { rate, left: sides[0], right: sides[1] ?? sides[0] };
    }
    at += 8 + size + (size & 1);
  }
  throw new Error(`No sound in ${path}`);
};

/** Energy of both sides added up as it goes along, so that any window is one subtraction. */
const ledger = ({ left, right }) => {
  const sums = new Float64Array(left.length + 1);
  for (let i = 0; i < left.length; i += 1) sums[i + 1] = sums[i] + (left[i] * left[i] + right[i] * right[i]) / 2;
  return sums;
};
const between = (sums, rate, from, seconds) => {
  const a = Math.max(0, Math.min(sums.length - 1, Math.round(from * rate)));
  const b = Math.max(a + 1, Math.min(sums.length - 1, Math.round((from + seconds) * rate)));
  return (sums[b] - sums[a]) / (b - a);
};

/**
 * How the tune breathes: the level of its stem 110, 210 and 410 ms after each
 * note, in windows of 35 ms, against the window that begins 6 ms after it.
 * Median over the notes that have 480 ms to themselves.
 */
export const fallOf = (tune, notes, moments = [0.11, 0.21, 0.41]) => {
  const sums = ledger(tune);
  const starts = notes.map(({ from }) => from).sort((a, b) => a - b);
  const alone = starts.filter((from, index) => (starts[index + 1] ?? Number.POSITIVE_INFINITY) - from >= 0.48);
  const falls = moments.map((after) =>
    round(median(alone.map((from) => db(between(sums, tune.rate, from + after, 0.035)) - db(between(sums, tune.rate, from + 0.006, 0.035)))))
  );
  return { notes: alone.length, falls };
};

/** One FFT, in place, for a length that is a power of two. */
const fft = (real, imag) => {
  const size = real.length;
  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const [turn, half] = [(-2 * Math.PI) / length, length >> 1];
    for (let k = 0; k < half; k += 1) {
      const [c, s] = [Math.cos(turn * k), Math.sin(turn * k)];
      for (let i = k; i < size; i += length) {
        const j = i + half;
        const [x, y] = [real[j] * c - imag[j] * s, real[j] * s + imag[j] * c];
        real[j] = real[i] - x;
        imag[j] = imag[i] - y;
        real[i] += x;
        imag[i] += y;
      }
    }
  }
};

export const BANDS = [[20, 60], [60, 250], [250, 500], [500, 2000], [2000, 5000], [5000, 16000]];
const WINDOW = 8192;
/** The same sound between two moments, in seconds. */
export const cut = ({ left, right, rate }, from, to) => {
  const [a, b] = [Math.max(0, Math.round(from * rate)), Math.min(left.length, Math.round(to * rate))];
  return { rate, left: left.subarray(a, b), right: right.subarray(a, b) };
};
/**
 * Energy of each band against everything between 20 Hz and 16 kHz, and in each
 * band the side against the middle. Windows of 8192 samples, half over half.
 */
export const spectrumOf = ({ left, right, rate }, from = 0, to = Number.POSITIVE_INFINITY, digits = 1) => {
  const hann = Float64Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW));
  const middle = new Float64Array(WINDOW / 2);
  const side = new Float64Array(WINDOW / 2);
  const last = Math.min(left.length, to * rate) - WINDOW;
  for (let at = Math.round(from * rate); at <= last; at += WINDOW / 2) {
    // Two real signals in one complex transform: middle and side.
    const real = new Float64Array(WINDOW);
    const imag = new Float64Array(WINDOW);
    for (let i = 0; i < WINDOW; i += 1) {
      real[i] = ((left[at + i] + right[at + i]) / 2) * hann[i];
      imag[i] = ((left[at + i] - right[at + i]) / 2) * hann[i];
    }
    fft(real, imag);
    for (let k = 1; k < WINDOW / 2; k += 1) {
      const n = WINDOW - k;
      middle[k] += ((real[k] + real[n]) ** 2 + (imag[k] - imag[n]) ** 2) / 4;
      side[k] += ((imag[k] + imag[n]) ** 2 + (real[n] - real[k]) ** 2) / 4;
    }
  }
  const sum = (table, low, high) => {
    let total = 0;
    for (let k = Math.ceil((low * WINDOW) / rate); k < (high * WINDOW) / rate && k < table.length; k += 1) total += table[k];
    return total;
  };
  const all = sum(middle, 20, 16000) + sum(side, 20, 16000);
  return {
    bands: BANDS.map(([low, high]) => round(db((sum(middle, low, high) + sum(side, low, high)) / all), digits)),
    sides: BANDS.map(([low, high]) => round(db(sum(side, low, high) / Math.max(1e-20, sum(middle, low, high))), digits)),
    side: round(db(sum(side, 20, 16000) / sum(middle, 20, 16000)), digits)
  };
};

/** One part against the tune while both sound, in windows of 50 ms. Positive: louder than the tune. */
export const against = (part, tune) => {
  const [a, b] = [ledger(part), ledger(tune)];
  let [one, other, both] = [0, 0, 0];
  for (let from = 0; from + 0.05 <= tune.left.length / tune.rate; from += 0.05) {
    const [p, t] = [between(a, part.rate, from, 0.05), between(b, tune.rate, from, 0.05)];
    if (p <= 1e-7 || t <= 1e-6) continue;
    one += p;
    other += t;
    both += 1;
  }
  return both ? { level: round(db(one / other)), seconds: round(both * 0.05) } : null;
};

/** Only what the tune needs to be told from the rest: two filters of 12 dB an octave at each edge. */
const between500And4k = ({ left, right, rate }) => {
  const passes = [[500, true], [4000, false]].flatMap(([hertz, high]) => [0.541, 1.307].map((q) => {
    const turn = (2 * Math.PI * hertz) / rate;
    const [c, width] = [Math.cos(turn), Math.sin(turn) / (2 * q)];
    const side = (high ? 1 + c : 1 - c) / 2 / (1 + width);
    return [side, (high ? -2 : 2) * side, (-2 * c) / (1 + width), (1 - width) / (1 + width)];
  }));
  const sift = (side) => passes.reduce((sound, [b0, b1, a1, a2]) => {
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    return sound.map((x) => {
      const y = b0 * (x + x2) + b1 * x1 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      return y;
    });
  }, side);
  return { rate, left: sift(left), right: sift(right) };
};
/**
 * The jumps and the hits of whoever played, between 500 Hz and 4 kHz. `over`:
 * the tune against everything else in windows of 50 ms while it sounds, median;
 * `beside`: the same in the fifth of a second after each jump. `jump` and `hit`:
 * the first 0.2 s of the one and the first half second of the other against the
 * first 0.2 s of a note, medians, and the loudest of each.
 */
export const movesOf = ({ tune, band, jumps, hits }, notes, { jumps: jumpsAt, hits: hitsAt }) => {
  const [t, b, j, h] = [tune, band, jumps, hits].map((sound) => sound && ledger(between500And4k(sound)));
  const { rate } = tune;
  const over = (from) => db(between(t, rate, from, 0.05) / Math.max(1e-10, between(b, rate, from, 0.05)));
  const sings = (from) => between(t, rate, from, 0.05) > 1e-6;
  const windows = Array.from({ length: Math.floor(tune.left.length / rate / 0.05) }, (_, i) => i * 0.05).filter(sings);
  const near = jumpsAt.flatMap((at) => [0, 0.05, 0.1, 0.15].map((after) => at + after)).filter(sings);
  const note = median(notes.map(({ from }) => db(between(t, rate, from, 0.2))));
  const against = (sums, moments, seconds) => {
    if (!sums || !moments.length) return null;
    const all = moments.map((at) => db(between(sums, rate, at, seconds)) - note);
    return [round(median(all)), round(Math.max(...all))];
  };
  return {
    over: round(median(windows.map(over))), beside: round(median(near.map(over))),
    jump: against(j, jumpsAt, 0.2), hit: against(h, hitsAt, 0.5), jumps: jumpsAt.length, hits: hitsAt.length
  };
};

/** What folding both sides into one speaker costs, in decibels, and how alike they are. */
export const foldOf = ({ left, right }) => {
  let [l, r, m, x] = [0, 0, 0, 0];
  for (let i = 0; i < left.length; i += 1) {
    l += left[i] ** 2;
    r += right[i] ** 2;
    x += left[i] * right[i];
    m += ((left[i] + right[i]) / 2) ** 2;
  }
  return { mono: round(db(m / ((l + r) / 2)), 2), alike: round(x / Math.sqrt(l * r), 3) };
};

/** Loudness and true peak, by the standard, from the file itself. A file of one channel counts as two equal ones. */
export const loudnessOf = (path, { from = 0, to, highpass } = {}) => {
  const filters = [
    ...(to === undefined ? [] : [`atrim=${from}:${to}`]),
    ...(highpass ? [`highpass=f=${highpass}:p=2:w=0.7071:t=q`] : []),
    'ebur128=peak=true:dualmono=true'
  ];
  const { stderr } = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', path, '-filter_complex', filters.join(','), '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 1 << 26 }
  );
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const read = (pattern) => Number(pattern.exec(summary)?.[1] ?? Number.NaN);
  return { lufs: read(/I:\s+(-?[\d.]+) LUFS/), range: read(/LRA:\s+(-?[\d.]+) LU/), peak: read(/Peak:\s+(-?[\d.]+) dBFS/) };
};

const level = (sound) => {
  let [power, peak] = [0, 0];
  for (const side of [sound.left, sound.right]) {
    for (const value of side) {
      power += value * value;
      if (Math.abs(value) > peak) peak = Math.abs(value);
    }
  }
  const rms = db(power / (2 * sound.left.length));
  return { rms, crest: db(peak * peak) - rms };
};
/**
 * A stretch of a file with the names and units of the engineer's own tables,
 * so that both can be laid side by side. HP300 is what a small speaker keeps.
 */
export const programOf = (path, whole, from = 0, to = whole.left.length / whole.rate) => {
  const sound = cut(whole, from, to);
  const { lufs, range, peak } = loudnessOf(path, { from, to });
  const { bands, sides, side } = spectrumOf(sound, 0, Number.POSITIVE_INFINITY, 2);
  const { rms, crest } = level(sound);
  const { mono, alike } = foldOf(sound);
  return {
    sec: round(to - from, 3), LUFS: lufs, LRA: range, TP: peak, crest: round(crest, 2), rms: round(rms, 2),
    bands, absolute: bands.map((value) => round(value + rms, 2)), width: sides, SM: side, rho: alike, mono,
    HP300: loudnessOf(path, { from, to, highpass: 300 }).lufs
  };
};

/** Size of the waves around every moment, in steps of `STEP` seconds: the loudest of `seconds`. */
const STEP = 0.001;
const outline = ({ left, right, rate }, from, to, seconds) => {
  const half = Math.round((seconds * rate) / 2);
  const values = [];
  for (let time = from; time < to; time += STEP) {
    const middle = Math.round(time * rate);
    let most = 0;
    for (let i = Math.max(0, middle - half); i < Math.min(left.length, middle + half); i += 1) {
      most = Math.max(most, Math.abs(left[i] + right[i]) / 2);
    }
    values.push(most);
  }
  return values;
};
/**
 * How each note begins and withdraws, in ms from its written moment: when it
 * crosses a fifth and four fifths of its loudest moment, how long that takes,
 * and how long it takes from there back to a fifth. Medians.
 */
export const gestureOf = (sound, notes) => {
  const all = notes.map(({ from, seconds, midi }) => {
    const wave = 1 / (440 * 2 ** ((midi - 69) / 12));
    // The outline is as wide as one wave: it sees a rise half a wave early, and that is given back.
    const shape = outline(sound, from - 0.02, from + Math.min(seconds, 0.6), wave);
    const top = shape.reduce((best, value, index) => (value > shape[best] && index < 270 ? index : best), 0);
    // Backwards from the top: what comes before may be the end of another note.
    const crosses = (share) => shape.findLastIndex((value, index) => index < top && value < shape[top] * share) * STEP * 1000 - 19 + (wave * 1000) / 2;
    const falls = shape.findIndex((value, index) => index > top && value <= shape[top] * 0.2);
    return { fifth: crosses(0.2), four: crosses(0.8), d14: falls < 0 ? Number.POSITIVE_INFINITY : falls - top };
  });
  const middle = (key) => median(all.map((one) => one[key]));
  return { notes: all.length, fifth: round(middle('fifth')), four: round(middle('four')), rise: round(middle('four') - middle('fifth')), d14: round(middle('d14'), 0) };
};

/**
 * Can somebody count in there? Every sudden rise of the sound, wherever it is,
 * is laid over one beat; the place where most of them fall should be the beat.
 * `clear`: how many times stronger it is there than half a beat away.
 */
export const beatIn = (whole, from, to, beatSeconds, highpass = 0) => {
  const { left, right, rate } = cut(whole, from, to);
  const hop = Math.round(rate * 0.005);
  const mono = Float32Array.from(left, (value, i) => (value + right[i]) / 2);
  if (highpass) {
    // Second order, as the simulation of a small speaker.
    const w = Math.tan((Math.PI * highpass) / rate);
    const norm = 1 / (1 + Math.SQRT2 * w + w * w);
    const [a1, a2] = [2 * (w * w - 1) * norm, (1 - Math.SQRT2 * w + w * w) * norm];
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < mono.length; i += 1) {
      const x = mono[i];
      const y = (x - 2 * x1 + x2) * norm - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      mono[i] = y;
    }
  }
  const powers = [];
  for (let at = 0; at + hop <= mono.length; at += hop) {
    let sum = 0;
    for (let i = at; i < at + hop; i += 1) sum += mono[i] ** 2;
    powers.push(Math.sqrt(sum / hop));
  }
  // Only how much louder it gets, against the 40 ms before.
  const rises = powers.map((value, i) => Math.max(0, value - Math.max(...powers.slice(Math.max(0, i - 8), Math.max(1, i)))));
  const step = hop / rate;
  const places = Math.round(beatSeconds / step);
  const strength = new Float64Array(places);
  const beats = Math.round((to - from) / beatSeconds);
  const marks = [];
  for (let beat = 0; beat < beats; beat += 1) {
    let here = 0;
    for (let i = 0; i < places; i += 1) {
      const value = rises[Math.round((beat * beatSeconds) / step) + i] ?? 0;
      strength[i] += value;
      if (i < 9 || i > places - 2) here = Math.max(here, value);
    }
    marks.push(here);
  }
  const near = (place) => {
    let most = 0;
    for (let i = -3; i <= 8; i += 1) most = Math.max(most, strength[(place + i + places) % places]);
    return most;
  };
  const best = strength.indexOf(Math.max(...strength));
  const loudest = Math.max(...marks);
  return {
    at: round((best > places / 2 ? best - places : best) * step * 1000, 0),
    clear: round(near(0) / Math.max(1e-9, near(places >> 1)), 1),
    beats: marks.filter((mark) => mark > loudest * 0.15).length,
    of: beats
  };
};
