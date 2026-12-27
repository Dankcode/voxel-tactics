import { alive } from '../../../shared/battle/Units.js';

export function toolTeardown(prev, next, { panelOpen = false, locked = false } = {}) {
    const prevKind = prev?.kind || 'move', nextKind = next?.kind || 'move';
    return {

        closePanel: panelOpen && !next?.keepPanel,
        releaseLock: locked && nextKind !== 'shoot',
        endAimCamera: prevKind === 'shoot' && nextKind !== 'shoot',
        clearOverlays: true
    };
}

export function autoEndReady(battle, controllable = () => true) {
    if (!battle || battle.outcome || battle.activeSide !== 'player') return false;
    const mine = battle.unitsOf('player').filter(u => alive(u) && !u.extracted && controllable(u));
    if (!mine.length) return false;
    return mine.every(u => u.overwatch || (u.ap + (u.moveOnlyAp || 0)) <= 0);
}

export function migrateSettings(o, store = globalThis.localStorage){
    if(!o||typeof o!=='object')return{};
    const had2d = o.characterMode === '2d';
    const version=o.settingsVersion||0,next={...o,...(version<15?{autoEndTurn:true}:{}),settingsVersion:16};
    delete next.aimAssist;
    if ('characterMode' in next) delete next.characterMode;
    if(version!==16||'aimAssist' in o||had2d)try{store?.setItem('tactics-settings',JSON.stringify(next));}catch{}
    return next;
}
