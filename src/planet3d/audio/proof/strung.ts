import { createFeltPiano, damperTable, pianoTable } from '../instruments/keys';
import { createInstrumentKit, type Instrument, type InstrumentKit, type Note, type Prepared, type Closing } from '../instruments/kit';
import {
  createCello,
  createHarp,
  createPizzicato,
  createStringEnsemble,
  createStrings,
  harpTable,
  pizzicatoTable,
  sectionTable
} from '../instruments/strings';

/**
 * Strings and piano alone, rendered offline so that they can be measured. Run
 * by `strung.mjs`; no part of the game imports it.
 */
export const RATE = 44100;
export const makers: Record<string, (kit: InstrumentKit) => Instrument | Prepared> = {
  strings: createStrings,
  cello: createCello,
  pizzicato: createPizzicato,
  harp: createHarp,
  piano: createFeltPiano
};

/** Counts what is made, so that the cost of a note is a fact. */
const counted = (context: OfflineAudioContext) => {
  const made = { nodes: 0, sources: 0 };
  for (const name of ['createGain', 'createBiquadFilter', 'createOscillator', 'createBufferSource'] as const) {
    const make = (context[name] as () => AudioNode).bind(context);
    (context as unknown as Record<string, unknown>)[name] = () => {
      made.nodes += 1;
      if (name === 'createOscillator' || name === 'createBufferSource') made.sources += 1;
      return make();
    };
  }
  return made;
};

/** A plain room for the ear: noise that dies in a second. The numbers are taken without it. */
const roomFor = (context: BaseAudioContext, kit: InstrumentKit) => {
  const into = context.createGain();
  into.connect(context.destination);
  const room = context.createConvolver();
  const walls = context.createBuffer(2, RATE * 1.4, RATE);
  const noise = kit.noise.getChannelData(0);
  for (const side of [0, 1]) {
    const wall = walls.getChannelData(side);
    let soft = 0;
    for (let i = 0; i < wall.length; i += 1) {
      soft += (noise[(i * (side + 1) + side * 777) % noise.length] - soft) * 0.25;
      wall[i] = soft * Math.exp((-6.9 * i) / (RATE * 1.2)) * Math.min(1, i / 400);
    }
  }
  room.buffer = walls;
  const wet = context.createGain();
  wet.gain.value = 0.3;
  into.connect(room).connect(wet).connect(context.destination);
  return into;
};

export const renderNotes = async (name: string, notes: readonly Note[], seconds: number, room = false) => {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const kit = createInstrumentKit(context);
  const to = room ? roomFor(context, kit) : context.destination;
  const play = makers[name](kit);
  if ('prepare' in play) play.prepare?.(notes.map(({ midi }) => midi));
  const made = counted(context);
  let first = 0;
  notes.forEach((note, index) => {
    play(to, note);
    if (index === 0) first = made.nodes;
  });
  const sound = await context.startRendering();
  return { channels: [sound.getChannelData(0), sound.getChannelData(1)], first, perNote: made.nodes / notes.length };
};

export interface PadStep {
  at: number;
  midis?: readonly number[];
  how?: 'bow' | 'glide';
  light?: number;
  close?: Closing;
  open?: boolean;
}
export const renderPad = async (steps: readonly PadStep[], seconds: number, room = false) => {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const kit = createInstrumentKit(context);
  const pad = createStringEnsemble(kit, room ? roomFor(context, kit) : context.destination);
  pad.prepare(steps.flatMap(({ midis = [] }) => midis));
  const made = counted(context);
  for (const { at, midis, how, light, close, open } of steps) {
    if (light !== undefined) pad.light(at, light);
    if (midis) pad.chord(at, midis, how);
    if (open) pad.open(at);
    if (close !== undefined) pad.close(at, close);
  }
  const sound = await context.startRendering();
  return { channels: [sound.getChannelData(0), sound.getChannelData(1)], nodes: made.nodes, sources: made.sources };
};

/** Milliseconds and kilobytes of each table: the median of a few. */
export const costs = () => {
  const cost = (compute: () => readonly Float32Array[]) => {
    const times: number[] = [];
    let bytes = 0;
    for (let i = 0; i < 9; i += 1) {
      const before = performance.now();
      const tables = compute();
      times.push(performance.now() - before);
      bytes = tables.reduce((sum, { length }) => sum + length * 4, 0);
    }
    const first = times[0];
    return { ms: times.sort((a, b) => a - b)[4], first, kB: bytes / 1024 };
  };
  const report: Record<string, { ms: number; first: number; kB: number }> = {};
  for (const midi of [48, 60, 72]) report[`strings ${midi}`] = cost(() => sectionTable(midi));
  for (const midi of [36, 48, 60]) report[`pizzicato ${midi}`] = cost(() => [pizzicatoTable(midi)]);
  for (const midi of [48, 60, 76]) report[`harp ${midi}`] = cost(() => [harpTable(midi)]);
  for (const midi of [48, 60, 72, 84]) report[`piano ${midi}`] = cost(() => [pianoTable(midi)]);
  report.damper = cost(() => [damperTable()]);
  return report;
};
