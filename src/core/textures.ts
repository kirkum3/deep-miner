import Phaser from 'phaser';
import { makeRng } from '../logic/rng';

// All graphics are drawn here in code, pixel by pixel. No image files needed.

type Ctx = CanvasRenderingContext2D;

function canvas(scene: Phaser.Scene, key: string, w: number, h: number) {
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  return { tex, ctx };
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** draws pixel art from strings. '.' is transparent */
function drawArt(ctx: Ctx, ox: number, oy: number, rows: string[], pal: Record<string, string>) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (c === '.' || c === ' ') continue;
      rect(ctx, ox + x, oy + y, 1, 1, pal[c] ?? '#ff00ff');
    }
  });
}

function art(scene: Phaser.Scene, key: string, rows: string[], pal: Record<string, string>) {
  const { tex, ctx } = canvas(scene, key, rows[0].length, rows.length);
  drawArt(ctx, 0, 0, rows, pal);
  tex.refresh();
}

/** a strip of frames, frame i is at x = i * w */
function sheet(scene: Phaser.Scene, key: string, w: number, h: number, frames: Array<(ctx: Ctx, ox: number) => void>) {
  const { tex, ctx } = canvas(scene, key, w * frames.length, h);
  frames.forEach((draw, i) => {
    draw(ctx, i * w);
    tex.add(i, 0, i * w, 0, w, h);
  });
  tex.refresh();
}

// ---------- tiles ----------

function speckle(ctx: Ctx, ox: number, seed: number, base: string, dots: string[], amount: number) {
  const rng = makeRng(seed);
  rect(ctx, ox, 0, 16, 16, base);
  for (let i = 0; i < amount; i++) {
    const c = dots[i % dots.length];
    const s = rng.chance(0.3) ? 2 : 1;
    rect(ctx, ox + rng.int(0, 16 - s), rng.int(0, 16 - s), s, s, c);
  }
}

function edges(ctx: Ctx, ox: number, light: string, dark: string) {
  rect(ctx, ox, 0, 16, 1, light);
  rect(ctx, ox, 15, 16, 1, dark);
  rect(ctx, ox + 15, 0, 1, 16, dark);
}

function makeTiles(scene: Phaser.Scene) {
  sheet(scene, 'tiles', 16, 16, [
    () => {}, // 0 air
    (c, o) => { speckle(c, o, 11, '#6b4a2f', ['#7d5838', '#573b24', '#8a6642'], 26); edges(c, o, '#7d5838', '#4a3220'); },
    (c, o) => { speckle(c, o, 12, '#9a5b33', ['#ad6a3e', '#7f4a29', '#b9784a'], 22); edges(c, o, '#b06e42', '#6e3f22'); },
    (c, o) => {
      rect(c, o, 0, 16, 16, '#5e5f66');
      const rng = makeRng(13);
      for (let i = 0; i < 6; i++) {
        const x = rng.int(0, 11);
        const y = rng.int(0, 11);
        rect(c, o + x, y, 5, 4, '#727480');
        rect(c, o + x, y, 5, 1, '#868895');
        rect(c, o + x, y + 4, 5, 1, '#4a4b52');
      }
      edges(c, o, '#7a7c88', '#3f4046');
    },
    (c, o) => {
      speckle(c, o, 14, '#3b4255', ['#2c3242', '#4b5469', '#556078'], 18);
      c.fillStyle = '#20252f';
      [[2, 3], [3, 4], [4, 5], [5, 5], [6, 6], [10, 9], [11, 10], [12, 10], [13, 11], [8, 12], [9, 13]].forEach(([x, y]) => c.fillRect(o + x, y, 1, 1));
      edges(c, o, '#56607a', '#22272f');
    },
    (c, o) => { speckle(c, o, 15, '#6d4f57', ['#8c6a73', '#4b343b', '#b39aa2', '#2e2226'], 46); edges(c, o, '#8c6a73', '#3a2a2f'); },
    (c, o) => {
      speckle(c, o, 16, '#d2461d', ['#f07a1e', '#ffb02e', '#a8300f'], 30);
      rect(c, o, 0, 16, 2, '#ffcf4a');
    },
    (c, o) => { speckle(c, o, 17, '#17121c', ['#241b2c', '#0c090f', '#2f2538'], 30); },
    (c, o) => {
      rect(c, o, 0, 16, 16, '#2a1830');
      drawArt(c, o, 0, [
        '................',
        '................',
        '....aa....aa....',
        '...abba..abba...',
        '..abbbbaabbbba..',
        '..abbcbbbbbbba..',
        '..abccbbbbbbba..',
        '..abbbbbbbbbba..',
        '...abbbbbbbba...',
        '....abbbbbba....',
        '.....abbbba.....',
        '......abba......',
        '.......aa.......',
        '................',
        '................',
        '................',
      ], { a: '#8a1f4a', b: '#ff4f7b', c: '#ffd3df' });
    },
    (c, o) => {
      speckle(c, o, 18, '#6b4a2f', ['#7d5838', '#573b24', '#8a6642'], 22);
      rect(c, o, 0, 16, 3, '#4c8a3a');
      rect(c, o, 3, 16, 1, '#35652a');
      [1, 4, 6, 9, 12, 14].forEach((x) => rect(c, o + x, 0, 1, 1, '#6fb34f'));
      rect(c, o, 15, 16, 1, '#4a3220');
    },
  ]);

  // ore nuggets drawn on top of a block (or alone if the ore is lying in the air)
  const oreColors = [
    ['#1b1b1f', '#3a3a42', '#55555f'], // coal
    ['#b4612d', '#e08a4c', '#ffc08a'], // copper
    ['#8d8f9a', '#b9bcc7', '#e9ebf2'], // iron
    ['#a9b8c7', '#dbe6f2', '#ffffff'], // silver
    ['#c9921b', '#f2c63a', '#fff0a0'], // gold
    ['#3fb4c9', '#7ff0ff', '#e0ffff'], // crystal
  ];
  sheet(scene, 'ores', 16, 16, oreColors.map((col, i) => (c: Ctx, o: number) => {
    const rng = makeRng(40 + i);
    const spots = i === 5 ? [[4, 4], [9, 8], [5, 10]] : [[3, 3], [9, 4], [5, 9], [10, 10]];
    for (const [x, y] of spots) {
      const dx = x + rng.int(-1, 1);
      const dy = y + rng.int(-1, 1);
      if (i === 5) {
        rect(c, o + dx + 1, dy, 1, 4, col[1]);
        rect(c, o + dx, dy + 1, 3, 2, col[1]);
        rect(c, o + dx + 1, dy + 1, 1, 1, col[2]);
      } else {
        rect(c, o + dx, dy, 3, 3, col[0]);
        rect(c, o + dx, dy, 2, 2, col[1]);
        rect(c, o + dx, dy, 1, 1, col[2]);
      }
    }
  }));

  art(scene, 'ladder', [
    '..a..........a..',
    '..a..........a..',
    '..abbbbbbbbbba..',
    '..a..........a..',
    '..a..........a..',
    '..a..........a..',
    '..abbbbbbbbbba..',
    '..a..........a..',
    '..a..........a..',
    '..a..........a..',
    '..abbbbbbbbbba..',
    '..a..........a..',
    '..a..........a..',
    '..a..........a..',
    '..abbbbbbbbbba..',
    '..a..........a..',
  ], { a: '#8a5a2b', b: '#b5803f' });

  sheet(scene, 'cracks', 16, 16, [1, 2, 3].map((n) => (c: Ctx, o: number) => {
    const lines = [
      [[7, 6], [8, 7], [8, 8], [9, 9], [7, 9]],
      [[4, 4], [5, 5], [6, 5], [10, 10], [11, 11], [10, 4], [11, 3], [5, 11], [4, 12]],
      [[2, 7], [3, 7], [13, 8], [14, 8], [7, 2], [7, 3], [8, 13], [8, 14], [12, 3], [3, 12]],
    ];
    c.fillStyle = 'rgba(10,6,4,0.85)';
    for (let i = 0; i < n; i++) lines[i].forEach(([x, y]) => c.fillRect(o + x, y, 1, 1));
  }));
}

// ---------- miner ----------

const M = {
  helmet: '#f2c14e', brim: '#c9952b', lamp: '#fff3a0', skin: '#e8b48a', eye: '#2b1d14',
  shirt: '#3d6fb6', shirtDark: '#2e5590', belt: '#5a3b22', pants: '#4a3428', boot: '#22160f',
  wood: '#8a5a2b', iron: '#b8c0c8',
};

function minerBody(c: Ctx, o: number, legs: 'stand' | 'walkA' | 'walkB' | 'climbA' | 'climbB') {
  rect(c, o + 5, 2, 6, 2, M.helmet);
  rect(c, o + 4, 4, 8, 1, M.brim);
  rect(c, o + 10, 3, 2, 1, M.lamp);
  rect(c, o + 5, 5, 5, 3, M.skin);
  if (!legs.startsWith('climb')) rect(c, o + 8, 6, 1, 1, M.eye);
  rect(c, o + 5, 8, 6, 4, M.shirt);
  rect(c, o + 5, 8, 1, 4, M.shirtDark);
  rect(c, o + 5, 11, 6, 1, M.belt);
  const L = (x: number, y: number, h: number) => {
    rect(c, o + x, y, 2, h, M.pants);
    rect(c, o + x, y + h, 2, 1, M.boot);
  };
  if (legs === 'stand') { L(5, 12, 3); L(9, 12, 3); }
  if (legs === 'walkA') { L(4, 12, 3); L(9, 12, 2); }
  if (legs === 'walkB') { L(6, 12, 2); L(9, 12, 3); }
  if (legs === 'climbA') { L(5, 12, 2); L(9, 12, 3); }
  if (legs === 'climbB') { L(5, 12, 3); L(9, 12, 2); }
}

function pick(c: Ctx, o: number, handle: number[][], head: number[][]) {
  handle.forEach(([x, y]) => rect(c, o + x, y, 1, 1, M.wood));
  head.forEach(([x, y]) => rect(c, o + x, y, 1, 1, M.iron));
}

function makeMiner(scene: Phaser.Scene) {
  const idlePick = () => (c: Ctx, o: number) => pick(c, o, [[11, 7], [11, 8], [11, 9], [11, 10], [11, 11], [11, 12]], [[10, 6], [11, 6], [12, 6], [13, 7]]);
  sheet(scene, 'miner', 16, 16, [
    (c, o) => { minerBody(c, o, 'stand'); idlePick()(c, o); },
    (c, o) => { minerBody(c, o, 'walkA'); idlePick()(c, o); },
    (c, o) => { minerBody(c, o, 'walkB'); idlePick()(c, o); },
    // dig sideways
    (c, o) => { minerBody(c, o, 'stand'); pick(c, o, [[11, 9], [12, 8], [12, 7], [13, 6]], [[12, 4], [13, 4], [14, 5], [14, 6], [11, 5]]); rect(c, o + 10, 8, 2, 2, M.skin); },
    (c, o) => { minerBody(c, o, 'stand'); pick(c, o, [[11, 10], [12, 10], [13, 10], [14, 10]], [[15, 8], [15, 9], [15, 10], [15, 11]]); rect(c, o + 10, 9, 2, 2, M.skin); },
    // dig down
    (c, o) => { minerBody(c, o, 'stand'); pick(c, o, [[8, 1], [9, 1], [10, 1], [11, 0]], [[7, 0], [7, 1], [12, 0], [12, 1]]); rect(c, o + 6, 2, 1, 1, M.skin); },
    (c, o) => { minerBody(c, o, 'walkA'); pick(c, o, [[12, 10], [12, 11], [12, 12], [12, 13]], [[11, 14], [12, 14], [13, 14], [14, 15]]); },
    // climb
    (c, o) => { minerBody(c, o, 'climbA'); rect(c, o + 4, 6, 1, 3, M.shirt); rect(c, o + 11, 8, 1, 3, M.shirt); rect(c, o + 4, 5, 1, 1, M.skin); },
    (c, o) => { minerBody(c, o, 'climbB'); rect(c, o + 4, 8, 1, 3, M.shirt); rect(c, o + 11, 6, 1, 3, M.shirt); rect(c, o + 11, 5, 1, 1, M.skin); },
  ]);
}

// ---------- enemies and things ----------

function makeActors(scene: Phaser.Scene) {
  const molePal = { a: '#5b4636', b: '#7a604b', c: '#ff9db3', d: '#e8e0d0', e: '#120c08' };
  sheet(scene, 'mole', 16, 16, [
    (c, o) => drawArt(c, o, 0, [
      '................', '................', '................', '................', '................', '................',
      '.....aaaaaa.....', '...abbbbbbbaa...', '..abbbbbbbbbea..', '.abbbbbbbbbbbbc.', '.abbbbbbbbbbbbc.', '.abbbbbbbbbbba..',
      '..aaaaaaaaaaa...', '...d.d...d.d....', '................', '................',
    ], molePal),
    (c, o) => drawArt(c, o, 0, [
      '................', '................', '................', '................', '................', '................',
      '................', '....aaaaaaa.....', '..abbbbbbbbaa...', '.abbbbbbbbbbea..', '.abbbbbbbbbbbbc.', '.abbbbbbbbbbbbc.',
      '..aaaaaaaaaaaa..', '....d.d...d.d...', '................', '................',
    ], molePal),
  ]);

  const batPal = { a: '#2a1d33', b: '#4a3560', c: '#ff5a5a', d: '#6e5590' };
  sheet(scene, 'bat', 16, 16, [
    (c, o) => drawArt(c, o, 0, [
      '.......aa.......', '......abba......', '.....abbbba.....', '.....abccba.....', '.....abbbba.....', '.....adbbda.....',
      '.....adbbda.....', '......abba......', '.......aa.......', '................', '................', '................',
      '................', '................', '................', '................',
    ], batPal),
    (c, o) => drawArt(c, o, 0, [
      '................', '................', '.a............a.', '.da..........ad.', '.dda..abba..add.', '.dddaabccbaaddd.',
      '..dddbbbbbbddd..', '...ddbbbbbbdd...', '.....abbbba.....', '......a..a......', '................', '................',
      '................', '................', '................', '................',
    ], batPal),
    (c, o) => drawArt(c, o, 0, [
      '................', '................', '................', '................', '......abba......', '.....abccba.....',
      '....dbbbbbbd....', '...ddbbbbbbdd...', '..ddda.bb.addd..', '.dda........add.', '.da..........ad.', '.a............a.',
      '................', '................', '................', '................',
    ], batPal),
  ]);

  art(scene, 'dynamite', [
    '..........a.....', '.........a.b....', '........a.......', '.......a........', '.....ccccc......', '....cddddc......',
    '....cdeedc......', '....cddddc......', '....cdeedc......', '....cddddc......', '....cdeedc......', '....cddddc......',
    '....cddddc......', '....ccccc.......', '................', '................',
  ], { a: '#c8b48a', b: '#ffdd55', c: '#5a1010', d: '#c43030', e: '#e8d8b0' });

  art(scene, 'heart', [
    '................', '................', '....aa....aa....', '...abba..abba...', '..abbbbaabbbba..', '..abbcbbbbbbba..',
    '..abccbbbbbbba..', '..abbbbbbbbbba..', '...abbbbbbbba...', '....abbbbbba....', '.....abbbba.....', '......abba......',
    '.......aa.......', '................', '................', '................',
  ], { a: '#8a1f4a', b: '#ff4f7b', c: '#ffd3df' });

  const g = canvas(scene, 'gas', 16, 16);
  const grad = g.ctx.createRadialGradient(8, 8, 1, 8, 8, 8);
  grad.addColorStop(0, 'rgba(150,230,90,0.9)');
  grad.addColorStop(1, 'rgba(90,170,60,0)');
  g.ctx.fillStyle = grad;
  g.ctx.fillRect(0, 0, 16, 16);
  g.tex.refresh();

  const d = canvas(scene, 'dust', 2, 2);
  rect(d.ctx, 0, 0, 2, 2, '#ffffff');
  d.tex.refresh();

  // soft round light for the darkness layer
  const L = canvas(scene, 'light', 128, 128);
  const lg = L.ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  lg.addColorStop(0, 'rgba(255,255,255,1)');
  lg.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  lg.addColorStop(1, 'rgba(255,255,255,0)');
  L.ctx.fillStyle = lg;
  L.ctx.fillRect(0, 0, 128, 128);
  L.tex.refresh();
}

// ---------- surface ----------

function makeSurface(scene: Phaser.Scene) {
  const shop = canvas(scene, 'shop', 64, 48);
  const c = shop.ctx;
  // roof
  for (let i = 0; i < 14; i++) rect(c, 14 - i, 2 + i, 36 + i * 2, 1, i % 3 === 0 ? '#5a2a22' : '#7a3a2e');
  // walls
  rect(c, 2, 16, 60, 32, '#8f6a45');
  for (let y = 18; y < 48; y += 4) rect(c, 2, y, 60, 1, '#755535');
  // door
  rect(c, 10, 28, 12, 20, '#4a2e1a');
  rect(c, 19, 38, 2, 2, '#e0c060');
  // window (warm light)
  rect(c, 36, 24, 18, 12, '#3a2414');
  rect(c, 38, 26, 14, 8, '#ffcf6a');
  rect(c, 44, 26, 2, 8, '#3a2414');
  // sign board
  rect(c, 26, 17, 30, 5, '#d8b77a');
  rect(c, 26, 21, 30, 1, '#9a7a45');
  shop.tex.refresh();

  art(scene, 'shafthead', [
    '...aaaaaaaaaaaaaaaaaaaaaaaaaa...',
    '...a........bbbbbb.........a....',
    '...a.......bb....bb........a....',
    '...a......bb..cc..bb.......a....',
    '...a......b..cccc..b.......a....',
    '...a......bb..cc..bb.......a....',
    '...a.......bb....bb........a....',
    '...a........bbbbbb.........a....',
    '..aa............d..........aa...',
    '..a.a...........d.........a.a...',
    '..a..a..........d........a..a...',
    '..a...a.........d.......a...a...',
    '..a....a........d......a....a...',
    '..a.....a.......d.....a.....a...',
    '..a......a......d....a......a...',
    '..a.......a.....d...a.......a...',
    '..a........a....d..a........a...',
    '..a.........a...d.a.........a...',
    '..a..........a..da..........a...',
    '..a...........a.a...........a...',
    '..a............ad...........a...',
    '..a...........a.da..........a...',
    '..a..........a..d.a.........a...',
    '..a.........a...d..a........a...',
    '..a........a....d...a.......a...',
    '..a.......a.....d....a......a...',
    '..a......a......d.....a.....a...',
    '..a.....a.......d......a....a...',
    '..a....a........d.......a...a...',
    '..a...a.........d........a..a...',
    '..a..a..........d.........a.a...',
    'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
  ], { a: '#6b4523', b: '#3b3b44', c: '#8d8d99', d: '#c8b48a', e: '#4a3220' });

  art(scene, 'board', [
    '.aaaaaaaaaaaaaaaaaaaaaa.',
    '.abbbbbbbbbbbbbbbbbbbba.',
    '.abccccccbbbbbbbbbbbba.',
    '.abbbbbbbbbbbbbbbbbbbba.',
    '.abcccccccccccbbbbbbbba.',
    '.abbbbbbbbbbbbbbbbbbbba.',
    '.abccccccccbbbbbbbbbbba.',
    '.abbbbbbbbbbbbbbbbbbbba.',
    '.aaaaaaaaaaaaaaaaaaaaaa.',
    '..........dd............',
    '..........dd............',
    '..........dd............',
    '..........dd............',
    '..........dd............',
    '..........dd............',
    '..........dd............',
  ], { a: '#6b4523', b: '#d8b77a', c: '#7a5a30', d: '#6b4523' });

  art(scene, 'cloud', [
    '..........aaaaaa................',
    '.......aaabbbbbbaa..............',
    '.....aabbbbbbbbbbbaaaaa.........',
    '...aabbbbbbbbbbbbbbbbbbaa.......',
    '..abbbbbbbbbbbbbbbbbbbbbbaaa....',
    '.abbbbbbbbbbbbbbbbbbbbbbbbbba...',
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..',
  ], { a: '#d6e4f0', b: '#ffffff' });
}

// ---------- HUD icons and pictures for the story ----------

function makeIcons(scene: Phaser.Scene) {
  const pal = {
    r: '#ff4f7b', R: '#8a1f4a', g: '#3a2a3a', y: '#f2c63a', Y: '#a5771a', w: '#ffffff', o: '#ffb02e', O: '#a8300f',
    b: '#8a5a2b', B: '#5a3b22', s: '#b8c0c8', c: '#c43030', k: '#2a1d33',
  };
  art(scene, 'i-heart', ['.RR.RR.', 'RrrRrrR', 'RrwrrrR', 'RrrrrrR', '.RrrrR.', '..RrR..', '...R...'], pal);
  art(scene, 'i-heart-empty', ['.gg.gg.', 'g..g..g', 'g.....g', 'g.....g', '.g...g.', '..g.g..', '...g...'], pal);
  art(scene, 'i-coin', ['..YYY..', '.YyyyY.', 'YyywyyY', 'YyyyyyY', 'YyyyyyY', '.YyyyY.', '..YYY..'], pal);
  art(scene, 'i-oil', ['...O...', '..OoO..', '.OoooO.', 'OoowooO', 'OooooO.', '.OoooO.', '..OOO..'], pal);
  art(scene, 'i-pack', ['..BBB..', '.B...B.', 'BbbbbbB', 'BbBBBbB', 'BbbbbbB', 'BbbbbbB', '.BBBBB.'], pal);
  art(scene, 'i-ladder', ['b.....b', 'bbbbbbb', 'b.....b', 'bbbbbbb', 'b.....b', 'bbbbbbb', 'b.....b'], pal);
  art(scene, 'i-dyn', ['.....y.', '....s..', '..ccc..', '..cwc..', '..ccc..', '..cwc..', '..ccc..'], pal);
  art(scene, 'i-depth', ['..sss..', '..sss..', '..sss..', 'sssssss', '.sssss.', '..sss..', '...s...'], pal);

  art(scene, 'p-letter', [
    '................', '................', '..aaaaaaaaaaaa..', '..abbbbbbbbbba..', '..acbbbbbbbbca..', '..abccbbbbccba..',
    '..abbbccccbbba..', '..abbbbddbbbba..', '..abbbbbbbbbba..', '..abeeeeeebbba..', '..abbbbbbbbbba..', '..abeeeebbbbba..',
    '..aaaaaaaaaaaa..', '................', '................', '................',
  ], { a: '#9a7a45', b: '#f1e2bf', c: '#c9a86a', d: '#c43030', e: '#7a6a55' });
  art(scene, 'p-miron', [
    '................', '.....aaaaaa.....', '....abbbbbba....', '...aaaaaaaaaa...', '....cccccccc....', '....cdccccdc....',
    '....cccccccc....', '....eeccccee....', '...eeeeeeeeee...', '...eeeeeeeeee...', '....eeeeeeee....', '...ffeeeeeeff...',
    '..ffffeeeeffff..', '..ffffffffffff..', '..ffffffffffff..', '..ffffffffffff..',
  ], { a: '#4a3a2a', b: '#6a5a40', c: '#e0a880', d: '#2b1d14', e: '#e8e8e8', f: '#6a4a8a' });
  art(scene, 'p-village', [
    '................................................',
    '.......y..............................y.........',
    '................................................',
    '.........aa.....................aa..............',
    '........abba...................abba.............',
    '.......abbbba.......aaa.......abbbba......aa....',
    '......abbbbbba.....abbba.....abbbbbba....abba...',
    '.....abbbbbbbba...abbbbba...abbbbbbbba..abbbba..',
    '......cccccccc...abbbbbbba...cccccccc..abbbbbba.',
    '......cwwccwwc....ccccccc....cwwcccwc...cccccc..',
    '......cwwccwwc....cwwcwwc....cwwcccwc...cwwcwc..',
    '......cccccccc....cwwcwwc....cccccccc...cwwcwc..',
    '......cccddccc....ccccccc....ccccddcc...cccccc..',
    '......cccddccc....cccddcc....ccccddcc...ccddcc..',
    'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
    'ffffffffffffffffffffffffffffffffffffffffffffffff',
  ], { a: '#5a2a22', b: '#7a3a2e', c: '#8f6a45', w: '#ffcf6a', d: '#4a2e1a', e: '#4c8a3a', f: '#4a3220', y: '#fff3a0' });
}

export function makeTextures(scene: Phaser.Scene): void {
  makeTiles(scene);
  makeMiner(scene);
  makeActors(scene);
  makeSurface(scene);
  makeIcons(scene);
}
