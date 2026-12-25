import type { ChapterDefinition, ChapterId } from '../contracts';

/**
 * The journey, in order. Light on purpose: each world is only downloaded when
 * it is about to be needed.
 */
export const chapters: Readonly<Record<ChapterId, ChapterDefinition>> = {
  'wounded-planet': {
    id: 'wounded-planet',
    kind: 'run',
    next: 'moonlight-mountain',
    load: async () => (await import('./wounded-planet')).chapter
  },
  'moonlight-mountain': {
    id: 'moonlight-mountain',
    kind: 'run',
    next: 'black-forest',
    load: async () => (await import('./moonlight-mountain')).chapter
  },
  'black-forest': {
    id: 'black-forest',
    kind: 'run',
    next: 'chomper',
    load: async () => (await import('./black-forest')).chapter
  },
  chomper: {
    id: 'chomper',
    kind: 'encounter',
    next: 'poster',
    load: async () => (await import('./chomper')).chapter
  }
};

export const chapterOrder: readonly ChapterId[] = ['wounded-planet', 'moonlight-mountain', 'black-forest', 'chomper'];
export const firstChapter = chapterOrder[0];

export const isChapterId = (value: unknown): value is ChapterId => chapterOrder.includes(value as ChapterId);
