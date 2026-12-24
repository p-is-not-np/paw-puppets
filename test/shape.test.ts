import { expect, it } from 'vitest';
import { readShape } from '../src/shape';
import check from './shapes.check.json';

it('gives the same answers as the net that was trained in Python', () => {
  check.points.forEach((points, i) => {
    const got = readShape(new Float32Array(points.flat()));
    got.forEach((p, k) => expect(p).toBeCloseTo(check.probabilities[i][k], 3));
  });
});
