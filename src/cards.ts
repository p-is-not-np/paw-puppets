import { Paint } from './paint';
import poses from './poses.json';
import { ANIMALS, type Animal, type Mood, TWO_HANDS, isPair, pairPuppet, plainHand, puppet } from './puppets';
import { label } from './stage';

const COLORS = ['#ffc9d8', '#ffe8a3', '#c9f0d6', '#c5dcff', '#ffd9b8', '#cdeeff', '#d9f2b8'];
const CALM: Mood = { t: 0.4, look: [0, 0.1], talk: 0.5, blink: 0, happy: false, sleeve: '#ff5d73' };

/** A typical hand for a shape, fitted into a box around x, y. */
export function pose(name: keyof typeof poses, x: number, y: number, room: number, flip = false): Float32Array {
  const p = poses[name];
  const xs = p.filter((_, i) => i % 2 === 0);
  const ys = p.filter((_, i) => i % 2);
  const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = room / Math.max(r - l, b - t, 1.7);
  return Float32Array.from(p, (v, i) => (i % 2 ? y + (v - (t + b) / 2) * k : x + (flip ? -1 : 1) * (v - (l + r) / 2) * k));
}

/** The animals to find. Each card shows the hand shape to make, and then who it was. */
export class Cards {
  readonly found = new Set<Animal>();
  private readonly items = new Map<Animal, HTMLLIElement>();

  constructor(list: HTMLElement) {
    ANIMALS.forEach((a, i) => {
      const item = document.createElement('li');
      item.style.setProperty('--c', COLORS[i % COLORS.length]);
      item.append(document.createElement('canvas'));
      list.append(item);
      this.items.set(a, item);
      this.draw(a);
    });
  }

  find(a: Animal): boolean {
    if (this.found.has(a)) return false;
    this.found.add(a);
    const item = this.items.get(a)!;
    item.dataset.found = '';
    item.dataset.new = '';
    this.draw(a);
    return true;
  }

  get all(): boolean {
    return this.found.size === ANIMALS.length;
  }

  live(now: ReadonlySet<string>): void {
    for (const [a, item] of this.items) item.toggleAttribute('data-live', now.has(a));
  }

  reset(): void {
    this.found.clear();
    for (const [a, item] of this.items) {
      delete item.dataset.found;
      delete item.dataset.new;
      this.draw(a);
    }
  }

  redraw(): void {
    for (const a of ANIMALS) this.draw(a);
  }

  private draw(a: Animal): void {
    const item = this.items.get(a)!;
    const canvas = item.firstElementChild as HTMLCanvasElement;
    const w = 200;
    const h = 240;
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d')!;
    const paint = new Paint();
    const known = this.found.has(a);
    item.ariaLabel = known ? `${label(a)}, found` : 'Not found yet';
    const hand = (x: number, y: number, room: number, ink: number) => {
      if (isPair(a)) {
        plainHand(paint, pose(TWO_HANDS[a], x - room * 0.27, y, room * 0.62));
        plainHand(paint, pose(TWO_HANDS[a], x + room * 0.27, y, room * 0.62, true));
      } else plainHand(paint, pose(a, x, y, room));
      paint.flush(g, ink, 0);
    };
    if (!known) return hand(w / 2, h * 0.47, isPair(a) ? 165 : 150, 5);
    const y = a === 'octopus' ? h * 0.6 : h * 0.48;
    if (isPair(a)) pairPuppet(paint, a, pose(TWO_HANDS[a], w / 2 - 38, y, 70), pose(TWO_HANDS[a], w / 2 + 38, y, 70, true), CALM);
    else puppet(paint, a, pose(a, w / 2, y, 112), CALM);
    paint.flush(g, 4, 4);
    hand(40, 200, 52, 3);
  }
}
