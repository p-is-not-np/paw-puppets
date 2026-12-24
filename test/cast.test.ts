import { describe, expect, it } from 'vitest';
import { Cast, type CastEvent } from '../src/cast';
import type { Hand } from '../src/hands';
import poses from '../src/poses.json';

type Name = keyof typeof poses;
const FRAME = 1000 / 30;

/** A typical hand with camera noise, `size` pixels per palm. */
let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
function hand(name: Name, x: number, y: number, size = 100, flip = false): Hand {
  return Float32Array.from(poses[name], (v, i) => (i % 2 ? y : x) + v * size * (flip && i % 2 === 0 ? -1 : 1) + noise() * size * 0.02);
}

const NAMES = (Object.keys(poses) as Name[]).filter((n) => n !== 'fist');

describe('cast', () => {
  it.each(NAMES)('knows a clear %s on the first frame', (name) => {
    const events = new Cast().step([hand(name, 500, 500)], 0);
    expect(events).toMatchObject([{ type: 'became', animal: name }]);
  });

  it('changes animal within two camera frames, whatever it was before', () => {
    for (const from of NAMES)
      for (const to of NAMES) {
        if (from === to) continue;
        const cast = new Cast();
        let t = 0;
        for (; t < 10; t++) cast.step([hand(from, 500, 500)], t * FRAME);
        const events: CastEvent[] = [];
        for (let k = 0; k < 2; k++, t++) events.push(...cast.step([hand(to, 500, 500)], t * FRAME));
        expect(cast.actors.map((a) => a.kind), `${from} to ${to}`).toEqual([to]);
      }
  });

  /** An open hand with every finger bent by so many degrees at the middle joint, towards the camera. */
  const claw = (degrees: number, turned = false): Hand => {
    const open = poses.peacock;
    const out = [...open];
    for (const base of [1, 5, 9, 13, 17]) {
      let turn = 0;
      for (const [j, more] of [[1, 0], [2, degrees], [3, degrees * 0.6]]) {
        turn += more * (base === 1 ? 0.45 : 1);
        for (const xy of [0, 1]) {
          const [to, from] = [(base + j) * 2 + xy, (base + j - 1) * 2 + xy];
          out[to] = out[from] + (open[to] - open[from]) * Math.cos((turn * Math.PI) / 180);
        }
      }
    }
    return Float32Array.from(out, (v) => 500 + (turned ? -v : v) * 100);
  };

  it.each([35, 45, 60, 75, 90])('turns an open hand into a lion when the fingers bend %i degrees', (degrees) => {
    const cast = new Cast();
    let t = 0;
    for (; t < 10; t++) cast.step([claw(8)], t * FRAME);
    expect(cast.actors[0].kind).toBe('peacock');
    for (let k = 0; k < 3; k++, t++) cast.step([claw(degrees)], t * FRAME);
    expect(cast.actors[0].kind).toBe('lion');
    for (let k = 0; k < 3; k++, t++) cast.step([claw(8)], t * FRAME);
    expect(cast.actors[0].kind).toBe('peacock');
  });

  it.each([0, 30, 60])('keeps a hanging hand an octopus with its fingers bent %i degrees', (degrees) => {
    const cast = new Cast();
    for (let t = 0; t < 5; t++) cast.step([claw(degrees, true)], t * FRAME);
    expect(cast.actors[0].kind).toBe('octopus');
  });

  it('ignores one bad frame', () => {
    const cast = new Cast();
    for (let t = 0; t < 10; t++) cast.step([hand('bunny', 500, 500)], t * FRAME);
    const events = cast.step([hand('fist', 500, 500)], 10 * FRAME);
    events.push(...cast.step([hand('bunny', 500, 500)], 11 * FRAME));
    expect(events).toEqual([]);
  });

  it('keeps six fast hands apart, each in its own sleeve', () => {
    const cast = new Cast();
    const at = (i: number, t: number) => hand(NAMES[i], 200 + i * 420 + Math.sin(t / 3 + i) * 120, 500 + Math.cos(t / 4 + i) * 150);
    cast.step([0, 1, 2, 3, 4, 5].map((i) => at(i, 0)), 0);
    const before = cast.actors.map((a) => [a.id, a.kind, a.sleeve]);
    for (let t = 1; t < 90; t++) {
      // The model lists hands in any order.
      const hands = [0, 1, 2, 3, 4, 5].map((i) => at(i, t));
      cast.step(t % 2 ? hands.reverse() : hands, t * FRAME);
    }
    expect(cast.actors.map((a) => [a.id, a.kind, a.sleeve])).toEqual(before);
    expect(new Set(before.map((b) => b[2])).size).toBe(6);
  });

  it('stays on a hand that moves fast', () => {
    const cast = new Cast();
    let worst = 0;
    for (let t = 0; t < 60; t++) {
      // Up to 6 palms a second.
      const raw = hand('peacock', 500 + Math.sin(t / 5) * 100, 500);
      cast.step([raw], t * FRAME);
      worst = Math.max(worst, Math.hypot(cast.actors[0].hand[16] - raw[16], cast.actors[0].hand[17] - raw[17]));
    }
    expect(worst).toBeLessThan(6);
  });

  it('survives a blink of the tracker, and lets go of a hand that left', () => {
    const cast = new Cast();
    for (let t = 0; t < 5; t++) cast.step([hand('fox', 500, 500)], t * FRAME);
    const { id } = cast.actors[0];
    for (let t = 5; t < 9; t++) cast.step([], t * FRAME);
    cast.step([hand('fox', 520, 500)], 9 * FRAME);
    expect(cast.actors.map((a) => a.id)).toEqual([id]);
    cast.step([], 9 * FRAME + 400);
    expect(cast.actors).toEqual([]);
  });

  it('makes one butterfly of two open hands, and two peacocks of it again', () => {
    const cast = new Cast();
    const pair = (apart: number) => [hand('peacock', 500 - apart, 500), hand('peacock', 500 + apart, 500, 100, true)];
    const seen: string[] = [];
    for (let t = 0; t < 40; t++)
      for (const e of cast.step(pair(t < 10 ? 300 : t < 25 ? 105 : 300), t * FRAME)) if (e.type === 'became') seen.push(e.animal);
    expect(seen).toEqual(['peacock', 'peacock', 'butterfly']);
    expect(cast.actors.every((a) => !a.wing)).toBe(true);
  });

  /** Two hands side by side with the thumbs together, bent as told. */
  const two = (left: Name, right: Name, apart = 105) => [hand(left, 500 - apart, 500), hand(right, 500 + apart, 500, 100, true)];
  const play = (frames: Array<Hand[]>) => {
    const cast = new Cast();
    const seen = frames.flatMap((hands, t) => cast.step(hands, t * FRAME)).flatMap((e) => (e.type === 'became' ? [e.animal] : []));
    return { cast, seen };
  };
  const times = (n: number, make: () => Hand[]) => Array.from({ length: n }, make);

  it('makes one dragon of two claws, and two lions of it again', () => {
    const { cast, seen } = play([...times(10, () => two('lion', 'lion', 300)), ...times(15, () => two('lion', 'lion')), ...times(15, () => two('lion', 'lion', 300))]);
    expect(seen).toEqual(['lion', 'lion', 'dragon']);
    expect(cast.actors.map((a) => [a.kind, a.pair])).toEqual([['lion', null], ['lion', null]]);
  });

  it('turns a butterfly into a dragon and back, also when one hand is later than the other', () => {
    const { seen } = play([
      ...times(10, () => two('peacock', 'peacock')),
      ...times(8, () => two('lion', 'peacock')),
      ...times(10, () => two('lion', 'lion')),
      ...times(8, () => two('lion', 'peacock')),
      ...times(10, () => two('peacock', 'peacock')),
    ]);
    expect(seen).toEqual(['peacock', 'peacock', 'butterfly', 'dragon', 'butterfly']);
  });

  it('says who a hand is when it leaves a pair as somebody new', () => {
    const { cast, seen } = play([...times(10, () => two('lion', 'lion')), ...times(8, () => two('lion', 'unicorn'))]);
    expect(seen).toEqual(['lion', 'lion', 'dragon', 'unicorn']);
    expect(cast.actors.map((a) => a.pair)).toEqual([null, null]);
  });

  it('notices two puppets that touch, once', () => {
    const cast = new Cast();
    const bumps: CastEvent[] = [];
    for (let t = 0; t < 30; t++)
      bumps.push(...cast.step([hand('fox', 300, 500), hand('bunny', t < 10 ? 900 : 440, 500)], t * FRAME * (t < 10 ? 1 : 1)).filter((e) => e.type === 'bump'));
    expect(bumps).toHaveLength(1);
  });
});
