import { MAT, AIR, MATERIALS, materialById } from '../voxel/Materials.js';
import { destroyVoxel, damageBand } from '../voxel/Destruction.js';

export const ELEMENT_IDS = Object.freeze(['pyro', 'hydro', 'cryo', 'anemo', 'geo']);
export const ELEMENT_COLORS = Object.freeze({ pyro: '#ff7a3d', hydro: '#4fc3f7', cryo: '#bfefff', anemo: '#b7f5c9', geo: '#e0c28a', physical: '#ffffff' });

export function combineSurface(current, incoming) {
    if (!current) return incoming;
    if (incoming === 'burning' && current === 'wet') return null;
    if (incoming === 'burning' && current === 'frozen') return 'wet';
    if (incoming === 'frozen' && current === 'burning') return 'wet';
    if (incoming === 'wet' && current === 'burning') return null;
    if (incoming === 'frozen' && current !== 'wet') return current;
    return incoming;
}

export const STATUS_DEFS = Object.freeze({
    burning: { rounds: 2, dotPerRound: 3, removes: [], tags: ['fire'] },
    wet: { rounds: 2, removes: ['burning'], tags: ['water'] },
    chilled: { rounds: 2, maxStacks: 2, tags: ['cold'] },
    poisoned: { rounds: 3, dotPerRound: 2, tags: ['toxin'] },
    frozen: { rounds: 1, rooted: true, apPenalty: -2, tags: ['cold'] },
    stunned: { rounds: 1, apPenalty: -2, tags: ['concussion'] },
    bleeding: { rounds: 3, dotPerRound: 2, tags: ['wound'] },
    suppressed: { rounds: 1, accuracyMult: 0.6, tags: ['fear'] },
    braced: { rounds: 1, armorBonus: 2, tags: ['buff'] },
    staggered: { rounds: 1, accuracyMult: 0.8, untilOwnTurn: true, tags: ['move'] },
    shaken: { name: 'Shaken', rounds: 1, accuracyMult: 0.88, tags: ['concussion'] },
    floored: { name: 'Knocked down', rounds: 1, apPenalty: -1, untilOwnTurn: true, noReaction: true, tags: ['concussion'] },
    surprised: { rounds: 1, apPenalty: -1, noReaction: true, tags: ['breach'] },
    marked: { rounds: 2, spreadMult: 0.78, damageBonus: 2, tags: ['debuff'] },
    panicked: { rounds: 1, apMult: 0.5, noAbilities: true, tags: ['stress'] }
});

const key = (x, y, z) => `${x},${y},${z}`;
const parse = k => k.split(',').map(Number);
const at3 = k => { const [x, y, z] = parse(k); return { x, y, z }; };
const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export class ElementField {
    constructor(store, { canBurn = null } = {}) {
        this.store = store;
        this.canBurn = canBurn;
        this.surfaces = new Map();
        this.fires = new Map();
        this.smoke = new Map();
    }
    surfaceAt(x, y, z) { return this.surfaces.get(key(x, y, z))?.effect || null; }
    isSmoke(x, y, z) { return this.smoke.has(key(Math.floor(x), Math.floor(y), Math.floor(z))); }
    smokeBetween(a, b) {
        const L = Math.hypot(b.x - a.x, b.y - a.y, b.h - a.h), n = Math.ceil(L / 0.4);
        for (let i = 1; i < n; i++) { const t = i / n; if (this.isSmoke(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.h + (b.h - a.h) * t)) return true; }
        return false;
    }
    isBurning(x, y, z) { return this.fires.has(key(x, y, z)); }

    setSurface(x, y, z, effect, rounds = 2) {
        const k = key(x, y, z), cur = this.surfaces.get(k)?.effect || null;
        const next = combineSurface(cur, effect);
        if (next) this.surfaces.set(k, { effect: next, rounds }); else this.surfaces.delete(k);
        return next;
    }
    ignite(x, y, z, rounds = 3) {
        const m = materialById(this.store.get(x, y, z));
        if (!m.flammable || (this.canBurn && !this.canBurn(x, y, z))) return false;
        const k = key(x, y, z);
        if (this.surfaces.get(k)?.effect === 'wet') return false;
        this.fires.set(k, Math.max(rounds, this.fires.get(k) || 0));
        return true;
    }
    extinguish(x, y, z) { return this.fires.delete(key(x, y, z)); }
    addSmoke(cx, cy, cz, radius = 2, rounds = 2) {
        const out = [];
        for (let z = cz; z <= cz + 2; z++) for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
            if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius + 0.5) continue;
            if (this.store.get(x, y, z) !== AIR) continue;
            this.smoke.set(key(x, y, z), rounds); out.push([x, y, z]);
        }
        return out;
    }

    applyBuilt(element, cx, cy, ch, radius) {
        const store = this.store, changes = [], R = Math.ceil(radius) + 1, r2 = radius * radius + 0.75;
        for (let y = Math.floor(cy) - R; y <= Math.floor(cy) + R; y++) for (let x = Math.floor(cx) - R; x <= Math.floor(cx) + R; x++) for (const s of store.surfaces(x, y)) {
            if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + (s.z + 1 - ch) ** 2 > r2) continue;
            const wet = MATERIALS[store.parts[s.part].material].liquid; let e = null;
            if (element === 'pyro' && !wet) e = 'burning'; else if (element === 'hydro' && !wet) e = 'wet'; else if (element === 'cryo' && (wet || this.surfaceAt(x, y, s.z) === 'wet')) e = 'frozen';
            if (e) changes.push({ t: 'surface', x, y, z: s.z, effect: this.setSurface(x, y, s.z, e, e === 'burning' ? 2 : 3) });
        }
        for (const [x, y, z, , p] of store.blastCells({ x: cx, y: cy, h: ch, radius })) {
            const [a, b, c] = store.handle(p); void x; void y; void z;
            if (element === 'pyro' && MATERIALS[p.material].flammable && this.ignite(a, b, c)) changes.push({ t: 'ignite', x: a, y: b, z: c });
            if ((element === 'hydro' || element === 'cryo') && this.extinguish(a, b, c)) changes.push({ t: 'extinguish', x: a, y: b, z: c });
        }
        if (element === 'hydro' || element === 'cryo' || element === 'anemo') for (const k of [...this.fires.keys()]) {
            const [x, y, z] = parse(k); if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + (z + 0.5 - ch) ** 2 > r2) continue;
            if (element !== 'anemo') { this.fires.delete(k); changes.push({ t: 'extinguish', x, y, z }); }
            else for (const [dx, dy, dz] of NEIGHBOURS) if (this.ignite(x + dx, y + dy, z + dz)) changes.push({ t: 'ignite', x: x + dx, y: y + dy, z: z + dz });
        }
        if (element === 'anemo') for (const k of [...this.smoke.keys()]) { const [x, y, z] = parse(k); if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + (z + 0.5 - ch) ** 2 <= r2) { this.smoke.delete(k); changes.push({ t: 'smoke-cleared', x, y, z }); } }
        return changes;
    }
    applyArea(element, cx, cy, ch, radius) {
        if (this.store.build) return this.applyBuilt(element, cx, cy, ch, radius);
        const store = this.store, changes = [];
        const r2 = radius * radius;
        for (let z = Math.floor(ch - radius) - 1; z <= Math.ceil(ch + radius); z++)
            for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++)
                for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
                    if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + (z + 0.5 - ch) ** 2 > r2 + 0.75) continue;
                    if (!store.inBounds(x, y, z)) continue;
                    const id = store.get(x, y, z);
                    if (id === AIR) {
                        if (element === 'anemo' && this.smoke.delete(key(x, y, z))) changes.push({ t: 'smoke-cleared', x, y, z });
                        continue;
                    }
                    const m = materialById(id);
                    const isSurface = (m.walkable || m.liquid) && !store.isSolid(x, y, z + 1);
                    switch (element) {
                        case 'pyro':
                            if (m.family === 'ice' && m.meltTo) { store.set(x, y, z, MAT[m.meltTo]); changes.push({ t: 'melt', x, y, z }); break; }
                            if (m.flammable && this.ignite(x, y, z)) changes.push({ t: 'ignite', x, y, z });
                            if (isSurface) { const s = this.setSurface(x, y, z, 'burning'); changes.push({ t: 'surface', x, y, z, effect: s }); }
                            break;
                        case 'hydro':
                            if (this.extinguish(x, y, z)) changes.push({ t: 'extinguish', x, y, z });
                            if (id === MAT.lava) { store.set(x, y, z, MAT.stone_floor); changes.push({ t: 'cool', x, y, z }); break; }
                            if (isSurface && !m.liquid) { const s = this.setSurface(x, y, z, 'wet', 3); changes.push({ t: 'surface', x, y, z, effect: s }); }
                            break;
                        case 'cryo':
                            if (m.freezeTo && !store.isSolid(x, y, z + 1) && materialById(store.get(x, y, z + 1)).id === AIR) {
                                store.set(x, y, z, MAT[m.freezeTo]); changes.push({ t: 'freeze', x, y, z });
                                break;
                            }
                            if (this.extinguish(x, y, z)) changes.push({ t: 'extinguish', x, y, z });
                            if (isSurface && this.surfaceAt(x, y, z) === 'wet') { this.setSurface(x, y, z, 'frozen', 3); changes.push({ t: 'surface', x, y, z, effect: 'frozen' }); }
                            break;
                        case 'anemo':

                            if (this.fires.has(key(x, y, z))) for (const [dx, dy, dz] of NEIGHBOURS) {
                                if (this.ignite(x + dx, y + dy, z + dz)) changes.push({ t: 'ignite', x: x + dx, y: y + dy, z: z + dz });
                            }
                            break;
                        case 'geo':
                            break;
                    }
                }
        return changes;
    }

    tick(rng, { spreadChance = 0.3, maxFires = 220, douse = null, linger = false } = {}) {
        const store = this.store, changes = [], burnedOut = [], explosions = [];
        if (douse) { for (const k of [...this.fires.keys()]) if (douse(...parse(k))) { this.fires.delete(k); changes.push({ t: 'extinguish', ...at3(k) }); } for (const [k, s] of [...this.surfaces]) if (s.effect === 'burning' && douse(...parse(k))) { this.surfaces.delete(k); changes.push({ t: 'surface', ...at3(k), effect: null }); } }
        const keys = [...this.fires.keys()].sort();
        for (const k of keys) {
            const [x, y, z] = parse(k);
            const id = store.get(x, y, z), m = materialById(id);
            if (!m.flammable) { this.fires.delete(k); continue; }
            const hp = store.hpAt(x, y, z) - 1;
            if (hp <= 0) {
                this.fires.delete(k);
                if (m.burnTo && m.burnTo !== 'ash') store.set(x, y, z, MAT[m.burnTo]); else destroyVoxel(store, x, y, z);

                store.addScorch?.(x, y, z - 1, 2);
                for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]]) store.addScorch?.(x + dx, y + dy, z + dz, 1);
                burnedOut.push([x, y, z, m.key]);
                if (m.explosive) explosions.push({ x: x + 0.5, y: y + 0.5, h: z + 0.5, ...m.explosive, source: m.key });
                changes.push({ t: 'burned', x, y, z });
            } else {
                const max = store.maxHpAt?.(x, y, z) ?? m.hp;
                store.setHp(x, y, z, hp);
                if (damageBand(m, hp + 1, max) !== damageBand(m, hp, max)) store.markDirty(x, y, z);
                const left = this.fires.get(k) - (linger ? 0 : 1);
                if (left <= 0) { this.fires.delete(k); changes.push({ t: 'burnout', x, y, z }); }
                else this.fires.set(k, left);
            }
            if (this.fires.size < maxFires && rng.next() < spreadChance) {
                const [dx, dy, dz] = NEIGHBOURS[Math.floor(rng.next() * NEIGHBOURS.length)];
                if (this.ignite(x + dx, y + dy, z + dz)) changes.push({ t: 'ignite', x: x + dx, y: y + dy, z: z + dz });
            }
        }
        for (const [k, s] of [...this.surfaces]) { if (linger && s.effect === 'burning') continue; if (--s.rounds <= 0) { this.surfaces.delete(k); const [x, y, z] = parse(k); if (s.effect === 'burning') store.addScorch?.(x, y, z, 2); changes.push({ t: 'surface', x, y, z, effect: null }); } }
        for (const [k, r] of [...this.smoke]) { if (r - 1 <= 0) this.smoke.delete(k); else this.smoke.set(k, r - 1); }
        return { changes, burnedOut, explosions };
    }

    snapshot() {
        return { surfaces: [...this.surfaces], fires: [...this.fires], smoke: [...this.smoke] };
    }
}

export function elementStatusesFor(element, unit) {
    const has = id => unit.statuses?.some(s => s.id === id);
    switch (element) {
        case 'pyro': return has('wet') ? [] : ['burning'];
        case 'hydro': return ['wet'];
        case 'cryo': return has('wet') ? ['frozen'] : ['chilled'];
        case 'geo': return ['stunned'];
        default: return [];
    }
}
