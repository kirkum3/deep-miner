import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config';
import { COLORS, button, label, menuNav, panel } from '../core/ui';
import { formatTime } from '../logic/state';
import type { ResultsData } from '../types';

export class ResultsScene extends Phaser.Scene {
  constructor() {
    super('results');
  }

  create(data: ResultsData): void {
    this.cameras.main.setBackgroundColor('#0b0712');
    this.cameras.main.fadeIn(500);
    panel(this, 180, 50, GAME_W - 360, GAME_H - 100);
    label(this, GAME_W / 2, 96, data.won ? 'Серце гори знайдено!' : 'Результати', 32, COLORS.gold).setOrigin(0.5);
    this.add.image(GAME_W / 2, 160, 'heart').setScale(4);

    const rows: Array<[string, string]> = [
      ['Час гри', formatTime(data.time)],
      ['Спусків у шахту', String(data.trips)],
      ['Смертей', String(data.deaths)],
      ['Заробив монет', String(data.earned)],
      ['Найглибша точка', `${data.maxDepth} м`],
    ];
    rows.forEach(([name, value], i) => {
      label(this, 240, 210 + i * 36, name, 22, COLORS.dim);
      label(this, GAME_W - 240, 210 + i * 36, value, 22).setOrigin(1, 0);
    });
    if (data.newRecord) label(this, GAME_W / 2, 400, 'Новий рекорд!', 24, COLORS.green).setOrigin(0.5);

    const toMenu = button(this, GAME_W / 2, 450, 260, 'У меню', () => this.scene.start('menu'));
    menuNav(this, [toMenu]);
  }
}
