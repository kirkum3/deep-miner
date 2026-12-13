import Phaser from 'phaser';
import { GAME_W, depthOf } from '../config';
import { bus } from '../core/events';
import { COLORS, label } from '../core/ui';
import { lampLevel, maxHp, packCount, packSize, run } from '../logic/state';
import type { GameScene } from './GameScene';

const S = 3; // icon scale

export class HudScene extends Phaser.Scene {
  private hearts: Phaser.GameObjects.Image[] = [];
  private bar!: Phaser.GameObjects.Graphics;
  private texts: Record<string, Phaser.GameObjects.Text> = {};
  private hint!: Phaser.GameObjects.Text;
  private msg!: Phaser.GameObjects.Text;
  private big!: Phaser.GameObjects.Text;
  private offs: Array<() => void> = [];

  constructor() {
    super('hud');
  }

  create(): void {
    this.hearts = [];
    for (let i = 0; i < 6; i++) this.hearts.push(this.add.image(20 + i * 26, 20, 'i-heart').setOrigin(0).setScale(S));

    this.add.image(20, 52, 'i-oil').setOrigin(0).setScale(S);
    this.bar = this.add.graphics();

    const row = (key: string, icon: string, x: number, y: number) => {
      this.add.image(x, y, icon).setOrigin(0).setScale(S);
      this.texts[key] = label(this, x + 28, y - 1, '', 20);
    };
    row('coins', 'i-coin', GAME_W - 170, 18);
    row('depth', 'i-depth', GAME_W - 170, 48);
    row('pack', 'i-pack', 20, 84);
    row('ladders', 'i-ladder', 20, 114);
    row('oil', 'i-oil', 20, 144);
    row('dyn', 'i-dyn', 100, 144);

    this.hint = label(this, GAME_W / 2, 500, '', 20, COLORS.gold).setOrigin(0.5);
    this.msg = label(this, GAME_W / 2, 440, '', 22).setOrigin(0.5).setAlpha(0);
    this.msg.setStroke('#000000', 4);
    this.big = label(this, GAME_W / 2, 170, '', 36, COLORS.gold).setOrigin(0.5).setAlpha(0);
    this.big.setStroke('#000000', 6);

    this.offs = [
      bus.on('announce', (text, big) => this.announce(text, !!big)),
      bus.on('minerHurt', () => this.cameras.main.flash(120, 120, 0, 0)),
    ];
    this.events.once('shutdown', () => this.offs.forEach((off) => off()));
  }

  private announce(text: string, big: boolean): void {
    const t = big ? this.big : this.msg;
    this.tweens.killTweensOf(t);
    t.setText(text).setAlpha(1);
    this.tweens.add({ targets: t, alpha: 0, delay: big ? 1800 : 1400, duration: 500 });
  }

  update(): void {
    const hp = run.miner.hp;
    const max = maxHp();
    this.hearts.forEach((h, i) => {
      h.setVisible(i < max);
      h.setTexture(i < hp ? 'i-heart' : 'i-heart-empty');
    });

    const oil = run.miner.oil / lampLevel().oil;
    const g = this.bar.clear();
    g.fillStyle(0x140c1c, 1).fillRect(48, 54, 150, 16);
    g.fillStyle(oil < 0.2 ? 0xff5a3a : 0xffb02e, 1).fillRect(50, 56, 146 * Math.max(0, oil), 12);

    const set = (key: string, value: string) => {
      if (this.texts[key].text !== value) this.texts[key].setText(value);
    };
    set('coins', String(run.coins));
    const game = this.scene.get('game') as GameScene;
    const m = game.miner;
    set('depth', m ? `${Math.min(120, depthOf(m.cy))} м` : '0 м');
    const n = packCount();
    set('pack', `${n}/${packSize()}`);
    this.texts.pack.setColor(n >= packSize() ? COLORS.red : COLORS.text);
    const need = game.need;
    set('ladders', m && m.underground && need > 0 ? `${run.items.ladders} (треба ${need === Infinity ? '?' : need})` : String(run.items.ladders));
    this.texts.ladders.setColor(need > run.items.ladders ? COLORS.red : need >= run.items.ladders - 2 && m?.underground ? COLORS.gold : COLORS.text);
    set('oil', String(run.items.oil));
    set('dyn', String(run.items.dynamite));

    let hint = '';
    if (game.nearShop) hint = 'E - крамниця Мирона';
    else if (game.stuck) hint = 'Драбин не вистачає. R - покликати Мирона (руда пропаде)';
    else if (m && !m.underground && m.cx === 15) hint = 'S - копати вниз';
    if (this.hint.text !== hint) this.hint.setText(hint);
  }
}
