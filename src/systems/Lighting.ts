import Phaser from 'phaser';
import { DEPTH, GAME_H, GAME_W, MAP_H, MAP_W, SKY, TILE, ZOOM, depthOf } from '../config';
import { LAYERS, layerAt } from '../data';
import { T } from '../types';
import type { GameScene } from '../scenes/GameScene';

// A dark layer over the mine with soft holes for light: the lantern, lava,
// crystals, the heart and explosions. No Light2D, so FPS stays fine.
// The sky is never dark, only the ground.

const VIEW_W = GAME_W / ZOOM;
const VIEW_H = GAME_H / ZOOM;
const PAD = 48;
const BRUSH = 128;
const CRYSTAL = 5;

export class Lighting {
  private readonly game: GameScene;
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly brush: Phaser.GameObjects.Image;

  constructor(game: GameScene) {
    this.game = game;
    this.rt = game.add.renderTexture(0, 0, VIEW_W + PAD * 2, VIEW_H + PAD * 2).setOrigin(0, 0).setDepth(DEPTH.dark);
    this.brush = game.make.image({ key: 'light' }, false);
  }

  /** how dark it is at this depth, 0..1 */
  static darkness(depth: number): number {
    if (depth <= 0) return 0.45;
    const layer = LAYERS[layerAt(depth)];
    const k = (depth - layer.from) / Math.max(1, layer.to - layer.from);
    return layer.dark[0] + (layer.dark[1] - layer.dark[0]) * Math.min(1, k);
  }

  update(time: number): void {
    const g = this.game;
    const cam = g.cameras.main;
    const left = cam.scrollX + cam.width / 2 - VIEW_W / 2 - PAD;
    const top = Math.floor(cam.scrollY + cam.height / 2 - VIEW_H / 2 - PAD);
    this.rt.setPosition(left, top);
    this.rt.clear();

    const m = g.miner;
    const alpha = Lighting.darkness(depthOf(m.cy));
    const groundTop = SKY * TILE - top; // sky above stays bright
    const h = this.rt.height - Math.max(0, groundTop);
    if (h <= 0) return;
    this.rt.fill(0x05030a, alpha, 0, Math.max(0, groundTop), this.rt.width, h);

    // lantern
    const flicker = 1 + Math.sin(time / 90) * 0.03 + Math.sin(time / 37) * 0.02;
    this.light(m.centerX - left, m.centerY - 2 - top, (m.lightRadius() + 0.6) * TILE * flicker, 1);

    // things that glow by themselves
    const mine = g.mine;
    const y0 = Math.max(0, Math.floor(top / TILE));
    const y1 = Math.floor((top + this.rt.height) / TILE);
    for (let y = y0; y <= y1; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const t = mine.get(x, y);
        const px = x * TILE + 8 - left;
        const py = y * TILE + 8 - top;
        if (t === T.LAVA) this.light(px, py, 30 + Math.sin(time / 300 + x) * 3, 0.7);
        else if (t === T.HEART) this.light(px, py, 70 + Math.sin(time / 200) * 8, 1);
        else if (mine.oreAt(x, y) === CRYSTAL) this.light(px, py, 18, 0.5);
      }
    }
    for (const f of g.dynamite.flashes) this.light(f.x - left, f.y - top, 80 * (f.timer / 400) + 10, 1);
    for (const s of g.dynamite.lit) this.light(s.x - left, s.y - top, 12 + Math.random() * 4, 0.8);
    // deep down at 110+ m the heart shines through the rock a little
    if (depthOf(m.cy) >= 110) this.light(MAP_W * TILE / 2 - left, (MAP_H - 2) * TILE + 8 - top, 90, 0.35);
  }

  private light(x: number, y: number, radius: number, strength: number): void {
    if (x < -radius || y < -radius || x > this.rt.width + radius || y > this.rt.height + radius) return;
    this.brush.setScale((radius * 2) / BRUSH).setAlpha(strength);
    this.rt.erase(this.brush, x, y);
  }
}
