import { DurableObject } from 'cloudflare:workers';
import { CoopHubCore } from './CoopHubCore.js';

const safeCloseCode = c => (Number.isInteger(c) && c >= 1000 && c < 5000 && c !== 1005 && c !== 1006 ? c : 1000);

export class CoopHub extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.sockets = new Map();
        this.loaded = false;
        this.core = new CoopHubCore({
            send: (connId, type, data) => {
                const ws = this.sockets.get(connId);
                if (!ws) return;
                try {
                    ws.send(JSON.stringify({ type, data }));
                } catch {
                    this.evictBrokenSocket(connId, ws);
                }
            },
            close: (connId, code = 1000, reason = '') => {
                const ws = this.sockets.get(connId);
                if (!ws) return;
                try { ws.close(code, reason); } catch {}
                this.sockets.delete(connId);
            },
            setAlarm: ms => {
                if (ms === null || ms === undefined) this.ctx.storage.deleteAlarm().catch(() => {});
                else this.ctx.storage.setAlarm(ms).catch(() => {});
            }
        });
    }

    evictBrokenSocket(connId, ws) {
        this.sockets.delete(connId);
        let att = null;
        try { att = ws?.deserializeAttachment?.(); } catch {}
        try { ws?.close?.(1011, 'Send failed'); } catch {}
        if (att?.joined) {
            if (att.kind === 'staging') this.core.leaveStaging(att.roomId, connId);
            else this.core.leaveMission(att.roomId, connId, false, Date.now());
        }
    }

    liveConnIds() {
        const live = new Set();
        this.sockets.clear();
        for (const ws of this.ctx.getWebSockets()) {
            let att = null;
            try { att = ws.deserializeAttachment(); } catch {}
            if (att?.connId && ws.readyState !== 2 && ws.readyState !== 3) {
                this.sockets.set(att.connId, ws);
                live.add(att.connId);
            }
        }
        return live;
    }

    reconcileSockets(now = Date.now()) {
        return this.core.reconcileConnections(this.liveConnIds(), now);
    }

    async ensureLoaded() {
        if (this.loaded) return;
        this.loaded = true;
        const saved = await this.ctx.storage.get('hub');
        if (saved) this.core.importState(saved, Date.now());
        if (this.reconcileSockets(Date.now())) {
            await this.saveState();
        }
    }

    async saveState() {
        await this.ctx.storage.put('hub', this.core.exportState());
    }

    async fetch(request) {
        await this.ensureLoaded();
        const url = new URL(request.url);
        const path = url.pathname;
        const now = Date.now();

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

        if (path === '/api/lobbies' && (request.method === 'GET' || request.method === 'POST')) {
            this.reconcileSockets(now);
            const viewer = url.searchParams.get('viewer') || '';
            const leave = url.searchParams.get('leave') === '1';
            const data = this.core.getLobbies(viewer, now, { leave });
            await this.saveState();
            return Response.json(data);
        }

        if (path === '/rooms' && request.method === 'GET') {
            if (this.reconcileSockets(now)) await this.saveState();
            const data = this.core.getLobbies('', now);
            return Response.json(data.activeMatches);
        }

        if (path === '/api/cf/staging' && request.method === 'POST') {
            try {
                this.reconcileSockets(now);
                const body = await request.json();
                const res = this.core.createStagingRoom(body, now);
                await this.saveState();
                return Response.json(res);
            } catch (err) {
                return Response.json({ error: err.message }, { status: 400 });
            }
        }

        if (path === '/api/cf/mission' && request.method === 'POST') {
            try {
                this.reconcileSockets(now);
                const body = await request.json();
                const res = this.core.createMissionRoom(body, now);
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
        const now = Date.now();

        if (!att.joined) {
            if (msg?.type !== 'join') return;
            try {
                this.reconcileSockets(now);
                if (att.kind === 'staging') this.core.joinStaging(att.roomId, att.connId, msg.data || {}, now);
                else this.core.joinMission(att.roomId, att.connId, msg.data || {}, now);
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

        if (msg.type === 'hb') {
            if (att.kind === 'staging') this.core.handleStagingMessage(att.roomId, att.connId, 'hb', {}, now);
            else this.core.handleMissionMessage(att.roomId, att.connId, 'hb', {}, now);
            await this.saveState();
            try { ws.send(JSON.stringify({ type: 'hb_ack', data: { t: now } })); } catch {}
            return;
        }

        if (msg.type === 'leave') {
            this.sockets.delete(att.connId);
            ws.serializeAttachment({ ...att, joined: false });
            if (att.kind === 'staging') this.core.leaveStaging(att.roomId, att.connId, now);
            else this.core.leaveMission(att.roomId, att.connId, true, now);
            await this.saveState();
            try { ws.close(1000, 'leave'); } catch {}
            return;
        }

        if (att.kind === 'staging') {
            this.core.handleStagingMessage(att.roomId, att.connId, msg.type, msg.data || {}, now);
        } else {
            this.core.handleMissionMessage(att.roomId, att.connId, msg.type, msg.data || {}, now);
        }
        await this.saveState();
    }

    async webSocketClose(ws, code, reason = '') {
        await this.ensureLoaded();
        const att = ws.deserializeAttachment();
        if (att) {
            this.sockets.delete(att.connId);
            if (att.joined) {
                ws.serializeAttachment({ ...att, joined: false });
                const now = Date.now();
                if (att.kind === 'staging') this.core.leaveStaging(att.roomId, att.connId, now);
                else this.core.leaveMission(att.roomId, att.connId, code === 1000, now);
                await this.saveState();
            }
        }
        try { ws.close(safeCloseCode(code), typeof reason === 'string' ? reason.slice(0, 120) : ''); } catch {}
    }

    async webSocketError(ws) {
        await this.webSocketClose(ws, 1006, 'error');
    }

    async alarm() {
        await this.ensureLoaded();
        const now = Date.now();
        this.reconcileSockets(now);
        this.core.onAlarm(now);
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
