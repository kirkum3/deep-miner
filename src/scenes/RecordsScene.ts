import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config';
import { COLORS, button, label, menuNav, panel } from '../core/ui';
import { formatTime, loadRecords } from '../logic/state';

export class RecordsScene extends Phaser.Scene {
  constructor() {
    super('records');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#0b0712');
    panel(this, 200, 80, GAME_W - 400, GAME_H - 160);
    label(this, GAME_W / 2, 130, 'Рекорди', 34, COLORS.gold).setOrigin(0.5);
    const r = loadRecords();
    const rows: Array<[string, string]> = [
      ['Найшвидша перемога', r.bestTime === null ? '—' : formatTime(r.bestTime)],
      ['Найбільша глибина', `${r.maxDepth} м`],
      ['Найбільше за один спуск', `${r.bestTrip} монет`],
    ];
    rows.forEach(([name, value], i) => {
      label(this, 250, 200 + i * 50, name, 22, COLORS.dim);
      label(this, GAME_W - 250, 200 + i * 50, value, 22).setOrigin(1, 0);
    });
    const back = button(this, GAME_W / 2, 400, 240, 'Назад', () => this.scene.start('menu'));
    menuNav(this, [back]);
    this.input.keyboard!.on('keydown-ESC', () => this.scene.start('menu'));
  }
}
