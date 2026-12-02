export const T = {
  AIR: 0,
  DIRT: 1,
  CLAY: 2,
  STONE: 3,
  HARD: 4,
  GRANITE: 5,
  LAVA: 6,
  BEDROCK: 7,
  HEART: 8,
} as const;

export type UpgradeKey = 'pick' | 'lamp' | 'pack' | 'helmet';
export type ItemKey = 'ladders' | 'oil' | 'dynamite';

export interface MinerSave {
  x: number;
  y: number;
  hp: number;
  oil: number;
}

// [cell index, tile, ore, ladder]
export type Change = [number, number, number, number];

export interface RunState {
  v: number;
  seed: number;
  coins: number;
  earned: number;
  deaths: number;
  trips: number;
  time: number;
  maxDepth: number;
  up: Record<UpgradeKey, number>; // level index 0..2
  items: Record<ItemKey, number>;
  pack: number[]; // count of each ore
  miner: MinerSave;
  changes: Change[];
  said: string[]; // Miron lines already said
  pending: string[]; // lines waiting for the next shop visit
  seenOres: number[];
  seenLayers: number[];
}

export interface Records {
  bestTime: number | null;
  maxDepth: number;
  bestTrip: number;
}

export interface ResultsData {
  won: boolean;
  time: number;
  trips: number;
  deaths: number;
  earned: number;
  maxDepth: number;
  newRecord: boolean;
}
