import Phaser from 'phaser';
import { DEPTH, TILE } from '../config';
import { sfx } from '../core/audio';
import type { GameScene } from '../scenes/GameScene';

const SPEED = 48; // px per second
const WAKE = 5; // tiles
const LOSE = 9; // tiles

/** sleeps in caves, wakes up when the miner comes close and flies to the light */
export class Bat {
  dead = false;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly game: GameScene;
  private state: 'sleep' | 'chase' | 'flee' = 'sleep';
  private fleeTimer = 0;
  private flap = 0;

  constructor(game: GameScene, x: number, y: number) {
    this.game = game;
    this.sprite = game.add.sprite(x * TILE + 8, y * TILE + 8, 'bat', 0).setDepth(DEPTH.actors);
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
  }

  get cx(): number {
    return Math.floor(this.sprite.x / TILE);
  }

  get cy(): number {
    return Math.floor(this.sprite.y / TILE);
  }

  update(dt: number): void {
    if (this.dead) return;
    const m = this.game.miner;
    const dist = Phaser.Math.Distance.Between(this.x, this.y, m.centerX, m.centerY) / TILE;
    const light = m.lightRadius();

    if (this.state === 'sleep') {
      if (dist < WAKE && light >= 2 && !m.dead) {
        this.state = 'chase';
        sfx(this.game, 'bat', { gap: 300 });
      }
      return;
    }

    this.flap += dt;
    this.sprite.setFrame(Math.floor(this.flap / 90) % 2 ? 1 : 2);

    if (this.state === 'flee') {
      this.fleeTimer -= dt;
      this.fly(this.x - m.centerX, this.y - m.centerY, dt);
      if (this.fleeTimer <= 0) this.state = 'chase';
      return;
    }

    // chase: it goes for the light, so in the dark it gets lost
    if (dist > LOSE || dist > light + 3 || m.dead) {
      this.state = 'sleep';
      this.sprite.setFrame(0);
      return;
    }
    this.fly(m.centerX - this.x, m.centerY - this.y, dt);
    if (dist < 0.6) {
      m.hurt(1);
      this.state = 'flee';
      this.fleeTimer = 1200;
    }
  }

  private fly(dx: number, dy: number, dt: number): void {
    const len = Math.hypot(dx, dy) || 1;
    const step = (SPEED * dt) / 1000;
    const mine = this.game.mine;
    const nx = this.x + (dx / len) * step;
    const ny = this.y + (dy / len) * step;
    // move each axis on its own, so it slides along walls
    if (!mine.isSolid(Math.floor(nx / TILE), this.cy)) this.sprite.x = nx;
    if (!mine.isSolid(this.cx, Math.floor(ny / TILE))) this.sprite.y = ny;
    this.sprite.setFlipX(dx < 0);
  }

  destroy(): void {
    this.dead = true;
    this.sprite.destroy();
  }
}
