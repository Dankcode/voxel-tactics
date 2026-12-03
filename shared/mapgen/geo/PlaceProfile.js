import { hashString } from '../../util/Rng.js';

const unit = s => (hashString(s) >>> 0) / 4294967296;

export function derivePlaceProfile(layers, { id = null } = {}) {
    const cell = layers?.frame?.cell || 0.9, samples = [];
    for (const b of layers?.buildings || []) {
        const w = (b.wings || []).slice().sort((p, q) => q.w * q.d - p.w * p.d)[0];
        if (!w || w.w * w.d * cell * cell < 25) continue;
        samples.push({ program: b.program || 'shop', storeys: b.observedStoreys ?? b.storeys ?? null, along: +(Math.max(w.w, w.d) * cell).toFixed(1), deep: +(Math.min(w.w, w.d) * cell).toFixed(1) });
    }
    return { id, samples };
}

export function themeProfile(profiles) {
    const storeys = {}, all = {}, ratios = [];
    for (const p of profiles) for (const s of p.samples) {
        if (s.storeys) { (storeys[s.program] ||= {})[s.storeys] = ((storeys[s.program] || {})[s.storeys] || 0) + 1; all[s.storeys] = (all[s.storeys] || 0) + 1; }
        if (s.along > 0) ratios.push(+(s.deep / s.along).toFixed(3));
    }
    ratios.sort((a, b) => a - b);
    return { places: profiles.map(p => p.id), storeys, all, ratios };
}

export function sampleStoreys(profile, program, [lo, hi], key) {
    if (!profile) return null;
    const own = profile.storeys?.[program], n = own ? Object.values(own).reduce((a, b) => a + b, 0) : 0;
    const dist = n >= 2 ? own : profile.all;
    const entries = Object.entries(dist || {}).map(([k, v]) => [Math.max(lo, Math.min(hi, Number(k))), v]);
    const total = entries.reduce((a, [, v]) => a + v, 0);
    if (total < 6 || (hi > lo && new Set(entries.map(([k]) => k)).size < 2)) return null;
    let r = unit(key) * total;
    for (const [k, v] of entries) { r -= v; if (r <= 0) return k; }
    return entries.at(-1)[0];
}

export function pickVariant(profile, variants, key) {
    if (!profile?.ratios?.length || variants.length < 2) return null;
    const target = profile.ratios[Math.floor(unit(key) * profile.ratios.length)];
    return variants.slice().sort((a, b) => Math.abs(a[1] / a[0] - target) - Math.abs(b[1] / b[0] - target) || 0)[0];
}
