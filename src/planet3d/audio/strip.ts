import type { InstrumentKit } from './instruments/kit';
import { darkAt, type Palette, type PadLayer, type Send } from './palette';
import type { Space } from './space';

/** What a strip has to know of a note to decide what its echoes hear. */
export interface Passing {
  at: number;
  seconds: number;
  /** A long note; the last of its phrase; a bell with time for its long echo. */
  long: boolean;
  ends: boolean;
  far: boolean;
}

/** The way of one layer from its instrument to the mix, to the rooms and to the echoes. */
export interface Strip {
  /** For whatever always sounds, and for a plain layer. */
  readonly inlet: AudioNode;
  /** Where this note goes in. */
  enter(note: Passing): AudioNode;
  /** The world gets lighter: for a layer whose colour follows it. */
  light?(now: number, light: number): void;
  /** Volumes everything of the layer goes through, echoes and all, and where each of them stands. */
  readonly volumes: ReadonlyArray<readonly [volume: AudioParam, stands: number]>;
}

/** The first moment of a held note, for an echo that hears no more than that: seconds, and how it closes. */
const TOUCH = 0.05;
const CLOSES = 0.03;

const gainAt = (kit: InstrumentKit, value: number, to?: AudioNode | null) => {
  const node = kit.keep(kit.context.createGain());
  node.gain.value = value;
  if (to) node.connect(to);
  return node;
};

export const createStrip = (
  kit: InstrumentKit,
  space: Space,
  palette: Pick<Palette, 'space'>,
  layer: Pick<PadLayer, 'pan' | 'send' | 'dark' | 'thin' | 'eq' | 'chorus'>,
  volume: number,
  light = 0
): Strip => {
  const { context } = kit;
  const { send = {}, pan = 0, dark, thin, eq = [] } = layer;
  const inlet = gainAt(kit, volume);
  let end: AudioNode = inlet;
  const filter = (type: BiquadFilterType, hertz: number, q: number, decibels = 0) => {
    const node = kit.keep(context.createBiquadFilter());
    node.type = type;
    node.frequency.value = Math.min(hertz, context.sampleRate * 0.45);
    node.Q.value = q;
    node.gain.value = decibels;
    end.connect(node);
    end = node;
    return node.frequency;
  };
  if (thin) filter('highpass', thin, 0.6);
  for (const [hertz, decibels, q] of eq) filter('peaking', hertz, q, decibels);
  const lid = dark ? filter('lowpass', darkAt(dark, light), 0.6) : null;
  let shown = light;
  const opens = lid && typeof dark === 'object' && {
    light(now: number, next: number) {
      if (Math.abs(next - shown) < 0.01) return;
      shown = next;
      lid.setTargetAtTime(darkAt(dark, next), now, 0.5);
    }
  };
  if (pan) {
    // With nothing an older browser may lack.
    const sides = kit.keep(context.createChannelMerger(2));
    const turn = ((pan + 1) * Math.PI) / 4;
    for (const [ear, share] of [Math.cos(turn), Math.sin(turn)].entries()) {
      const side = gainAt(kit, share * Math.SQRT2);
      end.connect(side);
      side.connect(sides, 0, ear);
    }
    end = sides;
  }
  if (layer.chorus) {
    const { input, out } = space.chorus();
    end.connect(input);
    end = out;
  } else end.connect(space.mix);
  if (send.room) end.connect(gainAt(kit, send.room, space.room(palette.space.room)));
  if (send.hall) end.connect(gainAt(kit, send.hall, space.room('hall')));

  // Echoes that hear everything hang on the end of the strip; the others on a
  // gate of their own, opened note by note. Two gates that take turns, so that
  // the end of one note is not cut by the beginning of the next.
  const { what = 'all', when = 'every' } = send;
  type Hears = (note: Passing) => boolean;
  const gated: Array<{ share: number; to: AudioNode; hears: Hears }> = [];
  if (send.echo) {
    const echo = space.echo(palette.space.echo);
    if (what === 'all' && when === 'every') end.connect(gainAt(kit, send.echo, echo));
    else {
      const hears: Hears = when === 'every' ? () => true : when === 'end' ? ({ ends }) => ends : ({ long, ends }) => long || ends;
      gated.push({ share: send.echo * volume, to: echo, hears });
    }
  }
  if (send.far) gated.push({ share: send.far * volume, to: space.echo(palette.space.far), hears: ({ far }) => far });
  const volumes: Array<readonly [AudioParam, number]> = [[inlet.gain, volume]];
  if (!gated.length) return { inlet, enter: () => inlet, volumes, ...opens };

  const doors = [0, 1].map(() => {
    const door = gainAt(kit, 1, inlet);
    const gates = gated.map(({ share, to, hears }) => {
      const way = gainAt(kit, share, to);
      const gate = gainAt(kit, 0, way);
      volumes.push([way.gain, share]);
      door.connect(gate);
      return { gate: gate.gain, hears, open: false };
    });
    return { door, gates };
  });
  let turn = 0;
  return {
    inlet,
    volumes,
    ...opens,
    enter(note) {
      const { door, gates } = doors[(turn = 1 - turn)];
      for (const way of gates) {
        const open = way.hears(note);
        const start = Math.max(context.currentTime, note.at);
        if (open || way.open) way.gate.setValueAtTime(open ? 1 : 0, Math.max(context.currentTime, start - 0.004));
        if (open && what === 'strike') way.gate.setTargetAtTime(0, start + TOUCH, CLOSES);
        way.open = open;
      }
      return door;
    }
  };
};
