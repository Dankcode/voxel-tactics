export const OBJECTIVE_KINDS = Object.freeze(['eliminate', 'extract', 'recover', 'hold']);

export function createObjective(spec = {}) {
    const kind = OBJECTIVE_KINDS.includes(spec.kind) ? spec.kind : 'eliminate';
    return {
        kind, text: spec.text || '', zone: spec.zone ? { ...spec.zone } : null,
        item: spec.item ? { label: 'Package', ...spec.item, carrier: null, secured: false } : null,
        rounds: spec.rounds ?? 3, held: 0, needed: spec.needed ?? 1, turns: spec.turns ?? null,
        extracted: [], failed: false, ...(spec.read ? { read: spec.read } : {})
    };
}

export function inZone(zone, p) {
    if (!zone || !p) return false;
    if (p.x < zone.x0 || p.x > zone.x1 || p.y < zone.y0 || p.y > zone.y1) return false;
    return zone.z == null || Math.abs(p.z - zone.z) <= (zone.dz ?? 1);
}

export const extractionOpen = o => !!o.zone && !o.read && (o.kind === 'extract' || o.kind === 'recover');

export function objectiveStatus(o, unitName = id => id) {
    switch (o.kind) {
        case 'extract': return `Extracted ${o.extracted.length}${o.needed > 1 ? ` / ${o.needed} needed` : ''}`;
        case 'recover': if (o.read && o.item.carrier && !o.item.secured) return `${o.item.label}: with ${unitName(o.item.carrier)} — read ${o.held} / ${o.read} rounds at the heart`; return o.item.secured ? `${o.item.label} secured` : o.item.carrier ? `${o.item.label}: carried by ${unitName(o.item.carrier)}${o.zone ? ' — get to extraction' : ''}` : `${o.item.label}: not recovered`;
        case 'hold': return `Held ${o.held} / ${o.rounds} rounds`;
        default: return 'Eliminate all hostiles';
    }
}

export function objectiveGoal(o) {
    if (o.kind === 'recover' && !o.item.carrier && !o.item.secured) return { x: o.item.x, y: o.item.y, z: o.item.z };
    if (o.zone && (o.kind === 'extract' || o.kind === 'hold' || (o.kind === 'recover' && o.item.carrier))) {
        return { x: Math.round((o.zone.x0 + o.zone.x1) / 2), y: Math.round((o.zone.y0 + o.zone.y1) / 2), z: o.zone.z ?? null };
    }
    return null;
}
