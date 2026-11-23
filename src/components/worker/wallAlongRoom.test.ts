import { describe, expect, it } from 'vitest';
import { alongRoom } from './wallAlongRoom';

// World units, 10 mm each: a bath 2 × 2.5 m whose east wall runs on 3 m further along the hall.
const bath = [{ x: 410, y: 0 }, { x: 625, y: 0 }, { x: 625, y: 235 }, { x: 410, y: 235 }];

describe('alongRoom', () => {
  it('lights only the stretch of a long wall that faces the room', () => {
    expect(alongRoom({ x1: 630, y1: -10, x2: 630, y2: 540 }, bath)).toEqual({ x1: 630, y1: 0, x2: 630, y2: 235 });
  });

  it('keeps a wall no corner of the room is near', () => {
    const far = { x1: 900, y1: 0, x2: 900, y2: 300 };
    expect(alongRoom(far, bath)).toBe(far);
  });

  it('keeps a wall that already ends with the room', () => {
    expect(alongRoom({ x1: 630, y1: 0, x2: 630, y2: 235 }, bath)).toEqual({ x1: 630, y1: 0, x2: 630, y2: 235 });
  });
});
