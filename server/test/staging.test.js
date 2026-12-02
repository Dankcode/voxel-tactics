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

const next = (room, type) => new Promise(r => room.onMessage(type, r));
async function eventually(fn) {
    for (let i = 0; i < 250; i++) {
        if (fn()) return;
        await new Promise(r => setTimeout(r, 20));
    }
    assert.ok(fn());
}

test('lobby lists online players & rooms, assigns Player 1/2, requires ready up, and launches synced MissionRoom', { timeout: 30000 }, async () => {
    const app = express();
    app.use(express.json({ limit: '64kb' }));
    registerLobbyRoutes(app, colyseus.matchMaker);
    const server = http.createServer(app);
    const gs = new colyseus.Server({ transport: new WebSocketTransport({ server }) });
    gs.define('staging', StagingRoom);
    gs.define('mission', MissionRoom);
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const httpUrl = `http://127.0.0.1:${port}`;
    const url = `ws://127.0.0.1:${port}`;
    const client = new Client(url);
    let a, b, sa, sb;
    try {
        // 1. Create a staging lobby room (custom names ignored -> Player 1).
        a = await client.create('staging', { contract: CONTENT_CONTRACT, name: 'Alice', desc: { scenario: 'proving-grounds', seed: 27 } });
        let state;
        a.onMessage('state', m => { state = m; });
        a.onMessage('seat', () => {});
        a.onMessage('error', () => {});
        await eventually(() => state);
        assert.equal(state.seats[0].id, 'P1');
        assert.equal(state.seats[0].name, 'Player 1');
        assert.equal(state.desc.asyncCoop, true);
        assert.equal(state.desc.turnTimeLimit, 60);

        // 2. Lobby directory exposes open room and Player 1.
        let listRes = await (await fetch(`${httpUrl}/api/lobbies?viewer=test-browser`)).json();
        const found = listRes.lobbies.find(l => l.roomId === a.roomId);
        assert.ok(found, 'staging room appears in /api/lobbies');
        assert.equal(found.playerCount, 1);
        assert.equal(found.players[0].name, 'Player 1');
        assert.equal(found.allReady, false);
        assert.equal(found.asyncCoop, true);
        assert.equal(found.turnTimeLimit, 60);

        // 3. Player 2 joins from the lobby list (custom name ignored -> Player 2).
        b = await client.joinById(found.roomId, { contract: CONTENT_CONTRACT, name: 'Bob' });
        b.onMessage('state', () => {});
        b.onMessage('seat', () => {});
        b.onMessage('error', () => {});
        await eventually(() => state.seats.length === 2);
        assert.deepEqual(state.seats.map(s => s.name), ['Player 1', 'Player 2']);

        listRes = await (await fetch(`${httpUrl}/api/lobbies`)).json();
        const updated = listRes.lobbies.find(l => l.roomId === a.roomId);
        assert.equal(updated.playerCount, 2);
        assert.deepEqual(updated.players.map(p => p.name), ['Player 1', 'Player 2']);

        // 4. Host-only config validation & ready enforcement.
        let error = next(b, 'error');
        b.send('configure', { desc: { seed: 4 } });
        assert.match((await error).message, /Only the host/);

        error = next(a, 'error');
        a.send('configure', { desc: { scenario: 'proving-grounds', inventories: [[{ id: 'kit', itemId: 'medkit', x: 5, y: 4, rotated: false }]] } });
        assert.match((await error).message, /outside pack/);
        assert.equal(state.desc.seed, 27);

        error = next(a, 'error');
        a.send('launch');
        assert.match((await error).message, /ready up/i);

        // 5. Both players ready up, then host changes draft -> ready resets -> both re-ready -> launch succeeds.
        a.send('ready', { revision: state.revision, ready: true });
        b.send('ready', { revision: state.revision, ready: true });
        await eventually(() => state.seats.every(s => s.ready));

        const revision = state.revision;
        a.send('draft', { index: 0, owner: 'P2' });
        await eventually(() => state.revision > revision);
        assert.ok(state.seats.every(s => !s.ready), 'draft change resets ready state');

        a.send('ready', { revision: state.revision, ready: true });
        b.send('ready', { revision: state.revision, ready: true });
        await eventually(() => state.seats.every(s => s.ready));

        const launchA = next(a, 'launched');
        const launchB = next(b, 'launched');
        a.send('launch');
        const [la, lb] = await Promise.all([launchA, launchB]);
        assert.equal(la.roomId, lb.roomId);
        assert.equal(la.owners.p0, 'P2');
        assert.notEqual(la.ticket, lb.ticket);

        await assert.rejects(client.joinById(la.roomId, { contract: CONTENT_CONTRACT }), /Staging seat required/);

        // 6. Connect in reverse order: seats, Player 1/2 labels, and initial hashes match.
        sb = await OnlineSession.connect({ url, roomId: lb.roomId, ticket: lb.ticket });
        sa = await OnlineSession.connect({ url, roomId: la.roomId, ticket: la.ticket });
        await eventually(() => sa.seq === sb.seq);
        assert.equal(sb.playerId, 'P2');
        assert.equal(sa.playerId, 'P1');
        assert.deepEqual(sa.players.map(p => p.name).sort(), ['Player 1', 'Player 2']);
        assert.equal(sa.battle.unit('p0').owner, 'P2');
        assert.equal(sa.battle.hash(), sb.battle.hash());

        error = next(a, 'error');
        a.send('configure', { desc: { seed: 123 } });
        assert.match((await error).message, /frozen/);
    } finally {
        a?.leave();
        b?.leave();
        sa?.leave();
        sb?.leave();
        await gs.gracefullyShutdown(false);
    }
});
