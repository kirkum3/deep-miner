import { MAP_H, MAP_W, PLATE_DEPTH, SKY, depthOf, isSealed, rowOf } from '../config';
import { LAYERS, ORES, layerAt } from '../data';
import { makeRng, type Rng } from '../logic/rng';
import { T } from '../types';

export interface GenResult {
  tile: Uint8Array;
  ore: Int8Array;
  gas: Uint8Array;
  tunnels: Array<{ x: number; y: number }>; // where moles live
  caves: Array<{ x: number; y: number }>; // where bats sleep
}

const BLOCK_IDS: Record<string, number> = {
  dirt: T.DIRT,
  clay: T.CLAY,
  stone: T.STONE,
  hard: T.HARD,
  granite: T.GRANITE,
};

const idx = (x: number, y: number) => y * MAP_W + x;

function pickBlock(rng: Rng, blocks: Partial<Record<string, number>>): number {
  let r = rng.next();
  for (const [key, w] of Object.entries(blocks)) {
    r -= w ?? 0;
    if (r <= 0) return BLOCK_IDS[key];
  }
  return BLOCK_IDS[Object.keys(blocks)[0]];
}

export function generate(seed: number): GenResult {
  const rng = makeRng(seed);
  const tile = new Uint8Array(MAP_W * MAP_H);
  const ore = new Int8Array(MAP_W * MAP_H).fill(-1);
  const gas = new Uint8Array(MAP_W * MAP_H);
  const tunnels: GenResult['tunnels'] = [];
  const caves: GenResult['caves'] = [];

  const solid = (x: number, y: number) => {
    const t = tile[idx(x, y)];
    return t !== T.AIR && t !== T.LAVA;
  };
  const inner = (x: number) => x >= 1 && x <= MAP_W - 2;

  // base blocks
  for (let y = SKY; y < MAP_H; y++) {
    const depth = depthOf(y);
    for (let x = 0; x < MAP_W; x++) {
      let t: number;
      if (x === 0 || x === MAP_W - 1 || y === MAP_H - 1) t = T.BEDROCK;
      else if (depth <= 2) t = T.DIRT;
      else if (depth === PLATE_DEPTH) t = T.GRANITE;
      else if (depth > PLATE_DEPTH) t = T.AIR; // heart chamber
      else {
        const layer = LAYERS[layerAt(depth)];
        // solid wall on top of a layer: without the right pick you do not get in
        if (layer.wall && depth < layer.from + layer.wallRows) t = BLOCK_IDS[layer.wall];
        else t = pickBlock(rng, layer.blocks);
        if (depth >= 112 && rng.chance(0.5)) t = T.GRANITE;
      }
      tile[idx(x, y)] = t;
    }
  }
  tile[idx(Math.floor(MAP_W / 2), MAP_H - 2)] = T.HEART;

  // caves: random walk
  LAYERS.forEach((layer) => {
    for (let c = 0; c < layer.caves; c++) {
      let x = rng.int(3, MAP_W - 4);
      const top = layer.from + layer.wallRows;
      let y = rowOf(rng.int(top + 2, layer.to - 3));
      const len = rng.int(25, 45);
      const cells: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < len; i++) {
        if (inner(x) && depthOf(y) > top && depthOf(y) < layer.to) {
          tile[idx(x, y)] = T.AIR;
          cells.push({ x, y });
        }
        const d = rng.int(0, 5);
        if (d <= 1) x += d === 0 ? -1 : 1;
        else if (d <= 3) x += rng.chance(0.5) ? -1 : 1;
        else y += d === 4 ? -1 : 1;
        x = Math.max(1, Math.min(MAP_W - 2, x));
      }
      caves.push(...cells);
      // lava on the floor of the cave
      if (layer.lava > 0) {
        for (const cell of cells) {
          if (solid(cell.x, cell.y + 1) && rng.chance(layer.lava)) tile[idx(cell.x, cell.y)] = T.LAVA;
        }
      }
    }

    // straight tunnels for moles
    for (let t = 0; t < layer.tunnels; t++) {
      const y = rowOf(rng.int(Math.max(6, layer.from), layer.to - 2));
      const len = rng.int(4, 7);
      const x0 = rng.int(2, MAP_W - 3 - len);
      for (let x = x0; x < x0 + len; x++) tile[idx(x, y)] = T.AIR;
      tunnels.push({ x: x0 + Math.floor(len / 2), y });
    }
  });

  // ore veins
  ORES.forEach((o, oreId) => {
    for (let v = 0; v < o.veins; v++) {
      let x = rng.int(1, MAP_W - 2);
      let y = rowOf(rng.int(o.from, o.to));
      const size = rng.int(2, 5);
      for (let i = 0; i < size * 3 && size > 0; i++) {
        const k = idx(x, y);
        const depth = depthOf(y);
        if (inner(x) && depth >= o.from && depth <= o.to && solid(x, y) && tile[k] !== T.BEDROCK && tile[k] !== T.HEART) {
          ore[k] = oreId;
        }
        if (countVein(ore, x, y, oreId) >= size) break;
        if (rng.chance(0.5)) x += rng.chance(0.5) ? 1 : -1;
        else y += rng.chance(0.5) ? 1 : -1;
      }
    }
  });

  // hidden gas
  for (let y = SKY; y < rowOf(PLATE_DEPTH); y++) {
    const layer = LAYERS[layerAt(depthOf(y))];
    for (let x = 1; x < MAP_W - 1; x++) {
      const k = idx(x, y);
      if (layer.gas > 0 && solid(x, y) && ore[k] < 0 && rng.chance(layer.gas)) gas[k] = 1;
    }
  }

  // no ore in the turf: it can not be dug anyway
  for (let x = 0; x < MAP_W; x++) if (isSealed(x, SKY)) ore[idx(x, SKY)] = -1;

  return { tile, ore, gas, tunnels, caves };
}

function countVein(ore: Int8Array, x: number, y: number, id: number): number {
  let n = 0;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || xx >= MAP_W || yy < 0 || yy >= MAP_H) continue;
      if (ore[idx(xx, yy)] === id) n++;
    }
  }
  return n;
}
