import Phaser from 'phaser';
import { DEPTH, TILE, isSealed } from '../config';
import { sfx } from '../core/audio';
import { bus } from '../core/events';
import { T } from '../types';
import type { GameScene } from '../scenes/GameScene';

const FUSE_MS = 2000;
const SAFE = [T.GRANITE, T.BEDROCK, T.HEART] as number[];

interface Stick {
  x: number;
  y: number;
  timer: number;
  sprite: Phaser.GameObjects.Image;
}

export class Dynamite {
  private readonly game: GameScene;
  private sticks: Stick[] = [];
  flashes: Array<{ x: number; y: number; timer: number }> = [];

  constructor(game: GameScene) {
    this.game = game;
  }

  place(x: number, y: number): void {
    if (this.sticks.some((s) => s.x === x && s.y === y)) return;
    const sprite = this.game.add.image(x * TILE, y * TILE, 'dynamite').setOrigin(0, 0).setDepth(DEPTH.items);
    this.sticks.push({ x, y, timer: FUSE_MS, sprite });
    bus.emit('announce', 'Динаміт! Тікай!');
  }

  get lit(): Array<{ x: number; y: number }> {
    return this.sticks.map((s) => ({ x: s.x * TILE + 10, y: s.y * TILE + 2 }));
  }

  update(dt: number): void {
    for (const s of this.sticks) {
      s.timer -= dt;
      s.sprite.setTint(Math.floor(s.timer / 120) % 2 ? 0xffffff : 0xffaaaa);
      sfx(this.game, 'fuse', { gap: 150 });
      if (s.timer <= 0) this.explode(s);
    }
    this.sticks = this.sticks.filter((s) => s.timer > 0);
    for (const f of this.flashes) f.timer -= dt;
    this.flashes = this.flashes.filter((f) => f.timer > 0);
  }

  private explode(s: Stick): void {
    s.sprite.destroy();
    const mine = this.game.mine;
    const cx = s.x * TILE + 8;
    const cy = s.y * TILE + 8;
    this.game.fx.explosion(cx, cy);
    this.flashes.push({ x: cx, y: cy, timer: 400 });
    sfx(this.game, 'boom');
    this.game.cameras.main.shake(300, 0.02);

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = s.x + dx;
        const y = s.y + dy;
        const t = mine.get(x, y);
        if (SAFE.includes(t) || t === T.AIR || isSealed(x, y)) continue;
        mine.takeGas(x, y);
        mine.set(x, y, T.AIR);
        // ore from the blown blocks goes to the backpack, or stays lying
        const o = mine.oreAt(x, y);
        if (o >= 0 && this.game.collectOre(o)) mine.setOre(x, y, -1);
      }
    }
    for (let dx = -1; dx <= 1; dx++) this.game.hazards.checkAbove(s.x + dx, s.y - 1);
    this.game.enemies.killInArea(s.x - 1, s.y - 1, s.x + 1, s.y + 1);
    const m = this.game.miner;
    if (Math.abs(m.cx - s.x) <= 1 && Math.abs(m.cy - s.y) <= 1) m.hurt(2, 0.03);
  }

  clear(): void {
    this.sticks.forEach((s) => s.sprite.destroy());
    this.sticks = [];
  }
}
