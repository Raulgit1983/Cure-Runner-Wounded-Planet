import type { ChapterId } from '../contracts';
import { chapterOrder, firstChapter, isChapterId } from '../chapters/registry';

/**
 * The furthest world reached, and nothing else: no notes, no counts, no times.
 * It only moves forward, and a browser that blocks storage simply starts at
 * the first world every time.
 */
export const PROGRESS_KEY = 'mateo.journey3d.progress.v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const browserStore = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const readReached = (store: Store | null = browserStore()): ChapterId => {
  try {
    const { reached } = JSON.parse(store?.getItem(PROGRESS_KEY) ?? 'null') ?? {};
    return isChapterId(reached) ? reached : firstChapter;
  } catch {
    return firstChapter;
  }
};

export const reach = (id: ChapterId, store: Store | null = browserStore()) => {
  if (chapterOrder.indexOf(id) <= chapterOrder.indexOf(readReached(store))) return;
  try {
    store?.setItem(PROGRESS_KEY, JSON.stringify({ reached: id }));
  } catch {
    // Full or blocked: the journey goes on, it is only not remembered.
  }
};
