import { afterEach, describe, expect, it } from 'vitest';
import type { ChapterId } from '../../contracts';
import { fourSongs } from '../../scores/fourSongs';
import { volumeOf, type Layer, type Palette } from '../palette';
import { closingLightOf, closingPaletteOf, HOME, VISITS } from './closing';
import { paletteOf, planets } from './index';

const worlds: ChapterId[] = ['wounded-planet', 'moonlight-mountain', 'black-forest', 'chomper'];
const playersOf = (layers: readonly Layer[]) => layers.map(({ plays, octave = 0 }) => `${plays} ${octave}`);
/** How loud a layer is when it leaves its band. */
const heard = (palette: Palette, layer: Layer) => layer.level * volumeOf(palette);

describe('the band of the closing song', () => {
  afterEach(() => {
    delete (planets as Record<string, Palette>).test;
  });

  it.each(worlds)('has the tune of %s sung by the players of that world', (id) => {
    for (const variant of ['a', 'b', 'c']) {
      const [own, here] = [paletteOf(id, variant), closingPaletteOf(id, 'passes', variant)];
      expect(playersOf(here.lead)).toEqual(playersOf(own.lead).slice(0, here.lead.length));
      expect(here.lead.map(({ level }) => level)).toEqual(own.lead.slice(0, here.lead.length).map(({ level }) => level));
      expect(playersOf(own.memory)).toContain(playersOf(here.memory)[0]);
      if (here.figure.length) expect(playersOf(own.figure)[0]).toBe(playersOf(here.figure)[0]);
      // On the way nobody stays behind, and nothing is there that only an encounter needs.
      expect([here.exit, here.answer]).toEqual([undefined, undefined]);
      expect([...here.beds, ...here.stumble, ...here.shield, ...here.found]).toHaveLength(0);
      expect(closingLightOf(id, 'passes')).toBe(VISITS[id].light);
    }
  });

  it('is whatever the palette of a world says when it is asked', () => {
    const another: Palette = { ...paletteOf('wounded-planet', 'a'), lead: [{ plays: 'harp', level: 0.2 }] };
    (planets as Record<string, Palette>).test = another;
    for (const part of ['passes', 'gathers'] as const) expect(playersOf(closingPaletteOf('wounded-planet', part, 'test').lead)).toEqual(['harp 0']);
  });

  it.each(['a', 'b', 'c'])('ends at home with a guest from every world, each as loud as it is there: %s', (variant) => {
    const last = fourSongs[fourSongs.length - 1].score.chapter;
    const here = closingPaletteOf(last, 'gathers', variant);
    expect(playersOf(here.lead)[0]).toBe(playersOf(paletteOf(last, variant).lead)[0]);
    expect(new Set([last, ...Object.values(HOME.guests).map(([world]) => world)]).size).toBe(4);
    for (const role of ['memory', 'figure', 'bell'] as const) {
      const [from, dB] = HOME.guests[role];
      const theirs = paletteOf(from);
      const [guest] = here[role];
      const same = theirs[role].find((layer) => layer.plays === guest.plays && layer.only !== 'alone');
      expect(same).toBeDefined();
      const own = heard({ ...here, trim: paletteOf(last, variant).trim }, guest);
      expect(20 * Math.log10(own / heard(theirs, same as Layer))).toBeCloseTo(dB, 5);
    }
    // One thing goes on when everybody has stopped.
    expect(here.exit?.cuts).toBe(true);
    expect(closingLightOf(last, 'gathers')).toBe(1);
  });

  it('is small, dry, and holds its chords without a table', () => {
    for (const id of worlds) {
      for (const variant of ['a', 'b', 'c']) {
        for (const part of ['passes', 'gathers'] as const) {
          const here = closingPaletteOf(id, part, variant);
          expect(here.space.room).toBe('walls');
          expect(here.memory.length + here.bass.length + here.figure.length + here.bell.length).toBeLessThanOrEqual(5);
          expect(here.pad.every(({ plays }) => plays === 'analogue' || plays === 'cello')).toBe(true);
          // Of those who blow, only the tune has breath.
          for (const layer of [...here.lead.slice(1), ...here.memory, ...here.bass]) if ('breath' in layer) expect(layer.breath).toBe(false);
        }
      }
    }
  });
});
