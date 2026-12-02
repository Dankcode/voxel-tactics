import test from 'node:test';
import assert from 'node:assert/strict';
import { CoopHubCore } from '../../cloudflare/CoopHubCore.js';
import { CONTENT_CONTRACT } from '../../shared/session/ContentContract.js';
import { createBattle } from '../../shared/session/Scenarios.js';
import { applyRelayIntent } from '../../shared/session/RelayStep.js';
import { formatMarkerChat } from '../../shared/battle/Markers.js';
import { buildingAt } from '../../shared/mission/BuildingTags.js';

function createPeerHarness(hub, connId) {
    const peer = {
        connId,
        inbox: [],
        battle: null,
        seq: 0,
        playerId: null,
        timeouts: []
    };
    return peer;
}

test('Cloudflare CoopHubCore + RelayStep supports lobby list, ready up, markers, independent turns, and alarm timeout AI', async () => {
    const peers = new Map();
    let scheduledAlarm = null;
    let seqId = 1;

    const hub = new CoopHubCore({
        randomId: () => `tok-${seqId++}`,
        setAlarm: ms => { scheduledAlarm = ms; },
        send: (connId, type, data) => {
            const p = peers.get(connId);
            if (!p) return;
            p.inbox.push({ type, data });
            if (type === 'init') {
                p.playerId = data.playerId;
                p.battle = createBattle(data.desc);
                p.seq = 0;
                for (const entry of data.log) {
                    assert.equal(entry.seq, ++p.seq);
                    applyRelayIntent(p.battle, entry.intent);
                }
            } else if (type === 'intent' && p.battle) {
                if (data.seq > p.seq) {
                    assert.equal(data.seq, p.seq + 1);
                    applyRelayIntent(p.battle, data.intent);
                    p.seq = data.seq;
                }
            } else if (type === 'turnTimeout') {
                p.timeouts.push(data);
            }
        }
    });

    const p1 = createPeerHarness(hub, 'c1');
    const p2 = createPeerHarness(hub, 'c2');
    peers.set('c1', p1);
    peers.set('c2', p2);

    // 1. Create staging room -> shows in getLobbies with Player 1 and 60s independent turns.
    const { roomId: stagingId } = hub.createStagingRoom({
        contract: CONTENT_CONTRACT,
        desc: { scenario: 'proving-grounds', seed: 4, debug: true }
    }, 1000);
    hub.joinStaging(stagingId, 'c1', { contract: CONTENT_CONTRACT, name: 'Ignored1' }, 1000);
    const dir1 = hub.getLobbies('browser-2', 1100);
    assert.equal(dir1.backend, 'cloudflare-do');
    assert.equal(dir1.lobbies.length, 1);
    assert.equal(dir1.lobbies[0].players[0].name, 'Player 1');
    assert.equal(dir1.lobbies[0].asyncCoop, true);
    assert.equal(dir1.lobbies[0].turnTimeLimit, 60);

    // 2. Player 2 joins -> cannot launch until both ready up.
    hub.joinStaging(stagingId, 'c2', { contract: CONTENT_CONTRACT, name: 'Ignored2' }, 1200);
    hub.handleStagingMessage(stagingId, 'c1', 'launch', {}, 1250);
    assert.match(p1.inbox.at(-1).data.message, /ready up/i);

    const rev = p1.inbox.filter(m => m.type === 'state').at(-1).data.revision;
    hub.handleStagingMessage(stagingId, 'c1', 'ready', { revision: rev, ready: true }, 1300);
    hub.handleStagingMessage(stagingId, 'c2', 'ready', { revision: rev, ready: true }, 1350);
    hub.handleStagingMessage(stagingId, 'c1', 'launch', {}, 1400);

    const launched1 = p1.inbox.find(m => m.type === 'launched')?.data;
    const launched2 = p2.inbox.find(m => m.type === 'launched')?.data;
    assert.ok(launched1 && launched2 && launched1.roomId === launched2.roomId);

    // 3. Configure short 1s timer on a mission or use the launched mission (60s -> advance clock to 61450ms).
    hub.joinMission(launched1.roomId, 'c1', { contract: CONTENT_CONTRACT, ticket: launched1.ticket }, 1450);
    hub.joinMission(launched2.roomId, 'c2', { contract: CONTENT_CONTRACT, ticket: launched2.ticket }, 1500);
    assert.equal(p1.playerId, 'P1');
    assert.equal(p2.playerId, 'P2');
    assert.equal(p1.battle.hash(), p2.battle.hash());

    // 4. Concurrent movement at same expectedSeq + concise building & enemy marker chatlogs.
    const seqBefore = p1.seq;
    const u0 = p1.battle.unit('p0');
    const u1 = p2.battle.unit('p1');
    const d0 = [...p1.battle.reach(u0, 2).nodes.values()].find(n => (n.x !== u0.x || n.y !== u0.y) && !p1.battle.occupant(n.x, n.y, n.z));
    const d1 = [...p2.battle.reach(u1, 2).nodes.values()].find(n => (n.x !== u1.x || n.y !== u1.y) && !p2.battle.occupant(n.x, n.y, n.z));
    hub.handleMissionMessage(launched1.roomId, 'c1', 'intent', { nonce: 'm1', expectedSeq: seqBefore, intent: { type: 'move', unitId: 'p0', to: d0 } }, 1600);
    hub.handleMissionMessage(launched1.roomId, 'c2', 'intent', { nonce: 'm2', expectedSeq: seqBefore, intent: { type: 'move', unitId: 'p1', to: d1 } }, 1610);
    assert.equal(p1.battle.hash(), p2.battle.hash());

    const bldg = p1.battle.mission.buildings.find(b => b.tag);
    let spot = null;
    for (let x = bldg.x0; x < bldg.x0 + bldg.w && !spot; x++) {
        for (let y = bldg.y0; y < bldg.y0 + bldg.d && !spot; y++) {
            if (p1.battle.store.isSolid(x, y, 1) && buildingAt(p1.battle.mission, x, y)?.id === bldg.id) spot = { x, y, z: 1 };
        }
    }
    hub.handleMissionMessage(launched1.roomId, 'c1', 'intent', { nonce: 'mk1', expectedSeq: p1.seq, intent: { type: 'mark', unitId: 'p0', color: 'blue', at: spot } }, 1700);
    assert.equal(formatMarkerChat(p2.battle.mission, p2.battle.markers.at(-1), p2.battle).text, `Player 1 marked a spot in ${bldg.tag}`);

    const enemy = p1.battle.unitsOf('enemy').find(e => !e.drone);
    const visSpot = [...p1.battle.reach(u0, 2).nodes.values()].find(n => (n.x !== u0.x || n.y !== u0.y) && !p1.battle.occupant(n.x, n.y, n.z) && p1.battle.sightLine(p1.battle.eye(u0), { x: n.x + 0.5, y: n.y + 0.5, h: n.z + 2.2 }));
    hub.handleMissionMessage(launched1.roomId, 'c1', 'intent', { nonce: 'tp', expectedSeq: p1.seq, intent: { type: 'debug', op: 'teleport', unitId: enemy.id, to: visSpot } }, 1750);
    hub.handleMissionMessage(launched1.roomId, 'c1', 'intent', { nonce: 'mk2', expectedSeq: p1.seq, intent: { type: 'mark', unitId: 'p0', color: 'red', targetId: enemy.id, at: { x: enemy.x, y: enemy.y, z: enemy.z } } }, 1800);
    assert.equal(formatMarkerChat(p2.battle.mission, p2.battle.markers.at(-1), p2.battle).text, 'Player 1 marked an enemy');

    // 5. Independent end turn for P2 at t=2000 (resets P2 deadline to 62000) while P1 times out at t=61500.
    hub.handleMissionMessage(launched1.roomId, 'c2', 'intent', { nonce: 'end2', expectedSeq: p2.seq, intent: { type: 'endTurn', side: 'player' } }, 2000);
    assert.equal(p1.battle.personalTurns.P2, 1);
    assert.equal(p1.battle.personalTurns.P1 || 0, 0);
    assert.equal(p1.battle.hash(), p2.battle.hash());

    assert.ok(scheduledAlarm > 0);
    const battleLogBefore = p1.battle.log.length;
    hub.onAlarm(61500);
    assert.equal(p1.timeouts.length, 1);
    assert.equal(p1.timeouts[0].playerId, 'P1');
    assert.equal(p1.battle.personalTurns.P1, 1);
    const timeoutEvents = p1.battle.log.slice(battleLogBefore);
    assert.ok(
        timeoutEvents.some(e => (e.unitId === 'p0' || e.unitId === 'p2') && ['move', 'shot', 'melee', 'overwatch', 'reload', 'ability', 'door', 'breach'].includes(e.t)),
        'timeout AI acted with Player 1 units'
    );
    assert.equal(p1.battle.hash(), p2.battle.hash());

    // 6. Export / import persistence preserves state for late sync / snapshot.
    const hub2 = new CoopHubCore();
    hub2.importState(hub.core ? hub.core.exportState() : hub.exportState());
    assert.equal(hub2.missionRooms.get(launched1.roomId).log.length, p1.seq);
});
