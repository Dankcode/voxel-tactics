export const PACE = { busy: 10.7, idle: 27, rest: 4000, shadowBusy: 31, shadowIdle: 100, slow: 23, fast: 18.4, steps: [1, 0.86, 0.74, 0.64] };

export class Pace {
    constructor(limits = PACE) { this.limits = limits; this.last = -Infinity; this.touched = 0; this.shadowAt = -Infinity; this.stamp = null; this.step = 0; this.mean = 0; this.count = 0; this.wait = 12000; this.changed = 0; this.spots = new Map(); this.lively = true; }
    touch(now = performance.now()) { this.touched = now; }
    due(now) {
        const gap = this.lively || now - this.touched < this.limits.rest ? this.limits.busy : this.limits.idle; if (now - this.last < gap) return false;
        this.delta = now - this.last; this.last = now; return true;
    }
    watch(views, busy) {
        let moved = busy; for (const [id, v] of views) { if (!v.pos || v.group?.visible === false) continue; const was = this.spots.get(id), sum = v.pos.x * 7.13 + v.pos.y * 3.7 + v.pos.z * 1.31 + (v.group?.rotation?.y || 0); if (was === undefined || Math.abs(was - sum) > 0.002) { this.spots.set(id, sum); moved = true; } }
        this.lively = moved; return moved;
    }
    shadows(now, stamp) {
        const due = stamp !== this.stamp || now - this.shadowAt >= (this.lively ? this.limits.shadowBusy : this.limits.shadowIdle); if (due) { this.shadowAt = now; this.stamp = stamp; } return due;
    }
    scale(now, work) {
        const L = this.limits; if (!(this.delta > 0) || this.delta > 120 || !this.lively && now - this.touched > L.rest) { this.count = 0; return null; }
        this.mean = this.count ? this.mean + (this.delta - this.mean) / Math.min(40, this.count + 1) : this.delta; this.work = this.count ? this.work + (work - this.work) / Math.min(40, this.count + 1) : work; this.count++;
        if (this.count < 60 || now - this.changed < 1500) return null;
        if (this.mean > L.slow && this.work < this.mean * 0.6 && this.step < L.steps.length - 1) { if (this.rose && now - this.changed < 6000) this.wait = Math.min(240000, this.wait * 2); this.rose = false; return this.move(1, now); }
        if (this.mean < L.fast && this.step && now - this.changed > this.wait) { this.rose = true; return this.move(-1, now); }
        return null;
    }
    move(by, now) { this.step += by; this.changed = now; this.count = 0; return this.limits.steps[this.step]; }
}
