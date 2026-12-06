import Phaser from 'phaser';
import { DEPTH, TILE } from '../config';
import { sfx } from '../core/audio';
import { T } from '../types';
import type { GameScene } from '../scenes/GameScene';

const STEP_MS = 600;
const FALL_MS = 90;

/** walks along its tunnel and digs dirt and clay by itself */
export class Mole {
  cx: number;
  cy: number;
  hp = 2;
  dead = false;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly game: GameScene;
  private dir = Math.random() < 0.5 ? -1 : 1;
  private timer = Math.random() * STEP_MS;
  private busy = false;

  constructor(game: GameScene, x: number, y: number) {
    this.game = game;
    this.cx = x;
    this.cy = y;
    this.sprite = game.add.sprite(x * TILE, y * TILE, 'mole', 0).setOrigin(0, 0).setDepth(DEPTH.actors);
    this.sprite.setFlipX(this.dir < 0);
  }

  get x(): number {
    return this.sprite.x + TILE / 2;
  }

  get y(): number {
    return this.sprite.y + TILE / 2;
  }

  update(dt: number): void {
    if (this.dead || this.busy) return;
    const mine = this.game.mine;
    if (!mine.isSolid(this.cx, this.cy + 1) && !mine.isLava(this.cx, this.cy + 1)) {
      this.move(this.cx, this.cy + 1, FALL_MS);
      return;
    }
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = STEP_MS;
    if (Math.random() < 0.1) this.turn();
    const nx = this.cx + this.dir;
    const t = mine.get(nx, this.cy);
    const minerThere = this.game.miner.cx === nx && this.game.miner.cy === this.cy;
    if (t === T.AIR && !mine.isLava(nx, this.cy + 1) && (mine.isSolid(nx, this.cy + 1) || minerThere)) {
      this.move(nx, this.cy, STEP_MS * 0.6);
    } else if ((t === T.DIRT || t === T.CLAY) && mine.oreAt(nx, this.cy) < 0 && Math.random() < 0.5) {
      // digs slowly, every other step
      mine.set(nx, this.cy, T.AIR);
      this.game.fx.dust(nx * TILE + 8, this.cy * TILE + 8, t);
      this.game.hazards.checkAbove(nx, this.cy);
    } else if (t !== T.DIRT && t !== T.CLAY) {
      this.turn();
    }
  }

  private turn(): void {
    this.dir *= -1;
    this.sprite.setFlipX(this.dir < 0);
  }

  private move(x: number, y: number, ms: number): void {
    this.busy = true;
    this.sprite.setFrame(Number(this.sprite.frame.name) ? 0 : 1);
    this.game.tweens.add({
      targets: this.sprite,
      x: x * TILE,
      y: y * TILE,
      duration: ms,
      onComplete: () => {
        this.busy = false;
        this.cx = x;
        this.cy = y;
      },
    });
  }

  /** returns true if killed */
  hit(): boolean {
    this.hp--;
    sfx(this.game, 'mole');
    this.sprite.setTint(0xff8080);
    this.game.time.delayedCall(120, () => this.sprite.clearTint());
    return this.hp <= 0;
  }

  destroy(): void {
    this.dead = true;
    this.game.tweens.killTweensOf(this.sprite);
    this.sprite.destroy();
  }
}
