// PLAN-17: cue registry, mix buses and the environmental sound director.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CUES, CUE_BUSES, registerCue, cueReady } from './SoundCues.js';
import { SoundPlayer } from './SoundPlayer.js';
import { AmbienceDirector, AMBIENCES, WEATHER_SOUNDS, DECOR_SOUND_SPEC } from './Ambience.js';
import { themeProfile } from '../../../shared/content/ThemeProfiles.js';
import { PLOT_FAMILIES } from '../../../shared/mapgen/PlotCatalogue.js';

const flush = () => new Promise(resolve => setImmediate(resolve));
function fakeContext() {
    const gains = [];
    return {
        state: 'running', destination: {}, sources: [], gains,
        createGain() { const g = { gain: { value: 1 }, targets: [], connect(t) { this.targets.push(t); }, disconnect() {} }; gains.push(g); return g; },
        decodeAudioData: async () => ({}),
        createBufferSource() {
            const source = { playbackRate: { value: 1 }, targets: [], connect(t) { this.targets.push(t); }, disconnect() {},
                start() { this.started = true; }, stop() { this.stopped = true; } };
            this.sources.push(source); return source;
        }
    };
}

test('every cue names a bus, every listed clip exists, and every scape refers to real cues', () => {
    for (const [name, cue] of Object.entries(CUES)) {
        assert.ok(CUE_BUSES.includes(cue.bus), `${name} bus`);
        for (const f of cue.files) assert.ok(existsSync(new URL(`../../public/assets/audio/${f}`, import.meta.url)), `${name}: ${f}`);
    }
    const used = [...Object.values(AMBIENCES), ...Object.values(WEATHER_SOUNDS)].flatMap(a => [a.bed, a.bedNight, ...(a.spots || []).map(s => s.cue)]).filter(Boolean);
    for (const c of [...used, ...Object.values(DECOR_SOUND_SPEC)]) assert.ok(CUES[c], `unknown cue ${c}`);
    for (const a of Object.values(AMBIENCES)) for (const s of a.spots || []) assert.ok(!CUES[s.cue].loop, `${s.cue}: one-shots must not loop`);
    for (const family of Object.keys(PLOT_FAMILIES)) assert.ok(AMBIENCES[themeProfile(family).ambience], family);
});

test('empty cue slots are silent; filled cues play on their bus with cooldown and distance falloff', async t => {
    t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
    const context = fakeContext(), audio = new SoundPlayer({ contextFactory: () => context });
    audio.unlock(); await flush();
    assert.equal(cueReady('death'), false);
    audio.play('death'); await flush();
    assert.equal(context.sources.length, 0, 'a slot without clips makes no sound');
    registerCue('testAmb', { files: ['heal.wav'], bus: 'ambience', cooldownMs: 10000, ref: 5 });
    audio.listener = { x: 0, y: 0 };
    audio.play('testAmb', { at: { x: 5, y: 0 } }); await flush();
    audio.play('testAmb'); await flush();
    assert.equal(context.sources.length, 1, 'cooldown drops the second play');
    const voiceGain = context.sources[0].targets[0];
    assert.ok(Math.abs(voiceGain.gain.value - 0.5) < 1e-9, 'half volume at the reference distance');
    assert.equal(voiceGain.targets[0], audio.buses.ambience, 'routed to the ambience bus');
    audio.setBusVolume('ambience', 0.25);
    assert.equal(audio.buses.ambience.gain.value, 0.25);
    delete CUES.testAmb;
});

test('the director plays the theme bed, schedules one-shots, crossfades the interior tone and runs prop emitters', () => {
    const calls = [], stops = [];
    const audio = { play(name, opts = {}) { calls.push({ name, ...opts }); return () => stops.push(name); } };
    const amb = new AmbienceDirector(audio);
    const mission = { meta: { plot: { family: 'suburb' }, timeOfDay: 'night' },
        visual: { decor: [{ kind: 'traffic_signal', x: 3, y: 3 }, { kind: 'wall_vent', x: 40, y: 40 }, { kind: 'bench', x: 4, y: 4 }] } };
    amb.start(mission);
    assert.deepEqual(calls.map(c => c.name), ['ambSuburbNight', 'musicExplore'], 'night bed for the suburb, exploration music');
    assert.ok(!amb.timers.some(t => t.spot.cue === 'ambBirds'), 'day-only one-shots are skipped at night');
    calls.length = 0;
    for (let i = 0; i < 400; i++) amb.update(0.5, { listener: { x: 2, y: 2 } });
    assert.ok(calls.some(c => c.name === 'ambDogBark'), 'one-shots fire over time');
    const emitters = calls.filter(c => c.name.startsWith('emit'));
    assert.deepEqual(emitters.map(c => c.name), ['emitTrafficSignal'], 'only the nearby prop emitter runs');
    assert.deepEqual(emitters[0].at, { cue: 'emitTrafficSignal', x: 3, y: 3 });
    calls.length = 0;
    amb.update(0.1, { listener: { x: 2, y: 2 }, indoor: true });
    assert.ok(calls.some(c => c.name === 'ambInterior'), 'room tone indoors');
    amb.update(0.1, { listener: { x: 2, y: 2 }, indoor: false });
    assert.ok(stops.includes('ambInterior'), 'room tone stops outdoors');
    amb.setCombat(true);
    assert.ok(stops.includes('musicExplore') && calls.at(-1).name === 'musicCombat', 'contact switches to combat music');
    amb.setCombat(true);
    assert.equal(calls.filter(c => c.name === 'musicCombat').length, 1, 'no restart when already in combat');
    amb.stop();
    assert.ok(stops.includes('ambSuburbNight') && stops.includes('emitTrafficSignal') && stops.includes('musicCombat'));
    calls.length = 0;
    amb.update(1, { listener: { x: 2, y: 2 } });
    assert.equal(calls.length, 0, 'nothing plays after stop');
    amb.start({ meta: { theme: 'Industrial', timeOfDay: 'day', underground: { openings: [] } } });
    assert.deepEqual(calls.map(c => c.name), ['ambIndustrial', 'ambUnderground', 'musicExplore'], 'theme name fallback and the underground layer');
    calls.length = 0;
    const field = { fires: new Map([['5,5,2', 2], ['5,5,3', 2]]), surfaces: new Map([['6,5,1', { effect: 'burning', rounds: 2 }], ['30,30,1', { effect: 'wet' }]]) };
    assert.deepEqual(AmbienceDirector.fireCells(field).map(f => `${f.x},${f.y}`), ['5,5', '6,5'], 'fire tiles, one per column, no wet');
    amb.update(1.5, { listener: { x: 5, y: 6 }, field });
    assert.deepEqual(calls.filter(c => c.name === 'fireLoop').map(c => `${c.at.x},${c.at.y}`), ['5,5', '6,5'], 'fire loops near the camera');
});

test('every cue is triggered somewhere in the client (no orphan slots)', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const root = new URL('../', import.meta.url);
    const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? walk(new URL(`${d.name}/`, dir)) : d.name.endsWith('.js') && !d.name.endsWith('.test.js') && d.name !== 'SoundCues.js' ? [readFileSync(new URL(d.name, dir), 'utf8')] : []);
    const src = walk(root).join('\n');
    const dynamic = name => /^step[A-Z]/.test(name) && src.includes("'stepWood'");   // footsteps resolve by surface
    const orphans = Object.keys(CUES).filter(n => !src.includes(`'${n}'`) && !dynamic(n));
    assert.deepEqual(orphans, []);
});
