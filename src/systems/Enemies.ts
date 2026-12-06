import Phaser from 'phaser';
import { depthOf } from '../config';
import { LAYERS } from '../data';
import { bus } from '../core/events';
import { sfx } from '../core/audio';
import { run } from '../logic/state';
import { Bat } from '../actors/Bat';
import { Mole } from '../actors/Mole';
import type { GameScene } from '../scenes/GameScene';

const MOLE_COINS = 5;

/** moles and bats. They come back every time you go down again */
export class Enemies {
  private readonly game: GameScene;
  private moles: Mole[] = [];
  private bats: Bat[] = [];

  constructor(game: GameScene) {
    this.game = game;
  }

  spawn(): void {
    this.clear();
    const mine = this.game.mine;
    const m = this.game.miner;
    const far = (x: number, y: number) => Math.abs(x - m.cx) + Math.abs(y - m.cy) > 8;

    for (const t of mine.gen.tunnels) {
      if (!mine.isSolid(t.x, t.y) && !mine.isLava(t.x, t.y) && far(t.x, t.y)) this.moles.push(new Mole(this.game, t.x, t.y));
    }

    LAYERS.forEach((layer) => {
      if (!layer.bats) return;
      const spots = Phaser.Utils.Array.Shuffle(
        mine.gen.caves.filter((c) => {
          const d = depthOf(c.y);
          return d >= layer.from && d <= layer.to && !mine.isSolid(c.x, c.y) && !mine.isLava(c.x, c.y) && far(c.x, c.y);
        }),
      );
      for (const s of spots.slice(0, layer.bats)) this.bats.push(new Bat(this.game, s.x, s.y));
    });
  }

  clear(): void {
    this.moles.forEach((e) => e.destroy());
    this.bats.forEach((e) => e.destroy());
    this.moles = [];
    this.bats = [];
  }

  update(dt: number): void {
    const m = this.game.miner;
    for (const mole of this.moles) {
      mole.update(dt);
      if (!mole.dead && Phaser.Math.Distance.Between(mole.x, mole.y, m.centerX, m.centerY) < 10) m.hurt(1);
    }
    for (const bat of this.bats) bat.update(dt);
    this.moles = this.moles.filter((e) => !e.dead);
    this.bats = this.bats.filter((e) => !e.dead);
  }

  at(x: number, y: number): boolean {
    return this.moles.some((e) => e.cx === x && e.cy === y) || this.bats.some((e) => e.cx === x && e.cy === y);
  }

  /** a pick hit on the cell. true if something was there */
  hitAt(x: number, y: number): boolean {
    const mole = this.moles.find((e) => e.cx === x && e.cy === y);
    if (mole) {
      if (mole.hit()) this.killMole(mole);
      return true;
    }
    const bat = this.bats.find((e) => e.cx === x && e.cy === y);
    if (bat) {
      this.killBat(bat);
      return true;
    }
    return false;
  }

  killInArea(x0: number, y0: number, x1: number, y1: number): void {
    const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    this.moles.filter((e) => inside(e.cx, e.cy)).forEach((e) => this.killMole(e));
    this.bats.filter((e) => inside(e.cx, e.cy)).forEach((e) => this.killBat(e));
  }

  private killMole(mole: Mole): void {
    this.game.fx.poof(mole.x, mole.y, 0x7a604b);
    mole.destroy();
    sfx(this.game, 'kill');
    run.coins += MOLE_COINS;
    run.earned += MOLE_COINS;
    bus.emit('announce', `Кріт: +${MOLE_COINS} монет`);
  }

  private killBat(bat: Bat): void {
    this.game.fx.poof(bat.x, bat.y, 0x4a3560);
    bat.destroy();
    sfx(this.game, 'kill');
  }

  /** for the lighting debug and tests */
  count(): { moles: number; bats: number } {
    return { moles: this.moles.length, bats: this.bats.length };
  }
}
