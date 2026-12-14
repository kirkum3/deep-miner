import Phaser from 'phaser';
import { DEPTH, TILE } from '../config';
import { sfx } from '../core/audio';
import { T } from '../types';
import type { GameScene } from '../scenes/GameScene';

// Cave-ins, gas and lava.

const SHAKE_MS = 1000;
const ROCK_FALL_MS = 80;
const GAS_MS = 3000;
const LAVA_EVERY = 2000;
const LAVA_LIMIT = 80; // how many new lava cells in one game session, so it does not flood the mine

interface Rock {
  x: number;
  y: number;
  type: number;
  sprite: Phaser.GameObjects.Image;
  timer: number;
  falling: boolean;
}

interface Gas {
  x: number;
  y: number;
  timer: number;
  puffs: Phaser.GameObjects.Image[];
}

export class Hazards {
  private readonly game: GameScene;
  private rocks: Rock[] = [];
  private clouds: Gas[] = [];
  private inGas = 0;
  private lavaTimer = 0;
  private lavaAdded = 0;

  constructor(game: GameScene) {
    this.game = game;
  }

  /** a cell was emptied: the stone above it may fall */
  checkAbove(x: number, y: number): void {
    const mine = this.game.mine;
    const ay = y - 1;
    const t = mine.get(x, ay);
    if (t !== T.STONE && t !== T.HARD) return;
    if (mine.oreAt(x, ay) >= 0 || mine.isSolid(x, y)) return;
    if (this.rocks.some((r) => r.x === x && r.y === ay)) return;
    const tile = mine.tileAt(x, ay);
    if (tile) tile.alpha = 0;
    const sprite = this.game.add.image(x * TILE, ay * TILE, 'tiles', t).setOrigin(0, 0).setDepth(DEPTH.items);
    this.rocks.push({ x, y: ay, type: t, sprite, timer: SHAKE_MS, falling: false });
    sfx(this.game, 'shake', { volume: 0.5, gap: 200 });
  }

  makeGas(x: number, y: number): void {
    const puffs: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < 9; i++) {
      const px = (x - 1 + (i % 3)) * TILE + 8 + Phaser.Math.Between(-4, 4);
      const py = (y - 1 + Math.floor(i / 3)) * TILE + 8 + Phaser.Math.Between(-4, 4);
      const p = this.game.add.image(px, py, 'gas').setDepth(DEPTH.fx).setScale(0.3).setAlpha(0);
      this.game.tweens.add({ targets: p, scale: 1.6 + Math.random() * 0.6, alpha: 0.75, duration: 400 });
      puffs.push(p);
    }
    this.clouds.push({ x, y, timer: GAS_MS, puffs });
    sfx(this.game, 'hiss');
  }

  update(dt: number): void {
    this.updateRocks(dt);
    this.updateGas(dt);
    this.lavaTimer += dt;
    if (this.lavaTimer >= LAVA_EVERY) {
      this.lavaTimer = 0;
      this.spreadLava();
    }
  }

  private updateRocks(dt: number): void {
    const mine = this.game.mine;
    const miner = this.game.miner;
    for (const r of this.rocks) {
      r.timer -= dt;
      if (!r.falling) {
        if (mine.get(r.x, r.y) !== r.type) {
          // somebody dug it out while it was shaking
          this.removeRock(r);
          continue;
        }
        r.sprite.x = r.x * TILE + Phaser.Math.Between(-1, 1);
        if (r.timer > 0) continue;
        // let go
        const tile = mine.tileAt(r.x, r.y);
        if (tile) tile.alpha = 1;
        mine.set(r.x, r.y, T.AIR);
        r.sprite.x = r.x * TILE;
        r.falling = true;
        r.timer = 0;
        this.checkAbove(r.x, r.y + 1);
      }
      if (r.timer > 0) continue;
      r.timer = ROCK_FALL_MS;
      const ny = r.y + 1;
      if (miner.cx === r.x && (miner.cy === ny || miner.cy === r.y)) {
        miner.hurt(1, 0.02);
        this.breakRock(r);
        continue;
      }
      if (this.game.enemies.at(r.x, ny)) this.game.enemies.killInArea(r.x, ny, r.x, ny);
      if (mine.hasLadder(r.x, ny)) {
        // a ladder takes the hit and the stone breaks, so a shaft with ladders stays open
        this.breakRock(r);
        continue;
      }
      if (mine.isLava(r.x, ny)) {
        // falls into lava and blocks it
        mine.set(r.x, ny, r.type);
        this.removeRock(r);
        sfx(this.game, 'land');
        continue;
      }
      if (mine.isSolid(r.x, ny)) {
        mine.set(r.x, r.y, r.type);
        this.removeRock(r);
        sfx(this.game, 'land');
        this.game.cameras.main.shake(100, 0.004);
        continue;
      }
      r.y = ny;
      this.game.tweens.add({ targets: r.sprite, y: ny * TILE, duration: ROCK_FALL_MS });
    }
    this.rocks = this.rocks.filter((r) => r.sprite.active);
  }

  private breakRock(r: Rock): void {
    this.game.fx.dust(r.x * TILE + 8, r.y * TILE + 8, r.type);
    this.game.fx.dust(r.x * TILE + 8, r.y * TILE + 8, r.type);
    sfx(this.game, 'break');
    this.removeRock(r);
  }

  private removeRock(r: Rock): void {
    this.game.tweens.killTweensOf(r.sprite);
    r.sprite.destroy();
  }

  private updateGas(dt: number): void {
    const m = this.game.miner;
    let inside = false;
    for (const g of this.clouds) {
      g.timer -= dt;
      if (Math.abs(m.cx - g.x) <= 1 && Math.abs(m.cy - g.y) <= 1 && g.timer > 300) inside = true;
      if (g.timer <= 0) {
        g.puffs.forEach((p) => p.destroy());
      } else if (g.timer < 600) {
        g.puffs.forEach((p) => p.setAlpha((g.timer / 600) * 0.75));
      }
    }
    this.clouds = this.clouds.filter((g) => g.timer > 0);
    // 1 damage for every full second inside
    if (inside) {
      this.inGas += dt;
      if (this.inGas >= 1000) {
        this.inGas -= 1000;
        m.hurt(1);
      }
    } else this.inGas = 0;
  }

  private spreadLava(): void {
    if (this.lavaAdded >= LAVA_LIMIT) return;
    const mine = this.game.mine;
    const m = this.game.miner;
    const found: Array<[number, number]> = [];
    // only near the miner, far lava waits
    const y0 = Math.max(0, m.cy - 20);
    const y1 = m.cy + 20;
    for (let y = y0; y <= y1; y++) {
      for (let x = 1; x < 29; x++) if (mine.isLava(x, y)) found.push([x, y]);
    }
    const flowInto = (x: number, y: number) => {
      if (mine.get(x, y) !== T.AIR || mine.hasLadder(x, y)) return false;
      if (m.cx === x && m.cy === y) {
        m.hurt(2, 0.015);
        return true;
      }
      mine.set(x, y, T.LAVA);
      this.lavaAdded++;
      return true;
    };
    for (const [x, y] of found) {
      if (this.lavaAdded >= LAVA_LIMIT) break;
      if (flowInto(x, y + 1)) continue;
      const dir = Math.random() < 0.5 ? -1 : 1;
      if (mine.isSolid(x, y + 1) || mine.isLava(x, y + 1)) {
        if (!flowInto(x + dir, y)) flowInto(x - dir, y);
      }
    }
  }

  clear(): void {
    this.rocks.forEach((r) => {
      const tile = this.game.mine.tileAt(r.x, r.y);
      if (tile) tile.alpha = 1;
      if (!r.falling) {
        r.sprite.destroy();
      } else {
        this.game.mine.set(r.x, r.y, r.type);
        this.removeRock(r);
      }
    });
    this.rocks = [];
    this.clouds.forEach((g) => g.puffs.forEach((p) => p.destroy()));
    this.clouds = [];
  }
}
