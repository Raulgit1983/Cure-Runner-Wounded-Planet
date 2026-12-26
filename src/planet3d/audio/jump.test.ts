import { describe, expect, it, vi } from 'vitest';
import type { ChapterId } from '../contracts';
import { voicingOf } from '../scores/band';
import { createSongMemory } from '../scores/songMemory';
import { songs } from '../scores/songs';
import { chordAt, placeInSong } from './arrangement';
import { createChapterMusic } from './chapterMusic';
import { FakeContext, loudness, type Asked, type FakeNode } from './fakeContext';
import { CRY_MIDI } from './instruments/percussion';
import { paletteOf, planets } from './palettes';

// The real band plays; what it is asked for is written down beside it.
vi.mock('./voices', async (original) => {
  const { createVoices } = await original<typeof import('./voices')>();
  const { recordVoices } = await import('./fakeContext');
  return {
    createVoices: (context: BaseAudioContext, ...rest: [AudioNode]) =>
      recordVoices(createVoices(context, ...rest), context as unknown as FakeContext)
  };
});

const bands: ReadonlyArray<readonly [ChapterId, string]> = [
  ['wounded-planet', 'a'], ['wounded-planet', 'b'], ['wounded-planet', 'c'], ['moonlight-mountain', 'a'], ['black-forest', 'a'], ['chomper', 'a']
];
const START = 8;
/** One song on paper. `to` lets the pictures run until a beat. */
const stage = (id: ChapterId, variant = 'a', light = 0.7) => {
  const score = songs[id];
  const context = new FakeContext();
  const music = createChapterMusic(score, context.asContext, context.out, { variant, atOnce: true });
  const memory = createSongMemory(score);
  let picture = 0;
  const beat = () => START - 0.5 + ((picture / 30) * score.bpm) / 60;
  const step = () => {
    context.goTo(picture / 30);
    music.frame({ time: picture / 30, beats: beat(), tempo: score.bpm, light });
    if (!picture) music.begin(START, memory);
    picture += 1;
  };
  const to = (until: number, each = () => {}) => {
    while (beat() < until) {
      step();
      each();
    }
  };
  const jump = (count = 1): Asked => {
    music.cue('jump', count);
    return context.asked[context.asked.length - 1];
  };
  return { score, context, music, memory, to, jump, wait: (seconds: number) => to(beat() + (seconds * score.bpm) / 60) };
};
const sounds = ({ sources }: Asked) => sources[0];
/** Its own volume, whatever the strip after it does. */
const level = (source: FakeNode, time: number) => (source.to[0] as FakeNode).gain.read(time);

describe.each(bands)('a jump in %s %s', (id, variant) => {
  it('cries at once, whatever the beat, and turns on a voice of the chord of the moment', () => {
    const { score, context, to, jump } = stage(id, variant);
    const pitches = new Set<number>();
    for (let beat = START + 1.13; beat < START + 60; beat += 1.37) {
      to(beat);
      const now = context.currentTime;
      const cry = jump();
      expect(cry.role).toBe('jump');
      expect(cry.at).toBe(now);
      expect(cry.sources).toHaveLength(1);
      expect(sounds(cry).startsAt).toBeCloseTo(now + 0.002, 9);
      const clock = START - 0.5 + (now * score.bpm) / 60;
      const place = placeInSong(score, clock + 0.15 - START, null);
      if (!place) throw new Error('The song is over.');
      const { pad } = voicingOf(score, chordAt(score, place.phrase, place.at).degree);
      expect(pad).toContain(cry.midi);
      // What sounds, not only what was asked for.
      expect(sounds(cry).playbackRate.value).toBeCloseTo(2 ** (((cry.midi ?? 0) - CRY_MIDI) / 12), 9);
      const ground = sounds(cry).buffer;
      pitches.add(cry.midi ?? 0);
      // In the air he goes on from there, on the voices of the same chord.
      let below = cry.midi ?? 0;
      for (const count of [2, 3]) {
        const higher = jump(count);
        expect(higher.midi).toBeGreaterThan(below);
        expect(pad.map((midi) => midi % 12)).toContain((higher.midi ?? 0) % 12);
        expect(higher.first).toBe(false);
        // In the air it is another cry: the one that only goes up, and shorter.
        const air = sounds(higher).buffer;
        expect(air).not.toBe(ground);
        expect(air?.duration ?? 1).toBeLessThan(0.8 * (ground?.duration ?? 0));
        below = higher.midi ?? 0;
      }
    }
    expect(pitches.size).toBeGreaterThan(1);
  });

  it('steps back when he jumps and jumps, comes back after a rest, and there is never more than one', () => {
    const { context, to, jump, wait } = stage(id, variant);
    // Before the song there is nothing else to give way to.
    to(START - 0.4);
    const own = paletteOf(id, variant).jump[0].level;
    const cries: FakeNode[] = [];
    const heard = () => {
      const source = sounds(jump(cries.length % 2 ? 2 : 1));
      cries.push(source);
      for (const before of cries.slice(0, -1)) {
        expect(before.endsAt).toBeLessThan(source.startsAt + 0.085);
        if (before.endsAt > source.startsAt) expect(level(before, source.startsAt + 0.05)).toBeLessThan(0.02 * own);
      }
      return level(source, source.startsAt);
    };
    const many = Array.from({ length: 6 }, () => {
      const one = heard();
      wait(0.1);
      return one;
    });
    many.forEach((value, index) => index && expect(value).toBeLessThanOrEqual(many[index - 1]));
    expect(many[1]).toBeLessThan(many[0]);
    expect(many[5]).toBeCloseTo(many[0] * 0.6, 6);
    wait(1);
    expect(heard()).toBeCloseTo(many[0], 6);
    context.goTo(1e3);
    for (const source of cries) expect(source.connected).toBe(false);
  });

  it('gives way to a note of the tune, and is silenced by a hit', () => {
    const { score, context, music, to, jump, wait } = stage(id, variant);
    const seconds = 60 / score.bpm;
    to(START - 0.4);
    const free = sounds(jump());
    const loud = level(free, free.startsAt);
    wait(1);
    const clock = () => START - 0.5 + context.currentTime / seconds;
    // It begins while he cries.
    const beside = sounds(jump());
    music.note({ beat: clock() + 0.05 / seconds, beats: 0.5, midi: score.root }, 1);
    expect(level(beside, beside.startsAt + 0.03)).toBeCloseTo(loud, 6);
    expect(level(beside, beside.startsAt + 0.15)).toBeCloseTo(loud / 2, 3);
    wait(1.5);
    // Caught early, it is still to come when he jumps.
    music.note({ beat: clock() + 0.08 / seconds, beats: 0.5, midi: score.root }, 1);
    const early = sounds(jump());
    expect(level(early, early.startsAt + 0.05)).toBeCloseTo(loud, 6);
    expect(level(early, early.startsAt + 0.16)).toBeCloseTo(loud / 2, 3);
    wait(1.5);
    // It has just begun.
    music.note({ beat: clock(), beats: 0.5, midi: score.root }, 1);
    wait(0.06);
    expect(level(sounds(jump()), context.currentTime + 0.002)).toBeCloseTo(loud / 2, 6);
    wait(1.5);
    const cut = sounds(jump());
    wait(0.05);
    const hit = context.currentTime;
    // A note that was on its way does not open it again.
    music.note({ beat: clock() + 0.06 / seconds, beats: 0.5, midi: score.root }, 1);
    music.cue('stumble');
    expect(level(cut, hit)).toBeCloseTo(loud, 6);
    // It closes; it is not cut, which would click.
    expect(level(cut, hit + 0.005)).toBeGreaterThan(loud * 0.6);
    expect(level(cut, hit + 0.06)).toBeLessThan(loud * 0.02);
    expect(level(cut, hit + 0.08)).toBeLessThan(loud * 0.01);
    expect(cut.endsAt).toBeLessThan(hit + 0.09);
  });

  it('changes nothing of what the band plays, however often he jumps', () => {
    const play = (jumps: number) => {
      const { score, context, music, memory, to, jump } = stage(id, variant);
      for (const phrase of Object.values(score.phrases)) phrase.notes.forEach((_, index) => memory.caught(phrase, index));
      const length = 2 * score.meter;
      const cries = new Set<FakeNode>();
      let left = jumps;
      let pictures = 0;
      for (let entry = 0; entry < 14; entry += 1) {
        const from = START + entry * length;
        to(from - 0.4);
        music.phrase(entry % score.form.length, from);
        const { notes = [] } = score.phrases[score.form[entry % score.form.length]] ?? {};
        for (const note of notes) {
          to(from + note.at - 0.1, () => {
            if (left > 0 && (pictures += 1) % 3 === 0) cries.add(sounds(jump(1 + (left-- % 2))));
          });
          music.note({ beat: from + note.at, beats: note.beats, midi: score.root }, 1);
          if (note.at === notes[2]?.at && entry % 4 === 1) music.cue('stumble');
        }
      }
      expect(cries.size).toBe(jumps);
      return {
        asked: context.asked.filter(({ role }) => role !== 'jump').map(({ sources: _, ...asked }) => asked),
        sources: context.sources.filter((source) => !cries.has(source))
          .map(({ startsAt, endsAt, playbackRate, frequency, buffer, to: [next] }) =>
            [startsAt, endsAt, playbackRate.value, frequency.value, buffer?.length, (next as FakeNode | undefined)?.gain?.value])
      };
    };
    const still = play(0);
    const restless = play(200);
    expect(still.sources.length).toBeGreaterThan(500);
    expect(restless.asked).toEqual(still.asked);
    expect(restless.sources).toEqual(still.sources);
  }, 60_000);
});

describe('softer', () => {
  it.each(['wounded-planet', 'moonlight-mountain', 'black-forest'] as const)('while %s answers, and where a silence is written', (id) => {
    const { score, to, jump } = stage(id);
    const length = 2 * score.meter;
    const answer = score.form.indexOf('R');
    to(START + answer * length + 1);
    expect(jump().level).toBe(0.6);
    to(START + (answer + 1) * length + 0.5);
    expect(jump().level).toBe(1);
    const rest = score.form.findIndex((name, entry) => entry > answer && score.phrases[name]?.rests.length);
    if (rest < 0) return;
    to(START + rest * length + score.phrases[score.form[rest]].rests[0] + 0.2);
    expect(jump().level).toBe(0.6);
  });
});

describe('when the encounter is over', () => {
  it.each(['a', 'b', 'c'])('nobody answers a jump or a hit, in the closing song or at the gathering: %s', (variant) => {
    const { score, context, music, memory, to } = stage('chomper', variant);
    const { M } = score.phrases;
    M.notes.forEach((_, index) => memory.caught(M, index));
    to(START + 10);
    const finale = START + 16;
    music.finale(finale, memory.ending());
    let asked = 0;
    to(finale + 60, () => {
      if (START - 0.5 + (context.currentTime * score.bpm) / 60 < finale + 0.05) return;
      const before = context.sources.length;
      music.cue('jump', 1 + (asked % 3));
      music.cue('stumble');
      expect(context.sources.length).toBe(before);
      asked += 1;
    });
    expect(asked).toBeGreaterThan(200);
  });
});

describe('a hit', () => {
  const all = { ...planets, moon: paletteOf('moonlight-mountain'), forest: paletteOf('black-forest'), chomper: paletteOf('chomper') };
  it.each(Object.entries(all))('is over soon in %s', (_name, { stumble }) => {
    const falls = stumble.flatMap((layer) => (layer.plays === 'fall' ? layer.falls : []));
    expect(falls.length).toBeGreaterThan(2);
    expect(falls[0][1]).toBe(0);
    expect(Math.max(...falls.map(([, after]) => after))).toBeLessThan(400);
  });
  it.each(bands)('is struck at once in %s %s', (id, variant) => {
    const { context, music, to } = stage(id, variant);
    to(START + 3.3);
    const now = context.currentTime;
    music.cue('stumble');
    const starts = context.asked[context.asked.length - 1].sources.map(({ startsAt }) => startsAt - now);
    expect(Math.min(...starts)).toBeCloseTo(0.002, 6);
    expect(Math.max(...starts)).toBeLessThan(0.4);
    // Every stroke where the palette writes it: a fall, not one blow.
    const [layer] = paletteOf(id, variant).stumble;
    if (layer.plays !== 'fall') throw new Error('No fall.');
    expect(starts).toHaveLength(layer.falls.length);
    starts.forEach((start, index) => expect(start).toBeCloseTo(Math.max(0.002, layer.falls[index][1] / 1000), 6));
    expect(new Set(starts.map((start) => start.toFixed(3))).size).toBe(new Set(layer.falls.map(([, after]) => after)).size);
  });
});

describe('the jump of the 2D game', () => {
  const read = (files: Record<string, string>) => Object.entries(files).filter(([path]) => !path.endsWith('.test.ts'));
  it('is nowhere in the 3D journey, whose two ways of playing ask the band', () => {
    const journey = read(import.meta.glob<string>('../**/*.ts', { query: '?raw', import: 'default', eager: true }));
    expect(journey.length).toBeGreaterThan(100);
    for (const [path, source] of journey) expect(source.includes('jump_player'), path).toBe(false);
    for (const name of ['run/runMode.ts', 'chomper/encounterMode.ts']) {
      const [, source] = journey.find(([path]) => path.endsWith(name)) ?? ['', ''];
      expect(source).toContain("cue('jump'");
      expect(source).not.toContain('audioCueBus');
    }
    const source = (name: string) => (journey.find(([path]) => path.endsWith(name)) ?? ['', ''])[1];
    // How often he has jumped goes with it, and a hit still asks for its own.
    expect(source('run/runMode.ts')).toContain("music?.cue('jump', event.count)");
    expect(source('run/runMode.ts')).toContain("music?.cue('stumble')");
    // Chomper: only a jump the rules allowed, and only while the game can be heard.
    expect(source('chomper/encounterMode.ts')).toMatch(
      /if \(!encounter\.jump\(\)\) return;[\s\S]{0,160}if \(host\.audible\(\)\) host\.music\(\)\?\.cue\('jump', jumpsUsed\)/
    );
  });
  it('is still asked for in the 2D game', () => {
    const game = read(import.meta.glob<string>(['../../game/systems/runner/RunnerLoopSystem.ts', '../../game/scenes/ChomperScene.ts'], { query: '?raw', import: 'default', eager: true }));
    expect(game).toHaveLength(2);
    for (const [path, source] of game) expect(source, path).toContain("type: 'jump_player'");
  });
});
