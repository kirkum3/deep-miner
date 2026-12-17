import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W, SKY, SPAWN, isSealed } from '../src/config';
import { laddersToEscape } from '../src/logic/escape';
import { T } from '../src/types';
import type { Mine } from '../src/world/Mine';

// a tiny fake mine: everything is dirt, then we dig what the test needs
function fakeMine() {
  const tile = new Uint8Array(MAP_W * MAP_H);
  const ladder = new Uint8Array(MAP_W * MAP_H);
  for (let y = SKY; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) tile[y * MAP_W + x] = T.DIRT;
  const inside = (x: number, y: number) => x >= 0 && x < MAP_W && y >= 0 && y < MAP_H;
  const get = (x: number, y: number) => (inside(x, y) ? tile[y * MAP_W + x] : T.BEDROCK);
  const mine = {
    get,
    isSolid: (x: number, y: number) => get(x, y) !== T.AIR && get(x, y) !== T.LAVA,
    isLava: (x: number, y: number) => get(x, y) === T.LAVA,
    hasLadder: (x: number, y: number) => inside(x, y) && ladder[y * MAP_W + x] === 1,
  };
  return {
    mine: mine as unknown as Mine,
    dig: (x: number, y: number) => (tile[y * MAP_W + x] = T.AIR),
    set: (x: number, y: number, t: number) => (tile[y * MAP_W + x] = t),
    ladder: (x: number, y: number) => (ladder[y * MAP_W + x] = 1),
  };
}

describe('ladders needed to get out', () => {
  it('is 0 on the surface', () => {
    const m = fakeMine();
    expect(laddersToEscape(m.mine, 10, SKY - 1)).toBe(0);
  });

  it('is one ladder per meter of an empty shaft', () => {
    const m = fakeMine();
    for (let y = SKY; y < SKY + 10; y++) m.dig(10, y);
    expect(laddersToEscape(m.mine, 10, SKY + 9)).toBe(10);
  });

  it('counts ladders already in the shaft as free', () => {
    const m = fakeMine();
    for (let y = SKY; y < SKY + 10; y++) m.dig(10, y);
    for (let y = SKY; y < SKY + 6; y++) m.ladder(10, y);
    expect(laddersToEscape(m.mine, 10, SKY + 9)).toBe(4);
  });

  it('walks along a side tunnel to the shaft', () => {
    const m = fakeMine();
    for (let y = SKY; y < SKY + 5; y++) {
      m.dig(10, y);
      m.ladder(10, y);
    }
    for (let x = 10; x <= 16; x++) m.dig(x, SKY + 4);
    expect(laddersToEscape(m.mine, 16, SKY + 4)).toBe(0);
  });

  it('pretends a cell is dug when asked (for the dig check)', () => {
    const m = fakeMine();
    for (let y = SKY; y < SKY + 3; y++) m.dig(10, y);
    const below = (SKY + 3) * MAP_W + 10;
    expect(laddersToEscape(m.mine, 10, SKY + 3, { air: [below] })).toBe(4);
  });

  it('can not climb through rock, but can dig sideways around it', () => {
    const m = fakeMine();
    for (let y = SKY; y < SKY + 8; y++) m.dig(10, y);
    m.set(10, SKY + 3, T.STONE); // a stone fell into the shaft
    for (let y = SKY; y < SKY + 8; y++) m.dig(11, y);
    m.set(11, SKY + 3, T.STONE);
    m.set(11, SKY + 2, T.DIRT);
    expect(laddersToEscape(m.mine, 10, SKY + 7)).toBe(Infinity);
    // with a pick the miner digs into the next column and goes up there
    const m2 = fakeMine();
    for (let y = SKY; y < SKY + 8; y++) m2.dig(10, y);
    m2.set(10, SKY + 3, T.STONE);
    for (let y = SKY; y < SKY + 4; y++) m2.dig(11, y);
    const need = laddersToEscape(m2.mine, 10, SKY + 7, { canDig: (t) => t === T.DIRT });
    expect(need).toBeLessThan(Infinity);
  });

  it('the turf row is sealed everywhere except the shaft under the headframe', () => {
    for (let x = 1; x < MAP_W - 1; x++) expect(isSealed(x, SKY)).toBe(x !== SPAWN.x);
    expect(isSealed(SPAWN.x + 1, SKY + 1)).toBe(false);
    expect(isSealed(SPAWN.x + 1, SKY - 1)).toBe(false);
  });
});
