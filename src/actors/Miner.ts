import Phaser from 'phaser';
import { CLIMB_MS, DEPTH, FALL_MS, INVULN_MS, NO_OIL_HURT_MS, SAFE_FALL, SKY, STEP_MS, TILE, depthOf, isSealed } from '../config';
import { tileInfo } from '../data';
import { bus } from '../core/events';
import { sfx } from '../core/audio';
import { lampLevel, maxHp, packFull, pickLevel, run } from '../logic/state';
import { T } from '../types';
import { laddersToEscape } from '../logic/escape';

/** can the current pick break this tile (and is this cell allowed to be dug at all) */
export function canDig(t: number, x = -1, y = -1): boolean {
  if (isSealed(x, y)) return false;
  const info = tileInfo(t);
  return !!info && t !== T.HEART && pickLevel().power >= info.pick;
}
import type { GameScene } from '../scenes/GameScene';

export interface Controls {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

const FRAME = { idle: 0, walkA: 1, walkB: 2, digA: 3, digB: 4, downA: 5, downB: 6, climbA: 7, climbB: 8 };

export class Miner {
  cx: number;
  cy: number;
  readonly sprite: Phaser.GameObjects.Sprite;
  dead = false;
  private readonly game: GameScene;
  private readonly crack: Phaser.GameObjects.Sprite;
  private busy = false;
  private fell = 0;
  private invuln = 0;
  private steps = 0;
  private digKey = -1;
  private digTimer = 0;
  private hits = 0;
  private digAnim = 0;
  private noOilTimer = 0;
  private msgTimer = 0;
  private digAllowed = true;

  constructor(game: GameScene, x: number, y: number) {
    this.game = game;
    this.cx = x;
    this.cy = y;
    this.sprite = game.add.sprite(x * TILE, y * TILE, 'miner', 0).setOrigin(0, 0).setDepth(DEPTH.miner);
    this.crack = game.add.sprite(0, 0, 'cracks', 0).setOrigin(0, 0).setDepth(DEPTH.ladder).setVisible(false);
  }

  get underground(): boolean {
    return this.cy >= SKY;
  }

  get centerX(): number {
    return this.sprite.x + TILE / 2;
  }

  get centerY(): number {
    return this.sprite.y + TILE / 2;
  }

  teleport(x: number, y: number): void {
    this.game.tweens.killTweensOf(this.sprite);
    this.cx = x;
    this.cy = y;
    this.sprite.setPosition(x * TILE, y * TILE).setFrame(FRAME.idle).setAlpha(1);
    this.busy = false;
    this.fell = 0;
    this.stopDig();
  }

  /** light radius in tiles, it shrinks when oil is almost gone */
  lightRadius(): number {
    const lamp = lampLevel();
    if (run.miner.oil <= 0) return 1;
    const part = run.miner.oil / lamp.oil;
    if (part >= 0.2) return lamp.radius;
    return 1.5 + (lamp.radius - 1.5) * (part / 0.2);
  }

  hurt(dmg: number, shake = 0.01): void {
    if (this.dead || this.invuln > 0 || this.game.won) return;
    run.miner.hp = Math.max(0, run.miner.hp - dmg);
    this.invuln = INVULN_MS;
    sfx(this.game, 'hurt');
    this.game.cameras.main.shake(180, shake);
    this.sprite.setTint(0xff6060);
    this.game.time.delayedCall(150, () => this.sprite.clearTint());
    bus.emit('minerHurt', run.miner.hp);
    if (run.miner.hp <= 0) {
      this.dead = true;
      this.game.minerDied();
    }
  }

  update(dt: number, c: Controls): void {
    if (this.invuln > 0) {
      this.invuln -= dt;
      this.sprite.setAlpha(this.invuln > 0 && Math.floor(this.invuln / 80) % 2 === 0 ? 0.4 : 1);
    }
    if (this.dead || this.game.won) return;
    this.msgTimer -= dt;
    this.updateOil(dt);

    const mine = this.game.mine;
    if (mine.isLava(this.cx, this.cy)) this.hurt(2, 0.015);
    if (this.busy) return;

    // gravity: a ladder (here or right below) or a block under the feet holds you
    const supported = mine.hasLadder(this.cx, this.cy) || mine.hasLadder(this.cx, this.cy + 1) || mine.isSolid(this.cx, this.cy + 1);
    if (!supported) {
      this.stopDig();
      this.fell++;
      this.moveTo(this.cx, this.cy + 1, FALL_MS, FRAME.idle);
      return;
    }
    if (this.fell > 0) {
      if (this.fell > SAFE_FALL) this.hurt(1);
      else if (this.fell > 1) sfx(this.game, 'land', { volume: 0.4 });
      this.fell = 0;
    }

    if (c.left || c.right) {
      const dir = c.left ? -1 : 1;
      this.sprite.setFlipX(dir < 0);
      this.side(this.cx + dir, this.cy, dt);
      return;
    }
    if (c.down) {
      this.downward(dt);
      return;
    }
    if (c.up) {
      this.stopDig();
      if (mine.hasLadder(this.cx, this.cy) && !mine.isSolid(this.cx, this.cy - 1)) {
        this.moveTo(this.cx, this.cy - 1, CLIMB_MS, this.steps % 2 ? FRAME.climbA : FRAME.climbB);
      } else if (!mine.hasLadder(this.cx, this.cy) && this.underground) {
        this.say(run.items.ladders > 0 ? 'Постав драбину: Space' : 'Драбини скінчилися!');
      }
      return;
    }
    this.stopDig();
    if (!mine.hasLadder(this.cx, this.cy)) this.sprite.setFrame(FRAME.idle);
  }

  private side(x: number, y: number, dt: number): void {
    const mine = this.game.mine;
    if (this.game.enemies.at(x, y) || mine.isSolid(x, y)) {
      this.dig(x, y, dt, false);
      return;
    }
    this.stopDig();
    if (mine.isLava(x, y)) {
      this.hurt(2, 0.015);
      return;
    }
    const falls = !mine.isSolid(x, y + 1) && !mine.hasLadder(x, y) && !mine.hasLadder(x, y + 1);
    if (falls && !this.canEscapeFrom(x, y)) return;
    this.moveTo(x, y, STEP_MS, this.steps % 2 ? FRAME.walkA : FRAME.walkB);
  }

  private downward(dt: number): void {
    const mine = this.game.mine;
    const x = this.cx;
    const y = this.cy + 1;
    if (this.game.enemies.at(x, y) || mine.isSolid(x, y)) {
      this.dig(x, y, dt, true);
      return;
    }
    this.stopDig();
    if (mine.hasLadder(x, y) || mine.hasLadder(this.cx, this.cy)) {
      this.moveTo(x, y, CLIMB_MS, this.steps % 2 ? FRAME.climbA : FRAME.climbB);
    }
  }

  private dig(x: number, y: number, dt: number, down: boolean): void {
    const mine = this.game.mine;
    const k = mine.idx(x, y);
    const pick = pickLevel();
    if (this.digKey !== k) {
      this.digKey = k;
      this.hits = 0;
      this.digTimer = 0;
      if (isSealed(x, y)) {
        this.digAllowed = false;
        sfx(this.game, 'clink');
        this.say('Дерн тут не прокопати. Вхід у шахту - під копром');
      } else this.digAllowed = this.game.enemies.at(x, y) || !mine.isSolid(x, y) || this.canEscapeFrom(x, y, [k]);
    }
    if (!this.digAllowed) {
      this.sprite.setFrame(FRAME.idle);
      return;
    }
    this.digTimer -= dt;
    if (this.digTimer > 0) return;
    this.digTimer = pick.interval * 1000;
    this.digAnim++;
    this.sprite.setFrame(down ? (this.digAnim % 2 ? FRAME.downA : FRAME.downB) : this.digAnim % 2 ? FRAME.digA : FRAME.digB);

    // enemies first
    if (this.game.enemies.hitAt(x, y)) {
      this.crack.setVisible(false);
      return;
    }

    const t = mine.get(x, y);
    const info = tileInfo(t);
    if (!info) {
      sfx(this.game, 'clink');
      this.say('Тут не прокопати');
      return;
    }
    if (pick.power < info.pick) {
      sfx(this.game, 'clink');
      this.say(`${info.name}: потрібна кирка рівня ${info.pick}`);
      return;
    }
    this.hits++;
    const hard = t === T.STONE || t === T.HARD || t === T.GRANITE;
    sfx(this.game, hard ? 'dig-hard' : 'dig-soft', { detune: Phaser.Math.Between(-200, 200) });
    this.game.fx.dust(x * TILE + 8, y * TILE + 8, t);
    if (this.hits >= info.hardness) {
      this.stopDig();
      this.game.breakBlock(x, y);
      return;
    }
    const frame = Math.min(2, Math.floor((this.hits / info.hardness) * 3));
    this.crack.setPosition(x * TILE, y * TILE).setFrame(frame).setVisible(true);
  }

  /** no digging or jumping into a place you cannot climb out of with the ladders you have */
  private canEscapeFrom(x: number, y: number, air: number[] = []): boolean {
    const mine = this.game.mine;
    const need = laddersToEscape(mine, x, y, { air, canDig });
    if (need <= run.items.ladders) return true;
    // never block a move that does not make things worse, or you could get stuck for good
    const now = laddersToEscape(mine, this.cx, this.cy, { canDig });
    if (need <= now) return true;
    sfx(this.game, 'nope', { gap: 600 });
    this.say(need === Infinity ? 'Звідти не вибратися' : `Не вистачить драбин, щоб вибратися: треба ${need}, є ${run.items.ladders}`);
    return false;
  }

  private stopDig(): void {
    this.digKey = -1;
    this.hits = 0;
    this.crack.setVisible(false);
  }

  private moveTo(x: number, y: number, ms: number, frame: number): void {
    this.busy = true;
    this.steps++;
    this.sprite.setFrame(frame);
    this.game.tweens.add({
      targets: this.sprite,
      x: x * TILE,
      y: y * TILE,
      duration: ms,
      onComplete: () => {
        this.busy = false;
        const wasUnder = this.underground;
        this.cx = x;
        this.cy = y;
        this.enterCell(wasUnder);
      },
    });
  }

  private enterCell(wasUnder: boolean): void {
    const mine = this.game.mine;
    // loose ore lying here
    const o = mine.oreAt(this.cx, this.cy);
    if (o >= 0 && !mine.isSolid(this.cx, this.cy) && !packFull()) {
      mine.setOre(this.cx, this.cy, -1);
      this.game.collectOre(o);
    }
    run.miner.x = this.cx;
    run.miner.y = this.cy;
    if (!wasUnder && this.underground) this.game.leftSurface();
    if (wasUnder && !this.underground) this.game.reachedSurface();
    if (this.underground) this.game.depthChanged(depthOf(this.cy));
  }

  private updateOil(dt: number): void {
    if (!this.underground) return;
    const before = run.miner.oil;
    run.miner.oil = Math.max(0, run.miner.oil - dt / 1000);
    const max = lampLevel().oil;
    if (before >= max * 0.2 && run.miner.oil < max * 0.2) {
      sfx(this.game, 'lowoil');
      bus.emit('announce', run.items.oil > 0 ? 'Мало олії! Q - випити пляшку' : 'Мало олії! Час нагору');
    }
    if (run.miner.oil <= 0) {
      this.noOilTimer += dt;
      if (this.noOilTimer >= NO_OIL_HURT_MS) {
        this.noOilTimer = 0;
        this.hurt(1);
        this.game.noOilHurt();
      }
    } else this.noOilTimer = 0;
  }

  heal(): void {
    run.miner.hp = maxHp();
    run.miner.oil = lampLevel().oil;
  }

  say(text: string): void {
    if (this.msgTimer > 0) return;
    this.msgTimer = 1500;
    bus.emit('announce', text);
  }
}
