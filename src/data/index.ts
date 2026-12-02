import tiles from './tiles.json';
import ores from './ores.json';
import layers from './layers.json';
import upgrades from './upgrades.json';
import items from './items.json';
import story from './story.json';
import { T } from '../types';

export const TILES = tiles;
export const ORES = ores;
export const LAYERS = layers;
export const UPGRADES = upgrades;
export const ITEMS = items;
export const STORY = story;

export type Layer = (typeof layers)[number];
export type StoryPage = (typeof story.intro)[number];

// tile type -> numbers from tiles.json
const byType: Record<number, { name: string; hardness: number; pick: number }> = {
  [T.DIRT]: tiles.dirt,
  [T.CLAY]: tiles.clay,
  [T.STONE]: tiles.stone,
  [T.HARD]: tiles.hard,
  [T.GRANITE]: tiles.granite,
  [T.HEART]: tiles.heart,
};

export function tileInfo(t: number) {
  return byType[t];
}

export function layerAt(depth: number): number {
  for (let i = 0; i < layers.length; i++) {
    if (depth <= layers[i].to) return i;
  }
  return layers.length - 1;
}
