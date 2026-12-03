export const CLIPS = Object.freeze({
    vault: { loop: false, fallback: 'run', next: 'run' },
    climb: { loop: true, fallback: 'run' },
    idle: { loop: true, fallback: null },
    run: { loop: true, fallback: 'idle' },
    aim: { loop: true, fallback: 'idle' },
    fire: { loop: false, fallback: 'aim', next: 'aim' },
    throw: { loop: false, fallback: 'aim', next: 'idle' },
    hit: { loop: false, fallback: 'idle', next: 'idle' },
    down: { loop: false, fallback: 'hit' },
    stacked: { loop: true, fallback: 'idle' },
    hunker: { loop: true, fallback: 'idle' }
});

export const EVENT_TO_CLIP = Object.freeze({
    move: 'run', shot: 'fire', melee: 'fire', throw: 'throw', damage: 'hit', death: 'down',
    overwatch: 'hunker', reaction: 'fire', breach: 'stacked', knockback: 'hit', fall: 'hit'
});

export const CLIP_HOLD = Object.freeze({ fire: 0.22, throw: 0.30, hit: 0.18, down: 0.38 });

export function resolveClip(clip, { weaponId = null, art = null } = {}) {
    void weaponId; void art;
    return clip;
}

export function onClipFrameEvent(unitView, clip, event) {
    void unitView; void clip; void event;
}
