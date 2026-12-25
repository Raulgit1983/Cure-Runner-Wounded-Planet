import type { SymbolId } from '../contracts';
import { symbols } from '../game/notation';

/** One bar of four beats, in quarters of a beat, as the symbol player counts it. */
export const STEPS_IN_BAR = 16;

export interface BarBlock {
  /** In beats from the start of the bar. */
  at: number;
  beats: number;
  silent: boolean;
}

/**
 * The symbol again and again until the bar is full, as lengths side by side.
 * What is left over is silence; the rest itself takes turns with a negra.
 */
export const blocksOfBar = (symbol: SymbolId): BarBlock[] => {
  const sounds: readonly SymbolId[] = symbol === 'r' ? ['q', 'r'] : [symbol];
  const every = sounds.reduce((sum, id) => sum + symbols[id].beats, 0);
  const blocks: BarBlock[] = [];
  let at = 0;
  for (; at + every <= 4; at += every) {
    let from = at;
    for (const id of sounds) {
      const { heads, beats } = symbols[id];
      if (!heads.length) blocks.push({ at: from, beats, silent: true });
      for (const head of heads) blocks.push({ at: from + head.at, beats: head.beats, silent: false });
      from += beats;
    }
  }
  if (at < 4) blocks.push({ at, beats: 4 - at, silent: true });
  return blocks;
};
