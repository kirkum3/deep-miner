import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config';
import { stopAmbient, toggleMute } from '../core/audio';
import { button, label, menuNav, panel, COLORS } from '../core/ui';
import type { GameScene } from './GameScene';

export class PauseScene extends Phaser.Scene {
  constructor() {
    super('pause');
  }

  create(): void {
    this.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.6).setOrigin(0);
    panel(this, GAME_W / 2 - 180, 120, 360, 300);
    label(this, GAME_W / 2, 160, 'Пауза', 34, COLORS.gold).setOrigin(0.5);

    const soundText = () => (this.sound.mute ? 'Звук: вимк' : 'Звук: увімк');
    const resume = button(this, GAME_W / 2, 230, 280, 'Продовжити', () => this.resumeGame());
    const sound = button(this, GAME_W / 2, 290, 280, soundText(), () => {
      toggleMute(this);
      sound.setText(soundText());
    });
    const quit = button(this, GAME_W / 2, 350, 280, 'Вийти в меню', () => this.quit());
    menuNav(this, [resume, sound, quit]);

    const kb = this.input.keyboard!;
    kb.on('keydown-ESC', () => this.resumeGame());
    kb.on('keydown-P', () => this.resumeGame());
    kb.on('keydown-M', () => {
      toggleMute(this);
      sound.setText(soundText());
    });
  }

  private resumeGame(): void {
    this.scene.stop();
    this.scene.resume('game');
  }

  private quit(): void {
    const game = this.scene.get('game') as GameScene;
    game.save();
    stopAmbient();
    this.scene.stop('game');
    this.scene.start('menu');
  }
}
