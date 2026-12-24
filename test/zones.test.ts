import { expect, it } from 'vitest';
import { palmSize, withoutTwins } from '../src/hands';
import poses from '../src/poses.json';
import { zonesFor } from '../src/tracker';

it('covers the picture, with room for a whole hand where the zones overlap', () => {
  for (const [w, h] of [[1280, 720], [1920, 1080], [640, 480]]) {
    const [a, b] = zonesFor(w, h);
    expect(a.x).toBe(0);
    expect(b.x + b.w).toBe(w);
    expect(a.x + a.w - b.x).toBeGreaterThan(w * 0.3);
  }
});

it('looks at the whole picture with one tracker', () => {
  expect(zonesFor(1280, 720, 1)).toEqual([{ x: 0, y: 0, w: 1280, h: 720 }]);
  expect(zonesFor(720, 1280)).toEqual([{ x: 0, y: 0, w: 720, h: 1280 }]);
});

it('drops the second sighting of a hand and keeps its neighbour', () => {
  const at = (x: number) => Float32Array.from(poses.fox, (v, i) => v * 100 + (i % 2 ? 300 : x));
  expect(palmSize(at(0))).toBeGreaterThan(90);
  expect(withoutTwins([at(300), at(308), at(480)])).toHaveLength(2);
});
