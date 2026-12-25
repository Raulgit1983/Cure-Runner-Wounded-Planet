import { createGardenPlan, GARDEN_CLEARANCE_DEGREES, pickSite } from './gardenPlan';
import { describe, expect, it } from 'vitest';
import { BEAT_ANGLE, BEATS_PER_LAP, PLANET_RADIUS, TRACK_BAND_DEGREES } from '../content/worldConfig';
import { createBeatClock } from '../core/beatClock';
import { createQualityLadder, QUALITY_LADDER } from '../core/qualityLadder';
import { trackPose, trackPoseInWorld } from '../core/trackSpace';
import { createPlanetLayout, lightForProgress } from './planetLayout';
import { ROOT_PLANS } from './rootPlans';

describe('planet layout', () => {
  const layout = createPlanetLayout();

  it('is the same planet every time', () => {
    expect(createPlanetLayout()).toEqual(layout);
  });

  it('covers the whole sphere: hubs, struts and panels satisfy Euler', () => {
    expect(layout.hubs.length - layout.struts.length + layout.panels.length).toBe(2);
  });

  it('keeps the hand-drawn irregularity: 4 to 8 spokes and mixed ring sizes', () => {
    const spokes = layout.hubs.map(
      (hub) => layout.struts.filter((strut) => strut.a === hub.index || strut.b === hub.index).length
    );
    expect(Math.min(...spokes)).toBeGreaterThanOrEqual(4);
    expect(Math.max(...spokes)).toBeLessThanOrEqual(8);
    expect(new Set(spokes).size).toBeGreaterThan(1);
  });

  it('leaves the running line free of ring hubs and roots', () => {
    for (const hub of layout.hubs) {
      const clearance = (Math.abs(hub.latitude) * Math.PI * PLANET_RADIUS) / 180 - hub.radius;
      expect(clearance).toBeGreaterThan(1.4);
    }
    for (const root of ROOT_PLANS) expect(Math.abs(root.latitude)).toBeGreaterThan(TRACK_BAND_DEGREES);
  });

  it('wakes every light exactly once, nearest the track first', () => {
    expect([...layout.wakeOrder].sort((a, b) => a - b)).toEqual(
      Array.from({ length: layout.lightCount }, (_, index) => index)
    );
    for (let rank = 0; rank < layout.lightCount; rank += 1) {
      expect(lightForProgress(rank, layout.lightCount, 0)).toBe(0);
      expect(lightForProgress(rank, layout.lightCount, 1)).toBe(1);
    }
  });
});

describe('track space', () => {
  it('brings an object ahead to the top after running that far', () => {
    const ahead = BEAT_ANGLE * 3;
    expect(trackPoseInWorld(ahead, 0).position[0]).toBeGreaterThan(0);
    const arrived = trackPoseInWorld(ahead, ahead, 0.5).position;
    expect(arrived[0]).toBeCloseTo(0);
    expect(arrived[1]).toBeCloseTo(PLANET_RADIUS + 0.5);
  });

  it('keeps forward and up perpendicular with a lateral offset', () => {
    const pose = trackPose(1.1, 0, 2);
    const dot = pose.up.reduce((sum, value, index) => sum + value * pose.forward[index], 0);
    expect(dot).toBeCloseTo(0);
  });
});

describe('garden', () => {
  const sites = createGardenPlan(createPlanetLayout());

  it('keeps every plant off the path and is the same garden every time', () => {
    for (const site of sites) expect(Math.abs(site.latitude)).toBeGreaterThan(GARDEN_CLEARANCE_DEGREES);
    expect(createGardenPlan(createPlanetLayout())).toEqual(sites);
  });

  it('has an answer in sight wherever the hero is, asleep ones first', () => {
    for (let travel = 0; travel < Math.PI * 2; travel += 0.05) {
      expect(pickSite(sites, () => false, travel)?.asleep).toBe(true);
      expect(pickSite(sites, () => true, travel)?.asleep).toBe(false);
    }
  });
});

describe('beat clock', () => {
  it('reports each beat once whatever the step size', () => {
    const clock = createBeatClock(120);
    const heard: number[] = [];
    clock.onBeat((beat) => heard.push(beat));
    clock.advance(0.49);
    clock.advance(0.02);
    clock.advance(1.5);
    expect(heard).toEqual([1, 2, 3, 4]);
    expect(BEATS_PER_LAP * BEAT_ANGLE).toBeCloseTo(Math.PI * 2);
  });
});

describe('quality ladder', () => {
  /** Plays the frames of a device whose frame time depends on the level. */
  const run = (frameMs: (level: number, frame: number) => number, frames = 4000, start = 0) => {
    const ladder = createQualityLadder(start);
    const seen = new Set([ladder.level]);
    for (let i = 0; i < frames; i += 1) {
      ladder.sample(frameMs(ladder.level, i));
      seen.add(ladder.level);
    }
    return { ladder, seen };
  };

  it('ignores single hitches', () => {
    expect(run((_, frame) => (frame % 60 === 0 ? 400 : 16.6)).seen).toEqual(new Set([0]));
  });

  it('goes down while each step helps, and stays where it is quick enough', () => {
    expect(run((level) => [40, 30, 24, 17, 15][level]).ladder.level).toBe(3);
    expect(run((level) => [90, 75, 62, 50, 40][level]).ladder.level).toBe(QUALITY_LADDER.length - 1);
  });

  it('reaches past one step that changes nothing', () => {
    // A 60 Hz screen rounds 28 ms and 22 ms up to the same 33 ms.
    expect(run((level) => [33.3, 33.3, 16.7, 16.7, 16.7][level]).ladder.level).toBe(2);
  });

  it('gives the quality back on a screen capped at 30 pictures a second', () => {
    const capped = run((_, frame) => 33.3 + (frame % 3) * 0.2);
    expect(capped.ladder.level).toBe(0);
    expect(Math.max(...capped.seen)).toBeLessThanOrEqual(2);
    for (let i = 0; i < 4000; i += 1) capped.ladder.sample(33.4);
    expect(capped.ladder.level).toBe(0);
  });

  it('starts again if a capped phone later becomes really slow', () => {
    const { ladder } = run(() => 33.3);
    for (let i = 0; i < 2000; i += 1) ladder.sample([70, 58, 46, 38, 33][ladder.level]);
    expect(ladder.level).toBeGreaterThan(1);
  });

  it('stays where it is pinned', () => {
    const ladder = createQualityLadder();
    ladder.pin('medium');
    for (let i = 0; i < 500; i += 1) ladder.sample(60);
    expect(ladder.level).toBe(2);
  });
});
