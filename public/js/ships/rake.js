// How far the stem of a ship leans out over the water, as a part of her length. The foam at the bow starts behind it.
const LEAN = { zumwalt: 0, ford: 0.07, nimitz: 0.07, kuznetsov: 0.09, independence: 0.13 }, SHARP = new Set(['burke', 'tico', 'spruance', 'perry', 'freedom', 'kirov', 'slava', 'sovremenny', 'udaloy', 'gorshkov', 'krivak', 'stereg', 'tarantul']);
export const rakeOf = (k) => LEAN[k] ?? (SHARP.has(k) ? 0.105 : 0.035);

/** How far a ship leans out of her turn: the faster she goes and the harder she turns, the more */
export const heelOf = (o) => Math.max(-0.1, Math.min(0.1, (o.w || 0) * (o.sp || 0) * 0.07)) * (1 - (o.sink || 0));
