export const ERAS = Object.freeze(['modern', 'old']);

export function buildingEra(spec = {}, fallback = 'modern') {
    if (ERAS.includes(spec.era)) return spec.era;
    if (spec.rounded === false) return 'old';
    if (spec.rounded === true) return 'modern';
    return fallback;
}

export function roundedBuilding(spec={}) { return spec.edgeStyle==='curved' || (spec.edgeStyle!=='square' && spec.rounded===true); }

export function markBuildingEdges(store, { x0, y0, w, d }, era) {
    if (era !== 'old') return;
    for(const key of store.curveCells?.keys()||[]){const [x,y]=key.split(',').map(Number);if(x>=x0&&y>=y0&&x<x0+w&&y<y0+d)store.curveCells.delete(key);}
    for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) store.squareCorners.add(`${x},${y}`);
}

export function straightCells(store) {
    const set = store.squareCorners;
    if (!set?.size) return () => false;
    let g = store._straightGrid;
    if (!g || g.size !== set.size || g.width !== store.width) {
        const grid = new Uint8Array(store.width * store.depth);
        for (const k of set) { const i = k.indexOf(','), x = +k.slice(0, i), y = +k.slice(i + 1); if (x >= 0 && y >= 0 && x < store.width && y < store.depth) grid[x + y * store.width] = 1; }
        g = store._straightGrid = { grid, size: set.size, width: store.width };
    }
    const { grid } = g, W = store.width, D = store.depth;
    return (x, y) => x >= 0 && y >= 0 && x < W && y < D && grid[x + y * W] === 1;
}
