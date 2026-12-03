import { alive } from '../../../shared/battle/Units.js';
import { peekCells } from '../../../shared/battle/Peek.js';

export function toolTeardown(prev, next, { panelOpen = false, locked = false } = {}) {
    const prevKind = prev?.kind || 'move', nextKind = next?.kind || 'move';
    return {

        closePanel: panelOpen && !next?.keepPanel,
        releaseLock: locked && nextKind !== 'shoot',
        endAimCamera: prevKind === 'shoot' && nextKind !== 'shoot',
        resetPeek: true,
        clearOverlays: true
    };
}

export function autoEndReady(battle, controllable = () => true) {
    if (!battle || battle.outcome || battle.activeSide !== 'player') return false;
    const mine = battle.unitsOf('player').filter(u => alive(u) && !u.extracted && controllable(u));
    if (!mine.length) return false;
    return mine.every(u => u.overwatch || (u.ap + (u.moveOnlyAp || 0)) <= 0);
}

const KEY_DIR = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0] };

export function peekStep(battle, u, current, key, forward) {
    const k = KEY_DIR[key]; if (!k) return undefined;
    const fl = Math.hypot(forward.x, forward.y) || 1, fx = forward.x / fl, fy = forward.y / fl;

    const rx = -fy, ry = fx;
    const wx = fx * k[1] + rx * k[0], wy = fy * k[1] + ry * k[0];
    const ang = Math.atan2(wy, wx), oct = Math.round(ang / (Math.PI / 4));
    const order = [oct, oct - 1, oct + 1];
    const cells = peekCells(battle, u);
    for (const o of order) {
        const a = o * Math.PI / 4, dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a));
        const c = cells.find(q => q.x === current.x + dx && q.y === current.y + dy && q.z === current.z);
        if (c) return c;
    }
    return undefined;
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
