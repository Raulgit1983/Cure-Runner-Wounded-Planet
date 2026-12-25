import type { ChapterId } from '../contracts';

/**
 * Where the journey is, as plain data. An event that makes no sense where we
 * are changes nothing, so a double tap or a late answer can never do harm.
 *
 *   moving -> arrive -> entry -> play -> ending -> card -> moving ...
 *                                           \-> poster (after Chomper)
 */
export type Place = 'moving' | 'arrive' | 'entry' | 'play' | 'ending' | 'card' | 'poster' | 'failed';

export interface JourneyState {
  readonly place: Place;
  readonly chapter: ChapterId;
  readonly paused: boolean;
}

export type JourneyEvent =
  | { type: 'go'; chapter: ChapterId }
  /** From anywhere. Only the debug handle uses it. */
  | { type: 'jump'; chapter: ChapterId }
  | { type: 'mounted' }
  | { type: 'failed' }
  | { type: 'arrived' }
  | { type: 'begin' }
  | { type: 'finale' }
  | { type: 'done'; poster: boolean }
  | { type: 'again' }
  | { type: 'pause' }
  | { type: 'resume' };

const LEAVE_FROM: readonly Place[] = ['entry', 'card', 'poster', 'failed'];

export const nextState = (state: JourneyState, event: JourneyEvent): JourneyState => {
  const { place, paused } = state;
  const to = (next: Place, chapter = state.chapter): JourneyState => ({ place: next, chapter, paused: false });
  switch (event.type) {
    case 'jump':
      return to('moving', event.chapter);
    case 'go':
      return LEAVE_FROM.includes(place) ? to('moving', event.chapter) : state;
    case 'mounted':
      return place === 'moving' ? to('arrive') : state;
    case 'failed':
      return place === 'moving' ? to('failed') : state;
    case 'arrived':
      return place === 'arrive' ? to('entry') : state;
    case 'begin':
      return place === 'entry' || place === 'arrive' ? to('play') : state;
    case 'finale':
      return place === 'play' ? to('ending') : state;
    case 'done':
      return place === 'ending' ? to(event.poster ? 'poster' : 'card') : state;
    case 'again':
      return place === 'card' || (place === 'play' && paused) ? to('play') : state;
    case 'pause':
      return place === 'play' && !paused ? { ...state, paused: true } : state;
    case 'resume':
      return paused ? { ...state, paused: false } : state;
  }
};
