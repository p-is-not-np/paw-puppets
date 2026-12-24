import { type Actor, Cast, type CastEvent } from './cast';
import { palmCentre } from './hands';
import { INK, type P, Paint, add, aim, ease, gap, middle } from './paint';
import { type Animal, type Mood, pairPuppet, puppet } from './puppets';

/** Everything on the big canvas: the camera picture, the puppets on it, and the confetti. */
interface Life {
  look: P;
  blinkAt: number;
  glance: P;
  glanceAt: number;
}
interface Bit {
  p: [number, number];
  v: [number, number];
  born: number;
  life: number;
  size: number;
  spin: number;
  color: string;
  heart: boolean;
}
const PARTY = ['#ff5d73', '#ffd45e', '#33c27f', '#3aa8ff', '#a472ff', '#ff7ac0'];
const NAME_MS = 1500;

export class Stage {
  readonly g: CanvasRenderingContext2D;
  width = 0;
  height = 0;
  private picture: ImageBitmap | null = null;
  private readonly paint = new Paint();
  private readonly lives = new Map<number, Life>();
  private bits: Bit[] = [];
  private names: Array<{ text: string; at: P; size: number; born: number }> = [];

  constructor(readonly canvas: HTMLCanvasElement) {
    // Skips a step on the way to the screen where the browser can.
    this.g = canvas.getContext('2d', { alpha: false, desynchronized: true })!;
    this.fit();
  }

  fit(): void {
    // Sharper than this costs time and shows nothing more: the camera is the limit.
    const ratio = Math.min(devicePixelRatio || 1, 2, 2560 / innerWidth);
    this.width = this.canvas.width = Math.round(innerWidth * ratio);
    this.height = this.canvas.height = Math.round(innerHeight * ratio);
  }

  show(picture: ImageBitmap): void {
    this.picture?.close();
    this.picture = picture;
  }

  /** Camera pixels to mirrored screen pixels. The picture covers the screen. */
  toScreen(hand: Float32Array, width: number, height: number): Float32Array {
    const k = Math.max(this.width / width, this.height / height);
    return hand.map((v, i) => (i % 2 ? this.height / 2 + (v - height / 2) * k : this.width / 2 - (v - width / 2) * k));
  }

  react(event: CastEvent, now: number): void {
    const { at, size } = event;
    if (event.type === 'bump') this.throw(at, size, 9, now, true);
    else this.throw(at, size, 10, now, false);
  }

  name(text: string, at: P, size: number, now: number): void {
    this.names.push({ text, at, size, born: now });
    this.throw(at, size, 40, now, false, 1.7);
  }

  rain(now: number): void {
    for (let i = 0; i < 6; i++)
      this.bits.push(this.bit([Math.random() * this.width, -20], [0, this.height * 0.5], now, 2600, this.height * 0.014, false));
  }

  private throw(at: P, size: number, count: number, now: number, heart: boolean, force = 1): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random();
      const v = size * (2.2 + Math.random() * 2.4) * force;
      this.bits.push(this.bit(add(at, [Math.cos(a), Math.sin(a)], size * 0.7), [Math.cos(a) * v, Math.sin(a) * v - size], now, 700 + Math.random() * 400, size * (heart ? 0.2 : 0.1), heart));
    }
  }

  private bit(p: P, v: P, now: number, life: number, size: number, heart: boolean): Bit {
    return {
      p: [p[0], p[1]], v: [v[0], v[1]], born: now, life, size, heart,
      spin: Math.random() * 9 - 4.5,
      color: heart ? '#ff4f7b' : PARTY[Math.floor(Math.random() * PARTY.length)],
    };
  }

  draw(actors: readonly Actor[], now: number, dt: number): void {
    const { g, picture } = this;
    if (picture) {
      const k = Math.max(this.width / picture.width, this.height / picture.height);
      g.setTransform(-k, 0, 0, k, this.width / 2 + (picture.width / 2) * k, this.height / 2 - (picture.height / 2) * k);
      g.drawImage(picture, 0, 0);
      g.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      g.fillStyle = '#1d1430';
      g.fillRect(0, 0, this.width, this.height);
    }
    // Nearer hands are bigger, and in front.
    const order = [...actors].sort((a, b) => a.size - b.size);
    const done = new Set<number>();
    for (const a of order) {
      if (done.has(a.id)) continue;
      done.add(a.id);
      const k = arrive(now - a.since) * (1 - Cast.leaving(a, now) ** 2);
      if (k < 0.02) continue;
      const mood = this.mood(a, actors, now, dt);
      if (a.wing && a.pair) {
        done.add(a.wing.id);
        const o = middle(palmCentre(a.hand), palmCentre(a.wing.hand));
        const pair = [scaled(a.hand, o, k), scaled(a.wing.hand, o, k)].sort((x, y) => palmCentre(x)[0] - palmCentre(y)[0]);
        pairPuppet(this.paint, a.pair, pair[0], pair[1], mood);
      } else {
        puppet(this.paint, a.kind, scaled(a.hand, palmCentre(a.hand), k), mood, a.size * k);
      }
      this.paint.flush(g, Math.max(1.5, a.size * 0.042), Math.max(1.5, a.size * 0.05));
    }
    this.party(now, dt);
    this.titles(now);
    if (this.lives.size > actors.length + 8)
      for (const id of this.lives.keys()) if (!actors.some((a) => a.id === id)) this.lives.delete(id);
  }

  private mood(a: Actor, all: readonly Actor[], now: number, dt: number): Mood {
    let life = this.lives.get(a.id);
    if (!life) this.lives.set(a.id, (life = { look: [0, 0], blinkAt: now + 1500 + Math.random() * 2500, glance: [0, 0], glanceAt: 0 }));
    const c = palmCentre(a.hand);
    const friend = all
      .filter((b) => b !== a && b !== a.wing)
      .map((b) => palmCentre(b.hand))
      .sort((p, q) => gap(c, p) - gap(c, q))[0];
    if (now > life.glanceAt) {
      const t = Math.random() * 6.3;
      life.glance = [Math.cos(t) * 0.7, Math.sin(t) * 0.5];
      life.glanceAt = now + 900 + Math.random() * 1600;
    }
    // Puppets watch the puppet next to them.
    const to = friend ? aim(c, friend) : life.glance;
    const k = 1 - Math.exp(-dt / 70);
    life.look = [life.look[0] + (to[0] - life.look[0]) * k, life.look[1] + (to[1] - life.look[1]) * k];
    if (now > life.blinkAt + 150) life.blinkAt = now + 1800 + Math.random() * 3000;
    const age = now - a.since;
    const happy = now - a.touching < 500;
    const chatter = age < 750 ? Math.abs(Math.sin(age / 85)) * ease(750, 450, age) : 0;
    return {
      t: now / 1000 + a.id,
      look: life.look,
      blink: now > life.blinkAt ? 1 : 0,
      happy,
      talk: happy ? 0.7 : chatter,
      sleeve: a.sleeve,
    };
  }

  private party(now: number, dt: number): void {
    const { g } = this;
    this.bits = this.bits.filter((b) => now - b.born < b.life);
    for (const b of this.bits) {
      const age = (now - b.born) / b.life;
      const s = dt / 1000;
      b.p[0] += b.v[0] * s;
      b.p[1] += b.v[1] * s;
      if (b.life < 2000) {
        b.v[0] *= 1 - 2.2 * s;
        b.v[1] += b.size * 60 * s * (b.heart ? -0.3 : 1);
      }
      g.save();
      g.translate(b.p[0], b.p[1]);
      if (!b.heart) g.rotate(b.spin * age * 4);
      const k = b.size * (1 - ease(0.6, 1, age));
      g.scale(k, k);
      g.beginPath();
      if (b.heart) {
        g.moveTo(0, 0.9);
        g.bezierCurveTo(-1.6, -0.2, -0.8, -1.3, 0, -0.5);
        g.bezierCurveTo(0.8, -1.3, 1.6, -0.2, 0, 0.9);
      } else g.roundRect(-1, -0.6, 2, 1.2, 0.4);
      g.strokeStyle = '#fff';
      g.lineWidth = 0.5;
      g.stroke();
      g.fillStyle = b.color;
      g.fill();
      g.restore();
    }
  }

  private titles(now: number): void {
    const { g } = this;
    this.names = this.names.filter((n) => now - n.born < NAME_MS);
    for (const n of this.names) {
      const age = (now - n.born) / NAME_MS;
      const px = Math.min(this.height * 0.13, Math.max(this.height * 0.075, n.size * 0.7));
      g.save();
      const half = px * n.text.length * 0.32;
      g.translate(Math.min(this.width - half, Math.max(half, n.at[0])), Math.max(px * 0.8 + this.height * 0.09, n.at[1] - n.size * 2.3 - age * px * 0.5));
      const k = arrive(now - n.born) * (1 - ease(0.8, 1, age));
      g.scale(k, k);
      g.font = `600 ${px}px Fredoka, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.strokeStyle = INK;
      g.lineWidth = px * 0.26;
      g.strokeText(n.text, 0, 0);
      g.fillStyle = '#fff';
      g.fillText(n.text, 0, 0);
      g.restore();
    }
  }
}

/** Pops in: there at once, a bit too big, then right. */
function arrive(age: number): number {
  const t = Math.min(1, age / 300);
  return 1 - (1 - t) ** 3 * 0.45 * Math.cos(t * 7);
}

function scaled(hand: Float32Array, o: P, k: number): Float32Array {
  return hand.map((v, i) => o[i % 2] + (v - o[i % 2]) * k);
}

export const label = (a: Animal) => a[0].toUpperCase() + a.slice(1);
