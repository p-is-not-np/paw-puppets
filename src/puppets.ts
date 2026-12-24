import { palmCentre, palmSize } from './hands';
import { INK, type P, Paint, add, aim, curve, ease, gap, middle, mix, side } from './paint';

/**
 * THE PUPPETS. Each is drawn on the 21 points of the hand itself, so its ears, horns,
 * beaks and tentacles are the kid's own fingers and move with them.
 *
 * Lengths are in palm lengths. `up` runs from the wrist to the knuckles.
 */
export const ANIMALS = [
  'bunny', 'giraffe', 'triceratops', 'peacock', 'fox', 'duck', 'crocodile',
  'lion', 'rooster', 'cow', 'turtle', 'octopus', 'unicorn', 'butterfly', 'dragon',
] as const;
export type Animal = (typeof ANIMALS)[number];

/** Animals that take two hands side by side, and what each of the hands is on its own. */
export const TWO_HANDS = { butterfly: 'peacock', dragon: 'lion' } as const;
export type Pair = keyof typeof TWO_HANDS;
export const isPair = (a: Animal): a is Pair => a in TWO_HANDS;

/** What a puppet does besides following the hand. */
export interface Mood {
  /** Seconds, for things that sway. */
  t: number;
  /** Where the eyes look, up to length 1. */
  look: P;
  /** 0 is a shut mouth. */
  talk: number;
  /** 1 is shut eyes. */
  blink: number;
  happy: boolean;
  /** Sleeve colour. It stays with a hand, so each kid can find theirs. */
  sleeve: string;
}

/** A place to draw in, with its own middle, tilt and size. */
class Frame {
  readonly right: P;
  constructor(
    readonly paint: Paint,
    readonly mood: Mood,
    readonly o: P,
    readonly up: P,
    readonly s: number,
    mirrored = false,
  ) {
    const r = side(up);
    this.right = mirrored ? [-r[0], -r[1]] : r;
  }
  at(u: number, v: number): P {
    return add(add(this.o, this.right, u * this.s), this.up, v * this.s);
  }
  oval(u: number, v: number, rx: number, ry: number, fill: string, body = true): void {
    this.paint.oval(this.at(u, v), rx * this.s, ry * this.s, this.up, fill, body);
  }
  blob(ps: ReadonlyArray<P>, fill: string, body = true): void {
    this.paint.blob(ps.map(([u, v]) => this.at(u, v)), fill, body);
  }
  line(ps: ReadonlyArray<P>, width: number, color = INK): void {
    this.paint.line(ps.map(([u, v]) => this.at(u, v)), width * this.s, color);
  }
  eye(u: number, v: number, r: number, white = '#fff'): void {
    const { mood, s } = this;
    if (mood.happy || mood.blink > 0.6) {
      const bow = mood.happy ? r * 0.7 : -r * 0.35;
      this.line([[u - r * 0.8, v - bow / 2], [u, v + bow / 2], [u + r * 0.8, v - bow / 2]], r * 0.42);
      return;
    }
    const open = 1 - mood.blink * 0.8;
    this.oval(u, v, r * 1.14, r * 1.24 * open, INK, false);
    this.oval(u, v, r, r * 1.1 * open, white, false);
    const p = add(this.at(u, v), mood.look, r * 0.34 * s);
    const k = r * 0.62 * s;
    this.paint.oval(p, k, k * open, this.up, INK, false);
    this.paint.oval(add(p, [-0.3 * k, -0.36 * k]), k * 0.34, k * 0.34 * open, this.up, '#fff', false);
  }
  eyes(u: number, v: number, r: number): void {
    this.eye(-u, v, r);
    this.eye(u, v, r);
  }
  cheeks(u: number, v: number, r = 0.11, color = '#ff9fb0'): void {
    this.oval(-u, v, r, r * 0.72, color, false);
    this.oval(u, v, r, r * 0.72, color, false);
  }
  /** Shut it is a smile. */
  mouth(v: number, w: number, open = this.mood.talk): void {
    if (open < 0.12) return this.line([[-w, v], [-w / 2, v - w * 0.42], [0, v - w * 0.55], [w / 2, v - w * 0.42], [w, v]], 0.045);
    const d = w * (0.35 + open * 1.1);
    this.blob([[-w, v], [0, v + 0.01], [w, v], [w * 0.72, v - d * 0.75], [0, v - d], [-w * 0.72, v - d * 0.75]], INK, false);
    this.oval(0, v - d * 0.68, w * 0.5, d * 0.22, '#ff6b81', false);
  }
}

/** A hand on the screen, with the measurements every puppet needs. */
class Rig {
  readonly s: number;
  readonly c: P;
  readonly up: P;
  constructor(
    readonly paint: Paint,
    readonly h: Float32Array,
    readonly mood: Mood,
    size = palmSize(h),
  ) {
    this.s = size;
    this.c = palmCentre(h);
    this.up = aim(this.p(0), middle(this.p(5), this.p(9), this.p(13), this.p(17)));
  }
  p(i: number): P {
    return [this.h[i * 2], this.h[i * 2 + 1]];
  }
  /** Knuckle to tip and a bit further. 0 is the thumb. */
  finger(k: number, extra = 0): P[] {
    const [a, b, c, d] = [1, 2, 3, 4].map((j) => this.p(k * 4 + j));
    return [a, b, c, add(d, aim(c, d), extra * this.s)];
  }
  length(k: number): number {
    return gap(this.p(k * 4 + 4), this.p(k ? k * 4 + 1 : 2)) / this.s;
  }
  limb(ps: readonly P[], r0: number, r1: number, fill: string, body = true): void {
    this.paint.limb(ps, r0 * this.s, r1 * this.s, fill, body);
  }
  frame(o: P = this.c, up: P = this.up, k = 1, mirrored = false): Frame {
    return new Frame(this.paint, this.mood, o, up, this.s * k, mirrored);
  }
  sleeve(from = 0.35): void {
    const { up, s, mood } = this;
    const wrist = this.p(0);
    const f = this.frame(wrist, up);
    this.limb([add(this.c, up, -0.1 * s), add(wrist, up, -from * s), add(wrist, up, -0.95 * s)], 0.36, 0.52, mood.sleeve);
    for (const v of [-0.52, -0.82]) f.line([[-0.42, v], [0, v - 0.07], [0.42, v]], 0.085, '#ffffffb0');
    for (const u of [-0.32, 0, 0.32]) f.oval(u, -0.16, 0.2, 0.15, '#fff');
  }
}

function bunny(r: Rig): void {
  r.sleeve();
  const fur = '#f3ecff';
  for (const k of [2, 1]) {
    const ear = r.finger(k, 0.16);
    r.limb([mix(r.c, ear[0], 0.6), ...ear], 0.2, 0.17, fur);
    r.limb([mix(ear[0], ear[1], 0.4), ear[1], ear[2], mix(ear[2], ear[3], 0.6)], 0.09, 0.08, '#ffadc6', false);
  }
  const f = r.frame(add(r.c, r.up, -0.06 * r.s));
  f.oval(0, 0, 0.74, 0.64, fur);
  f.cheeks(0.47, -0.17, 0.13);
  f.eyes(0.28, 0.1, 0.17);
  for (const u of [-1, 1]) for (const v of [0, 0.09]) f.line([[u * 0.36, -0.16 - v], [u * 0.8, -0.1 - v * 2.1]], 0.025);
  f.mouth(-0.24, 0.17);
  f.blob([[-0.1, -0.27], [0.1, -0.27], [0.09, -0.45], [-0.09, -0.45]], '#fff');
  f.line([[0, -0.29], [0, -0.44]], 0.025);
  f.oval(-0.1, -0.21, 0.14, 0.1, '#fff', false);
  f.oval(0.1, -0.21, 0.14, 0.1, '#fff', false);
  f.oval(0, -0.13, 0.09, 0.065, '#ff6f91', false);
}

function giraffe(r: Rig): void {
  r.sleeve();
  const skin = '#ffd166';
  const spot = '#c9792e';
  // Whichever finger is out is the neck.
  const k = [1, 2, 3].reduce((a, b) => (r.length(b) > r.length(a) + 0.08 ? b : a));
  const neck = r.finger(k, 0.05);
  const f = r.frame(add(r.c, r.up, -0.1 * r.s));
  f.oval(0, 0, 0.66, 0.58, skin);
  for (const [u, v, d] of [[-0.36, 0.1, 0.13], [0.02, -0.12, 0.15], [0.38, -0.02, 0.12], [-0.28, -0.3, 0.1], [0.28, -0.36, 0.1]])
    f.blob([[u - d, v], [u, v + d * 0.8], [u + d, v + d * 0.2], [u + d * 0.5, v - d * 0.8], [u - d * 0.6, v - d * 0.7]], spot, false);
  r.limb([mix(r.c, neck[0], 0.4), ...neck], 0.24, 0.19, skin);
  r.paint.oval(mix(r.c, neck[0], 0.3), 0.27 * r.s, 0.27 * r.s, r.up, skin, false);
  const along = curve(neck, 5);
  along.forEach((p, i) => {
    if (i % 3 !== 1 || i > along.length - 5) return;
    const n = side(aim(p, along[i + 1]));
    r.paint.oval(add(p, n, (i % 2 ? 0.07 : -0.07) * r.s), 0.075 * r.s, 0.09 * r.s, aim(p, along[i + 1]), spot, false);
  });
  const head = r.frame(neck[3], mix(aim(neck[1], neck[3]), r.up, 0.3), 1);
  for (const u of [-0.13, 0.13]) {
    head.line([[u, 0.22], [u * 1.25, 0.52]], 0.13);
    head.line([[u, 0.22], [u * 1.25, 0.5]], 0.065, skin);
    head.oval(u * 1.3, 0.52, 0.08, 0.08, spot);
  }
  const flap = 0.03 * Math.sin(r.mood.t * 5);
  for (const u of [-1, 1]) head.blob([[u * 0.26, 0.2], [u * 0.48, 0.32 + flap], [u * 0.64, 0.24 + flap], [u * 0.46, 0.12]], skin);
  head.blob([[-0.34, 0.16], [0, 0.34], [0.34, 0.16], [0.24, -0.2], [0, -0.32], [-0.24, -0.2]], skin);
  head.blob([[-0.27, -0.12], [0, -0.03], [0.27, -0.12], [0.24, -0.36], [0, -0.44], [-0.24, -0.36]], '#fff0c9');
  head.eyes(0.17, 0.12, 0.115);
  head.oval(-0.09, -0.15, 0.03, 0.04, INK, false);
  head.oval(0.09, -0.15, 0.03, 0.04, INK, false);
  head.mouth(-0.25, 0.11);
}

function triceratops(r: Rig): void {
  r.sleeve();
  const skin = '#58c08a';
  const f = r.frame(add(r.c, r.up, -0.1 * r.s));
  const frill: P[] = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    const d = i % 2 ? 0.92 : 1.05;
    return [Math.sin(a) * d, Math.cos(a) * d * 0.88 + 0.06];
  });
  f.blob(frill, '#ff9f5a');
  for (let i = 0; i < 9; i++) {
    const a = ((i - 4) / 4) * 1.9;
    f.oval(Math.sin(a) * 0.82, Math.cos(a) * 0.72 + 0.06, 0.07, 0.07, '#ffe08a', false);
  }
  const out = [0, 1, 2, 3, 4]
    .sort((a, b) => r.length(b) - (b ? 0 : 0.1) - r.length(a) + (a ? 0 : 0.1))
    .slice(0, 3);
  for (const k of out) {
    const horn = r.finger(k, 0.2);
    r.limb([mix(r.c, horn[0], 0.75), ...horn], 0.2, 0.07, '#fff3d6');
    const [a, b] = [mix(horn[0], horn[1], 0.55), mix(horn[1], horn[2], 0.7)];
    for (const [p, w] of [[a, 0.13], [b, 0.1]] as const) {
      const n = side(aim(horn[0], horn[3]));
      r.paint.line([add(p, n, -w * r.s), add(p, n, w * r.s)], 0.04 * r.s, '#d9b98a');
    }
  }
  f.blob([[-0.6, 0.2], [-0.3, 0.46], [0.3, 0.46], [0.6, 0.2], [0.5, -0.24], [0.22, -0.62], [-0.22, -0.62], [-0.5, -0.24]], skin);
  f.cheeks(0.42, -0.16, 0.11, '#3aa371');
  f.eyes(0.27, 0.12, 0.17);
  f.blob([[-0.1, -0.08], [0, 0.2], [0.1, -0.08]], '#fff3d6');
  f.mouth(-0.3, 0.2);
  f.oval(-0.09, -0.18, 0.025, 0.035, INK, false);
  f.oval(0.09, -0.18, 0.025, 0.035, INK, false);
}

/** Fingers with one more in every gap, thumb to little finger. */
function fan(r: Rig, reach: number): P[] {
  const tips = [0, 1, 2, 3, 4].map((k) => add(r.c, aim(r.c, r.p(k * 4 + 4)), gap(r.c, r.p(k * 4 + 4)) + reach * r.s));
  return tips.flatMap((t, i) => {
    const next = tips[i + 1];
    if (!next) return [t];
    const d = (gap(r.c, t) + gap(r.c, next)) / 2;
    return [t, add(r.c, aim(r.c, middle(t, next)), d * 0.94)];
  });
}

function peacock(r: Rig): void {
  const tips = fan(r, 0.12);
  r.paint.blob([...tips.map((p) => mix(r.c, p, 0.82)), add(r.c, r.up, -0.5 * r.s)], '#0f8f86');
  const feather = (tip: P, k: number) => {
    const d = aim(r.c, tip);
    const at = (v: number) => add(tip, d, v * r.s);
    r.limb([mix(r.c, tip, 0.35), at(-0.2)], 0.05, 0.09, '#19b58a', false);
    r.paint.oval(at(-0.02), 0.23 * k * r.s, 0.32 * k * r.s, d, '#22c08e');
    r.paint.oval(at(0.02), 0.16 * k * r.s, 0.22 * k * r.s, d, '#ffd45e', false);
    r.paint.oval(at(0.04), 0.115 * k * r.s, 0.155 * k * r.s, d, '#2f7bff', false);
    r.paint.oval(at(0.06), 0.06 * k * r.s, 0.08 * k * r.s, d, INK, false);
  };
  tips.forEach((t, i) => i % 2 && feather(t, 0.85));
  tips.forEach((t, i) => i % 2 || feather(t, 1));
  const f = r.frame(add(r.c, r.up, -0.12 * r.s));
  const bob = 0.02 * Math.sin(r.mood.t * 4);
  f.blob([[-0.26, 0.05], [0.26, 0.05], [0.48, -0.45], [0.3, -0.85], [-0.3, -0.85], [-0.48, -0.45]], '#2f6bff');
  f.blob([[-0.2, -0.3], [0.2, -0.3], [0.26, -0.6], [0, -0.78], [-0.26, -0.6]], '#6aa6ff', false);
  for (const u of [-0.16, 0, 0.16]) {
    f.line([[u * 0.6, 0.3], [u * 1.3, 0.62 + bob - Math.abs(u) * 0.4]], 0.045);
    f.oval(u * 1.35, 0.64 + bob - Math.abs(u) * 0.4, 0.065, 0.065, '#ffd45e');
  }
  f.oval(0, 0.1, 0.36, 0.35, '#2f6bff');
  f.eyes(0.16, 0.15, 0.13);
  const open = r.mood.talk * 0.12;
  f.blob([[-0.11, -0.02], [0, 0.05], [0.11, -0.02], [0, -0.13 - open]], '#ffb020');
  if (open > 0.02) f.blob([[-0.08, -0.05 - open * 0.3], [0.08, -0.05 - open * 0.3], [0, -0.12 - open]], INK, false);
}

function octopus(r: Rig): void {
  const skin = '#ff7fb3';
  const tips = fan(r, 0);
  tips.forEach((tip, i) => {
    const d = aim(r.c, tip);
    const n = side(d);
    const wave = Math.sin(r.mood.t * 4 + i * 1.3) * 0.1;
    const curl = i < 4.5 ? 1 : -1;
    const at = (v: number, u: number) => add(add(tip, d, v * r.s), n, u * r.s);
    const arm = [mix(r.c, tip, 0.2), mix(r.c, tip, 0.65), at(0, wave * 0.4), at(0.24, wave), at(0.36, wave + 0.16 * curl)];
    r.limb(arm, i % 2 ? 0.17 : 0.2, 0.075, i % 2 ? '#f0659f' : skin);
    if (i % 2) return;
    curve(arm, 4).forEach((p, j) => {
      if (j > 6 && j % 3 === 0) r.paint.oval(p, 0.05 * r.s, 0.05 * r.s, d, '#ffd0e2', false);
    });
  });
  // The hand hangs down, and the face stays the right way up.
  const f = r.frame(add(r.c, r.up, -0.42 * r.s), [-r.up[0], -r.up[1]]);
  const puff = 0.02 * Math.sin(r.mood.t * 3);
  f.blob([[-0.62, -0.3], [-0.74, 0.2], [-0.5, 0.68 + puff], [0, 0.86 + puff], [0.5, 0.68 + puff], [0.74, 0.2], [0.62, -0.3], [0, -0.48]], skin);
  f.oval(-0.34, 0.56, 0.1, 0.07, '#ffd0e2', false);
  f.oval(-0.16, 0.68, 0.05, 0.04, '#ffd0e2', false);
  f.cheeks(0.48, -0.1, 0.12, '#ff4f8f');
  f.eyes(0.26, 0.1, 0.2);
  f.mouth(-0.18, 0.13, Math.max(0.35, r.mood.talk));
}

function fox(r: Rig): void {
  r.sleeve();
  const fur = '#ff8a3d';
  for (const k of [1, 4]) {
    const tip = add(r.p(k * 4 + 4), aim(r.p(k * 4 + 1), r.p(k * 4 + 4)), 0.12 * r.s);
    const base = mix(r.c, r.p(k * 4 + 1), 0.85);
    r.limb([base, mix(base, tip, 0.5), tip], 0.27, 0.07, fur);
    r.limb([mix(base, tip, 0.2), mix(base, tip, 0.72)], 0.13, 0.04, '#5b2a4a', false);
  }
  const f = r.frame(add(r.c, r.up, -0.02 * r.s));
  f.blob([[-0.8, 0.12], [-0.45, 0.42], [0, 0.46], [0.45, 0.42], [0.8, 0.12], [0.5, -0.38], [0, -0.74], [-0.5, -0.38]], fur);
  f.blob([[-0.74, 0.04], [-0.34, -0.06], [-0.1, -0.16], [0, -0.08], [0.1, -0.16], [0.34, -0.06], [0.74, 0.04], [0.46, -0.36], [0, -0.7], [-0.46, -0.36]], '#fff', false);
  f.eyes(0.3, 0.1, 0.155);
  // Pinch the middle fingers to the thumb and the snout stretches out to them.
  const pinch = middle(r.p(4), r.p(12), r.p(16));
  const rest = f.at(0, -0.36);
  const far = Math.min(1, 0.5 / (gap(rest, pinch) / r.s || 1));
  const nose = mix(rest, pinch, far * ease(0.75, 0.25, gap(r.p(4), middle(r.p(12), r.p(16))) / r.s) * 0.7);
  const snout = r.frame(nose, r.up);
  r.limb([f.at(0, -0.12), nose], 0.2, 0.17, '#fff', false);
  snout.mouth(-0.1, 0.15);
  snout.oval(0, 0.04, 0.115, 0.085, INK, false);
  snout.oval(-0.03, 0.07, 0.03, 0.02, '#ffffffb0', false);
}

/** Two jaws and the dark between them. Both run from the cheek to the tip. */
function jaws(r: Rig, top: P[], low: P[], tongue = '#ff6b81'): void {
  r.paint.polygon([...curve(top, 4), ...curve(low, 4).reverse()], '#6b1230');
  const mid = (t: number) => {
    const at = (ps: P[]) => curve(ps, 4)[Math.floor(t * (ps.length - 1) * 4)];
    return mix(at(top), at(low), 0.62);
  };
  if (gap(top.at(-1)!, low.at(-1)!) > 0.3 * r.s) r.limb([mid(0.15), mid(0.4), mid(0.68)], 0.1, 0.08, tongue, false);
}

function duck(r: Rig): void {
  r.sleeve();
  const fluff = '#ffd93b';
  const row = (j: number) => middle(r.p(4 + j), r.p(8 + j), r.p(12 + j), r.p(16 + j));
  const [knuckle, b, c, tip] = [1, 2, 3, 4].map(row);
  const front = aim(r.c, middle(tip, r.p(4)));
  // Fingers arch and bills do not. Flatten them, and let the end turn out.
  const flat = (from: P, to: P, a: P, b: P, reach: number) => [
    from,
    mix(mix(from, to, 0.4), a, 0.55),
    mix(mix(from, to, 0.75), b, 0.4),
    add(to, front, reach * r.s),
  ];
  const top = flat(mix(r.c, knuckle, 0.6), tip, b, c, 0.3);
  const low = flat(mix(r.c, r.p(2), 0.5), r.p(4), r.p(2), r.p(3), 0.2);
  const n = side(front);
  const high: P = (knuckle[0] - r.p(2)[0]) * n[0] + (knuckle[1] - r.p(2)[1]) * n[1] > 0 ? n : [-n[0], -n[1]];
  const at = (u: number, v: number) => add(add(r.c, front, u * r.s), high, v * r.s);
  const sway = Math.sin(r.mood.t * 5) * 0.03;
  r.limb([at(-0.35, 0.5), at(-0.5, 0.78 + sway)], 0.09, 0.05, fluff);
  r.limb([at(-0.25, 0.55), at(-0.28, 0.9 + sway)], 0.1, 0.05, fluff);
  r.paint.oval(at(-0.1, 0.08), 0.74 * r.s, 0.74 * r.s, high, fluff);
  jaws(r, top, low);
  r.limb(low, 0.15, 0.17, '#ff8a1f');
  r.limb(top, 0.26, 0.19, '#ffa02e');
  const nostril = add(mix(top[1], top[2], 0.8), high, 0.09 * r.s);
  r.limb([nostril, add(nostril, front, 0.07 * r.s)], 0.03, 0.03, '#b85a10', false);
  // The fluff overlaps the bill, so the bill seems to grow out of it.
  r.paint.oval(at(-0.18, 0.08), 0.56 * r.s, 0.62 * r.s, high, fluff, false);
  r.paint.oval(at(-0.02, -0.28), 0.13 * r.s, 0.1 * r.s, high, '#ffb199', false);
  const face = r.frame(at(-0.05, 0.3), high, 1, front[0] * side(high)[0] + front[1] * side(high)[1] < 0);
  face.eye(0.16, 0.14, 0.19);
  face.eye(-0.24, 0.12, 0.17);
}

function crocodile(r: Rig): void {
  r.sleeve();
  const skin = '#5cc24a';
  const top = [mix(r.c, r.p(5), 0.7), r.p(5), mix(r.p(6), r.p(7), 0.4), add(r.p(8), aim(r.p(7), r.p(8)), 0.14 * r.s)];
  const low = [mix(r.c, r.p(2), 0.5), r.p(2), r.p(3), add(r.p(4), aim(r.p(3), r.p(4)), 0.14 * r.s)];
  const front = aim(r.c, middle(r.p(8), r.p(4)));
  const back: P = [-front[0], -front[1]];
  const n = side(front);
  const high: P = (r.p(8)[0] - r.p(4)[0]) * n[0] + (r.p(8)[1] - r.p(4)[1]) * n[1] > 0 ? n : [-n[0], -n[1]];
  const at = (u: number, v: number) => add(add(r.c, front, u * r.s), high, v * r.s);
  for (const [u, v] of [[-0.2, 0.62], [-0.52, 0.42], [-0.68, 0.08]])
    r.paint.blob([at(u + 0.17, v - 0.06), add(at(u, v), mix(high, back, 0.45), 0.2 * r.s), at(u - 0.14, v - 0.2)], '#2f8f3a');
  r.paint.oval(at(-0.08, 0), 0.68 * r.s, 0.66 * r.s, high, skin);
  jaws(r, top, low);
  const teeth = (jaw: P[], other: P) => {
    const line = curve(jaw, 5);
    for (let i = 5; i < line.length - 1; i += 2) {
      const d = aim(line[i], line[i + 1]);
      const s = side(d);
      const inward: P = (other[0] - line[i][0]) * s[0] + (other[1] - line[i][1]) * s[1] > 0 ? s : [-s[0], -s[1]];
      const root = add(line[i], inward, 0.1 * r.s);
      r.paint.polygon([add(root, d, -0.085 * r.s), add(root, inward, 0.2 * r.s), add(root, d, 0.085 * r.s)], '#fff');
    }
  };
  teeth(low, top[2]);
  r.limb(low, 0.18, 0.14, skin);
  teeth(top, low[2]);
  r.limb(top, 0.21, 0.16, skin);
  r.paint.oval(at(-0.14, 0), 0.54 * r.s, 0.56 * r.s, high, skin, false);
  const nose = add(top[3], high, 0.08 * r.s);
  r.paint.oval(nose, 0.04 * r.s, 0.04 * r.s, high, INK, false);
  const face = r.frame(at(-0.02, 0.36), high, 1, front[0] * side(high)[0] + front[1] * side(high)[1] < 0);
  face.oval(-0.24, 0.12, 0.22, 0.24, skin);
  face.oval(0.14, 0.12, 0.24, 0.26, skin);
  face.eye(-0.23, 0.16, 0.145);
  face.eye(0.16, 0.16, 0.165);
  r.paint.oval(at(0.05, -0.2), 0.12 * r.s, 0.09 * r.s, high, '#ff9fb0', false);
}

function lion(r: Rig): void {
  r.sleeve();
  const f = r.frame(add(r.c, r.up, -0.1 * r.s));
  const tuft = (i: number, d: number): P => {
    const a = (i / 13) * Math.PI * 2 + 0.03 * Math.sin(r.mood.t * 3 + i);
    return [Math.sin(a) * d, Math.cos(a) * d];
  };
  // Every finger is a lock of the mane with a claw on the end.
  for (const k of [0, 4, 3, 1, 2]) {
    const lock = r.finger(k, 0.1);
    r.limb([r.c, ...lock], 0.3, 0.15, '#d9632a');
    r.paint.oval(add(lock[3], aim(lock[2], lock[3]), 0.12 * r.s), 0.07 * r.s, 0.14 * r.s, aim(lock[2], lock[3]), '#fff');
  }
  f.blob(Array.from({ length: 26 }, (_, i) => tuft(i / 2, i % 2 ? 0.8 : 1.0)), '#d9632a');
  f.blob(Array.from({ length: 26 }, (_, i) => tuft(i / 2 + 0.5, i % 2 ? 0.66 : 0.83)), '#f5913f', false);
  const fur = '#ffc857';
  for (const u of [-1, 1]) {
    f.oval(u * 0.44, 0.42, 0.17, 0.17, fur);
    f.oval(u * 0.44, 0.42, 0.09, 0.09, '#d9632a', false);
  }
  f.oval(0, 0, 0.58, 0.55, fur);
  f.eyes(0.25, 0.14, 0.15);
  const open = Math.max(0.55, r.mood.talk);
  f.mouth(-0.2, 0.24, open);
  for (const u of [-0.13, 0.13]) f.blob([[u - 0.05, -0.2], [u + 0.05, -0.2], [u, -0.34]], '#fff', false);
  f.oval(-0.13, -0.12, 0.17, 0.125, '#fff1cf');
  f.oval(0.13, -0.12, 0.17, 0.125, '#fff1cf');
  f.blob([[-0.12, 0.0], [0.12, 0.0], [0, -0.13]], '#7a2f2f', false);
}

function rooster(r: Rig): void {
  r.sleeve();
  for (const k of [4, 3, 2]) {
    const top = r.finger(k, 0.08);
    r.limb([mix(r.c, top[0], 0.6), ...top], 0.2, 0.16, '#ff4b4b');
  }
  const front = aim(r.c, middle(r.p(4), r.p(8)));
  const n = side(front);
  const high: P = n[0] * r.up[0] + n[1] * r.up[1] > 0 ? n : [-n[0], -n[1]];
  const at = (u: number, v: number) => add(add(r.c, front, u * r.s), high, v * r.s);
  for (const [u, v] of [[-0.42, -0.42], [-0.12, -0.62], [0.2, -0.6]]) r.paint.oval(at(u, v), 0.24 * r.s, 0.3 * r.s, high, '#ffb347');
  r.paint.oval(at(-0.08, 0), 0.68 * r.s, 0.66 * r.s, high, '#fffaf0');
  const top = [at(0.2, 0.16), mix(at(0.35, 0.16), r.p(6), 0.6), r.p(7), r.p(8)];
  const low = [at(0.2, -0.16), mix(at(0.35, -0.16), r.p(3), 0.6), mix(r.p(3), r.p(4), 0.5), r.p(4)];
  for (const u of [0.26, 0.42]) r.paint.oval(at(u, -0.52 - 0.03 * Math.sin(r.mood.t * 6 + u * 9)), 0.13 * r.s, 0.21 * r.s, high, '#ff4b4b');
  jaws(r, top, low);
  r.limb(low, 0.17, 0.05, '#ffa51f');
  r.limb(top, 0.2, 0.05, '#ffb52e');
  r.paint.oval(at(-0.14, 0.02), 0.52 * r.s, 0.54 * r.s, high, '#fffaf0', false);
  r.paint.oval(at(0.0, -0.18), 0.13 * r.s, 0.1 * r.s, high, '#ffb199', false);
  const face = r.frame(at(-0.05, 0.16), high, 1, front[0] * side(high)[0] + front[1] * side(high)[1] < 0);
  face.eye(0.14, 0.1, 0.18);
  face.eye(-0.24, 0.1, 0.16);
}

function cow(r: Rig): void {
  r.sleeve();
  // The horns lie level, whichever way the hand is turned.
  const [a, b] = [r.p(4), r.p(20)];
  const across = side(aim(a, b));
  const top = middle(a, b);
  const high: P = (top[0] - r.p(0)[0]) * across[0] + (top[1] - r.p(0)[1]) * across[1] > 0 ? across : [-across[0], -across[1]];
  const f = r.frame(r.c, high);
  const onRight = (p: P) => (p[0] - r.c[0]) * f.right[0] + (p[1] - r.c[1]) * f.right[1] > 0;
  for (const k of [0, 4]) {
    const horn = r.finger(k, 0.12);
    r.limb([f.at(onRight(horn[3]) ? 0.3 : -0.3, 0.26), ...horn.slice(1)], 0.2, 0.06, '#ffeec2');
    r.limb([mix(horn[2], horn[3], 0.55), horn[3]], 0.085, 0.055, '#b98a5a', false);
  }
  const flap = 0.04 * Math.sin(r.mood.t * 4);
  for (const u of [-1, 1]) {
    f.blob([[u * 0.45, 0.06], [u * 0.8, 0.02 + flap], [u * 0.98, -0.16 + flap], [u * 0.74, -0.24], [u * 0.5, -0.16]], u < 0 ? '#fff' : '#7b4a35');
    f.blob([[u * 0.6, -0.04], [u * 0.84, -0.08 + flap], [u * 0.72, -0.17]], '#ffb3bf', false);
  }
  f.blob([[-0.54, 0.34], [0, 0.56], [0.54, 0.34], [0.58, -0.1], [0.46, -0.6], [0, -0.74], [-0.46, -0.6], [-0.58, -0.1]], '#fff');
  f.blob([[0.1, 0.44], [0.46, 0.36], [0.55, 0.05], [0.44, -0.16], [0.14, -0.06], [0.04, 0.2]], '#7b4a35', false);
  f.blob([[-0.18, 0.5], [0, 0.72], [0.18, 0.5], [0.08, 0.34], [-0.1, 0.34]], '#7b4a35');
  f.eyes(0.27, 0.14, 0.16);
  f.oval(0, -0.44, 0.52, 0.31, '#ffb3bf');
  f.oval(-0.2, -0.33, 0.065, 0.085, '#b8506b', false);
  f.oval(0.2, -0.33, 0.065, 0.085, '#b8506b', false);
  f.mouth(-0.5, 0.18);
}

function turtle(r: Rig): void {
  const skin = '#9bd45f';
  const thumb = r.finger(0, 0.1);
  // A thumb in the air is a head out of the shell. In a fist it hides.
  const out = ease(0.5, 0.75, gap(r.p(4), r.p(6)) / r.s) * ease(0.35, 0.55, gap(r.p(4), r.p(2)) / r.s);
  const o = middle(r.c, r.p(6), r.p(10), r.p(14));
  const toHead = mix(r.up, aim(o, thumb[3]), out);
  const up = aim([0, 0], toHead);
  const f = r.frame(o, up);
  r.sleeve();
  const paddle = 0.06 * Math.sin(r.mood.t * 4);
  for (const u of [-1, 1]) {
    f.blob([[u * 0.5, 0.3], [u * 0.92, 0.5 + paddle], [u * 1.04, 0.28 + paddle], [u * 0.7, 0.02]], skin);
    f.blob([[u * 0.5, -0.3], [u * 0.86, -0.62 - paddle], [u * 0.62, -0.78 - paddle], [u * 0.34, -0.5]], skin);
  }
  const head = mix(f.at(0, 0.5), thumb[3], out);
  if (out > 0.02) r.limb([f.at(0, 0.2), mix(f.at(0, 0.5), thumb[1], out), mix(head, thumb[2], out * 0.5), head], 0.2, 0.2, skin);
  const h = r.frame(add(head, up, 0.06 * r.s), mix(up, aim(thumb[2], thumb[3]), out * 0.5), 1);
  h.oval(0, 0, 0.36, 0.32, skin);
  h.cheeks(0.24, -0.1, 0.07);
  h.eyes(0.14, 0.07, 0.12);
  h.mouth(-0.1, 0.1);
  f.oval(0, -0.08, 0.84, 0.72, '#e8a04c');
  f.oval(0, -0.05, 0.72, 0.61, '#3d9a63', false);
  const cell = (u: number, v: number, d: number): P[] =>
    Array.from({ length: 6 }, (_, i) => [u + Math.sin((i * Math.PI) / 3) * d, v + Math.cos((i * Math.PI) / 3) * d] as P);
  for (const [u, v, d] of [[0, -0.05, 0.24], [0.42, 0.18, 0.14], [-0.42, 0.18, 0.14], [0.42, -0.3, 0.14], [-0.42, -0.3, 0.14], [0, 0.36, 0.13], [0, -0.47, 0.13]])
    r.paint.polygon(cell(u, v, d).map(([x, y]) => f.at(x, y)), '#7fd08a', false);
}

function star(r: Rig, at: P, size: number, color: string): void {
  const ps = Array.from({ length: 8 }, (_, i): P => {
    const d = (i % 2 ? 0.36 : 1) * size * r.s;
    return add(at, [Math.sin((i * Math.PI) / 4), -Math.cos((i * Math.PI) / 4)], d);
  });
  r.paint.polygon(ps, color);
}

function unicorn(r: Rig): void {
  r.sleeve();
  const coat = '#fdf8ff';
  const horn = r.finger(4, 0.3);
  // The head sits under the horn, and the mane falls over the rest of the hand.
  const across = side(r.up);
  const [a, b] = [r.p(5), r.p(17)];
  const mirrored = (b[0] - a[0]) * across[0] + (b[1] - a[1]) * across[1] < 0;
  const f = r.frame(add(mix(r.c, horn[0], 0.55), r.up, -0.14 * r.s), r.up, 1, mirrored);
  const wave = (i: number) => 0.05 * Math.sin(r.mood.t * 3 + i * 1.1);
  const lock = (i: number, turn: number, reach: number, color: string) => {
    const at = (d: number, more: number): P => f.at(-Math.sin(turn + more) * d, Math.cos(turn + more) * d);
    r.limb([at(0.2, 0), at(0.55, 0.03), at(reach * 0.8, 0.12 + wave(i) * 0.6), at(reach * 0.95, 0.26 + wave(i)), at(reach, 0.44 + wave(i) * 1.3)], 0.25, 0.1, color);
  };
  ['#a98bff', '#5cb8ff', '#5fd99a', '#ffd84d', '#ff9f4a', '#ff74b1'].forEach((c, i) => lock(i, 2.5 - i * 0.42, 1.12 - Math.abs(i - 2) * 0.03, c));
  for (const u of [-1, 1]) {
    f.blob([[u * 0.2, 0.34], [u * 0.44, 0.74 + wave(u)], [u * 0.54, 0.28]], coat);
    f.blob([[u * 0.3, 0.38], [u * 0.42, 0.62 + wave(u)], [u * 0.47, 0.34]], '#ffb8d2', false);
  }
  f.blob([[-0.52, 0.28], [0, 0.5], [0.52, 0.28], [0.54, -0.1], [0.42, -0.56], [0, -0.72], [-0.42, -0.56], [-0.54, -0.1]], coat);
  f.oval(0, -0.44, 0.45, 0.28, '#ffd9ea');
  f.oval(-0.16, -0.36, 0.05, 0.065, '#c9688f', false);
  f.oval(0.16, -0.36, 0.05, 0.065, '#c9688f', false);
  f.mouth(-0.5, 0.15);
  f.cheeks(0.42, -0.12, 0.1);
  f.eyes(0.26, 0.08, 0.165);
  if (r.mood.blink < 0.6 && !r.mood.happy)
    for (const u of [-1, 1]) for (const [du, dv] of [[0.13, 0.16], [0.19, 0.08]]) f.line([[u * (0.26 + du), 0.08 + dv], [u * (0.33 + du), 0.13 + dv]], 0.04);
  const spike = [f.at(0, 0.4), mix(f.at(0, 0.4), horn[1], 0.75), horn[2], horn[3]];
  r.limb(spike, 0.17, 0.03, '#ffd45e');
  const twist = curve(spike, 4);
  for (let i = 3; i < twist.length - 1; i += 2) {
    const d = aim(twist[i], twist[i + 1]);
    const w = 0.15 * (1 - i / twist.length) * r.s;
    r.paint.line([add(add(twist[i], side(d), -w), d, -0.4 * w), add(add(twist[i], side(d), w), d, 0.4 * w)], 0.045 * r.s, '#e39a1a');
  }
  // The forelock grows around the horn.
  r.limb([f.at(0.06, 0.4), f.at(-0.14, 0.38), f.at(-0.36, 0.26 + wave(3) * 0.5)], 0.12, 0.06, '#ff74b1');
  r.limb([f.at(0.04, 0.4), f.at(0.17, 0.38), f.at(0.31, 0.3)], 0.1, 0.05, '#a98bff');
  const glint = (n: number) => 0.09 + 0.06 * Math.sin(r.mood.t * 5 + n * 2.4);
  star(r, add(horn[3], r.up, 0.2 * r.s), glint(0), '#fff3b0');
  star(r, add(add(horn[3], f.right, 0.32 * r.s), r.up, -0.1 * r.s), glint(1), '#ffc2e0');
  star(r, add(add(horn[3], f.right, -0.3 * r.s), r.up, -0.24 * r.s), glint(2), '#bfe6ff');
}

/** Nobody knows this shape. Something is about to hatch. */
function egg(r: Rig): void {
  const wobble = Math.sin(r.mood.t * 9) * 0.09;
  const up: P = aim([0, 0], add(r.up, side(r.up), wobble));
  const f = r.frame(middle(r.c, r.p(9), r.p(10)), up);
  f.blob([[-0.72, -0.2], [-0.52, 0.5], [0, 0.9], [0.52, 0.5], [0.72, -0.2], [0.42, -0.72], [0, -0.84], [-0.42, -0.72]], '#fff6e0');
  for (const [u, v, d, c] of [[-0.34, 0.36, 0.13, '#ff9fb0'], [0.36, 0.2, 0.15, '#8fd3ff'], [-0.42, -0.36, 0.14, '#ffd45e'], [0.3, -0.48, 0.12, '#a5e59a'], [0.06, 0.62, 0.09, '#c9b2ff']] as const)
    f.oval(u, v, d, d, c, false);
  f.oval(0, -0.04, 0.42, 0.22, INK, false);
  f.eyes(0.16, -0.04, 0.13);
}

/** Two open hands side by side, a wing each. */
function butterfly(paint: Paint, a: Float32Array, b: Float32Array, mood: Mood): void {
  const [l, r] = [new Rig(paint, a, mood), new Rig(paint, b, mood)];
  const s = (l.s + r.s) / 2;
  const heart = middle(l.p(0), l.p(2), r.p(0), r.p(2));
  const up = aim([0, 0], add(l.up, r.up));
  const f = new Frame(paint, mood, heart, up, s);
  for (const [w, main, soft] of [[l, '#ff8ad0', '#ffd0ec'], [r, '#8f7bff', '#cfc6ff']] as const) {
    const out = (p: P, k: number) => add(heart, aim(heart, p), gap(heart, p) + k * s);
    const wing = [heart, out(w.p(8), 0.16), out(w.p(12), 0.2), out(w.p(16), 0.2), out(w.p(20), 0.24), out(w.p(17), 0.5), add(out(w.p(0), 0.45), up, -0.5 * s)];
    paint.blob(wing, main);
    paint.blob(wing.map((p) => mix(middle(...wing), p, 0.72)), soft, false);
    for (const k of [8, 12, 16, 20]) paint.oval(mix(heart, w.p(k), 0.9), 0.13 * s, 0.13 * s, up, k % 8 ? '#ffe27a' : '#fff', false);
    paint.oval(mix(heart, w.c, 0.95), 0.24 * s, 0.24 * s, up, main, false);
    paint.oval(mix(heart, w.c, 0.95), 0.12 * s, 0.12 * s, up, '#ffe27a', false);
  }
  for (const u of [-1, 1]) {
    f.line([[u * 0.08, 0.66], [u * 0.16, 1.0], [u * 0.36, 1.16]], 0.06);
    f.oval(u * 0.38, 1.18, 0.075, 0.075, '#ffe27a');
  }
  paint.limb([f.at(0, 0.2), f.at(0, -0.3), f.at(0, -0.85)], 0.2 * s, 0.1 * s, '#5b3b8c');
  f.oval(0, 0.44, 0.34, 0.32, '#7a55b8');
  f.cheeks(0.22, 0.34, 0.07);
  f.eyes(0.14, 0.5, 0.12);
  f.mouth(0.36, 0.1);
}

/** Two claws side by side. Every finger is a bone of a wing, with its claw on the end. */
function dragon(paint: Paint, a: Float32Array, b: Float32Array, mood: Mood): void {
  const wings = [new Rig(paint, a, mood), new Rig(paint, b, mood)];
  const s = (wings[0].s + wings[1].s) / 2;
  const heart = middle(...wings.map((w) => middle(w.p(0), w.p(2))));
  const up = aim([0, 0], add(wings[0].up, wings[1].up));
  const f = new Frame(paint, mood, heart, up, s);
  const scales = '#f0525a';
  for (const w of wings) {
    const root = mix(heart, w.p(1), 0.5);
    const tips = [1, 2, 3, 4].map((k) => {
      const [knuckle, tip] = [w.p(k * 4 + 1), w.p(k * 4 + 4)];
      return add(tip, aim(mix(root, knuckle, 0.6), tip), (0.42 + 0.05 * Math.sin(mood.t * 5 + k)) * s);
    });
    const low = add(add(w.p(0), aim(heart, w.p(17)), 0.35 * s), up, -0.3 * s);
    // The skin hangs between the bones, like a bat's.
    const edge = [...tips, low];
    const skin = [root, ...edge.flatMap((p, i) => {
      const next = edge[i + 1];
      if (!next) return [p];
      const dip = mix(middle(p, next), root, 0.2);
      return curve([p, dip, next], 5).slice(0, -1);
    })];
    paint.polygon(skin, '#ffa63d');
    paint.polygon(skin.map((p) => mix(p, middle(...skin), 0.2)), '#ffc65c', false);
    tips.forEach((tip, i) => {
      const k = i + 1;
      const d = aim(w.p(k * 4 + 1), tip);
      paint.oval(add(tip, d, 0.06 * s), 0.065 * s, 0.15 * s, d, '#fff');
      w.limb([root, mix(root, w.p(k * 4 + 1), 0.9), mix(w.p(k * 4 + 2), tip, 0.35), tip], 0.12, 0.07, scales);
    });
  }
  const sway = 0.12 * Math.sin(mood.t * 2.4);
  const tail: P[] = [[0, -0.9], [0.3 + sway, -1.3], [0.8 + sway, -1.36], [1.05 + sway * 1.6, -1.05]];
  const end = tail.map(([u, v]) => f.at(u, v));
  paint.limb(end, 0.24 * s, 0.09 * s, scales);
  const point = aim(end[2], end[3]);
  const n = side(point);
  paint.polygon([add(end[3], n, -0.2 * s), add(end[3], point, 0.34 * s), add(end[3], n, 0.2 * s)], '#ffa63d');
  f.blob([[-0.3, 0.2], [0.3, 0.2], [0.5, -0.5], [0.36, -1.02], [-0.36, -1.02], [-0.5, -0.5]], scales);
  f.blob([[-0.2, 0.1], [0.2, 0.1], [0.32, -0.5], [0.2, -0.92], [-0.2, -0.92], [-0.32, -0.5]], '#ffe39a', false);
  for (const v of [-0.38, -0.58, -0.78]) f.line([[-0.26, v], [0, v - 0.05], [0.26, v]], 0.04, '#eebf62');
  const head = new Frame(paint, mood, f.at(0, 0.5), up, s * 1.15);
  for (const u of [-1, 1]) {
    head.blob([[u * 0.4, 0.2], [u * 0.92, 0.3], [u * 0.74, 0.06], [u * 0.84, -0.14], [u * 0.42, -0.12]], '#ffa63d');
    paint.limb([head.at(u * 0.24, 0.36), head.at(u * 0.4, 0.66), head.at(u * 0.34, 0.94)], 0.14 * s, 0.04 * s, '#fff3d6');
  }
  for (const [u, v] of [[-0.12, 0.46], [0.12, 0.46], [0, 0.52]]) head.blob([[u - 0.1, v - 0.08], [u, v + 0.2], [u + 0.1, v - 0.08]], '#ffa63d');
  head.blob([[-0.5, 0.3], [0, 0.52], [0.5, 0.3], [0.56, -0.06], [0.42, -0.34], [0, -0.44], [-0.42, -0.34], [-0.56, -0.06]], scales);
  // It breathes fire when it shows up, and again every few seconds.
  const breath = Math.max(mood.talk, ease(0.45, 0.8, Math.sin(mood.t * 1.7)));
  head.oval(0, -0.28, 0.44, 0.27, '#ff7a72');
  if (breath > 0.05)
    for (const [w, long, color] of [[0.36, 1.25, '#ff6a1f'], [0.25, 0.95, '#ffb52e'], [0.13, 0.62, '#fff3b0']] as const) {
      const [d, x] = [long * breath, 0.07 * Math.sin(mood.t * 23 + long * 9)];
      const k = w * (0.5 + breath * 0.5);
      head.blob([[-0.1, -0.36], [0.1, -0.36], [k, -0.36 - d * 0.55], [k * 0.45 + x, -0.36 - d * 0.78], [x, -0.36 - d], [-k * 0.45 + x, -0.36 - d * 0.74], [-k, -0.36 - d * 0.5]], color, w > 0.3);
    }
  head.oval(-0.15, -0.16, 0.06, 0.075, '#8f1f3a', false);
  head.oval(0.15, -0.16, 0.06, 0.075, '#8f1f3a', false);
  head.mouth(-0.33, 0.22, breath * 0.4);
  for (const u of [-0.19, 0.19]) head.blob([[u - 0.05, -0.34], [u + 0.05, -0.34], [u, -0.47]], '#fff', false);
  head.eyes(0.26, 0.16, 0.165);
}

const DRAW: Record<Exclude<Animal, Pair> | 'egg', (r: Rig) => void> = {
  bunny, giraffe, triceratops, peacock, fox, duck, crocodile, lion, rooster, cow, turtle, octopus, unicorn, egg,
};
const DRAW_PAIR: Record<Pair, typeof dragon> = { butterfly, dragon };
export type OneHand = keyof typeof DRAW;

export function puppet(paint: Paint, kind: OneHand, hand: Float32Array, mood: Mood, size?: number): void {
  DRAW[kind](new Rig(paint, hand, mood, size));
}

/** One animal on two hands, the left one on the screen first. */
export function pairPuppet(paint: Paint, kind: Pair, left: Float32Array, right: Float32Array, mood: Mood): void {
  DRAW_PAIR[kind](paint, left, right, mood);
}

/** A cartoon hand, to show the shape to make. */
export function plainHand(paint: Paint, hand: Float32Array, fill = '#ffcf8a'): void {
  const r = new Rig(paint, hand, { t: 0, look: [0, 0], talk: 0, blink: 0, happy: false, sleeve: '' });
  r.limb([r.c, add(r.p(0), r.up, -0.45 * r.s)], 0.3, 0.24, fill);
  r.paint.blob([r.p(0), r.p(1), r.p(5), r.p(9), r.p(13), r.p(17)].map((p) => mix(r.c, p, 1.12)), fill);
  for (const k of [4, 3, 2, 1, 0]) r.limb(r.finger(k), 0.15, 0.125, fill);
  r.paint.blob([r.p(0), r.p(1), r.p(5), r.p(9), r.p(13), r.p(17)].map((p) => mix(r.c, p, 0.86)), fill, false);
}
