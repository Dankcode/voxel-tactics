// PLAN-17 environmental sound: a bed loop per map design and time of day, an interior room tone crossfaded in when
// the camera is inside a building, random one-shots (distant sirens, dogs, gulls…) and positional loops on map props
// (AC units, fountains, neon). Everything plays through SoundPlayer cues (SoundCues.js) on the 'ambience' bus, so a
// profile whose cues have no clips yet is simply silent — fill the cue's `files` and it starts playing.
import { themeProfile } from '../../../shared/content/ThemeProfiles.js';

const NIGHT = new Set(['night', 'night-ops', 'noir', 'dusk']);

/**
 * Soundscapes by ambience id (ThemeProfiles.js picks one per map design). Each has
 *   bed / bedNight   loop cue for day / dusk-to-night
 *   spots            one-shots: { cue, every: [min, max] seconds, night?: true|false (only then), volume? }
 */
export const AMBIENCES = {
    urban: { bed: 'ambCityDay', bedNight: 'ambCityNight', spots: [
        { cue: 'ambSirenFar', every: [35, 80] }, { cue: 'ambCarPass', every: [12, 30] }, { cue: 'ambHorn', every: [40, 90], night: false },
        { cue: 'ambHelicopterFar', every: [90, 180], night: true }] },
    suburban: { bed: 'ambSuburbDay', bedNight: 'ambSuburbNight', spots: [
        { cue: 'ambDogBark', every: [25, 60] }, { cue: 'ambBirds', every: [15, 35], night: false }, { cue: 'ambCarPass', every: [40, 90] }] },
    industrial: { bed: 'ambIndustrial', spots: [{ cue: 'ambMetalCreak', every: [20, 45] }, { cue: 'ambTrainPass', every: [90, 180] }] },
    waterfront: { bed: 'ambWaterfront', spots: [{ cue: 'ambGull', every: [12, 30], night: false }, { cue: 'ambShipHorn', every: [70, 150] }, { cue: 'ambMetalCreak', every: [30, 60] }] },
    alpine: { bed: 'ambWind', spots: [{ cue: 'ambGust', every: [15, 40] }, { cue: 'ambMetalCreak', every: [40, 80] }] },
    historic: { bed: 'ambCityDay', bedNight: 'ambCityNight', spots: [{ cue: 'ambDogBark', every: [40, 90] }, { cue: 'ambBirds', every: [20, 40], night: false }] },
    highrise: { bed: 'ambWind', spots: [{ cue: 'ambHelicopterFar', every: [60, 120] }, { cue: 'ambSirenFar', every: [50, 100] }] },
    highway: { bed: 'ambHighway', spots: [{ cue: 'ambCarPass', every: [6, 15] }, { cue: 'ambHorn', every: [30, 70] }] },
    metro: { bed: 'ambCityDay', bedNight: 'ambCityNight', spots: [{ cue: 'ambTrainPass', every: [40, 90] }, { cue: 'ambSirenFar', every: [60, 120] }] },
    desert: { bed: 'ambDesert', spots: [{ cue: 'ambGust', every: [20, 50] }] },
    canal: { bed: 'ambWaterfront', spots: [{ cue: 'ambCarPass', every: [25, 60] }, { cue: 'ambDogBark', every: [50, 110] }] },
    underground: { bed: 'ambUnderground', spots: [{ cue: 'ambMetalCreak', every: [20, 40] }] }
};
/** Weather layers (ThemeProfiles `weather`): a loop plus optional one-shots. */
export const WEATHER_SOUNDS = {
    rain: { bed: 'ambRain', spots: [{ cue: 'ambThunder', every: [45, 120] }] },
    snow: { bed: 'ambWind' },
    storm: { bed: 'ambRain', spots: [{ cue: 'ambThunder', every: [20, 50] }] }
};
/** Positional loops on placed decor (mission.visual.decor kind → cue); the sound twin of DECOR_LIGHT_SPEC. */
export const DECOR_SOUND_SPEC = {
    hvac: 'emitAcHum', rooftop_vent: 'emitAcHum', wall_vent: 'emitAcHum',
    motel_sign: 'emitNeonBuzz', price_sign: 'emitNeonBuzz', wall_sign: 'emitNeonBuzz',
    fountain: 'emitFountain', generator: 'emitGenerator', work_light: 'emitGenerator',
    radio: 'emitRadio', tv: 'emitTvStatic', traffic_signal: 'emitTrafficSignal'
};
const MAX_EMITTERS = 6;   // nearest props only: loops are cheap but not free

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export class AmbienceDirector {
    constructor(audio) {
        this.audio = audio;
        this.stops = [];
        this.timers = [];
        this.emitters = [];
        this.active = false;
    }
    /** Pick the soundscape for a mission (theme, time of day, weather, underground) and start it. */
    start(mission) {
        this.stop();
        const meta = mission?.meta || {};
        const profile = themeProfile(meta.plot?.family, meta.theme);
        const night = NIGHT.has(meta.timeOfDay || meta.lighting);
        const scape = AMBIENCES[profile.ambience] || AMBIENCES.urban;
        this.night = night;
        this.layers = [scape, WEATHER_SOUNDS[meta.weather || profile.weather]].filter(Boolean);
        if (meta.underground) this.layers.push(AMBIENCES.underground);
        this.active = true;
        for (const layer of this.layers) {
            const bed = night && layer.bedNight ? layer.bedNight : layer.bed;
            if (bed) this.stops.push(this.audio.play(bed, { loop: true }));
            for (const spot of layer.spots || []) {
                if (spot.night === true && !night || spot.night === false && night) continue;
                this.timers.push({ spot, wait: rand(...spot.every) * 0.5 });
            }
        }
        this.indoor = false;
        this.interiorStop = null;
        this.emitterSpots = (mission?.visual?.decor || []).filter(d => DECOR_SOUND_SPEC[d.kind]).map(d => ({ cue: DECOR_SOUND_SPEC[d.kind], x: d.x, y: d.y }));
        this.emitterKey = '';
        this.fireSpots = [];
        this.fireCheck = 0;
        // Music: exploration until first contact, then combat (setCombat). Silent until the music slots have clips.
        this.combat = false;
        this.musicStop = this.audio.play('musicExplore', { loop: true });
    }
    /** Switch the music layer when contact is made (EventPlayer 'discovery') or the fight is over. */
    setCombat(on) {
        if (!this.active || !!on === this.combat) return;
        this.combat = !!on;
        this.musicStop?.();
        this.musicStop = this.audio.play(this.combat ? 'musicCombat' : 'musicExplore', { loop: true });
    }
    /** Stop the music layer (the victory / defeat sting takes over). */
    stopMusic() { this.musicStop?.(); this.musicStop = null; }
    /** Burning cells of the element field (fires + burning surfaces), deduped per tile; refreshed once a second. */
    static fireCells(field) {
        const seen = new Map();
        const add = k => { const [x, y] = k.split(',').map(Number); seen.set(`${x},${y}`, { cue: 'fireLoop', x, y }); };
        for (const k of field?.fires?.keys?.() || []) add(k);
        for (const [k, s] of field?.surfaces || []) if (s?.effect === 'burning') add(k);
        return [...seen.values()];
    }
    /**
     * Per frame: `listener` is the camera focus in map tiles {x, y}; `indoor` true when it sits inside a building
     * (Game passes store.roomAt at the focus). Schedules one-shots and keeps the nearest prop emitters running.
     */
    update(dt, { listener = null, indoor = false, field = null } = {}) {
        if (!this.active) return;
        if (field && (this.fireCheck -= dt) <= 0) { this.fireCheck = 1; this.fireSpots = AmbienceDirector.fireCells(field); }
        if (listener) this.audio.listener = listener;
        for (const t of this.timers) {
            t.wait -= dt;
            if (t.wait > 0) continue;
            t.wait = rand(...t.spot.every);
            if (!indoor || Math.random() < 0.35) this.audio.play(t.spot.cue, { volume: (t.spot.volume ?? 1) * (indoor ? 0.4 : 1) });
        }
        if (indoor !== this.indoor) {
            this.indoor = indoor;
            this.interiorStop?.(); this.interiorStop = null;
            if (indoor) this.interiorStop = this.audio.play('ambInterior', { loop: true });
        }
        if (listener && (this.emitterSpots.length || this.fireSpots.length)) {
            const near = [...this.emitterSpots, ...this.fireSpots]
                .map(e => ({ e, d: Math.hypot(e.x - listener.x, e.y - listener.y) }))
                .filter(o => o.d < 14).sort((a, b) => a.d - b.d).slice(0, MAX_EMITTERS).map(o => o.e);
            const key = near.map(e => `${e.cue}@${e.x},${e.y}`).join('|');
            if (key !== this.emitterKey) {
                this.emitterKey = key;
                for (const s of this.emitters) s();
                this.emitters = near.map(e => this.audio.play(e.cue, { loop: true, at: e }));
            }
        }
    }
    stop() {
        this.active = false;
        for (const s of [...this.stops, ...this.emitters]) s?.();
        this.interiorStop?.(); this.musicStop?.();
        this.stops = []; this.emitters = []; this.timers = []; this.interiorStop = null; this.musicStop = null; this.emitterKey = ''; this.fireSpots = [];
    }
}
