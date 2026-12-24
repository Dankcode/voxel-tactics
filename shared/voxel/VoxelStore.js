import { MATERIALS, AIR } from './Materials.js';
import { CoordinateWorld, HP_INF } from '../build/CoordinateWorld.js';
import { MAT } from './Materials.js';
export { CHUNK, IMPACT_MAX, impactFace } from '../build/CoordinateWorld.js';

export class VoxelStore extends CoordinateWorld {
    constructor(width, depth, height) {
        super(width, depth, height);
        this.mat = new Uint8Array(this.size);
        this.hp = new Uint16Array(this.size);
    }
    matAt(i) { return this.mat[i]; }
    get(x, y, z) { return this.inBounds(x, y, z) ? this.mat[this.index(x, y, z)] : (z < 0 ? MAT.bedrock : AIR); }
    hpAt(x, y, z) { if (!this.inBounds(x, y, z)) return 0; const h = this.hp[this.index(x, y, z)]; return h === HP_INF ? Infinity : h; }
    setHp(x, y, z, hp) { this.hp[this.index(x, y, z)] = Math.min(HP_INF, hp); }

    set(x, y, z, id, hp = null) {
        if (!this.inBounds(x, y, z)) return false;
        const i = this.index(x, y, z), before = this.mat[i];
        const m = MATERIALS[id] || MATERIALS[0];
        this.mat[i] = id;
        this.hp[i] = hp != null ? Math.min(HP_INF, hp) : (m.hp === Infinity ? HP_INF : m.hp);
        if (before !== id) this.changed(x, y, z, before, id);
        return true;
    }
    healthHash() {
        let h = 0x811c9dc5;
        for (const hp of this.hp) { h ^= hp; h = Math.imul(h, 0x01000193); }
        return h;
    }
    healthHash() {
        let h = 0x811c9dc5;
        for (const hp of this.hp) { h ^= hp; h = Math.imul(h, 0x01000193); }
        return h;
    }
    clone() {
        const c = new VoxelStore(this.width, this.depth, this.height).copyContext(this);
        c.mat.set(this.mat); c.hp.set(this.hp);
        return c;
    }
}
