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
    hub.handleMissionMessage(launched1.roomId, 'c1', 'hb', {}, 30000);
    hub.handleMissionMessage(launched1.roomId, 'c2', 'hb', {}, 30000);
    hub.handleMissionMessage(launched1.roomId, 'c1', 'hb', {}, 50000);
    hub.handleMissionMessage(launched1.roomId, 'c2', 'hb', {}, 50000);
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
    hub2.importState(hub.core ? hub.core.exportState() : hub.exportState(), 62000);
    assert.equal(hub2.missionRooms.get(launched1.roomId).log.length, p1.seq);
});

test('CoopHubCore avoids double-counting viewers, removes rooms on leave, and evicts dead/ghost sockets', () => {
    const closed = [];
    let seq = 1;
    const hub = new CoopHubCore({
        randomId: () => `id-${seq++}`,
        close: (connId, code, reason) => closed.push({ connId, code, reason })
    });

    // 1. Unjoined 0-seat staging room is hidden from lobby directory and pruned after 15s.
    const { roomId: emptyId } = hub.createStagingRoom({ contract: CONTENT_CONTRACT }, 1000);
    assert.equal(hub.getLobbies('v1', 1050).lobbies.length, 0);
    hub.reconcileConnections(new Set(), 17000);
    assert.equal(hub.stagingRooms.has(emptyId), false);

    // 2. Viewer polls /api/lobbies -> joins staging with same viewerId -> onlineCount stays 1 (not 2!).
    const l1 = hub.getLobbies('tab-1', 20000);
    assert.equal(l1.onlineCount, 1);
    assert.equal(l1.browsingCount, 1);
    const { roomId: sId } = hub.createStagingRoom({ contract: CONTENT_CONTRACT }, 20100);
    hub.joinStaging(sId, 'c1', { contract: CONTENT_CONTRACT, viewerId: 'tab-1' }, 20200);
    const l2 = hub.getLobbies('', 20300);
    assert.equal(l2.onlineCount, 1);
    assert.equal(l2.browsingCount, 0);
    assert.equal(l2.lobbies.length, 1);

    // Consented leave removes staging room immediately.
    hub.leaveStaging(sId, 'c1');
    const l3 = hub.getLobbies('', 20400);
    assert.equal(l3.onlineCount, 0);
    assert.equal(l3.lobbies.length, 0);
    assert.equal(hub.stagingRooms.has(sId), false);

    // 3. Ghost socket missing from liveConnIds is evicted from staging and mission immediately/gracefully.
    const { roomId: s2 } = hub.createStagingRoom({ contract: CONTENT_CONTRACT }, 30000);
    hub.joinStaging(s2, 'ghost-s', { contract: CONTENT_CONTRACT }, 30100);
    assert.equal(hub.reconcileConnections(new Set(), 30200), true);
    assert.equal(hub.stagingRooms.has(s2), false);

    const { roomId: m1 } = hub.createMissionRoom({ contract: CONTENT_CONTRACT, desc: { scenario: 'proving-grounds', asyncCoop: true, turnTimeLimit: 60 } }, 40000);
    hub.joinMission(m1, 'ghost-m', { contract: CONTENT_CONTRACT }, 40100);
    // Socket disappears from liveConnIds -> disconnected immediately (0 active matches), then pruned after 15s grace.
    assert.equal(hub.reconcileConnections(new Set(), 41000), true);
    assert.equal(hub.getLobbies('', 41000).activeMatches.length, 0);
    assert.equal(hub.reconcileConnections(new Set(), 57000), true);
    assert.equal(hub.missionRooms.has(m1), false);

    // 4. Half-open socket silent past heartbeat timeout (>60s staging, >60s mission) is closed & evicted.
    const { roomId: s3 } = hub.createStagingRoom({ contract: CONTENT_CONTRACT }, 60000);
    hub.joinStaging(s3, 'stale-s', { contract: CONTENT_CONTRACT }, 60000);
    hub.handleStagingMessage(s3, 'stale-s', 'hb', {}, 70000);
    hub.onAlarm(100000); // 30s since hb -> still alive
    assert.equal(hub.stagingRooms.has(s3), true);
    hub.onAlarm(131000); // 61s since hb -> evicted
    assert.equal(hub.stagingRooms.has(s3), false);

    const { roomId: m2 } = hub.createMissionRoom({ contract: CONTENT_CONTRACT, desc: { scenario: 'proving-grounds', asyncCoop: true, turnTimeLimit: 60 } }, 140000);
    hub.joinMission(m2, 'stale-m', { contract: CONTENT_CONTRACT }, 140000);
    hub.handleMissionMessage(m2, 'stale-m', 'hb', {}, 150000);
    hub.onAlarm(211000); // 61s since hb -> disconnected
    assert.equal(hub.getLobbies('', 211000).activeMatches.length, 0);
    hub.onAlarm(227000); // >15s empty disconnected grace -> room deleted
    assert.equal(hub.missionRooms.has(m2), false);
    assert.ok(closed.some(c => c.connId === 'stale-s' && c.code === 4008));
    assert.ok(closed.some(c => c.connId === 'stale-m' && c.code === 4008));

    // 5. Beacon leave=1 clears viewer immediately.
    assert.equal(hub.getLobbies('tab-2', 240000).onlineCount, 1);
    assert.equal(hub.getLobbies('tab-2', 240100, { leave: true }).onlineCount, 0);
});

test('CoopHubCore clears orphan alarms on leave, preserves heartbeat across hibernation, and isolates alarms across rooms', () => {
    const alarms = [];
    const hub = new CoopHubCore({
        setAlarm: ms => alarms.push(ms)
    });

    // Room A create -> join -> leave clears the alarm with null.
    const { roomId: roomA } = hub.createStagingRoom({ contract: CONTENT_CONTRACT }, 1000);
    hub.joinStaging(roomA, 'cA', { contract: CONTENT_CONTRACT, viewerId: 'vA' }, 1100);
    alarms.length = 0;
    hub.leaveStaging(roomA, 'cA', 1200);
    assert.equal(hub.stagingRooms.has(roomA), false);
    assert.equal(alarms.at(-1), null);

    // Room B create -> join -> ready -> stale alarm check from Room A's window does NOT evict Room B.
    const { roomId: roomB } = hub.createStagingRoom({ contract: CONTENT_CONTRACT }, 1500);
    hub.joinStaging(roomB, 'cB', { contract: CONTENT_CONTRACT, viewerId: 'vA' }, 1600);
    hub.handleStagingMessage(roomB, 'cB', 'ready', { revision: 1, ready: true }, 1700);
    hub.onAlarm(36000); // 34.3s after ready -> within 60s hb window, Room B stays open
    assert.equal(hub.stagingRooms.has(roomB), true);
    assert.equal(hub.stagingRooms.get(roomB).seats[0].ready, true);

    // Heartbeat at +20s survives DO hibernation (exportState -> importState) so +70s does not evict Room B.
    hub.handleStagingMessage(roomB, 'cB', 'hb', {}, 20000);
    const saved = hub.exportState();
    const hibernated = new CoopHubCore({ setAlarm: ms => alarms.push(ms) });
    hibernated.importState(saved, 55000);
    hibernated.reconcileConnections(new Set(['cB']), 65000); // 45s since hb at 20000 < 60s
    assert.equal(hibernated.stagingRooms.has(roomB), true);
    hibernated.onAlarm(81000); // 61s since hb -> now evicted
    assert.equal(hibernated.stagingRooms.has(roomB), false);
});
