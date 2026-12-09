import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config';
import { stopAmbient, toggleMute } from '../core/audio';
import { COLORS, button, label, menuNav, type Button } from '../core/ui';
import { hasSave, loadGame, newRun } from '../logic/state';

export class MenuScene extends Phaser.Scene {
  private confirm: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('menu');
  }

  create(): void {
    this.confirm = null;
    stopAmbient();
    this.drawBackground();

    label(this, GAME_W / 2, 92, 'ШАХТАР', 72, COLORS.gold).setOrigin(0.5).setStroke('#2a1408', 10);
    label(this, GAME_W / 2, 150, 'дістань Серце гори зі 120 метрів', 20, COLORS.text).setOrigin(0.5).setStroke('#000', 4);

    const buttons: Button[] = [];
    const save = hasSave();
    let y = 230;
    if (save) {
      buttons.push(button(this, GAME_W / 2, y, 300, 'Продовжити', () => this.continueGame()));
      y += 60;
    }
    buttons.push(button(this, GAME_W / 2, y, 300, 'Нова гра', () => (save ? this.askNew() : this.newGame())));
    y += 60;
    buttons.push(button(this, GAME_W / 2, y, 300, 'Рекорди', () => this.scene.start('records')));
    y += 60;
    const soundText = () => (this.sound.mute ? 'Звук: вимк' : 'Звук: увімк');
    const sound = button(this, GAME_W / 2, y, 300, soundText(), () => {
      toggleMute(this);
      sound.setText(soundText());
    });
    buttons.push(sound);
    menuNav(this, buttons);

    label(this, GAME_W / 2, GAME_H - 30, 'Стрілки / WASD, Enter. Пуленко Євгеній, ІМ-32', 16, COLORS.dim).setOrigin(0.5);
  }

  private drawBackground(): void {
    // a slice of the mine as a picture
    const cols = Math.ceil(GAME_W / 48);
    const rows = Math.ceil(GAME_H / 48);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const deep = y / rows;
        const frame = deep < 0.35 ? (Math.random() < 0.65 ? 1 : 2) : deep < 0.7 ? (Math.random() < 0.6 ? 3 : 4) : Math.random() < 0.85 ? 4 : 6;
        this.add.image(x * 48, y * 48, 'tiles', frame).setOrigin(0).setScale(3);
        if (Math.random() < 0.12) this.add.image(x * 48, y * 48, 'ores', Phaser.Math.Between(0, 5)).setOrigin(0).setScale(3);
      }
    }
    this.add.rectangle(0, 0, GAME_W, GAME_H, 0x05030a, 0.6).setOrigin(0);
    const miner = this.add.image(GAME_W / 2 - 250, 330, 'miner', 3).setScale(6);
    this.tweens.add({ targets: miner, y: 336, yoyo: true, repeat: -1, duration: 700 });
  }

  private continueGame(): void {
    if (this.confirm) return;
    const r = loadGame();
    if (r === 'ok') {
      this.scene.start('game');
      return;
    }
    // old or broken save: offer a new game instead of crashing
    this.askNew('Збереження з іншої версії гри. Почати заново?');
  }

  private askNew(text = 'Почати заново? Поточне збереження зникне.'): void {
    if (this.confirm) return;
    const bg = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.75).setOrigin(0);
    const t = label(this, GAME_W / 2, GAME_H / 2 - 20, text, 24).setOrigin(0.5);
    const h = label(this, GAME_W / 2, GAME_H / 2 + 30, 'Y - так     N / Esc - ні', 22, COLORS.gold).setOrigin(0.5);
    this.confirm = this.add.container(0, 0, [bg, t, h]);
    const kb = this.input.keyboard!;
    const close = () => {
      this.confirm?.destroy();
      this.confirm = null;
      kb.off('keydown-Y', yes);
      kb.off('keydown-N', close);
      kb.off('keydown-ESC', close);
    };
    const yes = () => {
      close();
      this.newGame();
    };
    kb.on('keydown-Y', yes);
    kb.on('keydown-N', close);
    kb.on('keydown-ESC', close);
  }

  private newGame(): void {
    if (this.confirm) return;
    newRun();
    this.scene.start('story', { part: 'intro', next: 'game', nextData: {} });
  }
}
