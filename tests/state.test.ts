import { beforeEach, describe, expect, it } from 'vitest';
import { ORES, UPGRADES } from '../src/data';

// localStorage for node
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

const S = await import('../src/logic/state');

describe('run state', () => {
  beforeEach(() => {
    store.clear();
    S.newRun();
  });

  it('starts with level 1 gear, 15 ladders and an empty backpack', () => {
    expect(S.run.up).toEqual({ pick: 0, lamp: 0, pack: 0, helmet: 0 });
    expect(S.run.items.ladders).toBe(15);
    expect(S.packCount()).toBe(0);
    expect(S.packSize()).toBe(10);
  });

  it('counts the backpack value from ore prices', () => {
    S.run.pack[0] = 4; // coal 5
    S.run.pack[1] = 3; // copper 12
    expect(S.packValue()).toBe(4 * ORES[0].price + 3 * ORES[1].price);
  });

  it('knows when the backpack is full', () => {
    S.run.pack[0] = 10;
    expect(S.packFull()).toBe(true);
  });

  it('offers the next upgrade level and nothing after the last one', () => {
    expect(S.nextUpgrade('pick')?.cost).toBe(UPGRADES.pick.levels[1].cost);
    S.run.up.pick = 2;
    expect(S.nextUpgrade('pick')).toBeNull();
  });

  it('upgrade prices go up with each level', () => {
    for (const key of S.UPGRADE_KEYS) {
      const costs = UPGRADES[key].levels.map((l) => l.cost);
      expect(costs).toEqual([...costs].sort((a, b) => a - b));
    }
  });

  it('Miron says every line once, important lines first', () => {
    const first = S.mironLine();
    expect(first).toContain('Перша ходка');
    S.mironWants('ore_copper');
    S.mironWants('death1');
    expect(S.mironLine()).toContain('спустився по тебе');
    expect(S.mironLine()).toContain('Мідь');
    S.mironWants('death1');
    expect(S.run.pending).not.toContain('death1');
  });

  it('saves and loads the same run', () => {
    S.run.coins = 321;
    S.run.pack[2] = 5;
    S.saveGame();
    S.newRun();
    expect(S.loadGame()).toBe('ok');
    expect(S.run.coins).toBe(321);
    expect(S.run.pack[2]).toBe(5);
  });

  it('refuses a save from another version', () => {
    store.set('deep-miner-save', JSON.stringify({ v: 999 }));
    expect(S.loadGame()).toBe('old');
  });

  it('keeps only better records', () => {
    expect(S.updateRecords({ maxDepth: 50, bestTime: 900 })).toBe(true);
    expect(S.updateRecords({ maxDepth: 30, bestTime: 1200 })).toBe(false);
    expect(S.updateRecords({ bestTime: 600 })).toBe(true);
    expect(S.loadRecords()).toEqual({ maxDepth: 50, bestTime: 600, bestTrip: 0 });
  });

  it('formats play time', () => {
    expect(S.formatTime(75)).toBe('1:15');
    expect(S.formatTime(3725)).toBe('1:02:05');
  });
});
