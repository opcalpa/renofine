import { describe, expect, it } from 'vitest';
import { forgetCamera, keepCamera, keptCamera, onScreenPart, planOnScreenMM } from './cameraMemory';

const plan = { zoom: 1, panX: 0, panY: 0 };
const view = { from: [1, 2, 3] as [number, number, number], at: [4, 5, 6] as [number, number, number] };

describe('cameraMemory', () => {
  it('stands where it was only on the same plan, selection and plan view', () => {
    forgetCamera();
    keepCamera('p', view, ['b', 'a'], plan);
    expect(keptCamera('p', ['a', 'b'], plan)).toEqual(view);
    expect(keptCamera('q', ['a', 'b'], plan)).toBeNull();
    expect(keptCamera('p', ['a'], plan)).toBeNull();
    expect(keptCamera('p', ['a', 'b'], { ...plan, panX: 40 })).toBeNull();
  });

  it('frames the part of the plan on screen, or nothing when it all shows', () => {
    const screen = planOnScreenMM({ zoom: 2, panX: -200, panY: 0 }, 0.1, 1000, 800);
    expect(screen).toEqual({ minX: 1000, maxX: 6000, minZ: 0, maxZ: 4000 });
    const home = { minX: 0, maxX: 20000, minZ: 0, maxZ: 8000 };
    expect(onScreenPart(home, screen)).toEqual({ minX: 1000, maxX: 6000, minZ: 0, maxZ: 4000 });
    expect(onScreenPart(home, { minX: -5000, maxX: 30000, minZ: -1000, maxZ: 9000 })).toBeNull();
    expect(onScreenPart(home, { minX: 40000, maxX: 50000, minZ: 0, maxZ: 10 })).toBeNull();
  });
});
