import { describe, expect, it } from 'vitest';
import type { SymbolId } from '../contracts';
import { headsInBar } from './symbolPlayer';

const starts = (symbol: SymbolId) => {
  const steps = headsInBar(symbol);
  return steps.filter((head, i) => head >= 0 && (i === 0 || steps[i - 1] !== head)).length;
};

describe('the bar of the symbols page', () => {
  it('sounds each symbol for what it is worth', () => {
    expect(starts('ee')).toBe(8);
    expect(starts('ssss')).toBe(16);
    expect(headsInBar('w')).toEqual(new Array(16).fill(0));
    expect(headsInBar('H')).toEqual([...new Array(12).fill(0), -1, -1, -1, -1]);
    expect(headsInBar('r')).toEqual([0, 0, 0, 0, -1, -1, -1, -1, 0, 0, 0, 0, -1, -1, -1, -1]);
  });
});
