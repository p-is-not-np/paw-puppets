/** Cartoon shapes with a dark outline and a white sticker edge, so they stand out on any camera picture. */
export type P = readonly [number, number];

export const INK = '#2b1b3d';

export const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
export const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const gap = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const aim = (from: P, to: P): P => {
  const d = gap(from, to) || 1;
  return [(to[0] - from[0]) / d, (to[1] - from[1]) / d];
};
/** A quarter turn clockwise on screen: "up" becomes "right". */
export const side = (v: P): P => [-v[1], v[0]];
export const middle = (...ps: P[]): P => [
  ps.reduce((s, p) => s + p[0], 0) / ps.length,
  ps.reduce((s, p) => s + p[1], 0) / ps.length,
];
export const ease = (lo: number, hi: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

interface Shape {
  path: Path2D;
  fill: string;
  /** Outlined, and part of the silhouette that gets the sticker edge. */
  body: boolean;
  stroke?: number;
}

/** Points along a smooth curve through `ps`. */
export function curve(ps: readonly P[], steps = 4, closed = false): P[] {
  const n = ps.length;
  const at = (i: number) => (closed ? ps[(i + n) % n] : ps[Math.min(n - 1, Math.max(0, i))]);
  const out: P[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const f = (x: 0 | 1) =>
        0.5 *
        (2 * b[x] +
          (c[x] - a[x]) * t +
          (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t +
          (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(ps[n - 1]);
  return out;
}

/** Collects one puppet, back to front, and draws it in one go. Lengths are in pixels. */
export class Paint {
  private shapes: Shape[] = [];

  oval(at: P, rx: number, ry: number, up: P, fill: string, body = true): void {
    const path = new Path2D();
    path.ellipse(at[0], at[1], Math.max(0, rx), Math.max(0, ry), Math.atan2(up[0], -up[1]), 0, 7);
    this.shapes.push({ path, fill, body });
  }

  blob(ps: readonly P[], fill: string, body = true): void {
    this.polygon(curve(ps, 8, true), fill, body);
  }

  polygon(ps: readonly P[], fill: string, body = true): void {
    const path = new Path2D();
    ps.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])));
    path.closePath();
    this.shapes.push({ path, fill, body });
  }

  /** A soft tube through `ps`, from radius r0 to r1. */
  limb(ps: readonly P[], r0: number, r1: number, fill: string, body = true): void {
    const path = new Path2D();
    const line = curve(ps, 5);
    const r = (i: number) => r0 + ((r1 - r0) * i) / (line.length - 1);
    line.forEach((p, i) => {
      path.moveTo(p[0] + r(i), p[1]);
      path.arc(p[0], p[1], r(i), 0, 7);
      const q = line[i + 1];
      if (!q || gap(p, q) < 1e-3) return;
      const [nx, ny] = side(aim(p, q));
      // Same winding as the circles, or the overlaps would cut holes.
      path.moveTo(p[0] - nx * r(i), p[1] - ny * r(i));
      path.lineTo(q[0] - nx * r(i + 1), q[1] - ny * r(i + 1));
      path.lineTo(q[0] + nx * r(i + 1), q[1] + ny * r(i + 1));
      path.lineTo(p[0] + nx * r(i), p[1] + ny * r(i));
      path.closePath();
    });
    this.shapes.push({ path, fill, body });
  }

  line(ps: readonly P[], width: number, color = INK): void {
    const path = new Path2D();
    curve(ps, 5).forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])));
    this.shapes.push({ path, fill: color, body: false, stroke: width });
  }

  flush(g: CanvasRenderingContext2D, ink: number, edge: number): void {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (edge) {
      g.strokeStyle = '#fff';
      g.lineWidth = (ink + edge) * 2;
      for (const s of this.shapes) if (s.body) g.stroke(s.path);
    }
    for (const s of this.shapes) {
      if (s.stroke) {
        g.strokeStyle = s.fill;
        g.lineWidth = s.stroke;
        g.stroke(s.path);
        continue;
      }
      if (s.body) {
        g.strokeStyle = INK;
        g.lineWidth = ink * 2;
        g.stroke(s.path);
      }
      g.fillStyle = s.fill;
      g.fill(s.path);
    }
    this.shapes = [];
  }
}
