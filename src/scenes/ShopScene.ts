import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config';
import { ITEMS, ORES, UPGRADES } from '../data';
import { sfx } from '../core/audio';
import { COLORS, FONT, label, panel } from '../core/ui';
import {
  ITEM_KEYS, UPGRADE_KEYS, lampLevel, maxHp, mironLine, nextUpgrade, packCount, packValue, run, updateRecords,
} from '../logic/state';
import type { ItemKey, UpgradeKey } from '../types';
import type { GameScene } from './GameScene';

interface Card {
  box: Phaser.GameObjects.Rectangle;
  title: Phaser.GameObjects.Text;
  body: Phaser.GameObjects.Text;
  price: Phaser.GameObjects.Text;
  update: () => void;
}

export class ShopScene extends Phaser.Scene {
  private cards: Card[] = [];
  private sellText!: Phaser.GameObjects.Text;
  private coinsText!: Phaser.GameObjects.Text;

  constructor() {
    super('shop');
  }

  create(): void {
    this.cards = [];
    this.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.55).setOrigin(0);
    panel(this, 30, 30, GAME_W - 60, GAME_H - 60);
    label(this, 60, 50, 'Крамниця Мирона', 30, COLORS.gold);
    this.coinsText = label(this, GAME_W - 60, 54, '', 24, COLORS.gold).setOrigin(1, 0);

    this.add.image(64, 100, 'p-miron').setOrigin(0).setScale(3);
    this.add.text(124, 104, `«${mironLine()}»`, {
      fontFamily: FONT, fontSize: '17px', color: COLORS.text, wordWrap: { width: GAME_W - 200 }, lineSpacing: 4,
    });

    this.sellText = label(this, 60, 172, '', 20);
    const sell = this.add.rectangle(GAME_W - 160, 184, 200, 40, COLORS.panel).setStrokeStyle(3, COLORS.panelEdge)
      .setInteractive({ useHandCursor: true });
    label(this, GAME_W - 160, 184, 'S - продати', 20).setOrigin(0.5);
    sell.on('pointerdown', () => this.sell());

    label(this, 60, 218, 'Спорядження', 20, COLORS.dim);
    UPGRADE_KEYS.forEach((key, i) => this.upgradeCard(key, 60 + i * 212, 244, i + 1));
    label(this, 60, 370, 'Витратне', 20, COLORS.dim);
    ITEM_KEYS.forEach((key, i) => this.itemCard(key, 60 + i * 282, 394, i + 5));

    label(this, GAME_W / 2, GAME_H - 46, 'Esc або E - назад до шахти', 18, COLORS.dim).setOrigin(0.5);

    const kb = this.input.keyboard!;
    kb.on('keydown-S', () => this.sell());
    kb.on('keydown-ESC', () => this.close());
    kb.on('keydown-E', () => this.close());
    const nums = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'];
    nums.forEach((n, i) => {
      kb.on(`keydown-${n}`, () => (i < 4 ? this.buyUpgrade(UPGRADE_KEYS[i]) : this.buyItem(ITEM_KEYS[i - 4])));
    });
    this.refresh();
  }

  private makeCard(x: number, y: number, w: number, h: number, onClick: () => void, draw: (c: Card) => void): void {
    const box = this.add.rectangle(x, y, w, h, 0x241a2a).setOrigin(0).setStrokeStyle(2, COLORS.panelEdge)
      .setInteractive({ useHandCursor: true });
    const title = label(this, x + 10, y + 8, '', 18, COLORS.gold);
    const body = this.add.text(x + 10, y + 34, '', { fontFamily: FONT, fontSize: '15px', color: COLORS.text, wordWrap: { width: w - 20 } });
    const price = label(this, x + 10, y + h - 28, '', 17);
    const card: Card = { box, title, body, price, update: () => draw(card) };
    box.on('pointerdown', onClick);
    box.on('pointerover', () => box.setStrokeStyle(2, 0xf2c63a));
    box.on('pointerout', () => box.setStrokeStyle(2, COLORS.panelEdge));
    this.cards.push(card);
  }

  private upgradeCard(key: UpgradeKey, x: number, y: number, n: number): void {
    const up = UPGRADES[key];
    this.makeCard(x, y, 200, 120, () => this.buyUpgrade(key), (c) => {
      const lvl = run.up[key];
      const next = nextUpgrade(key);
      c.title.setText(`[${n}] ${up.name} ${'●'.repeat(lvl + 1)}${'○'.repeat(up.levels.length - lvl - 1)}`);
      c.body.setText(next ? `→ ${next.text}` : `Максимум:\n${up.levels[lvl].text}`);
      c.price.setText(next ? `${next.cost} монет` : '');
      const can = !!next && run.coins >= next.cost;
      c.price.setColor(can ? COLORS.gold : COLORS.dim);
      c.title.setAlpha(next && !can ? 0.6 : 1);
    });
  }

  private itemCard(key: ItemKey, x: number, y: number, n: number): void {
    const item = ITEMS[key];
    this.makeCard(x, y, 270, 86, () => this.buyItem(key), (c) => {
      c.title.setText(`[${n}] ${item.name}`);
      c.body.setText(`${item.text}. Є: ${run.items[key]}`);
      c.price.setText(`${item.price} монет`);
      c.price.setColor(run.coins >= item.price ? COLORS.gold : COLORS.dim);
    });
  }

  private refresh(): void {
    this.coinsText.setText(`${run.coins} монет`);
    const n = packCount();
    if (n === 0) this.sellText.setText('Рюкзак порожній');
    else {
      const parts = ORES.map((o, i) => (run.pack[i] ? `${o.name} ${run.pack[i]}` : '')).filter(Boolean).join(', ');
      this.sellText.setText(`Руда: ${parts}. Разом ${packValue()} монет`);
    }
    this.cards.forEach((c) => c.update());
  }

  private sell(): void {
    const value = packValue();
    if (value <= 0) {
      sfx(this, 'nope');
      return;
    }
    run.coins += value;
    run.earned += value;
    run.pack = run.pack.map(() => 0);
    updateRecords({ bestTrip: value });
    sfx(this, 'coins');
    this.flash(`+${value} монет`);
    this.refresh();
  }

  private buyUpgrade(key: UpgradeKey): void {
    const next = nextUpgrade(key);
    if (!next || run.coins < next.cost) {
      sfx(this, 'nope');
      return;
    }
    run.coins -= next.cost;
    run.up[key]++;
    // new helmet or lamp takes effect at once
    if (key === 'helmet') run.miner.hp = maxHp();
    if (key === 'lamp') run.miner.oil = lampLevel().oil;
    sfx(this, 'buy');
    this.flash(`${UPGRADES[key].name}: рівень ${run.up[key] + 1}`);
    this.refresh();
  }

  private buyItem(key: ItemKey): void {
    const item = ITEMS[key];
    if (run.coins < item.price) {
      sfx(this, 'nope');
      return;
    }
    run.coins -= item.price;
    run.items[key] += key === 'ladders' ? ITEMS.ladders.amount : 1;
    sfx(this, 'buy');
    this.refresh();
  }

  private flash(text: string): void {
    const t = label(this, GAME_W / 2, 214, text, 26, COLORS.green).setOrigin(0.5).setStroke('#000', 4);
    this.tweens.add({ targets: t, y: 190, alpha: 0, duration: 1100, onComplete: () => t.destroy() });
  }

  private close(): void {
    sfx(this, 'click');
    const game = this.scene.get('game') as GameScene;
    game.save();
    this.scene.stop();
    this.scene.resume('game');
  }
}
