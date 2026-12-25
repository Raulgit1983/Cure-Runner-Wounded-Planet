import { describe, expect, it } from 'vitest';
import { singleJump } from '../game/jumpPhysics';
import { createShowOff } from './showOff';

const STEP = 1 / 60;
const BEAT = 60 / 112;
const play = (seconds: number, calm: boolean, tap?: number) => {
  const show = createShowOff();
  show.start(3.3);
  const seen: string[] = [];
  let top = 0;
  for (let time = 0; time < seconds; time += STEP) {
    if (tap !== undefined && Math.abs(time - tap) < STEP / 2) show.jump();
    show.step(STEP, 3.3 + time / BEAT, calm);
    if (seen[seen.length - 1] !== show.phase) seen.push(show.phase);
    top = Math.max(top, show.motion.height);
  }
  return { seen, top };
};

describe('who he is, in three seconds', () => {
  it('runs, jumps his real jump, lands, poses and waits', () => {
    const { seen, top } = play(4.8, false);
    expect(seen).toEqual(['run', 'air', 'landed', 'pose', 'still']);
    expect(top).toBeCloseTo(singleJump.apex, 1);
  });
  it('only poses with reduced motion', () => {
    const { seen, top } = play(3.4, true);
    expect(seen).toEqual(['pose', 'still']);
    expect(top).toBe(0);
  });
  it('a tap interrupts it with a jump, and no pose follows', () => {
    expect(play(3, false, 0.5).seen).toEqual(['run', 'air', 'landed', 'still']);
  });
  it('taps in the air are the jumps of the run', () => {
    const show = createShowOff();
    show.jump();
    for (let i = 0; i < 20; i += 1) show.step(STEP, 0, false);
    show.jump();
    show.step(STEP, 0, false);
    expect(show.motion.jumps).toBe(2);
  });
});
