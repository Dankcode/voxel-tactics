import { GEAR } from '../content/gear.js';
import { hasStatus, removeStatus } from './Units.js';
import { perksOf } from './Perks.js';

const wholePlate = u => Math.max(u.parts.torso.armor, (GEAR[u.equipment?.armor]?.protection?.torso || 0) + (perksOf(u).armor.torso || 0));
const needs = {
    mends: u => Object.values(u.parts).some(p => p.disabled),
    patches: u => u.parts.torso.armor < wholePlate(u),
    rush: (u, item) => !u.buffs?.rushed && u.hp > item.hurts,
    soothes: u => u.stress > 0,
    stops: (u, item) => item.stops.some(id => hasStatus(u, id)),
    heal: u => u.hp < u.maxHp
};
export const gadgetHelps = (u, item) => Object.keys(needs).some(k => item[k] && needs[k](u, item));

export function useGadget(b, u, target, item) {
    const torso = target.parts.torso;
    if (item.mends) for (const [part, p] of Object.entries(target.parts)) if (p.disabled) { p.disabled = false; p.hp = Math.max(1, Math.ceil(p.max / 2)); b.emit({ t: 'mended', unitId: target.id, part }); }
    if (item.patches) { torso.armor = Math.min(wholePlate(target), torso.armor + item.patches); b.emit({ t: 'fixed', unitId: target.id, itemId: item.id, armor: torso.armor }); }
    if (item.rush) {
        target.buffs = { ...target.buffs, rushed: true }; target.ap += item.rush; target.hp -= item.hurts; torso.hp = Math.max(1, Math.min(torso.hp, target.hp));
        b.emit({ t: 'fixed', unitId: target.id, itemId: item.id, ap: target.ap, hp: target.hp });
    }
    if (item.soothes) target.stress = Math.max(0, target.stress - item.soothes);
    for (const id of item.stops || []) removeStatus(target, id);
    if (item.stops && !item.heal) b.emit({ t: 'fixed', unitId: target.id, itemId: item.id, stress: target.stress });
    if (item.heal) {
        const amount = Math.min(Math.max(1, item.heal + perksOf(u).heal), target.maxHp - target.hp);
        target.hp += amount; if (!torso.disabled) torso.hp = Math.min(torso.max, torso.hp + amount);
        removeStatus(target, 'bleeding');
        b.emit({ t: 'heal', unitId: target.id, sourceId: u.id, itemId: item.id, amount });
    }
}
