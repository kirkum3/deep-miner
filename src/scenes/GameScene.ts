import Phaser from 'phaser';
import { DEPTH, MAP_H, MAP_W, SHOP_X, SKY, SPAWN, TILE, ZOOM, depthOf, rowOf } from '../config';
import { ITEMS, LAYERS, ORES, layerAt } from '../data';
import { bus } from '../core/events';
import { setAmbient, sfx, toggleMute, type AmbientKey } from '../core/audio';
import {
  deleteSave, lampLevel, maxHp, mironWants, packFull, run, saveGame, updateRecords,
} from '../logic/state';
import { Miner, canDig, type Controls } from '../actors/Miner';
import { Mine } from '../world/Mine';
import { Enemies } from '../systems/Enemies';
import { Hazards } from '../systems/Hazards';
import { Dynamite } from '../systems/Dynamite';
import { Lighting } from '../systems/Lighting';
import { Fx } from '../systems/Fx';
import { laddersToEscape } from '../logic/escape';
import { T, type ResultsData } from '../types';

type KeyName = 'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's';

export class GameScene extends Phaser.Scene {
  mine!: Mine;
  miner!: Miner;
  enemies!: Enemies;
  hazards!: Hazards;
  dynamite!: Dynamite;
  lighting!: Lighting;
  fx!: Fx;
  won = false;
  private keys!: Record<KeyName, Phaser.Input.Keyboard.Key>;
  private layer = -1;
  private packWarned = false;
  private clouds: Phaser.GameObjects.Image[] = [];
  /** ladders needed to get out from where the miner is now */
  need = 0;
  private needTimer = 0;
  private rescuing = false;

  constructor() {
    super('game');
  }

  create(): void {
    this.won = false;
    this.rescuing = false;
    this.need = 0;
    this.layer = -1;
    this.packWarned = false;
    this.cameras.main.setBackgroundColor('#8fc4e8');

    this.drawBackground();
    this.mine = new Mine(this, run.seed, run.changes);
    if (run.miner.y < SKY) this.mine.sealTop();
    this.drawSurface();
    this.fx = new Fx(this);
    this.miner = new Miner(this, run.miner.x, run.miner.y);
    this.enemies = new Enemies(this);
    this.hazards = new Hazards(this);
    this.dynamite = new Dynamite(this);
    this.lighting = new Lighting(this);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE).setZoom(ZOOM).setRoundPixels(true);
    cam.startFollow(this.miner.sprite, true, 0.2, 0.2, -TILE / 2, -TILE / 2);
    cam.fadeIn(400);

    this.setupKeys();
    this.scene.launch('hud');
    this.events.once('shutdown', () => {
      this.scene.stop('hud');
      this.input.keyboard?.removeAllListeners();
    });

    if (this.miner.underground) {
      this.enemies.spawn();
      this.depthChanged(depthOf(this.miner.cy));
    } else {
      setAmbient(this, 'wind');
    }
    this.save();
    if (import.meta.env.DEV) Object.assign(window, { game: this, run });
  }

  // ---------- drawing ----------

  private drawBackground(): void {
    const g = this.add.graphics().setDepth(DEPTH.world - 1);
    g.fillGradientStyle(0x5d9fd4, 0x5d9fd4, 0xc9e6f5, 0xc9e6f5, 1).fillRect(0, 0, MAP_W * TILE, SKY * TILE);
    // walls behind the dug cells, one color per layer
    const walls = [0x24180f, 0x16151d, 0x1e0e0e];
    LAYERS.forEach((l, i) => {
      g.fillStyle(walls[i], 1).fillRect(0, rowOf(l.from) * TILE, MAP_W * TILE, (l.to - l.from + 1) * TILE);
    });
    g.fillStyle(0x2a1830, 1).fillRect(0, rowOf(120) * TILE, MAP_W * TILE, 3 * TILE);
    for (let i = 0; i < 3; i++) {
      const c = this.add.image(Phaser.Math.Between(0, MAP_W * TILE), 10 + i * 18, 'cloud').setDepth(DEPTH.world).setAlpha(0.9);
      this.clouds.push(c);
    }
  }

  private drawSurface(): void {
    const ground = SKY * TILE;
    this.add.image(SHOP_X[0] * TILE, ground, 'shop').setOrigin(0, 1).setDepth(DEPTH.world);
    this.add.text(SHOP_X[0] * TILE + 41, ground - 29, 'КРАМНИЦЯ', {
      fontFamily: 'Courier New, monospace', fontSize: '5px', color: '#3a2414', fontStyle: 'bold', resolution: 4,
    }).setOrigin(0.5).setDepth(DEPTH.world);
    this.add.image(SPAWN.x * TILE + 8, ground, 'shafthead').setOrigin(0.5, 1).setDepth(DEPTH.world);
    this.add.image(23 * TILE, ground, 'board').setOrigin(0, 1).setDepth(DEPTH.world);
  }

  // ---------- input ----------

  private setupKeys(): void {
    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({
      left: K.LEFT, right: K.RIGHT, up: K.UP, down: K.DOWN, a: K.A, d: K.D, w: K.W, s: K.S,
    }) as Record<KeyName, Phaser.Input.Keyboard.Key>;

    kb.on('keydown-SPACE', () => this.placeLadder());
    kb.on('keydown-F', () => this.useDynamite());
    kb.on('keydown-Q', () => this.drinkOil());
    kb.on('keydown-E', () => this.openShop());
    kb.on('keydown-ESC', () => this.openPause());
    kb.on('keydown-P', () => this.openPause());
    kb.on('keydown-R', () => this.callMiron());
    kb.on('keydown-M', () => bus.emit('announce', toggleMute(this) ? 'Звук вимкнено' : 'Звук увімкнено'));
    if (import.meta.env.DEV) {
      kb.on('keydown-ONE', () => { run.coins += 100; run.earned += 100; });
      kb.on('keydown-TWO', () => this.devJump());
    }
  }

  private controls(): Controls {
    const k = this.keys;
    return {
      left: k.left.isDown || k.a.isDown,
      right: k.right.isDown || k.d.isDown,
      up: k.up.isDown || k.w.isDown,
      down: k.down.isDown || k.s.isDown,
    };
  }

  get nearShop(): boolean {
    return this.miner.cy === SKY - 1 && SHOP_X.includes(this.miner.cx);
  }

  private placeLadder(): void {
    const m = this.miner;
    if (m.dead || !m.underground) return;
    if (this.mine.hasLadder(m.cx, m.cy)) return;
    if (run.items.ladders <= 0) {
      m.say('Драбини скінчилися! Купи в Мирона');
      sfx(this, 'nope');
      return;
    }
    run.items.ladders--;
    this.mine.setLadder(m.cx, m.cy, true);
    sfx(this, 'ladder');
  }

  private useDynamite(): void {
    const m = this.miner;
    if (m.dead || !m.underground) return;
    if (run.items.dynamite <= 0) {
      m.say('Немає динаміту');
      sfx(this, 'nope');
      return;
    }
    run.items.dynamite--;
    this.dynamite.place(m.cx, m.cy);
  }

  private drinkOil(): void {
    const max = lampLevel().oil;
    if (run.items.oil <= 0) {
      this.miner.say('Немає пляшок з олією');
      sfx(this, 'nope');
      return;
    }
    if (run.miner.oil >= max - 1) {
      this.miner.say('Ліхтар і так повний');
      return;
    }
    run.items.oil--;
    run.miner.oil = Math.min(max, run.miner.oil + ITEMS.oil.seconds);
    sfx(this, 'drink');
  }

  private openShop(): void {
    if (!this.nearShop || this.miner.dead) return;
    sfx(this, 'click');
    this.scene.pause();
    this.scene.launch('shop');
  }

  get stuck(): boolean {
    return this.miner.underground && this.need > run.items.ladders;
  }

  /** if a cave-in or a fall left you without a way out, Miron pulls you up. The ore is lost */
  private callMiron(): void {
    const m = this.miner;
    if (m.dead || this.won || this.rescuing || !m.underground) return;
    this.need = laddersToEscape(this.mine, m.cx, m.cy, { canDig });
    if (!this.stuck) {
      m.say(`Вибирайся сам: треба ${this.need} драбин, є ${run.items.ladders}`);
      return;
    }
    this.rescuing = true;
    m.dead = true; // freeze the controls while the screen is dark
    sfx(this, 'ladder');
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.time.delayedCall(600, () => bus.emit('announce', 'Мирон спустив мотузку. Руду довелося кинути', true));
    this.time.delayedCall(2200, () => {
      this.backToSurface();
      this.rescuing = false;
    });
  }

  private openPause(): void {
    if (this.miner.dead || this.won) return;
    this.scene.pause();
    this.scene.launch('pause');
  }

  // ---------- loop ----------

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    if (!this.won && !this.miner.dead) run.time += dt / 1000;
    this.miner.update(dt, this.controls());
    this.enemies.update(dt);
    this.hazards.update(dt);
    this.dynamite.update(dt);
    this.lighting.update(time);
    this.needTimer -= dt;
    if (this.needTimer <= 0) {
      this.needTimer = 200;
      this.need = this.miner.underground ? laddersToEscape(this.mine, this.miner.cx, this.miner.cy, { canDig }) : 0;
    }
    for (const c of this.clouds) {
      c.x += dt * 0.004;
      if (c.x > MAP_W * TILE + 20) c.x = -20;
    }
  }

  // ---------- called by the miner and systems ----------

  breakBlock(x: number, y: number): void {
    const t = this.mine.get(x, y);
    if (t === T.HEART) {
      this.win();
      return;
    }
    this.mine.set(x, y, T.AIR);
    sfx(this, 'break', { volume: 0.4 });
    const o = this.mine.oreAt(x, y);
    if (o >= 0 && this.collectOre(o)) this.mine.setOre(x, y, -1);
    if (this.mine.takeGas(x, y)) this.hazards.makeGas(x, y);
    bus.emit('blockDug', x, y);
    this.hazards.checkAbove(x, y);
  }

  /** false if the backpack is full (the ore stays where it is) */
  collectOre(o: number): boolean {
    if (packFull()) {
      if (!this.packWarned) {
        this.packWarned = true;
        bus.emit('announce', 'Рюкзак повний! Час нагору');
        sfx(this, 'nope');
      }
      return false;
    }
    run.pack[o]++;
    sfx(this, 'ore');
    if (!run.seenOres.includes(o)) {
      run.seenOres.push(o);
      bus.emit('announce', `Нова руда: ${ORES[o].name}!`);
      if (o > 0) mironWants('ore_' + ORES[o].key);
    }
    bus.emit('oreCollected', o);
    return true;
  }

  leftSurface(): void {
    run.trips++;
    this.packWarned = false;
    this.enemies.spawn();
  }

  reachedSurface(): void {
    this.mine.sealTop();
    this.miner.heal();
    this.enemies.clear();
    this.hazards.clear();
    this.layer = -1;
    setAmbient(this, 'wind');
    sfx(this, 'surface');
    bus.emit('announce', 'Ти на поверхні. Здоров\'я і олію відновлено');
    bus.emit('surfaceReached');
    this.save();
  }

  depthChanged(depth: number): void {
    if (depth > run.maxDepth) {
      for (const [d, id] of [[40, 'depth40'], [80, 'depth80'], [110, 'depth110']] as const) {
        if (run.maxDepth < d && depth >= d) mironWants(id);
      }
      run.maxDepth = depth;
      updateRecords({ maxDepth: depth });
    }
    const layer = depth > 120 ? 2 : layerAt(depth);
    if (layer !== this.layer) {
      const first = this.layer === -1;
      this.layer = layer;
      setAmbient(this, LAYERS[layer].ambient as AmbientKey);
      if (!first || !run.seenLayers.includes(layer)) {
        bus.emit('announce', `${layer + 1}. ${LAYERS[layer].name}`, true);
        bus.emit('layerEntered', layer);
        if (!first) sfx(this, 'layer');
      }
      if (!run.seenLayers.includes(layer)) {
        run.seenLayers.push(layer);
        if (layer > 0) mironWants('layer' + (layer + 1));
      }
    }
  }

  noOilHurt(): void {
    mironWants('lowoil');
  }

  minerDied(): void {
    sfx(this, 'death');
    run.deaths++;
    mironWants(run.deaths === 1 ? 'death1' : 'death2');
    bus.emit('minerDied');
    this.cameras.main.fadeOut(600, 0, 0, 0);
    this.time.delayedCall(700, () => bus.emit('announce', 'Мирон витяг тебе нагору', true));
    this.time.delayedCall(2600, () => this.backToSurface());
  }

  /** after a death or a rescue: back to the shaft with empty pockets */
  private backToSurface(): void {
    run.pack = ORES.map(() => 0);
    this.enemies.clear();
    this.hazards.clear();
    this.dynamite.clear();
    this.mine.sealTop();
    const x = this.spawnX();
    this.miner.teleport(x, SPAWN.y);
    this.miner.dead = false;
    run.miner.x = x;
    run.miner.y = SPAWN.y;
    run.miner.hp = maxHp();
    run.miner.oil = lampLevel().oil;
    this.layer = -1;
    setAmbient(this, 'wind');
    this.save();
    this.cameras.main.fadeIn(600);
  }

  /** the spawn column may already be a hole, so stand next to it */
  private spawnX(): number {
    for (let d = 0; d < MAP_W; d++) {
      for (const x of [SPAWN.x + d, SPAWN.x - d]) {
        if (x < 1 || x > MAP_W - 2) continue;
        if (this.mine.isSolid(x, SKY) || this.mine.hasLadder(x, SKY)) return x;
      }
    }
    return SPAWN.x;
  }

  save(): void {
    run.miner.x = this.miner.cx;
    run.miner.y = this.miner.cy;
    run.changes = this.mine.changes();
    saveGame();
  }

  private win(): void {
    this.won = true;
    sfx(this, 'win');
    this.mine.set(Math.floor(MAP_W / 2), MAP_H - 2, T.AIR);
    bus.emit('heartFound');
    const newRecord = updateRecords({ bestTime: run.time, maxDepth: 120 });
    deleteSave();
    const results: ResultsData = {
      won: true, time: run.time, trips: run.trips, deaths: run.deaths, earned: run.earned, maxDepth: 120, newRecord,
    };
    this.cameras.main.flash(800, 255, 220, 230);
    this.time.delayedCall(900, () => this.cameras.main.fadeOut(800, 255, 255, 255));
    this.time.delayedCall(1800, () => {
      setAmbient(this, null);
      this.scene.start('story', { part: 'outro', next: 'results', nextData: results });
    });
  }

  /** dev only: 10 m down, the cell is cleared and gets a ladder */
  private devJump(): void {
    const m = this.miner;
    const y = Math.min(rowOf(119), m.cy + 10);
    this.mine.set(m.cx, y, T.AIR);
    this.mine.setLadder(m.cx, y, true);
    const wasUnder = m.underground;
    m.teleport(m.cx, y);
    run.miner.y = y;
    if (!wasUnder) this.leftSurface();
    this.depthChanged(depthOf(y));
  }
}
