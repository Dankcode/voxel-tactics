// HTTP lobby directory & online player listing routes (shared by server/src/index.js and tests).

export function registerLobbyRoutes(app, matchMaker) {
    const viewers = new Map(); // viewerId -> lastSeenMs

    app.get('/rooms', async (_, res) => {
        try { res.json(await matchMaker.query({ name: 'mission' })); }
        catch (error) { res.status(500).json({ error: error.message }); }
    });

    app.get('/api/lobbies', async (req, res) => {
        try {
            const now = Date.now();
            const viewer = typeof req.query?.viewer === 'string' ? req.query.viewer.trim().slice(0, 64) : '';
            if (viewer) viewers.set(viewer, now);
            for (const [id, seen] of viewers) {
                if (now - seen > 15000) viewers.delete(id);
            }

            const [stagingRooms, missionRooms] = await Promise.all([
                matchMaker.query({ name: 'staging' }),
                matchMaker.query({ name: 'mission' })
            ]);

            const lobbies = [];
            const activeMatches = [];
            const onlinePlayers = [];

            for (const r of stagingRooms) {
                const meta = r.metadata || {};
                if (meta.launched || r.locked) continue;
                const players = Array.isArray(meta.players) ? meta.players : [];
                lobbies.push({
                    roomId: r.roomId,
                    host: meta.host || 'P1',
                    hostLabel: meta.hostLabel || 'Player 1',
                    playerCount: players.length || r.clients || 0,
                    maxPlayers: meta.maxPlayers || r.maxClients || 4,
                    players,
                    allReady: !!meta.allReady,
                    scenario: meta.scenario || 'operation',
                    plot: meta.plot || null,
                    seed: meta.seed ?? 1,
                    asyncCoop: meta.asyncCoop !== false,
                    turnTimeLimit: meta.turnTimeLimit ?? 60
                });
                for (const p of players) {
                    onlinePlayers.push({
                        id: p.id,
                        name: p.name,
                        roomId: r.roomId,
                        roomType: 'lobby',
                        status: p.ready ? 'ready' : 'in_lobby',
                        ready: !!p.ready
                    });
                }
            }

            for (const r of missionRooms) {
                const meta = r.metadata || {};
                const players = Array.isArray(meta.players) ? meta.players : [];
                activeMatches.push({
                    roomId: r.roomId,
                    playerCount: players.length || r.clients || 0,
                    maxPlayers: r.maxClients || 4,
                    players,
                    scenario: meta.scenario || 'operation',
                    plot: meta.plot || null,
                    round: meta.round ?? 1,
                    asyncCoop: !!meta.asyncCoop,
                    turnTimeLimit: meta.turnTimeLimit ?? 0
                });
                for (const p of players) {
                    if (p.connected === false) continue;
                    onlinePlayers.push({
                        id: p.id,
                        name: p.name,
                        roomId: r.roomId,
                        roomType: 'mission',
                        status: 'in_game'
                    });
                }
            }

            const browsingCount = viewers.size;
            res.json({
                serverNow: now,
                onlineCount: onlinePlayers.length + browsingCount,
                browsingCount,
                onlinePlayers,
                lobbies,
                activeMatches
            });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
}
