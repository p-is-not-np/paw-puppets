import net from './shapes.json';
import type { Hand } from './hands';

/**
 * WHICH ANIMAL A HAND LOOKS LIKE. A very small neural net, trained by tools/train.py on
 * 618,000 labelled hands from HaGRIDv2. One hand takes a few hundredths of a millisecond.
 */
export type Shape = (typeof SHAPES)[number];
export const SHAPES = [
  'bunny', 'giraffe', 'unicorn', 'triceratops', 'open', 'fox', 'cow',
  'rooster', 'turtle', 'duck', 'lion', 'crocodile', 'none',
] as const;
if (SHAPES.join() !== net.animals.join()) throw new Error('shapes.json has other animals');

const floats = (b64: string) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Float32Array(bytes.buffer);
};
const MEAN = floats(net.mean);
const STD = floats(net.std);
const LAYERS = net.layers.map(({ w, b }) => ({ w: floats(w), b: floats(b) }));

const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const PAIRS = [[4, 8], [4, 12], [4, 16], [4, 20], [8, 12], [12, 16], [16, 20], [8, 20], [4, 5], [4, 17], [4, 6], [4, 10]];

/** Must match features() in tools/train.py. shape.test.ts holds them together. */
function features(h: Hand): Float32Array {
  const n = h.length / 2;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    cx += h[i * 2] / n;
    cy += h[i * 2 + 1] / n;
  }
  let sum = 0;
  for (let i = 0; i < n; i++) sum += (h[i * 2] - cx) ** 2 + (h[i * 2 + 1] - cy) ** 2;
  const size = Math.max(Math.sqrt(sum / n), 1e-6);
  const f = new Float32Array(MEAN.length);
  for (let i = 0; i < n; i++) {
    f[i * 2] = (h[i * 2] - cx) / size;
    f[i * 2 + 1] = (h[i * 2 + 1] - cy) / size;
  }
  const d = (a: number, b: number) => Math.hypot(f[a * 2] - f[b * 2], f[a * 2 + 1] - f[b * 2 + 1]);
  let k = n * 2;
  for (const g of FINGERS) {
    const along = d(g[0], g[1]) + d(g[1], g[2]) + d(g[2], g[3]);
    f[k++] = d(g[0], g[3]) / Math.max(along, 1e-6);
    f[k++] = d(0, g[3]);
    f[k++] = d(0, g[1]);
  }
  for (const [a, b] of PAIRS) f[k++] = d(a, b);
  return f;
}

/** How likely each of SHAPES is. Adds up to 1. */
export function readShape(h: Hand): Float32Array {
  let v = features(h).map((x, i) => (x - MEAN[i]) / STD[i]);
  LAYERS.forEach(({ w, b }, l) => {
    const out = new Float32Array(b.length);
    for (let o = 0; o < b.length; o++) {
      let s = b[o];
      const row = o * v.length;
      for (let i = 0; i < v.length; i++) s += w[row + i] * v[i];
      out[o] = l < LAYERS.length - 1 ? Math.max(0, s) : s;
    }
    v = out;
  });
  const top = Math.max(...v);
  const e = v.map((x) => Math.exp(x - top));
  const all = e.reduce((a, x) => a + x, 0);
  return e.map((x) => x / all);
}
