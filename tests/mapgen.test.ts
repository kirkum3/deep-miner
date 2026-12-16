import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W, PLATE_DEPTH, depthOf, rowOf } from '../src/config';
import { LAYERS, ORES } from '../src/data';
import { generate } from '../src/world/MapGen';
import { T } from '../src/types';

const at = (arr: ArrayLike<number>, x: number, y: number) => arr[y * MAP_W + x];

describe('mine generator', () => {
  it('gives the same mine for the same seed', () => {
    const a = generate(123);
    const b = generate(123);
    expect(Array.from(a.tile)).toEqual(Array.from(b.tile));
    expect(Array.from(a.ore)).toEqual(Array.from(b.ore));
  });

  it('gives a different mine for another seed', () => {
    expect(Array.from(generate(1).tile)).not.toEqual(Array.from(generate(2).tile));
  });

  for (const seed of [1, 42, 777, 2026]) {
    it(`seed ${seed}: walls between layers are solid all across`, () => {
      const g = generate(seed);
      for (const layer of LAYERS) {
        if (!layer.wall) continue;
        const want = layer.wall === 'hard' ? T.HARD : T.GRANITE;
        for (let d = layer.from; d < layer.from + layer.wallRows; d++) {
          for (let x = 1; x < MAP_W - 1; x++) expect(at(g.tile, x, rowOf(d))).toBe(want);
        }
      }
    });

    it(`seed ${seed}: bedrock on the sides, granite plate and the heart at the bottom`, () => {
      const g = generate(seed);
      for (let y = rowOf(1); y < MAP_H; y++) {
        expect(at(g.tile, 0, y)).toBe(T.BEDROCK);
        expect(at(g.tile, MAP_W - 1, y)).toBe(T.BEDROCK);
      }
      for (let x = 1; x < MAP_W - 1; x++) expect(at(g.tile, x, rowOf(PLATE_DEPTH))).toBe(T.GRANITE);
      expect(Array.from(g.tile).filter((t) => t === T.HEART)).toHaveLength(1);
    });

    it(`seed ${seed}: ore only inside its depth range and inside blocks`, () => {
      const g = generate(seed);
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) {
          const o = at(g.ore, x, y);
          if (o < 0) continue;
          const d = depthOf(y);
          expect(d).toBeGreaterThanOrEqual(ORES[o].from);
          expect(d).toBeLessThanOrEqual(ORES[o].to);
          expect([T.AIR, T.LAVA, T.BEDROCK, T.HEART]).not.toContain(at(g.tile, x, y));
        }
      }
    });
  }
});
