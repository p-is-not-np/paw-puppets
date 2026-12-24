/** One detected hand: 21 MediaPipe landmarks as x, y pairs, in camera pixels, NOT mirrored. */
export type Hand = Float32Array;

/** One processed camera frame. The picture and the hands are from the same instant. */
export interface Seen {
  picture: ImageBitmap;
  hands: Hand[];
  /** When the camera took it, if the browser says, or else when it reached the page. */
  taken: number;
  /** How long the model needed, in ms. */
  thinking: number;
}

export const POINTS = 21;

/** Wrist to middle knuckle, or the widest other span of the palm, whichever is seen best. */
export function palmSize(h: Hand): number {
  const span = (a: number, b: number) =>
    Math.hypot(h[a * 2] - h[b * 2], h[a * 2 + 1] - h[b * 2 + 1]);
  return Math.max(span(0, 9), span(0, 5), span(0, 17), span(5, 17) * 1.4, 1);
}

export function palmCentre(h: Hand): [number, number] {
  let x = 0;
  let y = 0;
  for (const i of [0, 5, 9, 13, 17]) {
    x += h[i * 2] / 5;
    y += h[i * 2 + 1] / 5;
  }
  return [x, y];
}

/** Zones overlap, so a hand on the seam is found twice. Keep the first of each. */
export function withoutTwins(hands: Hand[]): Hand[] {
  const kept: Hand[] = [];
  for (const h of hands) {
    const size = palmSize(h);
    const twin = kept.some((k) => {
      let gap = 0;
      for (let i = 0; i < POINTS; i++)
        gap += Math.hypot(h[i * 2] - k[i * 2], h[i * 2 + 1] - k[i * 2 + 1]) / POINTS;
      return gap < 0.45 * Math.max(size, palmSize(k));
    });
    if (!twin) kept.push(h);
  }
  return kept;
}
