export function registerLobbyRoutes(app, matchMaker) {
    const viewers = new Map();

    app.get('/rooms', async (_, res) => {
        try { res.json(await matchMaker.query({ name: 'mission' })); }
        catch (error) { res.status(500).json({ error: error.message }); }
    });

    const handleLobbies = async (req, res) => {
        try {
            const now = Date.now();
            const viewer = typeof req.query?.viewer === 'string' ? req.query.viewer.trim().slice(0, 64) : '';
            const leave = req.query?.leave === '1';
            if (viewer) {
                if (leave) viewers.delete(viewer);
                else viewers.set(viewer, now);
            }
            for (const [id, seen] of viewers) {
                if (now - seen > 6000) viewers.delete(id);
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
                if (!players.length && !r.clients) continue;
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
                const connected = players.filter(p => p.connected !== false);
                if (!connected.length) continue;
                activeMatches.push({
                    roomId: r.roomId,
                    playerCount: connected.length,
                    maxPlayers: r.maxClients || 4,
                    players: connected,
                    scenario: meta.scenario || 'operation',
                    plot: meta.plot || null,
                    round: meta.round ?? 1,
                    asyncCoop: !!meta.asyncCoop,
                    turnTimeLimit: meta.turnTimeLimit ?? 0
                });
                for (const p of connected) {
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
    };

    app.get('/api/lobbies', handleLobbies);
    app.post('/api/lobbies', handleLobbies);
}
