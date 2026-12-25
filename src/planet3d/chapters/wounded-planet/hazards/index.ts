import type { Kit, World } from '../../../contracts';
import { createPlaceholderHazards } from '../../../play/placeholderHazards';

/** Placeholder. Its builder replaces this folder. */
export const createHazards = (kit: Kit, world: World) =>
  createPlaceholderHazards(kit, world, { dark: '#2c1a36', body: '#5b2f55', tip: '#ff6a4a', ledge: '#8f9b86' });
