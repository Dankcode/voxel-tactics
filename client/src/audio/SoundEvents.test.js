// PLAN-17: optional cue slots fire from game events only once they have clips; footsteps follow the floor material.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventPlayer } from '../anim/EventPlayer.js';
import { CUES } from './SoundCues.js';
import { VoxelStore } from '../../../shared/voxel/VoxelStore.js';
import { MAT } from '../../../shared/voxel/Materials.js';

function presentation(store) {
    const calls = [], unit = { id: 'p0', side: 'player', type: 'vanguard' };
    const view = { unit, group: { scale: { y: 1 } }, animator: { play() {} }, face() {}, setCell() {}, worldPosition: () => ({}) };
    const game = { audio: { play(name, options) { if (name) calls.push(['play', name, options]); return () => calls.push(['stop', name]); } },
        views: new Map([['p0', view]]), hud: { refresh() {} }, updateEnemyVisibility() {}, isVisible: () => false, battle: { store } };
    const player = new EventPlayer(game); player.speed = 100;
    return { player, calls };
}
const fill = (names, files) => { const saved = names.map(n => [n, CUES[n].files]); for (const n of names) CUES[n].files = files; return () => { for (const [n, f] of saved) CUES[n].files = f; }; };

test('empty slots stay silent: vault, climb and drops make no calls until they have clips', async () => {
    const store = new VoxelStore(6, 2, 6);
    for (let x = 0; x < 6; x++) store.set(x, 0, 0, MAT.concrete);
    const { player, calls } = presentation(store);
    const path = [{ x: 0, y: 0, z: 3 }, { x: 1, y: 0, z: 3 }, { x: 3, y: 0, z: 3 }, { x: 3, y: 0, z: 4 }, { x: 4, y: 0, z: 1 }];
    await player.play({ t: 'move', unitId: 'p0', path, kinds: ['walk', 'vault', 'climb', 'walk'] });
    assert.deepEqual([...new Set(calls.map(c => c[1]))], ['footsteps'], 'only the generic loop');
});

test('filled slots play: surface footsteps, vault, ladder loop and landing', async () => {
    const restore = fill(['stepWood', 'stepConcrete', 'vault', 'ladderClimb', 'jumpLand'], ['heal.wav']);
    try {
        const store = new VoxelStore(8, 2, 8);
        for (let x = 0; x < 8; x++) store.set(x, 0, 0, x < 2 ? MAT.concrete : MAT.plank);
        const { player, calls } = presentation(store);
        const path = [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, { x: 4, y: 0, z: 1 }, { x: 5, y: 0, z: 3 }, { x: 6, y: 0, z: 0 }];
        await player.play({ t: 'move', unitId: 'p0', path, kinds: ['walk', 'walk', 'vault', 'climb', 'climb', 'walk'] });
        const seq = calls.map(c => c.join(':').replace(/:\[object Object\]|:undefined/g, ''));
        assert.deepEqual(seq, ['play:stepConcrete', 'stop:stepConcrete', 'play:stepWood', 'stop:stepWood', 'play:vault', 'play:ladderClimb',
            'stop:ladderClimb', 'play:jumpLand', 'play:stepWood', 'stop:stepWood']);
    } finally { restore(); }
});
