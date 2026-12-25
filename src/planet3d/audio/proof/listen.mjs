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
/**
 * Energy of each band against everything between 20 Hz and 16 kHz, and in each
 * band the side against the middle. Windows of 8192 samples, half over half.
 */
export const spectrumOf = ({ left, right, rate }, from = 0, to = Number.POSITIVE_INFINITY) => {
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
    bands: BANDS.map(([low, high]) => round(db((sum(middle, low, high) + sum(side, low, high)) / all))),
    sides: BANDS.map(([low, high]) => round(db(sum(side, low, high) / Math.max(1e-20, sum(middle, low, high))))),
    side: round(db(sum(side, 20, 16000) / sum(middle, 20, 16000)))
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
export const loudnessOf = (path) => {
  const { stderr } = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', path, '-filter_complex', 'ebur128=peak=true:dualmono=true', '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 1 << 26 }
  );
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const read = (pattern) => Number(pattern.exec(summary)?.[1] ?? Number.NaN);
  return { lufs: read(/I:\s+(-?[\d.]+) LUFS/), range: read(/LRA:\s+(-?[\d.]+) LU/), peak: read(/Peak:\s+(-?[\d.]+) dBFS/) };
};
