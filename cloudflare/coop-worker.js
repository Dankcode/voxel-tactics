import { DurableObject } from 'cloudflare:workers';
import { CoopHubCore } from './CoopHubCore.js';

export class CoopHub extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.sockets = new Map();
        this.loaded = false;
        this.core = new CoopHubCore({
            send: (connId, type, data) => {
                const ws = this.sockets.get(connId);
                if (!ws) return;
                try { ws.send(JSON.stringify({ type, data })); } catch {}
            },
            close: (connId, code = 1000, reason = '') => {
                const ws = this.sockets.get(connId);
                if (!ws) return;
                try { ws.close(code, reason); } catch {}
                this.sockets.delete(connId);
            },
            setAlarm: ms => {
                this.ctx.storage.setAlarm(ms).catch(() => {});
            }
        });
    }

    async ensureLoaded() {
        if (this.loaded) return;
        this.loaded = true;
        const saved = await this.ctx.storage.get('hub');
        if (saved) this.core.importState(saved);
        for (const ws of this.ctx.getWebSockets()) {
            const att = ws.deserializeAttachment();
            if (att?.connId) this.sockets.set(att.connId, ws);
        }
    }

    async saveState() {
        await this.ctx.storage.put('hub', this.core.exportState());
    }

    async fetch(request) {
        await this.ensureLoaded();
        const url = new URL(request.url);
        const path = url.pathname;

        if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
            const parts = path.split('/').filter(Boolean); // ['ws', 'staging'|'mission', roomId]
            const kind = parts[1];
            const roomId = parts[2];
            if (!['staging', 'mission'].includes(kind) || !roomId) {
                return new Response('Invalid WebSocket path', { status: 400 });
            }
            const pair = new WebSocketPair();
            const [client, server] = Object.values(pair);
            const connId = crypto.randomUUID();
            this.sockets.set(connId, server);
            this.ctx.acceptWebSocket(server);
            server.serializeAttachment({ kind, roomId, connId, joined: false });
            return new Response(null, { status: 101, webSocket: client });
        }

        if (path === '/api/lobbies' && request.method === 'GET') {
            const data = this.core.getLobbies(url.searchParams.get('viewer') || '', Date.now());
            await this.saveState();
            return Response.json(data);
        }

        if (path === '/rooms' && request.method === 'GET') {
            const data = this.core.getLobbies('', Date.now());
            return Response.json(data.activeMatches);
        }

        if (path === '/api/cf/staging' && request.method === 'POST') {
            try {
                const body = await request.json();
                const res = this.core.createStagingRoom(body, Date.now());
                await this.saveState();
                return Response.json(res);
            } catch (err) {
                return Response.json({ error: err.message }, { status: 400 });
            }
        }

        if (path === '/api/cf/mission' && request.method === 'POST') {
            try {
                const body = await request.json();
                const res = this.core.createMissionRoom(body, Date.now());
                await this.saveState();
                return Response.json(res);
            } catch (err) {
                return Response.json({ error: err.message }, { status: 400 });
            }
        }

        return new Response('Not found', { status: 404 });
    }

    async webSocketMessage(ws, raw) {
        await this.ensureLoaded();
        let msg;
        try { msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); }
        catch { return; }
        const att = ws.deserializeAttachment();
        if (!att) return;
        this.sockets.set(att.connId, ws);

        if (!att.joined) {
            if (msg?.type !== 'join') return;
            try {
                if (att.kind === 'staging') this.core.joinStaging(att.roomId, att.connId, msg.data || {}, Date.now());
                else this.core.joinMission(att.roomId, att.connId, msg.data || {}, Date.now());
                ws.serializeAttachment({ ...att, joined: true });
                await this.saveState();
            } catch (err) {
                try {
                    ws.send(JSON.stringify({ type: 'error', data: { code: err.code || 4000, message: err.message } }));
                    ws.close(err.code || 4000, err.message.slice(0, 120));
                } catch {}
                this.sockets.delete(att.connId);
            }
            return;
        }

        if (att.kind === 'staging') {
            this.core.handleStagingMessage(att.roomId, att.connId, msg.type, msg.data || {}, Date.now());
        } else {
            this.core.handleMissionMessage(att.roomId, att.connId, msg.type, msg.data || {}, Date.now());
        }
        await this.saveState();
    }

    async webSocketClose(ws, code) {
        await this.ensureLoaded();
        const att = ws.deserializeAttachment();
        if (!att) return;
        this.sockets.delete(att.connId);
        if (att.joined) {
            if (att.kind === 'staging') this.core.leaveStaging(att.roomId, att.connId);
            else this.core.leaveMission(att.roomId, att.connId, code === 1000, Date.now());
            await this.saveState();
        }
    }

    async webSocketError(ws) {
        await this.webSocketClose(ws, 1006);
    }

    async alarm() {
        await this.ensureLoaded();
        this.core.onAlarm(Date.now());
        await this.saveState();
    }
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (url.pathname === '/health') {
            return Response.json({ ok: true, backend: 'cloudflare-do' });
        }
        if (url.pathname === '/api/ai-cache') {
            if (request.method === 'POST') return Response.json({ ok: true });
            return Response.json({ squad: null });
        }
        if (
            url.pathname === '/api/lobbies'
            || url.pathname === '/rooms'
            || url.pathname.startsWith('/api/cf/')
            || url.pathname.startsWith('/ws/')
        ) {
            const hub = env.COOP_HUB.get(env.COOP_HUB.idFromName('global'));
            return hub.fetch(request);
        }
        return env.ASSETS.fetch(request);
    }
};
