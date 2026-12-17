// Main numbers of the game. Balance numbers live in src/data/*.json

export const GAME_W = 960;
export const GAME_H = 540;
export const ZOOM = 2; // game camera shows 480x270 world pixels

export const TILE = 16;
export const MAP_W = 30;
export const SKY = 6; // rows 0..5 are the surface (air), row 6 is depth 1 m
export const PLATE_DEPTH = 120; // granite plate on the bottom
export const MAP_H = SKY + PLATE_DEPTH + 2; // + heart chamber + bedrock

export const SPAWN = { x: 15, y: SKY - 1 };
export const SHOP_X = [3, 4, 5, 6]; // columns where E opens the shop

export const STEP_MS = 140;
export const CLIMB_MS = 150;
export const FALL_MS = 60;
export const SAFE_FALL = 4; // tiles you can fall without damage
export const INVULN_MS = 1000;
export const NO_OIL_HURT_MS = 5000;

export const DEPTH = {
  world: 0,
  ore: 1,
  ladder: 2,
  items: 5,
  actors: 10,
  miner: 20,
  fx: 30,
  dark: 100,
  top: 120,
};

/** the top row (turf) can be dug only in the shaft column under the headframe */
export const isSealed = (x: number, y: number) => y === SKY && x !== SPAWN.x;
export const depthOf = (y: number) => Math.max(0, y - SKY + 1);
export const rowOf = (depth: number) => depth + SKY - 1;
