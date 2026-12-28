export const ROOF_CUT_DIST = 31;
export const MIN_CUT_DIST = 9;
export const STAIR_REACH = 3, CLEAR_HEAD = 1.3;

const JOIN = 1.5, APART = 2.3, MINOR = 0.07, stopMemo = new WeakMap();
const round = v => Math.round(v * 100) / 100;
function gather(slabs) {
    const marks = [], total = slabs.reduce((n, s) => n + s.w, 0);
    const near = (h, reach, skip = null) => marks.filter(m => m !== skip && Math.abs(m.h - h) <= reach).sort((a, b) => Math.abs(a.h - h) - Math.abs(b.h - h))[0];
    const join = (m, s) => { m.w += s.w; m.lo = Math.min(m.lo, s.lo ?? s.h); m.hi = Math.max(m.hi, s.hi ?? s.h); };
    for (const s of [...slabs].sort((a, b) => b.w - a.w || a.h - b.h)) { const m = near(s.h, JOIN); if (m) join(m, s); else marks.push({ h: s.h, lo: s.h, hi: s.h, w: s.w }); }
    for (const m of [...marks].sort((a, b) => a.w - b.w)) { const to = m.w < total * MINOR && near(m.h, APART, m); if (to) { join(to, m); marks.splice(marks.indexOf(m), 1); } }
    return marks.sort((a, b) => a.h - b.h);
}
export function floorStops(mission) {
    if (stopMemo.has(mission)) return stopMemo.get(mission);
    const open = (mission.buildings || []).filter(b => b.floors?.length > 1), slabs = (list, last) => gather(list.flatMap(b => b.floors.slice(0, last).map(h => ({ h, w: b.w * b.d }))));
    const up = slabs(open.filter(b => !b.buried && !b.within), -1), down = slabs(open.filter(b => b.buried), -1), all = [...down, ...up], street = (mission.meta?.streetDatum ?? 0) + 1.2;
    const zero = Math.max(0, up.findIndex(m => Math.abs(m.h - street) < 1.7));
    const stops = all.map((m, i) => {
        const next = all[i + 1], lid = next ? next.lo - 0.3 : Infinity, cut = Number.isFinite(lid) && lid > m.hi + 0.6 ? lid : m.hi + (next ? 0.6 : 2.9), deep = i < down.length;
        return { deep, cut: round(deep && !down[i + 1] ? Math.min(cut, Math.min(...open.filter(b => b.buried).map(b => b.floors.at(-1)))) : cut), floor: m.h, label: deep ? `Basement ${down.length > 1 ? down.length - i : ''}`.trim() : i - down.length < zero ? 'Lower level' : i - down.length === zero ? 'Ground floor' : `Floor ${i - down.length - zero + 1}` };
    });
    const list = stops.filter((s, i) => !i || s.cut > stops[i - 1].cut + 0.05); list.push({ cut: Infinity, floor: null, label: 'Roofs' });
    stopMemo.set(mission, list);
    return list;
}
const levelIn = (b, cut) => { if (!Number.isFinite(cut)) return b.storeys; let l = 0; b.floors.slice(0, -1).forEach((f, i) => { if (f < cut - 0.5) l = i; }); return l; };
const lookOf = (near, c) => near.map(b => b.buried && c > b.floors.at(-1) + 0.05 ? 'shut' : levelIn(b, c)).join();
export function sameStop(mission, cut, near = []) {
    if (!near.length || !Number.isFinite(cut)) return cut;
    const stops = floorStops(mission), low = stops.find(s => s.cut === cut)?.deep ?? stops.filter(s => s.deep).some(s => cut <= s.cut); return stops.find(s => !!s.deep === low && s.cut <= cut && lookOf(near, s.cut) === lookOf(near, cut))?.cut ?? cut;
}
export function nextStop(mission, cut, dir, near = []) {
    const list = floorStops(mission), way = dir < 0 ? list.filter(s => s.cut < cut).reverse() : list.filter(s => s.cut > cut); if (!way.length) return null;
    const look = c => lookOf(near, c), now = look(cut);
    const to = near.length ? way.find(s => look(s.cut) !== now) || (dir > 0 ? way.at(-1) : null) : way[0];
    return to && list.find(s => s.cut === sameStop(mission, to.cut, near));
}
export function floorCutLevels(mission) {
    if (mission.meta?.build) return floorStops(mission).map(s => s.cut);
    const base=mission.meta?.streetDatum??1;
    if (Number.isFinite(mission.meta?.lowestFloor)) {
        const levels = (mission.meta.cutLevels || []).filter(cut => cut > mission.meta.lowestFloor + 1 && Number.isFinite(cut));
        if (!mission.meta.interiorOnly || !levels.length) levels.push(Infinity);
        return levels;
    }
    const floors=Math.max(1,...(mission.buildings||[]).map(b=>b.storeys||1));
    return [...new Set([...(mission.meta?.cutLevels||[]).filter(Number.isFinite),...Array.from({length:floors},(_,i)=>base+3*(i+1)),Infinity])].sort((a,b)=>a-b);
}
export function zoomCutLevel(mission,distance) {
    if (mission.meta?.lab) return Infinity;
    const levels=floorCutLevels(mission).filter(z=>Number.isFinite(z)&&z>(mission.meta?.streetDatum??1));
    if(mission.meta?.interiorOnly&&levels.length&&distance>=ROOF_CUT_DIST)return levels[levels.length-1];
    if(distance>=ROOF_CUT_DIST)return Infinity;
    if(!levels.length)return Infinity;
    const t=Math.max(0,Math.min(1,(distance-MIN_CUT_DIST)/(ROOF_CUT_DIST-MIN_CUT_DIST)));
    const curved=Math.pow(t,1.15);
    const index=Math.max(0,Math.min(levels.length-1,Math.floor(curved*levels.length)));
    return levels[index];
}

export function navigationFloors(mission) {
    if (mission.meta?.build) return floorStops(mission).map(({cut,label})=>({cut,label}));
    const base=mission.meta?.streetDatum??1;
    return floorCutLevels(mission).map(cut=>({cut,label:mission.meta?.floorNames?.[cut] || (!Number.isFinite(cut) ? 'Roof' : cut <= base ? 'Lower street' : `Floor ${Math.round((cut-base)/3)}`)}));
}

export function unitCutLevel(mission,{x,y,z}) {
    const base=mission.meta?.streetDatum??1,levels=floorCutLevels(mission);
    if (mission.meta?.lab) return levels.find(l => l > z + 1) ?? Infinity;
    const inside=(mission.buildings||[]).some(b=>x>=b.x0&&x<b.x0+b.w&&y>=b.y0&&y<b.y0+b.d);
    if (mission.meta?.build && !inside) return null;
    if (mission.meta?.build) return levels.find(l => l > z + 1 + CLEAR_HEAD) ?? Infinity;
    const isUnderground = z <= 1 || !!mission.meta?.underground?.cells?.some(c => c.x === x && c.y === y);
    if(z<base && isUnderground)return levels.includes(base)?base:levels.find(l=>l>z+1)??Infinity;
    if(!inside&&z<=base)return null;
    return levels.find(l=>l>z+1)??Infinity;
}
