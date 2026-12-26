/**
 * The gathering is a file of its own: only who reaches the last note needs it.
 * It is asked for as he arrives at the shore. Once here it stays, so that the
 * next encounter has it from its first moment.
 */
type GatheringFile = typeof import('./gatheringScene');

let file: GatheringFile | null = null;

export const gatheringFile = () => file;

/** Never fails: without the file the answer is null, and it can be asked for again. */
export const fetchGatheringFile = async (): Promise<GatheringFile | null> => {
  try {
    file ??= await import('./gatheringScene');
  } catch (error) {
    if (import.meta.env.DEV) console.error('[planet3d]', error);
  }
  return file;
};
