import { CUES, CUE_BUSES } from './SoundCues.js';
export const SOUNDS = Object.freeze({
    footsteps: 'mixkit-crunchy-footsteps-loop-535.wav',
    explosion: 'mixkit-explosion-hit-1704.wav',
    distantExplosion: 'mixkit-epic-impact-afar-explosion-2782.wav',
    shotgunPump: 'mixkit-shotgun-pump-1659.wav',
    handgunClick: 'mixkit-handgun-click-1660.mp3',
    rifleShot: 'rifleShot.wav', sniperShot: 'sniperShot.wav', shotgunShot: 'shotgunShot.wav',
    sidearmShot: 'sidearmShot.wav', suppressedShot: 'suppressedShot.wav', flameShot: 'flameShot.wav',
    rifleReload: 'rifleReload.wav', sniperReload: 'sniperReload.wav',
    impactUnit: 'impactUnit.wav', impactStone: 'impactStone.wav', impactMetal: 'impactMetal.wav',
    impactGlass: 'impactGlass.wav', impactWood: 'impactWood.wav', impactEarth: 'impactStone.wav',
    doorOpen: 'doorOpen.wav', doorKick: 'doorKick.wav', throwWhoosh: 'throwWhoosh.wav', meleeHit: 'meleeHit.wav',
    heal: 'heal.wav', recover: 'recover.wav', extract: 'extract.wav', overwatch: 'overwatch.wav',
    uiSelect: 'uiSelect.wav', uiConfirm: 'uiConfirm.wav', collapse: 'collapse.wav',
    hydroBurst: 'hydroBurst.wav', cryoBurst: 'cryoBurst.wav', anemoBurst: 'anemoBurst.wav', contactAlert: 'contactAlert.wav'
});

export function explosionSound(event, focus) {
    if (event.element === 'hydro') return 'hydroBurst';
    if (event.element === 'cryo') return 'cryoBurst';
    if (event.element === 'anemo') return 'anemoBurst';
    return focus && Math.hypot(event.x - focus.x, event.y - focus.z) > 18
        ? 'distantExplosion' : 'explosion';
}

export function weaponSound(weaponId) {
    return {
        repeater:'rifleShot',musket:'rifleShot',shortbow:'rifleShot',longrifle:'sniperShot',
        blunderbuss:'shotgunShot',handcannon:'sidearmShot',crossbow:'suppressedShot',firelance:'flameShot',
        smg:'rifleShot',lmg:'rifleShot',auto_shotgun:'shotgunShot',anti_materiel:'sniperShot',grenade_launcher:'sniperShot',
        rivet_gun:'rifleShot',coach_gun:'shotgunShot',thorn_rifle:'suppressedShot',rib_bow:'suppressedShot',lamp_rifle:'rifleShot',crystal_splitter:'sniperShot',
        crank_gun:'rifleShot',meteor_sling:'suppressedShot',hose_cannon:'flameShot',cold_lance:'suppressedShot',flare_pistol:'flameShot',
        battle_rifle:'rifleShot',bullpup:'rifleShot',short_carbine:'rifleShot',pdw:'rifleShot',subsonic_rifle:'suppressedShot',semi_sniper:'sniperShot',coil_rifle:'sniperShot',slug_gun:'shotgunShot',
        squad_mg:'rifleShot',riot_launcher:'shotgunShot',smoke_launcher:'suppressedShot',machine_pistol:'sidearmShot',heavy_revolver:'sidearmShot',stun_gun:'suppressedShot',doorkicker:'shotgunShot',carpet_roll:'shotgunShot',thunderhead:'rifleShot',long_goodbye:'sniperShot'
    }[weaponId] || null;
}

export function weaponHandlingSound(weaponId) {
    return {
        blunderbuss:'shotgunPump',handcannon:'handgunClick',longrifle:'sniperReload',
        repeater:'rifleReload',musket:'rifleReload',shortbow:'rifleReload',crossbow:'rifleReload',firelance:'rifleReload',
        smg:'rifleReload',lmg:'rifleReload',auto_shotgun:'shotgunPump',anti_materiel:'sniperReload',grenade_launcher:'sniperReload',
        rivet_gun:'rifleReload',coach_gun:'shotgunPump',thorn_rifle:'rifleReload',rib_bow:'handgunClick',lamp_rifle:'sniperReload',crystal_splitter:'sniperReload',
        crank_gun:'rifleReload',meteor_sling:'sniperReload',hose_cannon:'rifleReload',cold_lance:'rifleReload',flare_pistol:'handgunClick',
        battle_rifle:'rifleReload',bullpup:'rifleReload',short_carbine:'rifleReload',pdw:'rifleReload',subsonic_rifle:'rifleReload',semi_sniper:'sniperReload',coil_rifle:'sniperReload',slug_gun:'shotgunPump',
        squad_mg:'rifleReload',riot_launcher:'shotgunPump',smoke_launcher:'shotgunPump',machine_pistol:'handgunClick',heavy_revolver:'handgunClick',stun_gun:'handgunClick',doorkicker:'shotgunPump',carpet_roll:'shotgunPump',thunderhead:'rifleReload',long_goodbye:'rifleReload'
    }[weaponId] || null;
}

export function impactSound(family) {
    return { unit:'impactUnit',metal:'impactMetal',glass:'impactGlass',ice:'impactGlass',wood:'impactWood',plant:'impactWood',stone:'impactStone',earth:'impactStone' }[family] || 'impactStone';
}

const clampVolume = value => Number.isFinite(Number(value)) ? Math.max(0, Math.min(1, Number(value))) : 0.65;

export class SoundPlayer {
    constructor({ volume = 0.65, contextFactory = () => {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        return Context ? new Context() : null;
    } } = {}) {
        this.volume = clampVolume(volume);
        this.contextFactory = contextFactory;
        this.buffers = new Map();
        this.voices = new Set();
        this.buses = {};
        this.busVolume = { sfx: 1, ui: 1, ambience: 0.8, music: 0.6 };
        this.lastPlayed = new Map();
        this.listener = null;
        this.active = true;
        this.unlock = this.unlock.bind(this);
        globalThis.window?.addEventListener('pointerdown', this.unlock, { capture: true });
        globalThis.window?.addEventListener('keydown', this.unlock, { capture: true });
        globalThis.document?.addEventListener('visibilitychange', () => {
            if (document.hidden) this.stopAll();
        });
    }

    resolve(name) {
        const cue = CUES[name] || (SOUNDS[name] ? { files: [SOUNDS[name]], bus: 'sfx' } : null);
        return cue?.files?.length ? cue : null;
    }
    loadBuffer(name) {
        const cue = this.resolve(name);
        return cue ? this.loadFile(cue.files[0]) : Promise.resolve(null);
    }
    loadFile(file) {
        if (!this.context || !file) return Promise.resolve(null);
        if (this.buffers.has(file)) return this.buffers.get(file);
        const p = fetch(`/assets/audio/${file}`)
            .then(response => {
                if (!response.ok) throw Error(`HTTP ${response.status}`);
                return response.arrayBuffer();
            })
            .then(bytes => this.context.decodeAudioData(bytes))
            .catch(error => { console.warn(`Sound unavailable: ${file}`, error.message); return null; });
        this.buffers.set(file, p);
        return p;
    }

    unlock() {
        try {
            if (!this.context) {
                this.context = this.contextFactory();
                if (!this.context) return;
                this.master = this.context.createGain();
                this.master.gain.value = this.volume;
                this.master.connect(this.context.destination);

                for (const bus of CUE_BUSES) {
                    const g = this.context.createGain();
                    g.gain.value = this.busVolume[bus] ?? 1;
                    g.connect(this.master);
                    this.buses[bus] = g;
                }
                setTimeout(() => {
                    if (!this.context || !this.active) return;
                    for (const k of ['uiSelect', 'uiConfirm', 'footsteps']) this.loadBuffer(k);
                }, 400);
            }
            if (this.context.state === 'suspended') this.context.resume().catch(() => {});
        } catch {  }
    }

    setBusVolume(bus, value) {
        this.busVolume[bus] = clampVolume(value);
        if (this.buses[bus]) this.buses[bus].gain.value = this.busVolume[bus];
    }

    setVolume(value) {
        this.volume = clampVolume(value);
        if (this.master) this.master.gain.value = this.volume;
        if (!this.volume) this.stopAll();
    }

    play(name, { loop = false, volume = 1, rate = 1, at = null } = {}) {
        const silent = () => {};
        const cue = name ? this.resolve(name) : null;
        if (!cue || !this.active || !this.volume || globalThis.document?.hidden || !this.context) return silent;
        const now = performance.now();
        if (cue.cooldownMs && now - (this.lastPlayed.get(name) ?? -Infinity) < cue.cooldownMs) return silent;
        this.lastPlayed.set(name, now);
        loop = loop || !!cue.loop;
        volume *= cue.volume ?? 1;
        if (cue.rateJitter) rate *= 1 + (Math.random() * 2 - 1) * cue.rateJitter;

        if (at && cue.ref && this.listener) volume *= cue.ref / (cue.ref + Math.hypot(at.x - this.listener.x, at.y - this.listener.y));
        const file = cue.files[cue.files.length > 1 ? Math.floor(Math.random() * cue.files.length) : 0];
        const output = this.buses[cue.bus] || this.master;

        if (this.voices.size >= 12) this.voices.values().next().value();
        let source, gain, stopped = false;
        const started = now;
        const stop = () => {
            if (stopped) return;
            stopped = true;
            if (source) { source.onended = null; source.stop(); source.disconnect(); gain.disconnect(); }
            this.voices.delete(stop);
        };
        this.voices.add(stop);
        this.loadFile(file).then(buffer => {
            if (stopped) return;

            if (!buffer || !this.active || !this.volume || globalThis.document?.hidden || this.context.state !== 'running' || (!loop && performance.now() - started > 400)) { stop(); return; }
            source = this.context.createBufferSource();
            source.buffer = buffer;
            source.loop = loop;
            source.playbackRate.value = Math.max(0.5, Math.min(3, rate));
            gain = this.context.createGain();
            gain.gain.value = volume;
            source.connect(gain);
            gain.connect(output);
            source.onended = () => { source.disconnect(); gain.disconnect(); this.voices.delete(stop); stopped = true; };
            source.start();
        }).catch(() => stop());
        return stop;
    }

    stopAll() { for (const stop of [...this.voices]) stop(); }
}
