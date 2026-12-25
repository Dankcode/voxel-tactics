import { groundDrop, renderFor } from './RenderTable.js';
import { ensureMapSurface } from '../../../shared/world/MapSurface.js';

let store = null;
export function setGroundStore(s) { store = s; }
export const onShapes = () => !!store?.heightAt;
const terrainDropOf = key => renderFor(key === 'road_slope' ? 'asphalt' : key === 'cobble_slope' ? 'cobble' : key).drop || 0;
export function surfaceHeightAt(wx, wy, z) {
    if (store?.heightAt) return store.heightAt(wx, wy, z);
    const zi = Math.round(z);
    if (!store) return zi + 1;
    const ix = Math.max(0, Math.min(store.width - 1, Math.floor(wx)));
    const iy = Math.max(0, Math.min(store.depth - 1, Math.floor(wy)));
    if (store.isSolid(ix, iy, zi + 1)) return z + 1;
    const surface = ensureMapSurface(store);
    if (surface?.isTerrainCell(ix, iy, zi)) return surface.heightAt(wx, wy, zi, terrainDropOf);
    return z + 1 - groundDrop(store, ix, iy, zi);
}
const LIQUID_LIFT = 0.13;
export function overlayHeightAt(wx, wy, z) {
    if (store?.heightAt) return store.heightAt(wx, wy, z) + (store.wades?.(wx, wy, z) ? LIQUID_LIFT : 0);
    const zi = Math.round(z);
    if (!store) return zi + 1;
    const ix = Math.max(0, Math.min(store.width - 1, Math.floor(wx)));
    const iy = Math.max(0, Math.min(store.depth - 1, Math.floor(wy)));
    if (store.isSolid(ix, iy, zi + 1)) return z + 1;
    const surface = ensureMapSurface(store);
    if (surface?.isTerrainCell(ix, iy, zi)) return surface.heightAt(wx, wy, zi, key => Math.min(0.18, terrainDropOf(key)));
    return z + 1 - Math.min(0.18, groundDrop(store, ix, iy, zi));
}
export function surfaceY(x, y, z) {
    return surfaceHeightAt(x, y, z);
}
export const dropAt = (x, y, z, max = Infinity) => (store && !store.heightAt ? Math.min(max, groundDrop(store, Math.round(x), Math.round(y), Math.round(z))) : 0);
export const overlayDropAt = (x, y, z) => (store?.wades?.(x + 0.5, y + 0.5, z) ? -LIQUID_LIFT : dropAt(x, y, z, 0.18));
