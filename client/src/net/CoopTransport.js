import * as Colyseus from 'colyseus.js';

const backendCache = new Map();

export function httpBaseFromServerUrl(url) {
    const raw = String(url || '').trim();
    if (!raw && typeof location !== 'undefined') return location.origin;
    return raw.replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '');
}

export function wsBaseFromServerUrl(url) {
    const raw = String(url || '').trim();
    if (!raw && typeof location !== 'undefined') {
        return `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
    }
    return raw.replace(/^http(s?):\/\//i, 'ws$1://').replace(/\/+$/, '');
}

export async function detectBackend(serverUrl) {
    const httpBase = httpBaseFromServerUrl(serverUrl);
    if (backendCache.has(httpBase)) return backendCache.get(httpBase);
    try {
        const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(2500) : undefined;
        const res = await fetch(`${httpBase}/health`, { cache: 'no-store', ...(signal ? { signal } : {}) });
        if (res.ok) {
            const data = await res.json();
            if (data?.backend === 'cloudflare-do') {
                backendCache.set(httpBase, 'cloudflare-do');
                return 'cloudflare-do';
            }
        }
    } catch { /* fall back to Colyseus */ }
    return 'colyseus';
}

export class CloudflareRoom {
    constructor(wsUrl, roomId, joinOptions) {
        this.roomId = roomId;
        this.reconnectionToken = null;
        this._handlers = new Map();
        this._errorHandlers = [];
        this._leaveHandlers = [];
        this._buffered = [];
        this._bufferedErrors = [];
        this._closedByClient = false;
        this._sawError = false;
        this.ws = new WebSocket(wsUrl);
        this.connection = { close: (code = 4001) => this.ws.close(code) };

        this.ready = new Promise((resolve, reject) => {
            let opened = false;
            this.ws.onopen = () => {
                opened = true;
                this.ws.send(JSON.stringify({ type: 'join', data: joinOptions || {} }));
                resolve(this);
            };
            this.ws.onerror = () => {
                if (!opened) reject(Error('WebSocket connection failed'));
            };
            this.ws.onmessage = ev => {
                let msg;
                try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ''); } catch { return; }
                if (!msg || typeof msg.type !== 'string') return;
                if (msg.type === 'init' || msg.type === 'snapshot') {
                    if (msg.data?.reconnectToken) this.reconnectionToken = msg.data.reconnectToken;
                }
                if (msg.type === 'error') {
                    this._sawError = true;
                    const code = msg.data?.code ?? 4000;
                    const message = msg.data?.message || 'Room error';
                    if (this._errorHandlers.length) {
                        for (const fn of this._errorHandlers) fn(code, message);
                    } else {
                        this._bufferedErrors.push([code, message]);
                    }
                    // Also forward 'error' to onMessage('error') listeners (used by staging.js).
                    this._dispatch('error', { code, message });
                    return;
                }
                this._dispatch(msg.type, msg.data);
            };
            this.ws.onclose = ev => {
                if (!opened) reject(Error(ev.reason || `Connection closed (${ev.code})`));
                if (!this._closedByClient && ev.code !== 1000 && ev.code !== 1005 && !this._sawError) {
                    const msg = ev.reason || `Connection closed (${ev.code})`;
                    if (this._errorHandlers.length) {
                        for (const fn of this._errorHandlers) fn(ev.code, msg);
                    } else {
                        this._bufferedErrors.push([ev.code, msg]);
                    }
                }
                for (const fn of this._leaveHandlers) fn(ev.code);
            };
        });
    }

    _dispatch(type, data) {
        const list = this._handlers.get(type);
        if (list && list.length) {
            for (const fn of [...list]) fn(data);
        } else {
            if (this._buffered.length > 256) this._buffered.shift();
            this._buffered.push({ type, data });
        }
    }

    onMessage(type, fn) {
        if (!this._handlers.has(type)) this._handlers.set(type, []);
        this._handlers.get(type).push(fn);
        const remaining = [];
        for (const item of this._buffered) {
            if (item.type === type) fn(item.data);
            else remaining.push(item);
        }
        this._buffered = remaining;
    }

    onError(fn) {
        this._errorHandlers.push(fn);
        while (this._bufferedErrors.length) {
            const [code, msg] = this._bufferedErrors.shift();
            fn(code, msg);
        }
    }

    onLeave(fn) {
        this._leaveHandlers.push(fn);
    }

    send(type, data) {
        if (this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type, data }));
        }
    }

    leave(consented = true) {
        this._closedByClient = true;
        try { this.ws.close(consented ? 1000 : 4001, 'leave'); } catch {}
    }
}

export async function openStagingRoom({ serverUrl, host = false, roomId = null, desc = null, contract }) {
    const backend = await detectBackend(serverUrl);
    if (backend === 'cloudflare-do') {
        const httpBase = httpBaseFromServerUrl(serverUrl);
        const wsBase = wsBaseFromServerUrl(serverUrl);
        let id = roomId;
        if (host) {
            const res = await fetch(`${httpBase}/api/cf/staging`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ desc, contract })
            });
            const body = await res.json();
            if (!res.ok) throw Error(body?.error || `HTTP ${res.status}`);
            id = body.roomId;
        }
        const room = new CloudflareRoom(`${wsBase}/ws/staging/${encodeURIComponent(id)}`, id, { contract });
        await room.ready;
        return room;
    }
    const client = new Colyseus.Client(serverUrl);
    const options = { contract };
    return host
        ? client.create('staging', { ...options, desc })
        : client.joinById(roomId, options);
}

export async function openMissionRoom({ serverUrl, roomId = null, desc = null, name = 'Player', support = 'carpet_bomb', ticket = null, contract }) {
    const backend = await detectBackend(serverUrl);
    if (backend === 'cloudflare-do') {
        const httpBase = httpBaseFromServerUrl(serverUrl);
        const wsBase = wsBaseFromServerUrl(serverUrl);
        let id = roomId;
        if (!id) {
            const res = await fetch(`${httpBase}/api/cf/mission`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ desc, contract })
            });
            const body = await res.json();
            if (!res.ok) throw Error(body?.error || `HTTP ${res.status}`);
            id = body.roomId;
        }
        const room = new CloudflareRoom(`${wsBase}/ws/mission/${encodeURIComponent(id)}`, id, { desc, name, support, ticket, contract });
        await room.ready;
        return { room, client: null, backend };
    }
    const client = new Colyseus.Client(serverUrl);
    const options = { desc, name, support, ticket, contract };
    const room = roomId ? await client.joinById(roomId, options) : await client.create('mission', options);
    return { room, client, backend };
}

export async function reconnectMissionRoom({ serverUrl, roomId, token, client, contract }) {
    if (client) return client.reconnect(token);
    const wsBase = wsBaseFromServerUrl(serverUrl);
    const room = new CloudflareRoom(`${wsBase}/ws/mission/${encodeURIComponent(roomId)}`, roomId, { reconnectToken: token, contract });
    await room.ready;
    return room;
}
