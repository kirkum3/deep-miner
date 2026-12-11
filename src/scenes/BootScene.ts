import Phaser from 'phaser';
import { makeTextures } from '../core/textures';
import { buildSounds, loadMute } from '../core/audio';

/** makes all pictures and sounds in code, then opens the menu */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    makeTextures(this);
    buildSounds(this);
    loadMute(this);
    this.scene.start('menu');
  }
}
