export const CELL = 1;
export const STOREY = 3;
export const BAY = 2;
export const LOT = 8;
export const BLOCK = 16;
export const MAX_STOREYS = 4;

export const bayCells = bays => bays * BAY + 1;

export const cellsToBays = cells => (cells - 1) / BAY;

export function oddAtLeast(cells, min = 7) { const n = Math.max(min, Math.round(cells)); return n % 2 ? n : n + 1; }

export const lotSpan = cells => Math.min(64, Math.ceil(cells / LOT) * LOT);
export const storeyZ = (datum, storey) => datum + STOREY * storey;
