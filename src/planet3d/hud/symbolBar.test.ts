import { describe, expect, it } from 'vitest';
import type { SymbolId } from '../contracts';
import { symbols } from '../game/notation';
import { blocksOfBar } from './symbolBar';

describe('one bar of a symbol', () => {
  it('always fills four beats, without holes or overlaps', () => {
    for (const symbol of Object.keys(symbols) as SymbolId[]) {
      let at = 0;
      for (const block of blocksOfBar(symbol)) {
        expect(block.at).toBe(at);
        at += block.beats;
      }
      expect(at).toBe(4);
    }
  });
  it('shows what each value is worth', () => {
    expect(blocksOfBar('ssss').filter(({ at }) => at < 1)).toHaveLength(4);
    expect(blocksOfBar('h').map(({ beats }) => beats)).toEqual([2, 2]);
    expect(blocksOfBar('w')).toEqual([{ at: 0, beats: 4, silent: false }]);
    expect(blocksOfBar('H')).toEqual([
      { at: 0, beats: 3, silent: false },
      { at: 3, beats: 1, silent: true }
    ]);
    expect(blocksOfBar('r').map(({ silent }) => silent)).toEqual([false, true, false, true]);
  });
});
