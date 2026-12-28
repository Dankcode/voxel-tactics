import { initializeEquipment, fitCargo, loadPenalty, gearMove } from '../inventory/Equipment.js';
import { packItems } from '../inventory/Inventory.js';

import { CLASSES, ENEMIES, PARTS, BODY } from '../content/units.js';
import { ARMOR, WEAPONS, THROWABLES } from '../content/weapons.js';
import { STATUS_DEFS } from '../elements/Elements.js';
import { B } from '../content/balance.js';
import { perksOf } from './Perks.js';
import { bandOf } from '../content/factions.js';

export const FACINGS = Object.freeze(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
export const FACING_VEC = Object.freeze({ n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] });

export function facingToward(dx, dy) {
    if (!dx && !dy) return 's';
    const a = Math.atan2(dy, dx);
    const i = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
    return ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'][i];
}

export function createUnit(typeId, side, pos, id, overrides = {}) {
    const def = CLASSES[typeId] || ENEMIES[typeId];
    if (!def) throw new Error(`unknown unit type ${typeId}`);
    const armor = ARMOR[def.armor] || ARMOR.light;
    const parts = {};
    for (const p of PARTS) {
        const max = Math.max(1, Math.round(def.hp * BODY[p].share));
        parts[p] = { hp: max, max, armor: armor[p] || 0, disabled: false };
    }
    const primary = overrides.primary && def.primaryOptions?.includes(overrides.primary) ? overrides.primary : null;
    const weapons = primary ? [primary, ...def.weapons.slice(1).filter(w => w !== primary)] : def.weapons.slice();
    const ammo = {};
    for (const w of weapons) if (WEAPONS[w]?.ammo) ammo[w] = WEAPONS[w].ammo;
    const unit = {
        id, type: typeId, name: overrides.name || def.name, art: def.art, side, owner: overrides.owner || side,
        x: pos.x, y: pos.y, z: pos.z, facing: overrides.facing || (side === 'player' ? 'n' : 's'),
        hp: def.hp, maxHp: def.hp, parts, accuracy: def.accuracy, mobility: def.mobility + (armor.mobility || 0),
        ap: B.apPerTurn, maxAp: B.apPerTurn, moveOnlyAp: 0, will: def.will, maxWill: def.will, stress: 0,
        weapons, weapon: weapons[0], ammo, items: { ...def.items }, inventory:packItems(def.items), abilities: def.abilities.slice(),
        statuses: [], overwatch: null, reactionsLeft: 1, recoilHeat: 0, alerted: side === 'player', group: overrides.group ?? null,
        down: false, dead: false, formationId: null, buffs: {}, stats: { shots: 0, hits: 0, damage: 0, kills: 0 },
        ...(side === 'enemy' && ENEMIES[typeId] ? { band: bandOf(typeId) } : {}),
        ...overrides.extra
    };
    initializeEquipment(unit,def);
    if (side === 'player' && !def.drone) fitCargo(unit);

    if (def.drone) {
        unit.drone = true; unit.equipment = {}; unit.rigInventory = []; unit.pocketInventory = []; unit.inventory = [];
        if (def.armor === 'drone') for (const p of PARTS) unit.parts[p].armor = 0;
    }
    return unit;
}

export const alive = u => !u.dead && !u.down && !u.extracted;
export const foes = (a, b) => a.side !== b.side || (a.side === 'enemy' && !!a.band && !!b.band && a.band !== b.band);
export const hasStatus = (u, id) => u.statuses.some(s => s.id === id);
export function addStatus(u, id, rounds) {
    const def = STATUS_DEFS[id]; if (!def) return null;
    for (const r of def.removes || []) u.statuses = u.statuses.filter(s => s.id !== r);
    if (id === 'burning' && hasStatus(u, 'wet')) return null;
    const cur = u.statuses.find(s => s.id === id);
    if (cur) { cur.rounds = Math.max(cur.rounds, rounds ?? def.rounds); cur.stacks = Math.min(def.maxStacks || 1, (cur.stacks || 1) + 1); return cur; }
    const s = { id, rounds: rounds ?? def.rounds, stacks: 1 };
    u.statuses.push(s);
    return s;
}
export function removeStatus(u, id) { u.statuses = u.statuses.filter(s => s.id !== id); }

export function accuracyMult(u) {
    let m = u.accuracy;
    const arms = ['armL', 'armR'].filter(p => u.parts[p].disabled).length;
    if (arms === 1) m *= 0.75; else if (arms === 2) m *= 0.5;
    if (u.parts.head.disabled) m *= 0.8;
    if (hasStatus(u, 'suppressed')) m *= STATUS_DEFS.suppressed.accuracyMult;
    if (hasStatus(u, 'staggered')) m *= STATUS_DEFS.staggered.accuracyMult;
    if (hasStatus(u, 'shaken')) m *= STATUS_DEFS.shaken.accuracyMult;
    if (u.stress >= 75) m *= 0.9;
    return m;
}
export function mobilityPerAp(u, formationPenalty = 0) {

    let m = ((u.mobility + gearMove(u)) * B.moveScale + formationPenalty)*(1-loadPenalty(u));
    if (u.parts.legs.disabled) m *= perksOf(u).splinted ? 0.85 : 0.5;
    if (hasStatus(u, 'frozen')) return 0;
    const chill = u.statuses?.find(s => s.id === 'chilled');
    if (chill) m *= Math.max(0.2, 1 - B.chillMobility * (chill.stacks || 1));
    return Math.max(0.5, m);
}
export function partArmor(u, part) { return u.parts[part].armor + (hasStatus(u, 'braced') ? STATUS_DEFS.braced.armorBonus : 0); }
export function weaponOf(u, id = u.weapon) { return WEAPONS[id]; }
export function throwableOf(id) { return THROWABLES[id]; }

const held = u => u.at && u.at.x === u.x && u.at.y === u.y && u.at.z === u.z ? u.at : null;
export const standX = u => u.x + 0.5 + (held(u)?.ox || 0);
export const standY = u => u.y + 0.5 + (held(u)?.oy || 0);
export const feet = u => ({ x: standX(u), y: standY(u), h: u.z + 1 });
export const EYE = 1.55, SHOULDER = 1.35, CHEST = 1.05;
