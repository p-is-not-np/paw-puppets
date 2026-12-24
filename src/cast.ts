import { type Hand, palmCentre, palmSize } from './hands';
import { type P, aim, gap, middle } from './paint';
import { type Animal, type OneHand, type Pair, TWO_HANDS } from './puppets';
import { SHAPES, type Shape, readShape } from './shape';

/**
 * WHO IS ON STAGE. Turns loose hands into puppets that last: which hand is the one from
 * the frame before, what animal it is, and when it changes. No drawing and no DOM.
 */
export type CastEvent =
  | { type: 'became'; animal: Animal; at: P; size: number }
  | { type: 'bump'; at: P; size: number };

export interface Actor {
  id: number;
  /** Smoothed points in screen pixels. */
  hand: Hand;
  size: number;
  kind: OneHand;
  /** When it became this animal. */
  since: number;
  seen: number;
  sleeve: string;
  /** The other hand, while two of them are one animal, and which animal that is. */
  wing: Actor | null;
  pair: Pair | null;
  touching: number;
}

/** Time for one shape to replace another: about two camera frames. */
const SETTLE = 50;
const SURE = 0.6;
/** For a hand that has just appeared, one frame is enough if it is this clear. */
const CLEAR = 0.8;
/** This long with no known shape, and it is an egg again. */
const BAFFLED = 700;
/** Tracking blinks. Hold on to a hand for this long. */
const HOLD = 180;
/** Then it takes this long to leave. */
export const LEAVE = 160;
/** How far a hand can jump between two frames, in palms. */
const JUMP = 2.2;
const PAIRS = Object.keys(TWO_HANDS) as Pair[];
const SLEEVES = ['#ff5d73', '#3aa8ff', '#ffb01f', '#33c27f', '#a472ff', '#ff7ac0'];

/** Steady when still and quick when moving. As the 1€ filter, for a whole hand at once:
 *  the cutoff rises with speed, so a puppet is never more than 3% of a palm behind. */
class Steady {
  private speed: Float32Array;
  private at: number;
  constructor(
    readonly out: Hand,
    now: number,
  ) {
    this.speed = new Float32Array(out.length / 2);
    this.at = now;
  }
  next(raw: Hand, size: number, now: number): void {
    const dt = Math.min(0.1, Math.max(1e-3, (now - this.at) / 1000));
    this.at = now;
    for (let i = 0; i < raw.length; i += 2) {
      const dx = raw[i] - this.out[i];
      const dy = raw[i + 1] - this.out[i + 1];
      const v = Math.hypot(dx, dy) / size / dt;
      this.speed[i / 2] += (v - this.speed[i / 2]) * 0.6;
      const k = 1 - Math.exp(-2 * Math.PI * (3 + 5 * this.speed[i / 2]) * dt);
      this.out[i] += dx * k;
      this.out[i + 1] += dy * k;
    }
  }
}

interface Tracked extends Actor {
  steady: Steady;
  shape: Shape;
  odds: Float32Array;
  /** What it last introduced itself as. */
  told: OneHand;
  knownAt: number;
  at: number;
}

export class Cast {
  actors: Tracked[] = [];
  private made = 0;

  /** `hands` are in screen pixels. */
  step(hands: Hand[], now: number): CastEvent[] {
    const events: CastEvent[] = [];
    const free = new Set(hands);
    const pairs = this.actors
      .flatMap((actor) => hands.map((h) => ({ actor, h, far: this.distance(actor, h) })))
      .filter((p) => p.far < JUMP)
      .sort((a, b) => a.far - b.far);
    const placed = new Set<Tracked>();
    for (const { actor, h } of pairs) {
      if (placed.has(actor) || !free.has(h)) continue;
      placed.add(actor);
      free.delete(h);
      this.follow(actor, h, now, events);
    }
    for (const h of free) this.enter(h, now, events);
    this.actors = this.actors.filter((a) => now - a.seen < HOLD + LEAVE);
    this.pairWings(now, events);
    this.meet(now, events);
    return events;
  }

  /** On its way out, 0 to 1. */
  static leaving(a: Actor, now: number): number {
    return Math.min(1, Math.max(0, (now - a.seen - HOLD) / LEAVE));
  }

  private distance(a: Tracked, h: Hand): number {
    return gap(palmCentre(a.hand), palmCentre(h)) / Math.max(a.size, palmSize(h));
  }

  private enter(h: Hand, now: number, events: CastEvent[]): void {
    const odds = readShape(h);
    const hand = Float32Array.from(h);
    const used = new Set(this.actors.map((a) => a.sleeve));
    const actor: Tracked = {
      id: ++this.made,
      hand,
      size: palmSize(h),
      kind: 'egg',
      since: now,
      seen: now,
      knownAt: now,
      at: now,
      sleeve: SLEEVES.find((c) => !used.has(c)) ?? SLEEVES[this.made % SLEEVES.length],
      wing: null,
      pair: null,
      told: 'egg',
      touching: -1e9,
      steady: new Steady(hand, now),
      shape: 'none',
      odds,
    };
    this.actors.push(actor);
    this.decide(actor, CLEAR, now, events);
  }

  private follow(a: Tracked, h: Hand, now: number, events: CastEvent[]): void {
    const dt = now - a.at;
    a.at = now;
    a.seen = now;
    a.size += (palmSize(h) - a.size) * (1 - Math.exp(-dt / 90));
    a.steady.next(h, a.size, now);
    const k = 1 - Math.exp(-dt / SETTLE);
    readShape(h).forEach((p, i) => (a.odds[i] += (p - a.odds[i]) * k));
    this.decide(a, SURE, now, events);
  }

  private decide(a: Tracked, needed: number, now: number, events: CastEvent[]): void {
    let best = 0;
    a.odds.forEach((p, i) => p > a.odds[best] && (best = i));
    const shape = SHAPES[best];
    if (a.odds[best] >= needed && shape !== 'none') {
      a.shape = shape;
      a.knownAt = now;
    } else if (now - a.knownAt > BAFFLED) {
      a.shape = 'none';
    }
    let kind: OneHand;
    if (a.shape === 'none') kind = 'egg';
    else if (a.shape !== 'open' && a.shape !== 'lion') kind = a.shape;
    else {
      // An open hand is a peacock and a claw is a lion. Either one hanging down is an
      // octopus, because the fingers of a hanging hand bend by themselves.
      const p = (i: number): P => [a.hand[i * 2], a.hand[i * 2 + 1]];
      const down = aim(p(0), middle(p(5), p(9), p(13), p(17)))[1];
      kind = down > (a.kind === 'octopus' ? 0.1 : 0.4) ? 'octopus' : a.shape === 'lion' ? 'lion' : 'peacock';
    }
    if (kind === a.kind) return;
    a.kind = kind;
    a.since = now;
    if (!a.wing) this.introduce(a, events);
  }

  private introduce(a: Tracked, events: CastEvent[]): void {
    if (a.kind !== 'egg') events.push({ type: 'became', animal: a.kind, at: palmCentre(a.hand), size: a.size });
    a.told = a.kind;
  }

  private pairWings(now: number, events: CastEvent[]): void {
    const near = (a: Tracked, b: Tracked) => {
      const p = (h: Hand, i: number): P => [h[i * 2], h[i * 2 + 1]];
      const size = (a.size + b.size) / 2;
      return Math.min(...[0, 2, 4, 5].map((i) => gap(p(a.hand, i), p(b.hand, i)))) / size;
    };
    const alike = (a: Tracked, b: Tracked) => Math.max(a.size / b.size, b.size / a.size) < 1.8;
    const half = (a: Tracked) => PAIRS.some((pair) => TWO_HANDS[pair] === a.kind);
    const join = (a: Tracked, b: Tracked, pair: Pair) => {
      a.wing = b;
      b.wing = a;
      for (const x of [a, b]) {
        x.pair = pair;
        x.since = now;
      }
      events.push({ type: 'became', animal: pair, at: middle(palmCentre(a.hand), palmCentre(b.hand)), size: a.size });
    };
    for (const a of this.actors) {
      const b = a.wing as Tracked | null;
      if (!b) continue;
      const both = this.actors.includes(b);
      if (both && half(a) && half(b) && alike(a, b) && near(a, b) <= 1.5) {
        // Two hands never bend in the same frame. Until they agree, it stays what it was.
        const pair = PAIRS.find((p) => TWO_HANDS[p] === a.kind && a.kind === b.kind);
        if (pair && pair !== a.pair) join(a, b, pair);
        continue;
      }
      for (const x of [a, b]) {
        x.wing = null;
        x.pair = null;
        x.since = now;
      }
      for (const x of both ? [a, b] : [a]) if (x.kind !== x.told) this.introduce(x, events);
    }
    for (const a of this.actors)
      for (const b of this.actors) {
        if (a.id >= b.id || a.wing || b.wing || a.kind !== b.kind || !alike(a, b) || near(a, b) > 0.8) continue;
        const pair = PAIRS.find((p) => TWO_HANDS[p] === a.kind);
        if (pair) join(a, b, pair);
      }
  }

  /** Two puppets that touch like each other. */
  private meet(now: number, events: CastEvent[]): void {
    for (const a of this.actors)
      for (const b of this.actors) {
        if (a.id >= b.id || a.wing === b) continue;
        const [p, q] = [palmCentre(a.hand), palmCentre(b.hand)];
        if (gap(p, q) > (a.size + b.size) * 0.95) continue;
        if (now - a.touching > 700 && now - b.touching > 700)
          events.push({ type: 'bump', at: middle(p, q), size: (a.size + b.size) / 2 });
        a.touching = now;
        b.touching = now;
      }
  }
}
