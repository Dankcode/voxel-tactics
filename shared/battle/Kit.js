import { GEAR, LEGS_FOR } from '../content/gear.js';
import { WEAPONS, ARMOR } from '../content/weapons.js';
import { CLASSES, PARTS } from '../content/units.js';
import { JEWELS, KEYSTONES, LINES, SOCKETS, clash } from '../content/jewels.js';
import { RELICS } from '../content/relics.js';
import { GEAR_SLOTS, fits, partKey } from '../content/workshop.js';
import { fitCargo, packAmmo, spaceOf } from '../inventory/Equipment.js';
import { createUnit } from './Units.js';
import { visionProfile } from './WatchSector.js';
import { armOf } from './FireControl.js';
import { perksOf } from './Perks.js';

export const WEAR = Object.freeze({
    armor: ['armor_soft', 'armor_light', 'armor_medium', 'armor_heavy', 'armor_ceramic', 'armor_steel', 'armor_eod', 'armor_exo', 'armor_ghillie', 'armor_rift', 'armor_diver', 'armor_furnace', 'armor_bark', 'armor_quilt', 'armor_bell', 'armor_mirror', 'armor_wrecker', 'armor_tectonic', 'armor_jeweller'],
    legs: ['legs_light', 'legs_cargo', 'legs_runner', 'legs_pads', 'legs_powered', 'legs_plate', 'legs_blast', 'legs_full', 'legs_magnet', 'legs_meteor'],
    helmet: ['helmet_patrol', 'helmet_heavy', 'helmet_highcut', 'helmet_visor', 'helmet_nods', 'helmet_miner', 'helmet_hood', 'helmet_hollow', 'helmet_third_eye'],
    rig: ['rig_patrol', 'rig_scout', 'rig_assault', 'rig_grenadier', 'rig_bearer', 'rig_climber', 'rig_tinker', 'rig_quarry', 'rig_bandolier'],
    backpack: ['pack_day', 'pack_hip', 'pack_raid', 'pack_frame', 'pack_medic', 'pack_radio', 'pack_icebox', 'pack_blueprints']
});
export const defaultWear = type => ({ armor: `armor_${CLASSES[type].armor}`, legs: LEGS_FOR[CLASSES[type].armor], helmet: 'helmet_patrol', rig: 'rig_patrol', backpack: 'pack_day' });
export const wearOptions = (type, slot) => [...new Set([defaultWear(type)[slot], ...WEAR[slot]])];
export const defaultSide = type => CLASSES[type].weapons.slice(1).find(id => CLASSES[type].sideOptions?.includes(id)) || null;
export const fixedArms = type => CLASSES[type].weapons.slice(1).filter(id => id !== defaultSide(type));
export const squadSkills = type => [...CLASSES[type].abilities, 'recon_scan'];

export const socketsOf = (worn, line) => Math.max(0, SOCKETS[line] + GEAR_SLOTS.reduce((n, s) => n + (GEAR[worn?.[s]]?.perk?.sockets?.[line] || 0), 0));

export function sanitizeKit(type, kit) {
    if (kit == null) return null;
    const def = CLASSES[type], bad = what => { throw Error(`Invalid kit: ${what}`); };
    if (typeof kit !== 'object' || Array.isArray(kit)) bad('shape');
    const worn = defaultWear(type), out = { worn, fits: {} };
    for (const slot of GEAR_SLOTS) if (kit.worn?.[slot] != null) { if (!wearOptions(type, slot).includes(kit.worn[slot])) bad(slot); worn[slot] = kit.worn[slot]; }
    if (kit.side != null) { if (!def.sideOptions?.includes(kit.side)) bad('second weapon'); out.side = kit.side; }
    if (kit.relic != null) { if (!Object.hasOwn(RELICS, kit.relic)) bad('artifact'); out.relic = kit.relic; }
    const list = kit.fits || {}, keys = Object.keys(list).sort();
    if (typeof list !== 'object' || keys.length > 60) bad('upgrades');
    for (const old of keys) if (list[old] != null) { const key = partKey(old, list[old]); if (typeof list[old] !== 'string' || !fits(key, list[old])) bad(`upgrade for ${key.slice(0, 40)}`); out.fits[key] = list[old]; }
    if (kit.keystone != null) { if (!Object.hasOwn(KEYSTONES, kit.keystone)) bad('keystone'); out.keystone = kit.keystone; }
    if (kit.jewels != null) {
        if (typeof kit.jewels !== 'object' || Array.isArray(kit.jewels)) bad('jewels');
        const jewels = {};
        for (const line of Object.keys(LINES)) {
            const list = kit.jewels[line]; if (list == null) continue;
            if (!Array.isArray(list) || list.length > socketsOf(worn, line) || list.some((id, i) => typeof id !== 'string' || !Object.hasOwn(JEWELS, id) || !JEWELS[id].on.includes(line) || list.slice(0, i).some(o => clash(o, id)))) bad(`${line} jewels`);
            if (list.length) jewels[line] = [...list];
        }
        if (Object.keys(jewels).length) out.jewels = jewels;
    }
    return out;
}

export function applyKit(u, kit) {
    if (!kit || u.side !== 'player') return u;
    const def = CLASSES[u.type], swap = kit.side && kit.side !== defaultSide(u.type);
    if (swap) {
        const old = defaultSide(u.type);
        u.weapons = [u.weapons[0], ...(old ? def.weapons.slice(1).filter(id => id !== old || u.weapons[0] === id) : []), kit.side].filter((id, i, all) => all.indexOf(id) === i);
    }
    const carried = new Set(u.weapons);
    u.kit = { worn: kit.worn, ...(kit.relic ? { relic: kit.relic } : {}), ...(kit.keystone ? { keystone: kit.keystone } : {}), ...(kit.jewels ? { jewels: kit.jewels } : {}), fits: Object.fromEntries(Object.entries(kit.fits).filter(([k]) => !WEAPONS[k.split('.')[0]] || carried.has(k.split('.')[0])).filter(([k]) => !RELICS[k] || k === kit.relic)) };
    u.equipment = { helmet: kit.worn.helmet, armor: kit.worn.armor, legs: kit.worn.legs, rig: kit.worn.rig, backpack: kit.worn.backpack };
    const perk = perksOf(u);
    if (RELICS[kit.relic]?.kind === 'power') u.abilities = [...u.abilities, kit.relic];
    u.abilities = [...new Set([...u.abilities, ...perk.grants])];
    const cover = { head: kit.worn.helmet, legs: kit.worn.legs };
    u.mobility = def.mobility + (ARMOR[kit.worn.armor.slice(6)]?.mobility || 0);
    for (const p of PARTS) u.parts[p].armor = Math.max(0, (GEAR[cover[p] || kit.worn.armor].protection[p] || 0) + (perk.armor[p] || 0));
    u.maxWill = Math.max(1, def.will + perk.will); u.will = u.maxWill;
    if (perk.hp) { u.maxHp = Math.max(5, u.maxHp + perk.hp); u.hp = u.maxHp; u.parts.torso.max = u.maxHp; u.parts.torso.hp = u.maxHp; }
    if (perk.startAp || perk.ap) { u.maxAp = (perk.startAp || u.maxAp) + perk.ap; u.ap = u.maxAp; }
    if (perk.aim) u.accuracy *= 1 + perk.aim;
    u.ammo = {};
    for (const id of u.weapons) { const w = armOf(u, id); if (w.ammo) u.ammo[id] = w.ammo; }
    fitCargo(u); packAmmo(u, perk.spare ? 2 : 1);
    return u;
}

export function soldierPreview(type, { primary = null, kit = null, inventory = null } = {}) {
    const u = createUnit(type, 'player', { x: 0, y: 0, z: 0 }, 'preview', { primary });
    if (inventory) { u.inventory = structuredClone(inventory); fitCargo(u); }
    return applyKit(u, kit && sanitizeKit(type, kit));
}
export const packLimit = (type, kit) => { const s = spaceOf(soldierPreview(type, { kit }), 'backpack'); return { width: Math.max(6, s.width), height: Math.max(5, s.height) }; };
export const watchOf = (u, id) => visionProfile(u, id);
