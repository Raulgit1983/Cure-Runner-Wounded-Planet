import { describe, expect, it } from 'vitest';
import { createDevi } from '../../characters/hero/devi';
import { createDivu } from '../../characters/hero/divu';
import { createLovu } from '../../characters/hero/lovu';
import { createHeroRig } from '../../characters/hero/rig';
import { fourSongs } from '../../scores/fourSongs';
import { BACKS, bodyPivotOf } from './backs';
import { beadParts, beadWorlds, createGatheringState, gatheringAt, LAST_DOWNBEAT, PICTURES, RUN_BEATS, SONG_BEATS } from './gathering';

const at = (beat: number, calm = false) => gatheringAt(beat, calm, createGatheringState());
const HOME = fourSongs[fourSongs.length - 1].from;

describe('the gathering at the shore', () => {
  it('has the three worlds in the order of the journey, and lasts as long as the song', () => {
    expect(beadWorlds).toEqual(['wounded-planet', 'moonlight-mountain', 'black-forest']);
    const last = fourSongs[fourSongs.length - 1];
    expect(SONG_BEATS).toBe(last.from + last.score.meter * 2);
    // Everybody has turned round on the first beat of the last bar.
    expect((LAST_DOWNBEAT - last.from) % last.score.meter).toBe(0);
  });

  it('gives a world its light while its own tune sounds, and not before', () => {
    beadParts.forEach(({ from, score }, i) => {
      expect(at(from - 0.7).beads[i]).toEqual({ up: 0, light: 0, ring: 0 });
      expect(at(from + 3.2).beads[i].up).toBe(1);
      const middle = at(from + score.meter).beads[i].light;
      expect(middle).toBeGreaterThan(0.2);
      expect(middle).toBeLessThan(1);
      expect(at(from + score.meter * 2 + 0.6).beads[i].light).toBeCloseTo(1, 9);
    });
  });

  it('lets one world sound at a time, and the three together in the last tune', () => {
    for (let beat = 0; beat < HOME - 0.5; beat += 0.25) {
      expect(at(beat).beads.filter(({ ring }) => ring > 0.5).length).toBeLessThanOrEqual(1);
    }
    expect(at(HOME + 0.2).beads.every(({ ring }) => ring > 0.9)).toBe(true);
    expect(at(LAST_DOWNBEAT + 0.2).beads.every(({ ring }) => ring > 0.9)).toBe(true);
  });

  it('brings the friends one after the other, without a jump, before the last tune', () => {
    for (const i of [0, 1]) {
      let before = RUN_BEATS;
      for (let beat = 8; beat < HOME; beat += 0.05) {
        const { toGo } = at(beat).friends[i];
        expect(toGo).toBeLessThanOrEqual(before + 1e-9);
        expect(before - toGo).toBeLessThan(0.075);
        before = toGo;
      }
      expect(before).toBe(0);
      expect(at(HOME).friends[i]).toEqual({ here: true, toGo: 0, running: false, look: 1 });
    }
    expect(at(16).friends[0].toGo).toBeLessThan(at(16).friends[1].toGo);
  });

  it('has everybody look at the worlds, and turned to us on the last downbeat', () => {
    const looking = at(HOME + 1);
    expect([looking.heroLook, looking.sharkLook, ...looking.friends.map(({ look }) => look)]).toEqual([1, 1, 1, 1]);
    expect(looking.finished).toBe(false);
    const end = at(LAST_DOWNBEAT + 0.5);
    expect([end.heroLook, end.sharkLook, ...end.friends.map(({ look }) => look)]).toEqual([0, 0, 0, 0]);
    expect(end.finished).toBe(true);
    expect(at(LAST_DOWNBEAT).heroLook).toBe(0);
  });

  it('stands still between two pictures in reduced motion', () => {
    const still = ({ beads, ...rest }: ReturnType<typeof at>) => ({ ...rest, finished: null, beads: beads.map(({ up }) => up) });
    const edges = [-4, ...PICTURES, SONG_BEATS];
    for (let i = 0; i < edges.length - 1; i += 1) {
      const first = still(at(edges[i], true));
      for (let beat = edges[i]; beat < edges[i + 1]; beat += 0.25) expect(still(at(beat, true))).toEqual(first);
      expect(first.picture).toBe(i);
      expect(first.friends.some(({ running }) => running)).toBe(false);
    }
    // The same pictures: everybody and three worlds, first looking away and then at us.
    expect(at(HOME, true)).toMatchObject({ shot: 1, heroLook: 1, friends: [{ here: true, look: 1 }, { here: true, look: 1 }] });
    expect(at(LAST_DOWNBEAT, true)).toMatchObject({ heroLook: 0, finished: true, friends: [{ here: true, look: 0 }, { here: true, look: 0 }] });
  });
});

describe('the backs of the three', () => {
  it.each(Object.entries({ devi: createDevi, lovu: createLovu, divu: createDivu }))('%s has the shape of his model', (id, build) => {
    const model = build();
    expect(BACKS[id as keyof typeof BACKS].body).toEqual(model.body);
    const { bones } = createHeroRig(model, 10);
    expect(bodyPivotOf(bones[0])).toBe(bones[2]);
  });
});
