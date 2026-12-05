import Phaser from 'phaser';
import { DEPTH } from '../config';
import { T } from '../types';

const DUST: Record<number, number> = {
  [T.DIRT]: 0x7d5838,
  [T.CLAY]: 0xad6a3e,
  [T.STONE]: 0x868895,
  [T.HARD]: 0x4b5469,
  [T.GRANITE]: 0x8c6a73,
  [T.HEART]: 0xff4f7b,
};

/** small particles: dust from digging, puffs, explosions */
export class Fx {
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  private burst(x: number, y: number, color: number, count: number, speed: number, life: number): void {
    const em = this.scene.add.particles(x, y, 'dust', {
      speed: { min: speed * 0.4, max: speed },
      angle: { min: 0, max: 360 },
      gravityY: 220,
      lifespan: { min: life * 0.5, max: life },
      scale: { start: 1, end: 0.3 },
      tint: color,
      emitting: false,
    });
    em.setDepth(DEPTH.fx);
    em.explode(count);
    this.scene.time.delayedCall(life + 100, () => em.destroy());
  }

  dust(x: number, y: number, tile: number): void {
    this.burst(x, y, DUST[tile] ?? 0x888888, 5, 60, 350);
  }

  poof(x: number, y: number, color: number): void {
    this.burst(x, y, color, 12, 80, 500);
  }

  explosion(x: number, y: number): void {
    this.burst(x, y, 0xffb02e, 30, 160, 600);
    this.burst(x, y, 0x5e5f66, 20, 110, 800);
    const ring = this.scene.add.circle(x, y, 6, 0xfff3a0, 0.9).setDepth(DEPTH.fx);
    this.scene.tweens.add({ targets: ring, radius: 30, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
  }
}
