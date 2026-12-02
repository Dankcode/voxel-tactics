// PLAN-17 sound cue registry: every sound the game can ask for, by name, with its mix settings. Cues are the spots
// for new audio: a cue with `files: []` is a slot that stays silent until a clip is dropped into
// client/public/assets/audio/ and its file name is added here (or registered at runtime with registerCue).
//
//   files       one or more clips; one is picked at random per play (variations stop machine-gun repetition)
//   bus         'sfx' | 'ui' | 'ambience' | 'music' — each bus has its own gain under the master volume
//   volume      base gain (multiplied by the caller's volume)
//   rateJitter  ± fraction of random playback-rate variation (0.06 = ±6 %)
//   cooldownMs  minimum gap between two plays of this cue (stops stacking on bursts)
//   loop        true for beds/loops (ambience, footsteps)
//   ref         distance (map tiles) at which a positional cue is at half volume; omit for non-positional
//
// The legacy names in SOUNDS (SoundPlayer.js) are cues too: each becomes { files: [its file], bus: 'sfx' }.
export const CUE_BUSES = Object.freeze(['sfx', 'ui', 'ambience', 'music']);

const slot = (bus, extra = {}) => ({ files: [], bus, volume: 1, ...extra });

export const CUES = {
    // ---- UI (existing clips) -------------------------------------------------------------------
    uiSelect: { files: ['uiSelect.wav'], bus: 'ui' },
    uiConfirm: { files: ['uiConfirm.wav'], bus: 'ui' },
    uiHover: slot('ui', { volume: 0.3, cooldownMs: 60 }),
    uiCancel: slot('ui', { volume: 0.5 }),
    uiError: slot('ui', { volume: 0.5, cooldownMs: 200 }),
    uiTurnPlayer: slot('ui', { volume: 0.6 }),          // squad phase banner
    uiTurnEnemy: slot('ui', { volume: 0.6 }),           // hostile phase banner
    uiObjective: slot('ui', { volume: 0.6 }),           // objective updated / complete
    uiVictory: slot('music', { volume: 0.8 }),
    uiDefeat: slot('music', { volume: 0.8 }),

    // ---- combat SFX slots (no clip yet: silent until a file is added) -------------------------
    death: slot('sfx', { volume: 0.55, rateJitter: 0.06, ref: 14 }),
    damage: slot('sfx', { volume: 0.4, rateJitter: 0.08, cooldownMs: 90, ref: 12 }),
    armourHit: slot('sfx', { volume: 0.4, rateJitter: 0.08, cooldownMs: 90, ref: 12 }),
    miss: slot('sfx', { volume: 0.3, rateJitter: 0.1, cooldownMs: 80, ref: 10 }),   // bullet whizz-by
    smokePop: slot('sfx', { volume: 0.5, ref: 16 }),
    scanPing: slot('sfx', { volume: 0.45 }),
    droneLoop: slot('sfx', { volume: 0.3, loop: true, ref: 10 }),
    breachCharge: slot('sfx', { volume: 0.6, ref: 18 }),
    glassShatter: slot('sfx', { volume: 0.5, rateJitter: 0.08, cooldownMs: 60, ref: 14 }),
    fall: slot('sfx', { volume: 0.5, ref: 12 }),
    vault: slot('sfx', { volume: 0.4, rateJitter: 0.06, ref: 10 }),
    ladderClimb: slot('sfx', { volume: 0.4, loop: true, ref: 10 }),
    jumpLand: slot('sfx', { volume: 0.45, rateJitter: 0.06, ref: 10 }),
    peekOut: slot('sfx', { volume: 0.25 }),
    stressHit: slot('sfx', { volume: 0.4 }),
    fireLoop: slot('sfx', { volume: 0.35, loop: true, ref: 10 }),
    // footsteps by surface (the generic loop stays the fallback in EventPlayer until these have clips)
    stepConcrete: slot('sfx', { volume: 0.22, loop: true }),
    stepWood: slot('sfx', { volume: 0.22, loop: true }),
    stepMetal: slot('sfx', { volume: 0.22, loop: true }),
    stepGrass: slot('sfx', { volume: 0.22, loop: true }),
    stepWater: slot('sfx', { volume: 0.25, loop: true }),

    // ---- ambience beds (loops) ----------------------------------------------------------------
    ambCityDay: slot('ambience', { loop: true, volume: 0.5 }),
    ambCityNight: slot('ambience', { loop: true, volume: 0.45 }),
    ambSuburbDay: slot('ambience', { loop: true, volume: 0.45 }),
    ambSuburbNight: slot('ambience', { loop: true, volume: 0.45 }),   // crickets
    ambIndustrial: slot('ambience', { loop: true, volume: 0.45 }),
    ambWaterfront: slot('ambience', { loop: true, volume: 0.5 }),
    ambWind: slot('ambience', { loop: true, volume: 0.4 }),
    ambDesert: slot('ambience', { loop: true, volume: 0.4 }),
    ambHighway: slot('ambience', { loop: true, volume: 0.45 }),
    ambInterior: slot('ambience', { loop: true, volume: 0.35 }),      // room tone, crossfaded in when indoors
    ambUnderground: slot('ambience', { loop: true, volume: 0.4 }),
    ambRain: slot('ambience', { loop: true, volume: 0.5 }),
    // ---- ambience one-shots (scheduled at random by the AmbienceDirector) -------------------
    ambSirenFar: slot('ambience', { volume: 0.35, rateJitter: 0.05 }),
    ambCarPass: slot('ambience', { volume: 0.35, rateJitter: 0.08 }),
    ambHorn: slot('ambience', { volume: 0.25, rateJitter: 0.05 }),
    ambDogBark: slot('ambience', { volume: 0.3, rateJitter: 0.08 }),
    ambBirds: slot('ambience', { volume: 0.3, rateJitter: 0.1 }),
    ambGull: slot('ambience', { volume: 0.3, rateJitter: 0.1 }),
    ambShipHorn: slot('ambience', { volume: 0.3 }),
    ambMetalCreak: slot('ambience', { volume: 0.3, rateJitter: 0.1 }),
    ambTrainPass: slot('ambience', { volume: 0.4 }),
    ambHelicopterFar: slot('ambience', { volume: 0.3 }),
    ambThunder: slot('ambience', { volume: 0.45, rateJitter: 0.06 }),
    ambGust: slot('ambience', { volume: 0.35, rateJitter: 0.1 }),
    // ---- positional emitters on map props (see DECOR_SOUND_SPEC in Ambience.js) ---------------
    emitAcHum: slot('ambience', { loop: true, volume: 0.25, ref: 4 }),
    emitNeonBuzz: slot('ambience', { loop: true, volume: 0.2, ref: 3 }),
    emitFountain: slot('ambience', { loop: true, volume: 0.3, ref: 5 }),
    emitGenerator: slot('ambience', { loop: true, volume: 0.3, ref: 6 }),
    emitRadio: slot('ambience', { loop: true, volume: 0.2, ref: 4 }),
    emitTvStatic: slot('ambience', { loop: true, volume: 0.15, ref: 3 }),
    emitTrafficSignal: slot('ambience', { loop: true, volume: 0.12, ref: 3 }),

    // ---- music slots ----------------------------------------------------------------------------
    musicExplore: slot('music', { loop: true, volume: 0.35 }),
    musicCombat: slot('music', { loop: true, volume: 0.4 })
};

/** Add or replace a cue at runtime (mods, test ground, future asset packs). */
export function registerCue(name, cue) {
    CUES[name] = { files: [], bus: 'sfx', volume: 1, ...cue };
    return CUES[name];
}

/** True when the cue exists and has at least one clip (empty slots are silent). */
export const cueReady = name => !!CUES[name]?.files?.length;
