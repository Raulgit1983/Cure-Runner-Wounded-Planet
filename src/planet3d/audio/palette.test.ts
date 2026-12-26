import { describe, expect, it } from 'vitest';
import type { ChapterId } from '../contracts';
import { FakeContext, loudness, FakeNode, type FakeParam } from './fakeContext';
import { HANDS, HELD, isHeld, isStruck, shareAt, STRUCK, type Curve, type Layer, type Palette, type Role } from './palette';
import { bandAsked, DEFAULT_VARIANT, paletteOf, planets } from './palettes';
import { createVoices, type VoicesOptions } from './voices';

const palettes: Array<[string, Palette]> = [
  ...Object.entries(planets).map(([name, palette]): [string, Palette] => [`planet ${name}`, palette]),
  ['moon', paletteOf('moonlight-mountain')],
  ['forest', paletteOf('black-forest')],
  ['chomper', paletteOf('chomper')]
];
const ROLES: readonly Role[] = [
  'lead', 'memory', 'bass', 'figure', 'bell', 'heart', 'shake', 'knock', 'swell', 'jump', 'stumble', 'shield', 'found'
];
const pitched = (layer: { plays: string }) => isHeld(layer) || isStruck(layer) || layer.plays === 'tones';
const near = (layer: { pan?: number }, most: number) => Math.abs(layer.pan ?? 0) <= most;

describe.each(palettes)('the palette of %s', (name, palette) => {
  const layers = [
    ...ROLES.flatMap((role) => palette[role].map((layer): [Role, Layer] => [role, layer])),
    ...(palette.exit ? [['found', palette.exit.layer] as [Role, Layer]] : [])
  ];
  const everything = [...layers.map(([, layer]) => layer), ...palette.pad, ...palette.beds];

  it('names only players that exist, and gives every role somebody', () => {
    const known = [...HELD, ...STRUCK, ...HANDS, 'tones', 'air', 'cry', 'fall'] as readonly string[];
    for (const role of ROLES) expect(palette[role].length, role).toBeGreaterThan(0);
    for (const [role, { plays }] of layers) expect(known, role).toContain(plays);
    for (const { plays } of palette.pad) expect([...HELD, 'analogue', 'strings'] as readonly string[]).toContain(plays);
    for (const { plays } of palette.beds) expect(['dust', 'forest', 'shore']).toContain(plays);
    // A hand cannot play a tune, and a tune cannot beat a drum.
    for (const role of ['lead', 'memory', 'bass', 'figure', 'bell', 'found'] as const) {
      for (const layer of palette[role]) expect((HANDS as readonly string[]).includes(layer.plays), role).toBe(false);
      expect(palette[role].some(pitched), role).toBe(true);
    }
  });

  it('gives the player a gesture that lasts as long as it is written, in every light', () => {
    const held = palette.lead.filter(isHeld).filter(({ octave = 0 }) => octave === 0);
    expect(held.length).toBeGreaterThan(0);
    for (const { body } of held) {
      // It withdraws: neither a blown-up organ note nor something nobody can count.
      expect(body).toBeDefined();
      expect(body?.rest).toBeGreaterThanOrEqual(0.15);
      expect(body?.rest).toBeLessThanOrEqual(0.55);
      expect(body?.settle).toBeGreaterThanOrEqual(30);
      expect(body?.settle).toBeLessThanOrEqual(110);
    }
    for (const light of [0, 0.3, 0.6, 1]) {
      expect(Math.max(...held.map((layer) => layer.level * shareAt(layer.light, light)))).toBeGreaterThan(0.05);
    }
    // Nobody in the tune is late, absent or far to one side.
    for (const layer of palette.lead) {
      expect(layer.after).toBeUndefined();
      expect(layer.odds).toBeUndefined();
      expect(layer.only).toBeUndefined();
      expect(layer.keys).toBeUndefined();
      expect(near(layer, 0.15)).toBe(true);
      expect(layer.octave ?? 0).toBeGreaterThanOrEqual(0);
    }
  });

  it('writes nothing that is not on the page: no strike, no pitch of its own', () => {
    // An echo after every note of the tune is a value nobody wrote. After a phrase it is a place.
    const allowed = name.startsWith('planet') ? ['end'] : ['end', 'long'];
    for (const { send = {} } of palette.lead) if (send.echo || send.far) expect(allowed).toContain(send.when);
    for (const [role, layer] of layers) {
      // A second step behind the beat belongs to the hands of the works; the only one with a pitch is known by name.
      if (layer.after && role !== 'shake') expect([role, layer.plays, layer.octave, layer.answers]).toEqual(['figure', 'tones', 1, -24]);
      // Whatever rings long enough to have a pitch is the note or its octaves, a hair apart at most.
      // Only the big tube of the encounter answers below it.
      const octaves = name === 'chomper' ? [0.5, 1, 2, 4] : [1, 2, 4];
      if (layer.plays !== 'tones' || layer.hertz) continue;
      for (const [ratio, , , end] of layer.tones) if (end > 100) expect(Math.min(...octaves.map((whole) => Math.abs(ratio / whole - 1))), `${role}: ${ratio}`).toBeLessThan(0.01);
    }
    // And the octaves of the tune stay under it, in every light.
    const own = palette.lead.filter(({ octave = 0 }) => octave === 0);
    const above = palette.lead.filter(({ octave = 0 }) => octave > 0);
    for (const light of [0, 0.3, 0.6, 1]) {
      const loudest = (group: readonly Layer[]) => Math.max(0, ...group.map((layer) => layer.level * shareAt(layer.light, light)));
      expect(loudest(above)).toBeLessThan(loudest(own) / 2);
    }
  });

  it('keeps bass and heart in the middle', () => {
    for (const layer of [...palette.bass, ...palette.heart]) expect(near(layer, 0.05)).toBe(true);
  });

  it('writes loudness, sends, colours and times that make sense', () => {
    const between = (value: number | undefined, least: number, most: number) => {
      if (value === undefined) return;
      expect(value).toBeGreaterThanOrEqual(least);
      expect(value).toBeLessThanOrEqual(most);
    };
    between(palette.volume, 0.2, 3);
    between(palette.loose.level, 0, 0.3);
    between(palette.loose.late, 0, 20);
    between(palette.dips?.by, 0, 4);
    between(palette.dips?.back, 50, 1000);
    between(palette.trim, -9, 9);
    between(palette.answer?.goes, 20, 140);
    between(palette.answer?.returns, 20, 140);
    for (const decibels of Object.values(palette.answer?.by ?? {})) between(decibels, -24, 12);
    // Nothing moves in an answer that the palette has not said how to move.
    if (everything.some((layer) => 'answers' in layer)) expect(palette.answer).toBeDefined();
    between(palette.exit?.after, 200, 3000);
    for (const { beats, again, tone, wow } of [palette.space.echo, palette.space.far]) {
      // Beside the small steps of a beat an echo is a wrong rhythm.
      expect((beats * 4) % 1).toBe(0);
      between(beats, 0.25, 2);
      between(again, 0, 0.6);
      between(tone, 500, 8000);
      between(wow, 0, 0.002);
    }
    for (const layer of everything) {
      if ('answers' in layer) between(layer.answers, -24, 12);
      between(layer.level, 0.001, 0.8);
      between(layer.pan, -1, 1);
      const { room, hall, echo, far } = layer.send ?? {};
      for (const share of [room, hall, echo, far]) between(share, 0, 0.6);
      for (const hertz of [layer.dark ?? 1000].flat()) between(hertz as number, 100, 20000);
      between(layer.thin, 20, 8000);
      for (const [hertz, decibels, q] of layer.eq ?? []) {
        between(hertz, 30, 16000);
        between(decibels, -18, 12);
        between(q, 0.1, 12);
      }
      const { light = [] }: { light?: Curve } = layer;
      light.forEach(([at, share], index) => {
        between(at, index ? light[index - 1][0] : 0, 1);
        between(share, 0, 1);
      });
    }
    for (const [, layer] of layers) {
      between(layer.after, 0, 0.5);
      between(layer.odds, 0, 1);
      for (const force of [layer.force ?? 0.5].flat()) between(force as number, 0, 1);
      if (isStruck(layer)) between(layer.rings, 60, 8000);
      if (isHeld(layer)) {
        between(layer.body?.rest, 0.1, 1);
        between(layer.body?.attack, 5, 400);
        for (const times of layer.body?.bright ?? []) between(times, 1, 20);
        for (const partial of layer.partials ?? []) between(partial, 0, 2);
        const { through: [hertz, q] = [1000, 1], peak, shape: [rises, settles, stays, goes] = [10, 100, 0.2, 40], inner } = layer.breath || {};
        between(hertz, 300, 12000);
        between(q, 0.1, 12);
        between(peak, 0, 0.6);
        between(rises, 1, settles / 1.5);
        between(settles, 5, 600);
        between(stays, 0, 1);
        between(goes, 5, 200);
        between(inner, 0, 1);
      }
      if (layer.plays === 'tones') {
        for (const [ratio, gain, attack, end] of layer.tones) {
          between(ratio, 0.5, 20);
          between(gain, 0.001, 1);
          between(attack, 0.5, end / 2);
          between(end, 10, 3000);
        }
      }
    }
  });
});

const BEAT = 60 / 112;
/** The band of a world, on paper, and what it does with one single thing it is asked for. */
const play = (palette: Partial<Palette>, options: VoicesOptions = {}, light = 0) => {
  const context = new FakeContext();
  const whole = { ...paletteOf('wounded-planet', 'c'), ...palette };
  const known = planets as Record<string, Palette>;
  known.test = whole;
  const voices = createVoices(context.asContext, context.out, { variant: 'test', ...options });
  delete known.test;
  voices.tempo(0, BEAT);
  voices.light(0, light);
  const sources = (ask: () => void): FakeNode[] => {
    const before = context.sources.length;
    ask();
    return context.sources.slice(before).filter(({ endsAt }) => endsAt < Number.POSITIVE_INFINITY);
  };
  return { context, voices, sources };
};
const note = { at: 1, seconds: BEAT, midi: 67, accent: 1 };
const LAYER: Layer = { plays: 'tones', level: 0.2, tones: [[1, 1, 4, 5000]] };
/** The strongest way from a source into an echo or a room at that time. */
const sentAt = (source: FakeNode, time: number) => {
  const walk = (node: FakeNode, share: number, seen: readonly FakeNode[]): number => {
    if (seen.includes(node)) return 0;
    if (node.kind === 'late') return share;
    const own = node.kind === 'gain' ? node.gain.read(time) : 1;
    const next = node.to.filter((other): other is FakeNode => 'to' in other);
    return Math.max(0, ...next.map((other) => walk(other, share * own, [...seen, node])));
  };
  return walk(source, 1, []);
};

/** Every volume an answer moves, by how much of itself is left at that time. */
const roomOf = (answer: Palette['answer'], palette: Partial<Palette> = {}) => {
  const volumes: Array<{ param: FakeParam; stands: number }> = [];
  const { context, voices } = play({ ...palette, answer }, {
    watch: (param, stands) => volumes.push({ param: param as unknown as FakeParam, stands })
  });
  const shares = (time: number) => volumes.map(({ param, stands }) => 20 * Math.log10(param.read(time) / stands));
  return { context, voices, shares, volumes };
};

describe('the room a palette makes for an answer', () => {
  const answer = { by: { bass: -12, figure: 6 }, goes: 90, returns: 55 };
  const band: Partial<Palette> = {
    bass: [LAYER], figure: [LAYER], bell: [LAYER], shake: [LAYER], knock: [LAYER], pad: [{ plays: 'analogue', level: 0.1, answers: -3 }],
    heart: [{ ...LAYER, answers: -9 }, LAYER]
  };
  const ready = (changes: Partial<Palette> = {}) => {
    const room = roomOf(answer, { ...band, ...changes });
    for (const make of room.voices.prepare('wounded-planet', { lead: [], shadow: [], alone: [], bass: [], figure: [], bell: [], pad: [] })) make();
    return room;
  };
  const asIs = [0, 0, 0, 0];

  it('is on its way before the answer and back before the next phrase, in straight lines', () => {
    const { voices, shares, context } = ready();
    voices.answer(2, 'sung');
    const [bass, figure, heart, pad] = shares(2);
    expect([bass, figure, heart, pad].map((db) => Math.round(db * 10) / 10)).toEqual([-12, 6, -9, -3]);
    // The last note before it keeps its tail: nothing has moved 90 ms before.
    shares(1.909).forEach((db) => expect(db).toBeCloseTo(0, 6));
    // Half way in time is half way in amplitude.
    expect(10 ** (shares(1.955)[0] / 20)).toBeCloseTo((1 + 10 ** (-12 / 20)) / 2, 3);
    context.goTo(5.9);
    voices.answer(6, 'over');
    expect(shares(5.944)[0]).toBeCloseTo(-12, 3);
    shares(6).forEach((db) => expect(db).toBeCloseTo(0, 6));
    shares(9).forEach((db) => expect(db).toBeCloseTo(0, 6));
  });

  it('does it again in every answer, and moves nobody it was not told to', () => {
    const { voices, shares, context, volumes } = ready();
    expect(volumes).toHaveLength(4);
    for (const at of [2, 10, 18]) {
      context.goTo(at - 0.15);
      voices.answer(at, 'sung');
      expect(shares(at + 1)[0]).toBeCloseTo(-12, 3);
      context.goTo(at + 3.85);
      voices.answer(at + 4, 'over');
      shares(at + 4).forEach((db) => expect(db).toBeCloseTo(0, 6));
    }
  });

  it('makes no room where nobody sings, and still brings forward who was called', () => {
    const { voices, shares } = ready();
    voices.answer(2, 'open');
    expect(shares(3).map((db) => Math.round(db))).toEqual([0, 6, 0, 0]);
  });

  it.each([
    ['a pause', 'hush'], ['the end of the world', 'dispose'], ['another world', 'palette']
  ] as const)('has every volume where it was after %s', (_what, how) => {
    const { voices, shares, context } = ready();
    voices.answer(2, 'sung');
    context.goTo(3);
    if (how === 'hush') voices.hush(3.1);
    else if (how === 'dispose') voices.dispose();
    else voices.palette('black-forest');
    expect(shares(3.2)).toEqual(asIs);
  });

  it('takes a movement up where it is when the next one comes too soon', () => {
    const { voices, shares, context } = ready();
    context.goTo(1.98);
    voices.answer(2, 'sung');
    context.goTo(1.99);
    const half = shares(1.99)[0];
    voices.answer(1.99, 'over');
    expect(shares(1.99)[0]).toBeCloseTo(half, 6);
    expect(shares(2.01)).toEqual(asIs);
  });

  it('moves what goes to the echoes too', () => {
    const sends = { echo: 0.2, when: 'end' } as const;
    const { voices, volumes } = ready({ bass: [{ ...LAYER, send: sends }] });
    voices.answer(2, 'sung');
    expect(volumes.filter(({ param, stands }) => Math.abs(20 * Math.log10(param.read(2.5) / stands) + 12) < 0.01).length).toBeGreaterThan(1);
  });
});

describe('the last sound of a world', () => {
  const exit: Palette['exit'] = { layer: { ...LAYER, tones: [[1, 1, 4, 3000]] }, after: 1200, cuts: true };
  it('goes on alone when the band has stopped', () => {
    const { voices, sources } = play({ exit, pad: [{ plays: 'analogue', level: 0.1 }] });
    voices.pad.chord(0, [52, 55, 62], 4);
    voices.pad.open(0);
    const [last] = sources(() => voices.exit(1, 2, 60));
    voices.pad.close(2, true);
    expect(last.endsAt).toBeGreaterThan(3.1);
    expect(last.endsAt).toBeLessThan(3.3);
    expect(loudness(last, 2.5)).toBeGreaterThan(0);
  });
  it('is one single sound, and none in a palette that has no such thing', () => {
    const { voices, sources } = play({ exit });
    expect(sources(() => voices.exit(1, 2, 60))).toHaveLength(1);
    const plain = play({ exit: undefined });
    expect(plain.sources(() => plain.voices.exit(1, 2, 60))).toHaveLength(0);
  });
});

describe('a voice that takes air', () => {
  const air = { through: [2700, 0.86], peak: 0.14, shape: [12, 125, 0.18, 45] } as const;
  const body = { rest: 0.53, settle: 100, attack: 58, bright: [9, 5.2] } as const;
  /** What a source goes through on its way out, first things first. */
  const wayOf = (source: FakeNode) => {
    const way: FakeNode[] = [source];
    for (let next = source.to[0]; next instanceof FakeNode && !way.includes(next); next = next.to[0]) way.push(next);
    return way;
  };
  /** Of an answer: the breath, by the filter it goes through, and the reed under it. */
  const answers = (layer: Partial<Layer>, count = 1) => {
    const { voices, sources, context } = play({
      loose: { level: 0, late: 0 },
      memory: [{ plays: 'clarinet', only: 'alone', level: 0.1, body, ...layer } as Layer]
    });
    const made = Array.from({ length: count }, (_, index) =>
      sources(() => voices.memory({ ...note, at: 1 + index * BEAT, begins: index === 0, ends: index === count - 1 }, 3)));
    const isAir = (source: FakeNode) => source.loop && wayOf(source).some(({ type }) => type === 'bandpass');
    return { context, made, breaths: made.map((list) => list.filter(isAir)), reeds: made.map((list) => list.filter((source) => !isAir(source))) };
  };

  it.each(['clarinet', 'organ', 'bassClarinet'] as const)('breathes in once, keeps some of it, and stops with the note: %s', (plays) => {
    const { breaths, reeds } = answers({ plays, breath: air });
    const own = breaths[0].filter((source) => wayOf(source).some(({ frequency }) => Math.abs(frequency.value - 2700) < 1));
    expect(own).toHaveLength(1);
    const [, , volume] = wayOf(own[0]);
    const top = volume.gain.read(1.012);
    expect(top).toBeGreaterThan(0);
    expect(volume.gain.read(1.125) / top).toBeCloseTo(0.18, 2);
    expect(volume.gain.read(1 + BEAT - 0.05) / top).toBeCloseTo(0.18, 2);
    for (const source of [...own, ...reeds[0]]) {
      expect(source.startsAt).toBeCloseTo(1, 2);
      expect(source.endsAt).toBeLessThanOrEqual(1 + BEAT + 1e-6);
    }
  });

  it('has none when it is told so', () => {
    expect(answers({ breath: false }).breaths[0]).toHaveLength(0);
  });

  it('can take less in the middle of an answer, and does not unless it is asked', () => {
    const tops = (inner?: number) =>
      answers({ breath: inner === undefined ? air : { ...air, inner } }, 3).breaths.map(([source]) => wayOf(source)[2].gain.read(Number(source.startsAt) + 0.012));
    const plain = tops();
    expect(plain[1] / plain[0]).toBeCloseTo(1, 2);
    const less = tops(0.4);
    expect(less[1] / less[0]).toBeCloseTo(0.4, 2);
    expect(less[2] / less[0]).toBeCloseTo(1, 2);
  });

  it('comes in bright and settles darker, by the note and not by the ear', () => {
    const { reeds } = answers({ breath: air });
    const f0 = 440 * 2 ** ((67 - 69) / 12);
    const lid = reeds[0].flatMap(wayOf).find(({ type, frequency }) => type === 'lowpass' && Math.abs(frequency.read(1) / f0 - 9) < 0.01);
    expect(lid).toBeDefined();
    expect((lid as FakeNode).frequency.read(1 + BEAT) / f0).toBeLessThan(5.4);
  });
});

describe('how a palette is played', () => {
  it('follows the light: a voice joins, and is not there before', () => {
    const lead = [LAYER, { ...LAYER, octave: 1 as const, light: [[0.4, 0], [0.8, 1]] as const }];
    const counts = [0, 0.4, 0.6, 1].map((light) => {
      const { voices, sources } = play({ lead }, {}, light);
      return sources(() => voices.lead(note)).map((source) => loudness(source, 1.1));
    });
    expect(counts.map(({ length }) => length)).toEqual([1, 1, 2, 2]);
    expect(counts[2][1] / counts[3][1]).toBeCloseTo(0.5, 2);
  });

  it('sends to the echo only the notes it was told to', () => {
    const heard = (when: 'every' | 'long' | 'end', given: { seconds?: number; ends?: boolean }) => {
      const { voices, sources } = play({ lead: [{ ...LAYER, send: { echo: 0.2, when } }] });
      const [source] = sources(() => voices.lead({ ...note, ...given }));
      return sentAt(source, 1.02) > 0.001;
    };
    const plain = {};
    const long = { seconds: 2 * BEAT };
    const last = { ends: true };
    expect([plain, long, last].map((given) => heard('every', given))).toEqual([true, true, true]);
    expect([plain, long, last].map((given) => heard('long', given))).toEqual([false, true, true]);
    expect([plain, long, last].map((given) => heard('end', given))).toEqual([false, false, true]);
  });

  it('lets an echo hear the strike of a held note and not its body', () => {
    const { voices, sources } = play({ lead: [{ ...LAYER, send: { echo: 0.2, what: 'strike' } }] });
    const [source] = sources(() => voices.lead({ ...note, seconds: 2 * BEAT }));
    expect(sentAt(source, 1.03)).toBeGreaterThan(0.01);
    expect(sentAt(source, 1.3) / loudness(source, 1.3)).toBeLessThan(0.001);
  });

  it('knows whether the memory is a shadow or sings alone', () => {
    const memory: Layer[] = [
      { plays: 'clarinet', level: 0.1, only: 'shadow', body: { rest: 0.6, settle: 100, attack: 42 } },
      { ...LAYER, only: 'alone' }
    ];
    const { voices, sources } = play({ memory });
    expect(sources(() => voices.memory(note, 1)).length).toBeGreaterThan(1);
    expect(sources(() => voices.memory(note, 3))).toHaveLength(1);
  });

  it('is uneven in the band, always in the same way, and never in the tune', () => {
    const times = () => {
      const { voices, sources } = play({ figure: [LAYER], lead: [LAYER], loose: { level: 0.2, late: 10 } });
      const starts = (ask: (at: number) => void) =>
        [1, 2, 3, 4].map((at) => sources(() => ask(at))[0]).map((source, index) => [source.startsAt - 1 - index, loudness(source, index + 1.1)]);
      return { figure: starts((at) => voices.figure(at, 67)), lead: starts((at) => voices.lead({ ...note, at })) };
    };
    const first = times();
    expect(times()).toEqual(first);
    for (const [late, level] of first.lead) {
      expect(late).toBeCloseTo(0, 6);
      expect(level).toBeCloseTo(first.lead[0][1], 6);
    }
    expect(new Set(first.figure.map(([late]) => late.toFixed(6))).size).toBe(4);
    for (const [late] of first.figure) {
      expect(late).toBeGreaterThanOrEqual(0);
      expect(late).toBeLessThanOrEqual(0.0101);
    }
  });

  it('puts the pad one step back while the tune sounds', () => {
    const { context, voices } = play({ dips: { by: 2, back: 200 }, pad: [{ plays: 'analogue', level: 0.1 }] });
    voices.pad.chord(0, [52, 55, 62], 4);
    voices.pad.open(0);
    const before = context.nodes.length;
    voices.lead(note);
    voices.lead({ ...note, at: 1 + BEAT });
    const dips = context.nodes.slice(0, before).filter(({ gain }) => gain.moves.some(({ value }) => Math.abs(20 * Math.log10(value) + 2) < 0.01));
    expect(dips).toHaveLength(1);
    const db = (time: number) => 20 * Math.log10(dips[0].gain.read(time));
    expect(db(0.99)).toBeCloseTo(0, 1);
    expect(db(1.2)).toBeCloseTo(-2, 1);
    // From one note to the next it does not come and go.
    expect(db(1 + BEAT + 0.03)).toBeLessThan(-1.8);
    expect(db(1 + 2 * BEAT + 1.5)).toBeGreaterThan(-0.1);
  });

  it('changes bands from one note to the next, and hands the chord over', () => {
    const { context, voices, sources } = play({});
    const names: ChapterId[] = ['wounded-planet', 'moonlight-mountain', 'black-forest', 'chomper'];
    voices.pad.chord(0, [52, 55, 62], 2);
    voices.pad.open(0);
    for (const [index, id] of names.entries()) {
      voices.palette(id);
      const at = 1 + index;
      expect(sources(() => voices.lead({ ...note, at, midi: 60 })).length).toBeGreaterThan(1);
      sources(() => voices.pad.chord(at, [52, 55, 62], 1));
    }
    voices.hush(10);
    for (const source of context.sources) if (source.endsAt < Number.POSITIVE_INFINITY) expect(source.endsAt).toBeLessThanOrEqual(10);
    voices.dispose();
    context.goTo(100);
    expect(context.nodes.filter(({ connected, to }) => connected && to.length)).toHaveLength(0);
  });
});

describe('the band the address asks for', () => {
  it.each(['a', 'b', 'c'])('is the one it names: ?banda=%s', (name) => {
    for (const address of [`?banda=${name}`, `?x=1&banda=${name}`, `banda=${name}`]) {
      expect(bandAsked(address)).toBe(name);
      expect(paletteOf('wounded-planet', bandAsked(address))).toBe(planets[name]);
    }
  });

  it.each(['', '?', '?banda', '?banda=', '?banda=d', '?banda=A', '?banda=ab', '?banda=constructor', '?band=b', '?banda=%00'])(
    'is the usual one for anything else: "%s"',
    (address) => {
      expect(bandAsked(address)).toBe(DEFAULT_VARIANT);
      expect(paletteOf('wounded-planet', bandAsked(address))).toBe(planets[DEFAULT_VARIANT]);
    }
  );

  it('only touches the first world', () => {
    for (const id of ['moonlight-mountain', 'black-forest', 'chomper'] as const) {
      expect(new Set(['a', 'b', 'c'].map((name) => paletteOf(id, name))).size).toBe(1);
    }
    expect(new Set(Object.values(planets)).size).toBe(3);
  });
});
