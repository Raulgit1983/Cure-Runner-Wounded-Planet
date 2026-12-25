/** What tables of noise are made of. The same seed gives the same table, always. */
export const seeded = (seed: number) => {
  let state = seed | 0 || 1;
  /** Next number between -1 and 1. */
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 0xffffffff) * 2 - 1;
  };
};

/** One pass of a band filter (12 dB an octave each side), loudest at `hertz` and 1 there. */
export const bandpass = (hertz: number, q: number, rate: number) => {
  const turn = (2 * Math.PI * Math.min(hertz, rate * 0.45)) / rate;
  const width = Math.sin(turn) / (2 * q);
  const input = width / (1 + width);
  const first = (-2 * Math.cos(turn)) / (1 + width);
  const second = (1 - width) / (1 + width);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x: number) => {
    const y = input * (x - x2) - first * y1 - second * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
};

/** How much of the way a one-pole lowpass goes in each sample. */
export const onePole = (hertz: number, rate: number) => 1 - Math.exp((-2 * Math.PI * hertz) / rate);

export interface Ring {
  /** Sample where it begins. */
  from?: number;
  hertz: number;
  level: number;
  /** Seconds until it has fallen to about a third. */
  decay: number;
  /** How much higher it starts, as a share of its pitch, and how soon that is over. */
  bend?: number;
  settles?: number;
  /** Seconds until it is all there. */
  touch?: number;
}
/**
 * Adds one tone that dies away. It turns a pointer round instead of asking for
 * a sine at every sample, and looks at the clock only every sixteenth one: a
 * phone computes a whole drum this way in the time of a picture.
 */
const LOOK = 16;
export const ring = (table: Float32Array, rate: number, { from = 0, hertz, level, decay, bend = 0, settles = 0.03, touch = 0 }: Ring) => {
  const fade = Math.exp(-1 / (decay * rate));
  let x = level;
  let y = 0;
  let turnX = 1;
  let turnY = 0;
  for (let i = from; i < table.length; i += 1) {
    const past = i - from;
    if (past % LOOK === 0) {
      if (past === 0 || bend) {
        const turn = (2 * Math.PI * hertz * (1 + bend * Math.exp(-(past + LOOK / 2) / (settles * rate)))) / rate;
        turnX = fade * Math.cos(turn);
        turnY = fade * Math.sin(turn);
      }
      if (Math.abs(x) + Math.abs(y) < Math.abs(level) * 1e-5) return;
    }
    table[i] += touch ? y * Math.min(1, past / (touch * rate)) : y;
    const next = x * turnX - y * turnY;
    y = x * turnY + y * turnX;
    x = next;
  }
};

/** Adds a soft bump of noise, dull above `hertz`: felt, a knuckle, a fingertip. */
export const bump = (table: Float32Array, rate: number, next: () => number, from: number, hertz: number, level: number, decay: number) => {
  const dull = onePole(hertz, rate);
  const fade = Math.exp(-1 / (decay * rate));
  let near = 0;
  let far = 0;
  let size = level;
  for (let i = from; i < table.length && size > level * 1e-5; i += 1) {
    near += (next() - near) * dull;
    far += (near - far) * dull;
    table[i] += far * size;
    size *= fade;
  }
};

/** Makes a table peak at 1 and starts and ends it at nothing, so that it never clicks. */
export const finish = (table: Float32Array, fadeIn: number, fadeOut: number) => {
  let most = 0;
  for (let i = 0; i < table.length; i += 1) {
    const edge = Math.min(1, i / Math.max(1, fadeIn), (table.length - 1 - i) / Math.max(1, fadeOut));
    table[i] *= edge * edge * (3 - 2 * edge);
    most = Math.max(most, Math.abs(table[i]));
  }
  if (most) for (let i = 0; i < table.length; i += 1) table[i] /= most;
  return table;
};

const CORNER = 0.7;
/** Sisters of one sound, all equally loud. The tallest grain of a noise is pressed a little, so that none passes 1. */
export const alike = (tables: Float32Array[]) => {
  const loudness = tables.map((table) => Math.sqrt(table.reduce((sum, value) => sum + value * value, 0)));
  const middle = [...loudness].sort((a, b) => a - b)[tables.length >> 1];
  tables.forEach((table, index) => {
    for (let i = 0; i < table.length; i += 1) {
      const value = (table[i] * middle) / loudness[index];
      const over = Math.abs(value) - CORNER;
      table[i] = over > 0 ? Math.sign(value) * (CORNER + (1 - CORNER) * Math.tanh(over / (1 - CORNER))) : value;
    }
  });
  return tables;
};

export const toBuffer = (context: BaseAudioContext, channels: readonly Float32Array[], rate = context.sampleRate) => {
  const buffer = context.createBuffer(channels.length, channels[0].length, rate);
  channels.forEach((channel, index) => buffer.getChannelData(index).set(channel));
  return buffer;
};
