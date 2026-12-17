import Phaser from 'phaser';
import { DEPTH, MAP_H, MAP_W, SKY, TILE, isSealed } from '../config';
import { T, type Change } from '../types';
import { generate, type GenResult } from './MapGen';

// The mine itself: what is in every cell, plus the tilemap that draws it.

export class Mine {
  readonly gen: GenResult;
  readonly tile: Uint8Array;
  readonly ore: Int8Array;
  readonly ladder: Uint8Array;
  readonly gas: Uint8Array;
  private map: Phaser.Tilemaps.Tilemap;
  private ground: Phaser.Tilemaps.TilemapLayer;
  private ores: Phaser.Tilemaps.TilemapLayer;
  private ladders: Phaser.Tilemaps.TilemapLayer;

  constructor(scene: Phaser.Scene, seed: number, changes: Change[]) {
    this.gen = generate(seed);
    this.tile = this.gen.tile.slice();
    this.ore = this.gen.ore.slice();
    this.gas = this.gen.gas.slice();
    this.ladder = new Uint8Array(MAP_W * MAP_H);
    for (const [k, t, o, l] of changes) {
      this.tile[k] = t;
      this.ore[k] = o;
      this.ladder[k] = l;
      this.gas[k] = 0;
    }

    this.map = scene.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: MAP_W, height: MAP_H });
    const tiles = this.map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    const ores = this.map.addTilesetImage('ores', 'ores', TILE, TILE, 0, 0)!;
    const ladder = this.map.addTilesetImage('ladder', 'ladder', TILE, TILE, 0, 0)!;
    this.ground = this.map.createBlankLayer('ground', tiles)!.setDepth(DEPTH.world);
    this.ores = this.map.createBlankLayer('ores', ores)!.setDepth(DEPTH.ore);
    this.ladders = this.map.createBlankLayer('ladders', ladder)!.setDepth(DEPTH.ladder);
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) this.redraw(x, y);
    }
  }

  idx(x: number, y: number): number {
    return y * MAP_W + x;
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && x < MAP_W && y >= 0 && y < MAP_H;
  }

  get(x: number, y: number): number {
    if (!this.inside(x, y)) return T.BEDROCK;
    return this.tile[this.idx(x, y)];
  }

  isSolid(x: number, y: number): boolean {
    const t = this.get(x, y);
    return t !== T.AIR && t !== T.LAVA;
  }

  isLava(x: number, y: number): boolean {
    return this.get(x, y) === T.LAVA;
  }

  hasLadder(x: number, y: number): boolean {
    return this.inside(x, y) && this.ladder[this.idx(x, y)] === 1;
  }

  oreAt(x: number, y: number): number {
    return this.inside(x, y) ? this.ore[this.idx(x, y)] : -1;
  }

  set(x: number, y: number, t: number): void {
    if (!this.inside(x, y)) return;
    this.tile[this.idx(x, y)] = t;
    this.redraw(x, y);
  }

  setOre(x: number, y: number, o: number): void {
    if (!this.inside(x, y)) return;
    this.ore[this.idx(x, y)] = o;
    this.redraw(x, y);
  }

  setLadder(x: number, y: number, on: boolean): void {
    if (!this.inside(x, y)) return;
    this.ladder[this.idx(x, y)] = on ? 1 : 0;
    this.redraw(x, y);
  }

  /** fill holes in the turf row (old saves had them); only call it while the miner is on the surface */
  sealTop(): void {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (!isSealed(x, SKY) || this.isSolid(x, SKY)) continue;
      this.tile[this.idx(x, SKY)] = T.DIRT;
      this.ore[this.idx(x, SKY)] = -1;
      this.setLadder(x, SKY, false);
    }
  }

  /** hidden gas is used once */
  takeGas(x: number, y: number): boolean {
    const k = this.idx(x, y);
    if (!this.gas[k]) return false;
    this.gas[k] = 0;
    return true;
  }

  tileAt(x: number, y: number): Phaser.Tilemaps.Tile | null {
    return this.ground.getTileAt(x, y);
  }

  redraw(x: number, y: number): void {
    const k = this.idx(x, y);
    const t = this.tile[k];
    if (t === T.AIR) this.ground.removeTileAt(x, y);
    else this.ground.putTileAt(t === T.DIRT && y === SKY ? 9 : t, x, y);
    if (this.ore[k] >= 0) this.ores.putTileAt(this.ore[k], x, y);
    else this.ores.removeTileAt(x, y);
    if (this.ladder[k]) this.ladders.putTileAt(0, x, y);
    else this.ladders.removeTileAt(x, y);
  }

  /** only cells that differ from the generated mine go to the save */
  changes(): Change[] {
    const out: Change[] = [];
    for (let k = 0; k < this.tile.length; k++) {
      if (this.tile[k] !== this.gen.tile[k] || this.ore[k] !== this.gen.ore[k] || this.ladder[k]) {
        out.push([k, this.tile[k], this.ore[k], this.ladder[k]]);
      }
    }
    return out;
  }
}
