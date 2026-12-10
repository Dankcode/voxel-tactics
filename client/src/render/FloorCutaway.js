export const ROOF_CUT_DIST = 31;
export const MIN_CUT_DIST = 9;

export function floorCutLevels(mission) {
    const base=mission.meta?.streetDatum??1;
    const floors=Math.max(1,...(mission.buildings||[]).map(b=>b.storeys||1));
    return [...new Set([...(mission.meta?.cutLevels||[]).filter(Number.isFinite),...Array.from({length:floors},(_,i)=>base+3*(i+1)),Infinity])].sort((a,b)=>a-b);
}
export function zoomCutLevel(mission,distance) {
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
    const base=mission.meta?.streetDatum??1;
    return floorCutLevels(mission).map(cut=>({cut,label:Number.isFinite(cut)?mission.meta?.floorNames?.[cut]||(cut<=base?'Lower street':`Floor ${Math.round((cut-base)/3)}`):'Roof'}));
}

export function unitCutLevel(mission,{x,y,z}) {
    const base=mission.meta?.streetDatum??1,levels=floorCutLevels(mission);
    const inside=(mission.buildings||[]).some(b=>x>=b.x0&&x<b.x0+b.w&&y>=b.y0&&y<b.y0+b.d);
    const isUnderground = z <= 1 || !!mission.meta?.underground?.cells?.some(c => c.x === x && c.y === y);
    if(z<base && isUnderground)return levels.includes(base)?base:levels.find(l=>l>z+1)??Infinity;
    if(!inside&&z<=base)return null;
    return levels.find(l=>l>z+1)??Infinity;
}
