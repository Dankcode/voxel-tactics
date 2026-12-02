import { materialById } from '../voxel/Materials.js';
import { alive } from './Units.js';
import { tagMissionBuildings, buildingAt, nearestBuilding } from '../mission/BuildingTags.js';
import { playerLabel } from '../session/Scenarios.js';

export const MARK_COLORS=Object.freeze({red:0xff4949,blue:0x4c9cff,green:0x56ef93});
export function validateMark(b,u,i){
    if(u.side!=='player'||!Object.hasOwn(MARK_COLORS,i.color))return 'bad_intent';
    let p=i.at;
    if(i.targetId!==undefined&&i.targetId!==null){
        const t=b.unit(i.targetId);
        if(!t||!alive(t)||t.side===u.side||!b.visibleTo(u.side).has(t.id))return 'no_target';
        p=p||{x:t.x,y:t.y,z:t.z};
    }
    if(!p||![p.x,p.y,p.z].every(Number.isInteger)||!b.store.inBounds(p.x,p.y,p.z)||!b.store.isSolid(p.x,p.y,p.z))return 'bad_intent';
    return null;
}
export function putMark(b,u,i){
    const owner=u.owner;
    const explicitEnemy=i.targetId?b.unit(i.targetId):null;
    const at=i.at||(explicitEnemy?{x:explicitEnemy.x,y:explicitEnemy.y,z:explicitEnemy.z}:null);
    const occ=!explicitEnemy&&at?b.occupant(at.x,at.y,at.z):null;
    const enemy=explicitEnemy||(occ&&alive(occ)&&occ.side!==u.side&&b.visibleTo('player').has(occ.id)?occ:null);
    const existing=b.markers.find(m=>m.owner===owner&&m.source==='manual'&&m.x===at.x&&m.y===at.y&&m.z===at.z&&m.color===i.color);
    if(existing){b.markers=b.markers.filter(m=>m!==existing);b.emit({t:'marker',action:'remove',id:existing.id});return;}
    const own=b.markers.filter(m=>m.owner===owner&&m.source==='manual');if(own.length>=12)b.markers=b.markers.filter(m=>m!==own[0]);
    const m={id:`mark-${b.seq+1}`,owner,source:'manual',color:i.color,x:at.x,y:at.y,z:at.z,...(enemy?{targetId:enemy.id}:{})};
    b.markers.push(m);b.emit({t:'marker',action:'put',marker:{...m}});
}

/**
 * Format a concise chatlog observation for a placed manual marker:
 * either "Player N marked an enemy" or "Player N marked a spot in/near <Building>".
 */
export function formatMarkerChat(mission, marker, battle = null) {
    const actor = playerLabel(marker?.owner);
    const occ = battle?.occupant?.(marker.x, marker.y, marker.z);
    const hasEnemy = !!(marker?.targetId || (occ && alive(occ) && occ.side === 'enemy' && battle.visibleTo?.('player')?.has?.(occ.id)));
    if (hasEnemy) {
        return {
            kind: 'intel',
            prefix: `${actor} marked `,
            tag: 'an enemy',
            suffix: '',
            text: `${actor} marked an enemy`,
            location: { x: marker.x, y: marker.y, z: marker.z, phrase: 'marked enemy', estimated: false }
        };
    }
    tagMissionBuildings(mission);
    const b = buildingAt(mission, marker.x, marker.y);
    if (b) {
        return {
            kind: 'intel',
            prefix: `${actor} marked a spot in `,
            tag: b.tag,
            suffix: '',
            text: `${actor} marked a spot in ${b.tag}`,
            location: { x: marker.x, y: marker.y, z: marker.z, buildingId: b.id, tag: b.tag, phrase: b.tag, estimated: false }
        };
    }
    const near = nearestBuilding(mission, marker.x, marker.y, 5);
    if (near) {
        return {
            kind: 'intel',
            prefix: `${actor} marked a spot near `,
            tag: near.tag,
            suffix: '',
            text: `${actor} marked a spot near ${near.tag}`,
            location: { x: marker.x, y: marker.y, z: marker.z, buildingId: near.id, tag: near.tag, phrase: near.tag, estimated: false }
        };
    }
    return {
        kind: 'intel',
        prefix: null,
        tag: null,
        suffix: '',
        text: `${actor} marked a spot`,
        location: { x: marker.x, y: marker.y, z: marker.z, phrase: 'marked spot', estimated: false }
    };
}
export function settleMarks(b){
    for(const m of [...b.markers]){
        if(b.store.isSolid(m.x,m.y,m.z)&&!materialById(b.store.get(m.x,m.y,m.z)).liquid)continue;
        let z=m.z-1;while(z>=0&&(!b.store.isSolid(m.x,m.y,z)||materialById(b.store.get(m.x,m.y,z)).liquid))z--;
        if(z<0){b.markers=b.markers.filter(o=>o!==m);b.emit({t:'marker',action:'remove',id:m.id});}
        else{m.z=z;b.emit({t:'marker',action:'fall',marker:{...m}});}
    }
}
export function sensorMarks(b,source,contacts,owner='team'){
    for(const c of contacts){const id=`sensor-${source}-${c.enemyId}`;let m=b.markers.find(m=>m.id===id);if(!m){m={id,source:'sensor',sensor:source,owner,color:'red'};b.markers.push(m);}Object.assign(m,{x:c.x,y:c.y,z:c.z,round:c.round});}
    settleMarks(b);
}
