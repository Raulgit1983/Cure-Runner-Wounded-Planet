import { describe, expect, it } from 'vitest';
import { createAnswerRoom } from './answerRoom';
import { FakeContext, FakeParam } from './fakeContext';

const room = () => {
  const context = new FakeContext();
  const volume = new FakeParam(0.4);
  const answers = createAnswerRoom(context.asContext, { goes: 90, returns: 55 });
  answers.add(volume as unknown as AudioParam, 0.4, 0.25);
  return { context, volume, answers };
};

describe('the volumes of an answer', () => {
  it('are there on the beat, and back on the next one', () => {
    const { context, volume, answers } = room();
    context.goTo(1);
    answers.move(1.12, 'sung');
    expect(volume.read(1.02)).toBeCloseTo(0.4, 6);
    expect(volume.read(1.12)).toBeCloseTo(0.1, 6);
    context.goTo(5);
    answers.move(5.12, 'over');
    expect(volume.read(5.06)).toBeCloseTo(0.1, 6);
    expect(volume.read(5.12)).toBeCloseTo(0.4, 6);
    expect(volume.read(9)).toBeCloseTo(0.4, 6);
  });

  it('are not left half way if nobody plays through them meanwhile', () => {
    const { context, volume, answers } = room();
    const last = () => volume.moves[volume.moves.length - 1];
    answers.move(1.12, 'sung');
    expect(last()).toMatchObject({ kind: 'target', value: 0.1 });
    context.goTo(5);
    answers.move(5.12, 'over');
    expect(last()).toMatchObject({ kind: 'target', value: 0.4 });
    answers.move(9, 'sung');
    answers.rest(9.5);
    expect(last()).toMatchObject({ kind: 'target', value: 0.4 });
    expect(volume.read(9.5)).toBeCloseTo(0.4, 6);
  });
});
