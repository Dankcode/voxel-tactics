export const MATCH_LOG_VERSION = 1;

const r1 = v => (typeof v === 'number' ? Math.round(v * 10) / 10 : v);
const pathLength = path => {
    let n = 0;
    for (let i = 1; i < (path?.length || 0); i++) n += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    return n;
};

export class MatchLog {
    constructor({ matchId = null, contract = null, mapHash = null, theme = null, plot = null, seed = null, squad = [] } = {}) {
        this.header = { version: MATCH_LOG_VERSION, matchId, contract, mapHash, theme, plot, seed, squad, startedAt: Date.now() };
        this.persist = false;
        this.turns = new Map();
        this.units = new Map();
        this.seen = new Set();
        this.intentCount = 0;
    }
    unit(id, battle) {
        let u = this.units.get(id);
        if (!u) {
            const b = battle?.unit?.(id);
            u = { id, side: b?.side ?? null, type: b?.type ?? null, moves: 0, tiles: 0, floorsChanged: 0, ap: 0, shots: 0, projectiles: 0, hits: 0, headshots: 0, flankHits: 0, damageDealt: 0, damageTaken: 0, kills: 0, died: false, throws: 0, overwatch: 0 };
            this.units.set(id, u);
        }
        return u;
    }
    turn(round) {
        let t = this.turns.get(round);
        if (!t) { t = { round, moves: [], shots: [], throws: [], deaths: [] }; this.turns.set(round, t); }
        return t;
    }
    ingest(events = [], battle = null) {
        for (const e of events) {
            if (!e || (e.seq != null && this.seen.has(e.seq))) continue;
            if (e.seq != null) this.seen.add(e.seq);
            const round = e.round ?? battle?.round ?? 0, T = this.turn(round);
            switch (e.t) {
                case 'move': {
                    const p = e.path || [], u = this.unit(e.unitId, battle), len = pathLength(p);
                    const from = p[0], to = p[p.length - 1];
                    const floors = from && to ? Math.round(Math.abs((to.z ?? 0) - (from.z ?? 0)) / 3) : 0;
                    u.moves++; u.tiles += len; u.floorsChanged += floors; u.ap += e.ap || 0;
                    T.moves.push({ unit: e.unitId, from: from ? [from.x, from.y, from.z] : null, to: to ? [to.x, to.y, to.z] : null, tiles: r1(len), floors, ap: e.ap || 0 });
                    break;
                }
                case 'shot': {
                    const u = this.unit(e.unitId, battle), ps = e.projectiles || [];
                    const hits = ps.filter(p => p.unitId), dmg = hits.reduce((a, p) => a + (p.damage || 0), 0);
                    u.shots++; u.projectiles += ps.length; u.hits += hits.length; u.damageDealt += dmg;
                    u.headshots += hits.filter(p => p.headshot).length; u.flankHits += hits.filter(p => p.flanked).length;
                    T.shots.push({ unit: e.unitId, weapon: e.weaponId, mode: e.fireMode, reaction: !!e.reaction, dist: r1(e.dist ?? null), cover: e.cover ?? null, spread: r1(e.spread), projectiles: ps.length, hits: hits.length, damage: dmg, targets: [...new Set(hits.map(p => p.unitId))] });
                    break;
                }
                case 'damage': { const u = this.unit(e.unitId, battle); u.damageTaken += e.amount || 0; break; }
                case 'death': {
                    this.unit(e.unitId, battle).died = true;
                    if (e.source && this.units.has(e.source)) this.unit(e.source, battle).kills++;
                    else if (e.source) this.unit(e.source, battle).kills++;
                    T.deaths.push({ unit: e.unitId, by: e.source ?? null });
                    break;
                }
                case 'throw': { const u = this.unit(e.unitId, battle); u.throws++; T.throws.push({ unit: e.unitId, item: e.itemId ?? null, at: e.at ?? e.target ?? null }); break; }
                case 'overwatch': this.unit(e.unitId, battle).overwatch++; break;
            }
        }
    }
    totals() {
        const sides = {};
        for (const u of this.units.values()) {
            const s = sides[u.side ?? 'unknown'] ||= { units: 0, shots: 0, projectiles: 0, hits: 0, damage: 0, kills: 0, deaths: 0, tiles: 0 };
            s.units++; s.shots += u.shots; s.projectiles += u.projectiles; s.hits += u.hits; s.damage += u.damageDealt; s.kills += u.kills; s.deaths += u.died ? 1 : 0; s.tiles += u.tiles;
        }
        for (const s of Object.values(sides)) { s.accuracy = s.projectiles ? r1((100 * s.hits) / s.projectiles) : 0; s.tiles = r1(s.tiles); }
        return sides;
    }
    summary() {
        return {
            header: this.header,
            totals: this.totals(),
            units: [...this.units.values()].map(u => ({ ...u, tiles: r1(u.tiles), accuracy: u.projectiles ? r1((100 * u.hits) / u.projectiles) : 0 })),
            turns: [...this.turns.values()].sort((a, b) => a.round - b.round)
        };
    }
    toJSON() { return this.summary(); }
}
