import type { Kit } from '../../../contracts';
import { createPlaceholderFound } from '../../../play/placeholderFound';

/** Placeholder. Its builder replaces this folder. */
export const createFound = (kit: Kit) => createPlaceholderFound(kit, 'moonlight-shard');
