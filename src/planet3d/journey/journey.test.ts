import { describe, expect, it } from 'vitest';
import { journeyStages } from '@/game/content/journeyStages';
import { STAGE_OVERLAY_COPY } from '@/game/content/overlayText';
import { chapterOrder, chapters, firstChapter } from '../chapters/registry';
import type { ChapterId } from '../contracts';
import { backFrom, nextState, type JourneyEvent, type JourneyState } from './journeyMachine';
import { PROGRESS_KEY, reach, readReached } from './progress';
import { wordsOf } from './words';

const walk = (state: JourneyState, ...events: JourneyEvent[]) => events.reduce(nextState, state);
const start: JourneyState = { place: 'moving', chapter: firstChapter, paused: false };
const play: JourneyEvent[] = [{ type: 'mounted' }, { type: 'arrived' }, { type: 'begin' }, { type: 'finale' }];

describe('the chain of worlds', () => {
  it('is the same as in the 2D game', () => {
    for (const id of ['wounded-planet', 'moonlight-mountain', 'black-forest'] as const) {
      expect(chapters[id].next).toBe(journeyStages[id].nextStage ?? 'chomper');
    }
    expect(chapters.chomper.next).toBe('poster');
  });

  it('goes from the first world to the poster', () => {
    let state = start;
    for (const id of chapterOrder) {
      expect(state.chapter).toBe(id);
      const { next } = chapters[id];
      state = walk(state, ...play, { type: 'done', poster: next === 'poster' });
      if (next !== 'poster') state = walk(state, { type: 'go', chapter: next });
    }
    expect(state.place).toBe('poster');
    expect(walk(state, { type: 'go', chapter: firstChapter }).place).toBe('moving');
  });
});

describe('the journey', () => {
  it('ignores what makes no sense where it is', () => {
    const card = walk(start, ...play, { type: 'done', poster: false });
    const moving = walk(card, { type: 'go', chapter: 'black-forest' });
    expect(walk(moving, { type: 'go', chapter: 'chomper' })).toBe(moving);
    expect(walk(start, { type: 'begin' })).toBe(start);
    expect(walk(card, { type: 'begin' }, { type: 'finale' }, { type: 'pause' })).toBe(card);
    const playing = walk(start, ...play.slice(0, 3));
    expect(walk(playing, { type: 'again' })).toBe(playing);
    expect(walk(playing, { type: 'done', poster: false })).toBe(playing);
  });

  it('pauses only while playing, and can start over from there', () => {
    const paused = walk(start, ...play.slice(0, 3), { type: 'pause' });
    expect(paused.paused).toBe(true);
    expect(walk(paused, { type: 'resume' }).paused).toBe(false);
    expect(walk(paused, { type: 'again' })).toEqual({ place: 'play', chapter: firstChapter, paused: false });
  });

  it('can try again a world that did not arrive', () => {
    const failed = walk(start, { type: 'failed' });
    expect(failed.place).toBe('failed');
    expect(walk(failed, { type: 'go', chapter: failed.chapter }).place).toBe('moving');
  });
});

describe('the words at the end of a world', () => {
  it('are those of the 2D game, and never say the title twice', () => {
    for (const id of chapterOrder) {
      const { end } = wordsOf(id);
      if (id === 'chomper') expect(end).toBeNull();
      else {
        expect(end?.finishBody).toBeTruthy();
        expect(STAGE_OVERLAY_COPY[id].finishBody.endsWith(end?.finishBody ?? '-')).toBe(true);
        expect(end?.finishBody).not.toContain(end?.finishTitle);
      }
    }
  });
});

describe('the back gesture', () => {
  const at = (place: JourneyState['place'], paused = false): JourneyState => ({ place, chapter: 'chomper', paused });

  it('hurries an ending, like a tap, and never throws it away', () => {
    expect(backFrom(at('ending'), false)).toBe('hurry');
  });

  it('asks before leaving a poster, a card, an opening or a flight', () => {
    for (const place of ['poster', 'card', 'entry', 'arrive', 'moving'] as const) expect(backFrom(at(place), false)).toBe('ask');
  });

  it('pauses the game first, and asks from the pause', () => {
    expect(backFrom(at('play'), true)).toBe('pause');
    for (const canPause of [true, false]) expect(backFrom(at('play', true), canPause)).toBe('ask');
    // Between two attempts there is nothing to pause.
    expect(backFrom(at('play'), false)).toBe('ask');
  });

  it('leaves when the world did not come', () => {
    expect(backFrom(at('failed'), false)).toBe('leave');
  });
});

describe('progress', () => {
  const memory = (first?: string) => {
    let value: string | null = first ?? null;
    return { getItem: () => value, setItem: (_: string, next: string) => void (value = next), read: () => value };
  };

  it('only moves forward', () => {
    const store = memory();
    expect(readReached(store)).toBe(firstChapter);
    reach('black-forest', store);
    reach('moonlight-mountain', store);
    expect(readReached(store)).toBe('black-forest');
    expect(store.read()).toBe('{"reached":"black-forest"}');
    expect(PROGRESS_KEY).toBe('mateo.journey3d.progress.v1');
  });

  it('starts at the first world when what is stored makes no sense', () => {
    for (const text of ['', '{', 'null', '3', '{"reached":"mars"}', '{"reached":7}']) {
      expect(readReached(memory(text))).toBe(firstChapter);
    }
  });

  it('works without any storage', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      }
    };
    expect(readReached(blocked)).toBe(firstChapter);
    expect(() => reach('chomper' as ChapterId, blocked)).not.toThrow();
    expect(readReached(null)).toBe(firstChapter);
  });
});
