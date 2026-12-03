import { mergeProfile, sanitizeAiProfile } from '../../../shared/session/Playstyle.js';
import { SOLO_ONLY } from './Hosting.js';

const KEY = 'voxel-tactics.ai-profile.v1';
const local = () => { try { return sanitizeAiProfile(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return null; } };
const keep = p => { try { if (p) localStorage.setItem(KEY, JSON.stringify(p)); } catch {  } };

export async function loadAiProfile() {
    if (SOLO_ONLY) return local();
    try {
        const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(250) : undefined;
        const r = await fetch('/api/ai-cache', { cache: 'no-store', ...(signal ? { signal } : {}) });
        if (r.ok) { const c = await r.json(); if (c?.squad) { keep(c.squad); return sanitizeAiProfile(c.squad); } }
    } catch {  }
    return local();
}

export async function recordLocalMatch(style, meta = {}) {
    if (!style?.traits) return null;
    const at = new Date().toISOString();
    let profile = mergeProfile(local(), style, { ...meta, at });
    keep(profile);
    if (SOLO_ONLY) return profile;
    try {
        const r = await fetch('/api/ai-cache', { method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ style: { traits: style.traits, extendedTraits: style.extendedTraits, headline: style.headline }, meta }) });
        if (r.ok) { const j = await r.json(); if (j?.squad) { profile = j.squad; keep(profile); } }
    } catch {  }
    return profile;
}
