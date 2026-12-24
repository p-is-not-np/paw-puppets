import { type Hand, type Seen, withoutTwins } from './hands';
import { type Model, openModel } from './model';

/**
 * CAMERA TO HANDS, for a room with a few kids in it.
 *
 * The palm detector sees a 192-pixel square, however big the picture. A wide picture
 * squeezed into that leaves a kid two steps back with a palm of about ten pixels, so the
 * picture is cut into two that overlap, each with its own model.
 *
 * Each answer carries the very picture the hands were found in. Draw both together and a
 * puppet cannot trail its hand.
 */
export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function zonesFor(width: number, height: number, most = 2): Zone[] {
  if (most < 2 || width < height * 1.25) return [{ x: 0, y: 0, w: width, h: height }];
  // Wide enough that the hand of a kid in the middle is whole in both of them.
  const w = Math.round((width * 2) / 3);
  return [0, width - w].map((x) => ({ x, y: 0, w, h: height }));
}

export class Eyes {
  private at = 0;
  private constructor(private readonly models: Model[]) {}

  static async open(count = 2, handsPerZone = 4): Promise<Eyes> {
    const models: Model[] = [];
    // One after the other. They share a loader that is not safe to run twice at once.
    for (let i = 0; i < count; i++) models.push(await openModel(handsPerZone));
    return new Eyes(models);
  }

  /** Finds the hands in the picture the video or canvas shows right now. */
  async look(
    source: HTMLVideoElement | HTMLCanvasElement,
    width: number,
    height: number,
    taken: number,
  ): Promise<Seen> {
    const zones = zonesFor(width, height, this.models.length);
    // Asked for in one go, so that all of them show the same instant.
    const [picture, ...parts] = await Promise.all([
      createImageBitmap(source),
      ...zones.map((z) => createImageBitmap(source, z.x, z.y, z.w, z.h)),
    ]);
    const from = performance.now();
    this.at = Math.max(this.at + 1, from);
    const hands: Hand[] = [];
    parts.forEach((part, i) => {
      for (const h of this.models[i].find(part, this.at)) {
        for (let p = 0; p < h.length; p += 2) {
          h[p] += zones[i].x;
          h[p + 1] += zones[i].y;
        }
        hands.push(h);
      }
      part.close();
    });
    return { picture, hands: withoutTwins(hands), taken, thinking: performance.now() - from };
  }
}
