import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import colyseus from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client } from 'colyseus.js';
import { StagingRoom } from '../src/StagingRoom.js';
import { MissionRoom } from '../src/MissionRoom.js';
import { registerLobbyRoutes } from '../src/LobbyRoutes.js';
import { OnlineSession } from '../../client/src/net/OnlineSession.js';
import { CONTENT_CONTRACT } from '../../shared/session/ContentContract.js';
import { formatMarkerChat } from '../../shared/battle/Markers.js';
import { buildingAt } from '../../shared/mission/BuildingTags.js';
import { alive } from '../../shared/battle/Units.js';

const delay = ms => new Promise(r => setTimeout(r, ms));
async function until(predicate, limitMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < limitMs) {
        if (predicate()) return;
        await delay(20);
    }
    assert.ok(predicate(), 'condition reached before timeout');
}
const nextMsg = (room, type) => new Promise(r => room.onMessage(type, r));

async function setupServer() {
    const app = express();
    app.use(express.json({ limit: '64kb' }));
    registerLobbyRoutes(app, colyseus.matchMaker);
    const server = http.createServer(app);
    const gs = new colyseus.Server({ transport: new WebSocketTransport({ server }) });
    gs.define('staging', StagingRoom);
    gs.define('mission', MissionRoom);
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    return {
        url: `ws://127.0.0.1:${port}`,
        httpUrl: `http://127.0.0.1:${port}`,
        close: () => gs.gracefullyShutdown(false)
    };
}

async function launchTwoViaLobby(srv, desc = {}) {
    const client = new Client(srv.url);
    const a = await client.create('staging', { contract: CONTENT_CONTRACT, desc });
    let state = null;
    a.onMessage('state', m => { state = m; });
    a.onMessage('seat', () => {});
    a.onMessage('error', () => {});
    await until(() => state);

    const lobbies = await (await fetch(`${srv.httpUrl}/api/lobbies`)).json();
    const roomInfo = lobbies.lobbies.find(l => l.roomId === a.roomId);
    assert.ok(roomInfo, 'lobby visible in online list');

    const b = await client.joinById(roomInfo.roomId, { contract: CONTENT_CONTRACT });
    b.onMessage('state', () => {});
    b.onMessage('seat', () => {});
    b.onMessage('error', () => {});
    await until(() => state.seats.length === 2);

    a.send('ready', { revision: state.revision, ready: true });
    b.send('ready', { revision: state.revision, ready: true });
    await until(() => state.seats.every(s => s.ready));

    const laP = nextMsg(a, 'launched');
    const lbP = nextMsg(b, 'launched');
    a.send('launch');
    const [la, lb] = await Promise.all([laP, lbP]);

    const sa = await OnlineSession.connect({ url: srv.url, roomId: la.roomId, ticket: la.ticket });
    const sb = await OnlineSession.connect({ url: srv.url, roomId: lb.roomId, ticket: lb.ticket });
    await until(() => sa.seq === sb.seq);
    a.leave();
    b.leave();
    return { sa, sb };
}

test('spawn, ownership, and gameplay mechanics stay deterministic and synced across peers', { timeout: 45000 }, async () => {
    const srv = await setupServer();
    let sa, sb;
    try {
        ({ sa, sb } = await launchTwoViaLobby(srv, {
            scenario: 'proving-grounds',
            seed: 4,
            debug: true,
            asyncCoop: true,
            turnTimeLimit: 60
        }));

        // 1. Spawn parity: distinct non-overlapping cells, identical coordinates/facing/visibility/ownership.
        assert.equal(sa.battle.hash(), sb.battle.hash());
        const paUnits = sa.battle.unitsOf('player');
        const pbUnits = sb.battle.unitsOf('player');
        assert.equal(paUnits.length, pbUnits.length);
        const coords = new Set(paUnits.map(u => `${u.x},${u.y},${u.z}`));
        assert.equal(coords.size, paUnits.length, 'every squad unit spawns on a distinct tile');
        for (let i = 0; i < paUnits.length; i++) {
            assert.deepEqual(
                [paUnits[i].x, paUnits[i].y, paUnits[i].z, paUnits[i].facing, paUnits[i].owner],
                [pbUnits[i].x, pbUnits[i].y, pbUnits[i].z, pbUnits[i].facing, pbUnits[i].owner]
            );
        }
        assert.deepEqual([...sa.battle.visibleTo('player')], [...sb.battle.visibleTo('player')]);

        // 2. Ownership enforcement.
        const p0 = sa.battle.unit('p0');
        const p1 = sb.battle.unit('p1');
        assert.equal(p0.owner, 'P1');
        assert.equal(p1.owner, 'P2');
        const crossReject = await sb.submit({ type: 'wait', unitId: p0.id });
        assert.equal(crossReject.ok, false);
        assert.equal(crossReject.reason, 'not_your_unit');

        // 3. Movement, inventory, ballistic shot, grenade destruction, reload, overwatch sync.
        const dest = [...sa.battle.reach(p0, 3).nodes.values()].find(n => (n.x !== p0.x || n.y !== p0.y) && !sa.battle.occupant(n.x, n.y, n.z));
        assert.ok(dest);
        assert.ok((await sa.submit({ type: 'move', unitId: p0.id, to: dest })).ok);
        assert.ok((await sb.submit({ type: 'setFireMode', unitId: p1.id, mode: 'single' })).ok);
        assert.ok((await sb.submit({ type: 'shoot', unitId: p1.id, aim: { point: { x: p1.x + 2, y: p1.y, h: p1.z + 1.5 } } })).ok);
        assert.ok((await sb.submit({ type: 'reload', unitId: p1.id })).ok);
        if ((p1.items.powder_bomb || 0) > 0 && p1.ap >= 2) {
            assert.ok((await sb.submit({ type: 'throw', unitId: p1.id, itemId: 'powder_bomb', to: { x: p1.x + 2, y: p1.y, z: p1.z } })).ok);
        }
        const p2 = sa.battle.unit('p2');
        assert.ok((await sa.submit({ type: 'overwatch', unitId: p2.id, weaponId: p2.weapon, toward: { x: p2.x + 6, y: p2.y } })).ok);

        await until(() => sa.seq === sb.seq);
        assert.equal(sa.battle.hash(), sb.battle.hash(), 'hashes match after movement, shooting, reload, throw, overwatch');
    } finally {
        sa?.leave();
        sb?.leave();
        await srv.close();
    }
});

test('markers sync across peers and produce concise building or enemy chatlog lines', { timeout: 45000 }, async () => {
    const srv = await setupServer();
    let sa, sb;
    try {
        ({ sa, sb } = await launchTwoViaLobby(srv, {
            scenario: 'proving-grounds',
            seed: 4,
            debug: true,
            asyncCoop: true,
            turnTimeLimit: 60
        }));

        const eventsB = [];
        sb.onEvents = evs => eventsB.push(...evs);

        // Find a solid voxel inside a tagged building on the map.
        const bldg = sa.battle.mission.buildings.find(b => b.tag);
        assert.ok(bldg, 'mission has a tagged building');
        let bldgSpot = null;
        for (let x = bldg.x0; x < bldg.x0 + bldg.w && !bldgSpot; x++) {
            for (let y = bldg.y0; y < bldg.y0 + bldg.d && !bldgSpot; y++) {
                if (sa.battle.store.isSolid(x, y, 1) && buildingAt(sa.battle.mission, x, y)?.id === bldg.id) {
                    bldgSpot = { x, y, z: 1 };
                }
            }
        }
        assert.ok(bldgSpot, 'building has a solid floor tile to mark');

        // 1. Player 1 marks a spot in building -> synced to Player 2 -> concise chatlog.
        assert.ok((await sa.submit({ type: 'mark', unitId: 'p0', color: 'blue', at: bldgSpot })).ok);
        await until(() => sa.seq === sb.seq && eventsB.some(e => e.t === 'marker' && e.action === 'put'));
        const putEv = eventsB.find(e => e.t === 'marker' && e.action === 'put');
        const bldgChat = formatMarkerChat(sb.battle.mission, putEv.marker, sb.battle);
        assert.equal(bldgChat.text, `Player 1 marked a spot in ${bldg.tag}`);
        assert.doesNotMatch(bldgChat.text, /\d+,\s*\d+|floor/i);

        // 2. Make an enemy visible and mark the enemy -> concise enemy chatlog.
        const p0 = sa.battle.unit('p0');
        const enemy = sa.battle.unitsOf('enemy').find(e => !e.drone);
        assert.ok(enemy);
        const visSpot = [...sa.battle.reach(p0, 2).nodes.values()].find(n =>
            (n.x !== p0.x || n.y !== p0.y)
            && !sa.battle.occupant(n.x, n.y, n.z)
            && sa.battle.sightLine(sa.battle.eye(p0), { x: n.x + 0.5, y: n.y + 0.5, h: n.z + 2.2 })
        );
        assert.ok(visSpot, 'open visible spot near p0 exists');
        assert.ok((await sa.submit({ type: 'debug', op: 'teleport', unitId: enemy.id, to: visSpot })).ok);
        await until(() => sa.battle.visibleTo('player').has(enemy.id) && sb.battle.visibleTo('player').has(enemy.id));

        assert.ok((await sa.submit({ type: 'mark', unitId: 'p0', color: 'red', targetId: enemy.id, at: { x: enemy.x, y: enemy.y, z: enemy.z } })).ok);
        await until(() => sa.seq === sb.seq && eventsB.filter(e => e.t === 'marker' && e.action === 'put').length >= 2);
        const enemyPutEv = eventsB.filter(e => e.t === 'marker' && e.action === 'put')[1];
        assert.equal(enemyPutEv.marker.targetId, enemy.id);
        const enemyChat = formatMarkerChat(sb.battle.mission, enemyPutEv.marker, sb.battle);
        assert.equal(enemyChat.text, 'Player 1 marked an enemy');

        // 3. Toggle off the building marker -> removed on both peers.
        assert.ok((await sa.submit({ type: 'mark', unitId: 'p0', color: 'blue', at: bldgSpot })).ok);
        await until(() => sa.seq === sb.seq);
        assert.equal(sa.battle.markers.length, 1);
        assert.equal(sb.battle.markers.length, 1);
        assert.equal(sa.battle.hash(), sb.battle.hash());
    } finally {
        sa?.leave();
        sb?.leave();
        await srv.close();
    }
});

test('independent turns allow concurrent player actions without stale rejections or waiting on teammates', { timeout: 45000 }, async () => {
    const srv = await setupServer();
    let sa, sb;
    try {
        ({ sa, sb } = await launchTwoViaLobby(srv, {
            scenario: 'proving-grounds',
            seed: 4,
            asyncCoop: true,
            turnTimeLimit: 60
        }));

        // Both peers submit intents simultaneously at the exact same expectedSeq without stale_command rejections.
        const p0 = sa.battle.unit('p0');
        const p1 = sb.battle.unit('p1');
        const d0 = [...sa.battle.reach(p0, 2).nodes.values()].find(n => (n.x !== p0.x || n.y !== p0.y) && !sa.battle.occupant(n.x, n.y, n.z));
        const d1 = [...sb.battle.reach(p1, 2).nodes.values()].find(n => (n.x !== p1.x || n.y !== p1.y) && !sb.battle.occupant(n.x, n.y, n.z));
        assert.ok(d0 && d1);

        const [rA, rB] = await Promise.all([
            sa.submit({ type: 'move', unitId: p0.id, to: d0 }),
            sb.submit({ type: 'move', unitId: p1.id, to: d1 })
        ]);
        assert.ok(rA.ok, `P1 concurrent move accepted (${rA.reason})`);
        assert.ok(rB.ok, `P2 concurrent move accepted (${rB.reason})`);
        await until(() => sa.seq === sb.seq);

        const p1ApBefore = sb.battle.unit('p1').ap;
        assert.ok(p1ApBefore > 0);

        // Player 1 ends their turn independently without Player 2 ending or waiting.
        const endA = await sa.submit({ type: 'endTurn', side: 'player' });
        assert.ok(endA.ok);
        await until(() => sa.seq === sb.seq && sa.battle.round === 2);

        // Player 1 refreshed to 4 AP while Player 2's partial AP was preserved.
        assert.equal(sa.battle.unit('p0').ap, 4);
        assert.equal(sa.battle.unit('p1').ap, p1ApBefore);
        assert.equal(sa.battle.personalTurns.P1, 1);
        assert.equal(sa.battle.personalTurns.P2 || 0, 0);
        assert.equal(sa.battle.hash(), sb.battle.hash());
    } finally {
        sa?.leave();
        sb?.leave();
        await srv.close();
    }
});

test('turn time limit triggers AI move and turn end on timeout while preserving sync', { timeout: 45000 }, async () => {
    const srv = await setupServer();
    let sa, sb, sa2, sb2, sa3, sb3;
    try {
        // 1. Independent turns with 1-second turn time limit.
        ({ sa, sb } = await launchTwoViaLobby(srv, {
            scenario: 'proving-grounds',
            seed: 4,
            asyncCoop: true,
            turnTimeLimit: 1
        }));
        assert.equal(sa.timers?.turnTimeLimitSec, 1);
        assert.ok(sa.timers?.deadlines?.P1 > 0);

        const timeouts1 = [];
        sa.onTurnTimeout = m => timeouts1.push(m);
        sb.onTurnTimeout = m => timeouts1.push(m);

        // P2 ends its turn right away so P2's timer resets while P1's timer expires first.
        assert.ok((await sb.submit({ type: 'endTurn', side: 'player' })).ok);
        await until(() => sa.seq === sb.seq);
        const p0Before = { x: sa.battle.unit('p0').x, y: sa.battle.unit('p0').y };
        const p1Before = { x: sa.battle.unit('p1').x, y: sa.battle.unit('p1').y };

        await until(() => timeouts1.some(t => t.playerId === 'P1'), 5000);
        await until(() => sa.seq === sb.seq && (sa.battle.personalTurns.P1 || 0) >= 1, 5000);

        const p1Timeout = timeouts1.find(t => t.playerId === 'P1');
        assert.equal(p1Timeout.label, 'Player 1');
        assert.ok(p1Timeout.actions >= 1, 'AI made at least one move for timed-out Player 1');
        const p0After = sa.battle.unit('p0');
        const p1After = sa.battle.unit('p1');
        assert.ok(p0After.x !== p0Before.x || p0After.y !== p0Before.y, 'Player 1 unit was moved by AI on timeout');
        assert.deepEqual([p1After.x, p1After.y], [p1Before.x, p1Before.y], 'Player 2 unit untouched by Player 1 timeout');
        assert.equal(sa.battle.hash(), sb.battle.hash());

        // 2. Classic shared turns with 1-second turn time limit.
        ({ sa: sa2, sb: sb2 } = await launchTwoViaLobby(srv, {
            scenario: 'proving-grounds',
            seed: 4,
            asyncCoop: false,
            turnTimeLimit: 1
        }));
        const timeouts2 = [];
        sa2.onTurnTimeout = m => timeouts2.push(m);
        await until(() => timeouts2.length >= 1 && sa2.battle.round >= 2 && sa2.seq === sb2.seq, 5000);
        assert.ok(timeouts2[0].actions >= 1, 'Classic squad timeout runs AI actions');
        assert.equal(sa2.battle.hash(), sb2.battle.hash());

        // 3. Turn time limit Off (0) does not auto-timeout.
        ({ sa: sa3, sb: sb3 } = await launchTwoViaLobby(srv, {
            scenario: 'proving-grounds',
            seed: 4,
            asyncCoop: true,
            turnTimeLimit: 0
        }));
        assert.equal(sa3.timers?.turnTimeLimitMs, 0);
        let fired3 = false;
        sa3.onTurnTimeout = () => { fired3 = true; };
        await delay(350);
        assert.equal(fired3, false);
        assert.equal(sa3.battle.round, 1);
    } finally {
        sa?.leave(); sb?.leave();
        sa2?.leave(); sb2?.leave();
        sa3?.leave(); sb3?.leave();
        await srv.close();
    }
});
