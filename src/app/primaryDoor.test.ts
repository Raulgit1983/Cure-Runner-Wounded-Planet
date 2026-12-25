import { describe, expect, it } from 'vitest';
import { doorsFor } from './primaryDoor';

describe('doors', () => {
  it('always leaves both games reachable', () => {
    expect(doorsFor('3d')).toEqual({ main: '3d', quick: '2d' });
    expect(doorsFor('2d')).toEqual({ main: '2d', quick: '3d' });
  });
});
