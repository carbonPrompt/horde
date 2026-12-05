// 0.73: the tile kinds and what can be walked, on their own (no imports), so the field worker can use them
// without bundling the map generator and the city data. map.ts re-exports them.
export const ROAD = 0, BUILDING = 1, PARK = 2, WATER = 3, BRIDGE = 4;
export function walkable(t: number) {
  return t === ROAD || t === PARK || t === BRIDGE;
}
