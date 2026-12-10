import Phaser from 'phaser';
import { GAME_W } from '../config';
import { STORY, type StoryPage } from '../data';
import { sfx } from '../core/audio';
import { COLORS, FONT, label, panel } from '../core/ui';

// Intro and outro from story.json, one page at a time.
// Any key or click: next page (or the whole text at once while it is still typing). Esc skips all.

const TYPE_MS = 24;
const PICTURES: Record<string, { key: string; scale: number }> = {
  letter: { key: 'p-letter', scale: 10 },
  heart: { key: 'heart', scale: 10 },
  miron: { key: 'p-miron', scale: 10 },
  village: { key: 'p-village', scale: 7 },
};

export class StoryScene extends Phaser.Scene {
  private pages: StoryPage[] = [];
  private index = 0;
  private next = 'game';
  private nextData: object = {};
  private picture!: Phaser.GameObjects.Image;
  private speaker!: Phaser.GameObjects.Text;
  private text!: Phaser.GameObjects.Text;
  private more!: Phaser.GameObjects.Text;
  private typing: Phaser.Time.TimerEvent | null = null;
  private full = '';
  private leaving = false;

  constructor() {
    super('story');
  }

  init(data: { part: 'intro' | 'outro'; next: string; nextData: object }): void {
    this.pages = STORY[data.part];
    this.next = data.next;
    this.nextData = data.nextData;
    this.index = 0;
    this.leaving = false;
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#0b0712');
    this.cameras.main.fadeIn(400);
    this.picture = this.add.image(GAME_W / 2, 170, 'heart');
    this.add.tween({ targets: this.picture, y: 178, yoyo: true, repeat: -1, duration: 1400, ease: 'Sine.inOut' });
    panel(this, 60, 310, GAME_W - 120, 190);
    this.speaker = label(this, 90, 326, '', 22, COLORS.gold);
    this.text = this.add.text(90, 362, '', {
      fontFamily: FONT, fontSize: '20px', color: COLORS.text, wordWrap: { width: GAME_W - 180 }, lineSpacing: 6,
    });
    this.more = label(this, GAME_W - 90, 476, '', 16, COLORS.dim).setOrigin(1, 0.5);
    label(this, 90, 476, 'Esc - пропустити', 16, COLORS.dim).setOrigin(0, 0.5);

    const kb = this.input.keyboard!;
    kb.on('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape') this.leave();
      else this.advance();
    });
    this.input.on('pointerdown', () => this.advance());
    this.show();
  }

  private show(): void {
    const p = this.pages[this.index];
    const pic = PICTURES[p.picture] ?? PICTURES.heart;
    this.picture.setTexture(pic.key).setScale(pic.scale);
    this.speaker.setText(p.speaker);
    this.full = p.text;
    this.text.setText('');
    this.more.setText(this.index < this.pages.length - 1 ? 'будь-яка клавіша - далі' : 'будь-яка клавіша - почати');
    let n = 0;
    this.typing?.remove();
    this.typing = this.time.addEvent({
      delay: TYPE_MS,
      repeat: this.full.length - 1,
      callback: () => {
        n++;
        this.text.setText(this.full.slice(0, n));
        if (n % 3 === 0) sfx(this, 'type', { gap: 0 });
        if (n >= this.full.length) this.typing = null;
      },
    });
  }

  private advance(): void {
    if (this.leaving) return;
    if (this.typing) {
      this.typing.remove();
      this.typing = null;
      this.text.setText(this.full);
      return;
    }
    sfx(this, 'click');
    this.index++;
    if (this.index >= this.pages.length) this.leave();
    else this.show();
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.typing?.remove();
    this.cameras.main.fadeOut(400);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(this.next, this.nextData));
  }
}
