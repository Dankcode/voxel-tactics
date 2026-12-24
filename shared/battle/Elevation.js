import { B } from '../content/balance.js';

export const HIGH_GROUND = 2;
export const elevationEdge = (a, b) => (a.z - b.z >= HIGH_GROUND ? 1 : b.z - a.z >= HIGH_GROUND ? -1 : 0);
export const sightRangeOf = (a, b) => B.sightRange + Math.min(B.heightSightMax, Math.max(0, a.z - b.z) * B.heightSightPerMetre);
export const isSquare = (store, t) => !!t && Number.isInteger(t.x) && Number.isInteger(t.y) && (store.build ? Number.isFinite(t.z) : Number.isInteger(t.z));
