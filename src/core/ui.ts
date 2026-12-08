import Phaser from 'phaser';
import { sfx } from './audio';

export const FONT = '"Courier New", Courier, monospace';

export const COLORS = {
  text: '#f1e2bf',
  dim: '#8f8170',
  gold: '#f2c63a',
  red: '#ff6b6b',
  green: '#8fd46a',
  panel: 0x1a1220,
  panelEdge: 0x6b4523,
  hover: 0x3a2a30,
};

export function label(scene: Phaser.Scene, x: number, y: number, text: string, size = 20, color = COLORS.text) {
  return scene.add.text(x, y, text, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    fontStyle: 'bold',
    lineSpacing: 4,
  });
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number) {
  const g = scene.add.graphics();
  g.fillStyle(COLORS.panel, 0.95).fillRect(x, y, w, h);
  g.lineStyle(4, COLORS.panelEdge, 1).strokeRect(x + 2, y + 2, w - 4, h - 4);
  return g;
}

export interface Button {
  box: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  action: () => void;
  setText: (t: string) => void;
}

export function button(scene: Phaser.Scene, x: number, y: number, w: number, text: string, action: () => void): Button {
  const box = scene.add.rectangle(x, y, w, 44, COLORS.panel).setStrokeStyle(3, COLORS.panelEdge).setInteractive({ useHandCursor: true });
  const t = label(scene, x, y, text, 22).setOrigin(0.5);
  const b: Button = { box, text: t, action, setText: (s) => t.setText(s) };
  box.on('pointerdown', () => {
    sfx(scene, 'click');
    action();
  });
  return b;
}

/** arrows / W S to move, Enter or Space to press. Mouse hover also selects */
export function menuNav(scene: Phaser.Scene, buttons: Button[]): void {
  let sel = 0;
  const draw = () => {
    buttons.forEach((b, i) => {
      b.box.setFillStyle(i === sel ? COLORS.hover : COLORS.panel);
      b.box.setStrokeStyle(3, i === sel ? 0xf2c63a : COLORS.panelEdge);
    });
  };
  buttons.forEach((b, i) => b.box.on('pointerover', () => { sel = i; draw(); }));
  const kb = scene.input.keyboard!;
  const move = (d: number) => {
    sel = (sel + d + buttons.length) % buttons.length;
    sfx(scene, 'click');
    draw();
  };
  kb.on('keydown-UP', () => move(-1));
  kb.on('keydown-W', () => move(-1));
  kb.on('keydown-DOWN', () => move(1));
  kb.on('keydown-S', () => move(1));
  const press = () => {
    sfx(scene, 'click');
    buttons[sel].action();
  };
  kb.on('keydown-ENTER', press);
  kb.on('keydown-SPACE', press);
  draw();
}
