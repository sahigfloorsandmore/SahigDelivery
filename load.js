// What fits in the truck. Plain arithmetic, shared by the 3D scene and the load planner. Sizes in metres.
export const BOX = { l: 4.4, w: 2.1, h: 2.1 };     // inside of the example truck, about 14.5 ft long
export const ITEMS = {
  carton: { name: 'Boxes', one: 'box', many: 'boxes', add: 5, size: [0.5, 0.42, 0.42] },
  sofa: { name: 'Sofa', one: 'sofa', many: 'sofas', size: [2.0, 0.82, 0.9] },
  mattress: { name: 'Mattress', one: 'mattress', many: 'mattresses', size: [2.0, 1.45, 0.26] },
  dresser: { name: 'Dresser', one: 'dresser', many: 'dressers', size: [1.2, 0.86, 0.5] },
  fridge: { name: 'Fridge', one: 'fridge', many: 'fridges', size: [0.78, 1.74, 0.76] },
  table: { name: 'Table', one: 'table', many: 'tables', size: [1.4, 0.82, 0.46] },
  bag: { name: 'Garbage bags', one: 'garbage bag', many: 'garbage bags', add: 5, size: [0.58, 0.5, 0.52] },
  wood: { name: 'Scrap wood', one: 'pile of scrap wood', many: 'piles of scrap wood', size: [1.8, 0.4, 0.6] },
};
const G = 0.1, NX = Math.floor(BOX.l / G), NZ = Math.floor(BOX.w / G);
// Big things go in first, against the cab; small things fill the gaps on top. Returns one place per item, or null when it needs another trip.
export function pack(types) {
  const top = new Float32Array(NX * NZ);
  const order = types.map((t, i) => ({ t, i, v: ITEMS[t].size[1] > 1 ? 9 : ITEMS[t].size.reduce((a, b) => a * b) })).sort((a, b) => b.v - a.v || a.i - b.i);
  const out = Array(types.length).fill(null); let used = 0, all = 0;
  for (const { t, i } of order) {
    const [l, h, w] = ITEMS[t].size; let best = null; all += l * h * w;
    for (const turn of l > 1.3 || l === w ? [0] : [0, 1]) {
      const a = Math.ceil((turn ? w : l) / G - 0.01), b = Math.ceil((turn ? l : w) / G - 0.01);
      for (let x = 0; x + a <= NX; x++) for (let z = 0; z + b <= NZ; z++) {
        let lo = 9, hi = 0;
        for (let p = x; p < x + a; p++) for (let q = z; q < z + b; q++) { const y = top[p * NZ + q]; if (y < lo) lo = y; if (y > hi) hi = y; }
        if (hi - lo > 0.12 || hi + h > BOX.h) continue;
        const score = x + a + hi * 4 + z * 0.02;
        if (!best || score < best.score) best = { score, x, z, a, b, y: hi, turn };
      }
    }
    if (!best) continue;
    for (let p = best.x; p < best.x + best.a; p++) for (let q = best.z; q < best.z + best.b; q++) top[p * NZ + q] = best.y + h;
    out[i] = { x: BOX.l - (best.x + best.a / 2) * G, y: best.y, z: (best.z + best.b / 2) * G - BOX.w / 2, turn: best.turn }; used += l * h * w;
  }
  return { places: out, left: out.filter(p => !p).length, full: Math.min(1, all / (BOX.l * BOX.w * BOX.h * 0.72)) };
}
