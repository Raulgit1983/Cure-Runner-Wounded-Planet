import type { Kit, World } from '../../../contracts';
import { createPlaceholderHazards } from '../../../play/placeholderHazards';

/** Placeholder. Its builder replaces this folder. */
export const createHazards = (kit: Kit, world: World) =>
  createPlaceholderHazards(kit, world, { dark: '#23405c', body: '#8fb9d6', tip: '#f4fbff', ledge: '#5d7f88' });
