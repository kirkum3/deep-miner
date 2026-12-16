import { ITEMS, ORES, STORY, UPGRADES } from '../data';
import { SPAWN } from '../config';
import type { ItemKey, Records, RunState, UpgradeKey } from '../types';

const SAVE_KEY = 'deep-miner-save';
const RECORDS_KEY = 'deep-miner-records';
const SAVE_VERSION = 1;

export const UPGRADE_KEYS: UpgradeKey[] = ['pick', 'lamp', 'pack', 'helmet'];
export const ITEM_KEYS: ItemKey[] = ['ladders', 'oil', 'dynamite'];

function freshRun(seed: number): RunState {
  const s = ITEMS.start;
  return {
    v: SAVE_VERSION,
    seed,
    coins: 0,
    earned: 0,
    deaths: 0,
    trips: 0,
    time: 0,
    maxDepth: 0,
    up: { pick: 0, lamp: 0, pack: 0, helmet: 0 },
    items: { ladders: s.ladders, oil: s.oil, dynamite: s.dynamite },
    pack: ORES.map(() => 0),
    miner: { x: SPAWN.x, y: SPAWN.y, hp: UPGRADES.helmet.levels[0].hp, oil: UPGRADES.lamp.levels[0].oil },
    changes: [],
    said: [],
    pending: ['first'],
    seenOres: [],
    seenLayers: [],
  };
}

// the run that is played right now (one per game)
export let run: RunState = freshRun(1);

export function newRun(): void {
  run = freshRun(Math.floor(Math.random() * 1e9));
}

// ---------- stats from upgrades ----------

export const pickLevel = () => UPGRADES.pick.levels[run.up.pick];
export const lampLevel = () => UPGRADES.lamp.levels[run.up.lamp];
export const packSize = () => UPGRADES.pack.levels[run.up.pack].size;
export const maxHp = () => UPGRADES.helmet.levels[run.up.helmet].hp;

export const packCount = () => run.pack.reduce((a, b) => a + b, 0);
export const packFull = () => packCount() >= packSize();
export const packValue = () => run.pack.reduce((sum, n, i) => sum + n * ORES[i].price, 0);

export function nextUpgrade(key: UpgradeKey) {
  return UPGRADES[key].levels[run.up[key] + 1] ?? null;
}

// ---------- Miron ----------

export function mironWants(id: string): void {
  if (run.said.includes(id) || run.pending.includes(id)) return;
  run.pending.push(id);
}

const LINE_ORDER = ['first', 'death1', 'death2', 'lowoil', 'layer3', 'layer2', 'depth110', 'depth80', 'depth40',
  'ore_crystal', 'ore_gold', 'ore_silver', 'ore_iron', 'ore_copper'];

/** one line for this shop visit. Every line is said once per game */
export function mironLine(): string {
  const lines = STORY.miron as Record<string, string>;
  const id = LINE_ORDER.find((id) => run.pending.includes(id));
  if (id) {
    // the rest waits for the next visit
    run.pending = run.pending.filter((p) => p !== id);
    run.said.push(id);
    return lines[id];
  }
  const tips = STORY.tips;
  const tipId = tips.findIndex((_, i) => !run.said.includes('tip' + i));
  if (tipId >= 0 && tipId < tips.length - 1) {
    run.said.push('tip' + tipId);
    return tips[tipId];
  }
  return tips[tips.length - 1];
}

// ---------- save ----------

export function hasSave(): boolean {
  try {
    return localStorage.getItem(SAVE_KEY) !== null;
  } catch {
    return false;
  }
}

export function saveGame(): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(run));
  } catch (e) {
    console.warn('save failed', e);
  }
}

/** 'ok' - loaded, 'old' - save from another version, 'none' - nothing there */
export function loadGame(): 'ok' | 'old' | 'none' {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return 'none';
    const data = JSON.parse(raw) as RunState;
    if (data.v !== SAVE_VERSION) return 'old';
    run = { ...freshRun(data.seed), ...data };
    return 'ok';
  } catch {
    return 'old';
  }
}

export function deleteSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

// ---------- records ----------

export function loadRecords(): Records {
  const empty: Records = { bestTime: null, maxDepth: 0, bestTrip: 0 };
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    return raw ? { ...empty, ...JSON.parse(raw) } : empty;
  } catch {
    return empty;
  }
}

/** returns true if something got better */
export function updateRecords(r: Partial<Records>): boolean {
  const cur = loadRecords();
  let better = false;
  if (r.maxDepth !== undefined && r.maxDepth > cur.maxDepth) {
    cur.maxDepth = r.maxDepth;
    better = true;
  }
  if (r.bestTrip !== undefined && r.bestTrip > cur.bestTrip) {
    cur.bestTrip = r.bestTrip;
    better = true;
  }
  if (r.bestTime != null && (cur.bestTime === null || r.bestTime < cur.bestTime)) {
    cur.bestTime = r.bestTime;
    better = true;
  }
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(cur));
  } catch {
    // ignore
  }
  return better;
}

export function formatTime(sec: number): string {
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}
