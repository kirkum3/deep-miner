import { MAP_H, MAP_W, SKY } from '../config';
import type { Mine } from '../world/Mine';

// How many new ladders the miner needs to get back to the surface from a cell.
// Search over the cells (0-1 BFS): walking or digging sideways and going down are free,
// going up costs 1 ladder if there is no ladder in that cell yet.
// It is a bit optimistic (it does not care about enemies and cave-ins), and that is fine.

export interface Escape {
  /** pretend these cells are already dug out */
  air?: number[];
  /** blocks the miner can dig sideways on the way (he can not dig up) */
  canDig?: (tile: number, x: number, y: number) => boolean;
}

export function laddersToEscape(mine: Mine, sx: number, sy: number, opt: Escape = {}): number {
  const air = new Set(opt.air ?? []);
  const solid = (x: number, y: number) => !air.has(y * MAP_W + x) && mine.isSolid(x, y);
  const blocked = (x: number, y: number) => solid(x, y) || mine.isLava(x, y);
  const supported = (x: number, y: number) =>
    mine.hasLadder(x, y) || mine.hasLadder(x, y + 1) || solid(x, y + 1) || y >= MAP_H - 1;
  const fall = (x: number, y: number) => {
    while (!supported(x, y) && !blocked(x, y + 1)) y++;
    return y;
  };

  const start = fall(sx, sy);
  const n = MAP_W * MAP_H;
  const cost = new Int32Array(n).fill(1e9);
  // deque in one buffer: free moves go to the front, ladder moves to the back
  const buf = new Int32Array(n * 8);
  let head = n * 4;
  let tail = n * 4;
  const push = (x: number, y: number, c: number, front: boolean) => {
    const k = y * MAP_W + x;
    if (c >= cost[k] || head <= 0 || tail >= buf.length) return;
    cost[k] = c;
    if (front) buf[--head] = k;
    else buf[tail++] = k;
  };
  push(sx, start, 0, false);

  while (head < tail) {
    const k = buf[head++];
    const x = k % MAP_W;
    const y = Math.floor(k / MAP_W);
    const c = cost[k];
    if (y < SKY) return c;
    // up
    if (!solid(x, y - 1)) push(x, y - 1, c + (mine.hasLadder(x, y) ? 0 : 1), mine.hasLadder(x, y));
    // sideways, then fall if there is nothing under the feet
    for (const dx of [-1, 1]) {
      const nx = x + dx;
      if (nx < 0 || nx >= MAP_W || mine.isLava(nx, y)) continue;
      if (solid(nx, y)) {
        if (!opt.canDig?.(mine.get(nx, y), nx, y)) continue;
        push(nx, y, c, true); // dig it and stand there
        continue;
      }
      push(nx, fall(nx, y), c, true);
    }
    // down a ladder
    if ((mine.hasLadder(x, y) || mine.hasLadder(x, y + 1)) && !blocked(x, y + 1)) push(x, y + 1, c, true);
  }
  return Infinity;
}
