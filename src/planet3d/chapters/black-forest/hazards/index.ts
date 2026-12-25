import type { Kit, World } from '../../../contracts';
import { createPlaceholderHazards } from '../../../play/placeholderHazards';

/** Placeholder. Its builder replaces this folder. */
export const createHazards = (kit: Kit, world: World) =>
  createPlaceholderHazards(kit, world, { dark: '#1d120e', body: '#5a4136', tip: '#ff7a22', ledge: '#6b5650' });
