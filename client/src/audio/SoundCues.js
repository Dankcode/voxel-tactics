export const CUE_BUSES = Object.freeze(['sfx', 'ui', 'ambience', 'music']);

const slot = (bus, extra = {}) => ({ files: [], bus, volume: 1, ...extra });

export const CUES = {

    uiSelect: { files: ['uiSelect.wav'], bus: 'ui' },
    uiConfirm: { files: ['uiConfirm.wav'], bus: 'ui' },
    uiHover: slot('ui', { volume: 0.3, cooldownMs: 60 }),
    uiCancel: slot('ui', { volume: 0.5 }),
    uiError: slot('ui', { volume: 0.5, cooldownMs: 200 }),
    uiTurnPlayer: slot('ui', { volume: 0.6 }),
    uiTurnEnemy: slot('ui', { volume: 0.6 }),
    uiObjective: slot('ui', { volume: 0.6 }),
    uiVictory: slot('music', { volume: 0.8 }),
    uiDefeat: slot('music', { volume: 0.8 }),

    death: slot('sfx', { volume: 0.55, rateJitter: 0.06, ref: 14 }),
    damage: slot('sfx', { volume: 0.4, rateJitter: 0.08, cooldownMs: 90, ref: 12 }),
    armourHit: slot('sfx', { volume: 0.4, rateJitter: 0.08, cooldownMs: 90, ref: 12 }),
    miss: slot('sfx', { volume: 0.3, rateJitter: 0.1, cooldownMs: 80, ref: 10 }),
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

    stepConcrete: slot('sfx', { volume: 0.22, loop: true }),
    stepWood: slot('sfx', { volume: 0.22, loop: true }),
    stepMetal: slot('sfx', { volume: 0.22, loop: true }),
    stepGrass: slot('sfx', { volume: 0.22, loop: true }),
    stepWater: slot('sfx', { volume: 0.25, loop: true }),

    ambCityDay: slot('ambience', { loop: true, volume: 0.5 }),
    ambCityNight: slot('ambience', { loop: true, volume: 0.45 }),
    ambSuburbDay: slot('ambience', { loop: true, volume: 0.45 }),
    ambSuburbNight: slot('ambience', { loop: true, volume: 0.45 }),
    ambIndustrial: slot('ambience', { loop: true, volume: 0.45 }),
    ambWaterfront: slot('ambience', { loop: true, volume: 0.5 }),
    ambWind: slot('ambience', { loop: true, volume: 0.4 }),
    ambDesert: slot('ambience', { loop: true, volume: 0.4 }),
    ambHighway: slot('ambience', { loop: true, volume: 0.45 }),
    ambInterior: slot('ambience', { loop: true, volume: 0.35 }),
    ambUnderground: slot('ambience', { loop: true, volume: 0.4 }),
    ambRain: slot('ambience', { loop: true, volume: 0.5 }),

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

    emitAcHum: slot('ambience', { loop: true, volume: 0.25, ref: 4 }),
    emitNeonBuzz: slot('ambience', { loop: true, volume: 0.2, ref: 3 }),
    emitFountain: slot('ambience', { loop: true, volume: 0.3, ref: 5 }),
    emitGenerator: slot('ambience', { loop: true, volume: 0.3, ref: 6 }),
    emitRadio: slot('ambience', { loop: true, volume: 0.2, ref: 4 }),
    emitTvStatic: slot('ambience', { loop: true, volume: 0.15, ref: 3 }),
    emitTrafficSignal: slot('ambience', { loop: true, volume: 0.12, ref: 3 }),

    musicExplore: slot('music', { loop: true, volume: 0.35 }),
    musicCombat: slot('music', { loop: true, volume: 0.4 })
};

export function registerCue(name, cue) {
    CUES[name] = { files: [], bus: 'sfx', volume: 1, ...cue };
    return CUES[name];
}

export const cueReady = name => !!CUES[name]?.files?.length;
