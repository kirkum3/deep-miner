// One event bus for the whole game. HUD, sound and saves listen here,
// so they do not need to know about the game logic.

type Events = {
  blockDug: [x: number, y: number];
  oreCollected: [ore: number];
  layerEntered: [layer: number];
  minerHurt: [hp: number];
  minerDied: [];
  surfaceReached: [];
  heartFound: [];
  announce: [text: string, big?: boolean];
};

type Handler<K extends keyof Events> = (...args: Events[K]) => void;

class Bus {
  private map = new Map<string, Set<(...a: never[]) => void>>();

  on<K extends keyof Events>(name: K, fn: Handler<K>): () => void {
    if (!this.map.has(name)) this.map.set(name, new Set());
    this.map.get(name)!.add(fn as (...a: never[]) => void);
    return () => this.map.get(name)?.delete(fn as (...a: never[]) => void);
  }

  emit<K extends keyof Events>(name: K, ...args: Events[K]): void {
    this.map.get(name)?.forEach((fn) => (fn as Handler<K>)(...args));
  }
}

export const bus = new Bus();
