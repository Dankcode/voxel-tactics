import { CONTENT_CONTRACT } from '../shared/session/ContentContract.js';
import { SQUADS, CLASSES } from '../shared/content/units.js';

const ALLOWED_INTENTS = new Set([
    'setFireMode', 'inventoryMove', 'equipCargo', 'mark', 'formation_plan', 'move', 'shoot', 'melee',
    'throw', 'overwatch', 'reload', 'gadget', 'wait', 'switchWeapon', 'ability', 'door', 'breach',
    'formation', 'formation_break', 'formation_swap', 'formation_switch', 'face', 'extract', 'recover', 'debug'
]);

const VALID_PLOTS = new Set([
    'downtown', 'industrial', 'suburb', 'harbor', 'winter_outpost', 'old_quarter',
    'highrise_corridors', 'highrise_plaza', 'highway_overpass', 'highway_viaduct',
    'metro_line', 'arid_compound', 'canal_district', 'hillside_avenue'
]);

export function playerLabel(id) {
    const m = /^P(\d+)$/i.exec(String(id || ''));
    return m ? `Player ${m[1]}` : 'Player 1';
}

function squadList(desc) {
    const list = Array.isArray(desc?.squad) ? desc.squad : (SQUADS[desc?.squad] || SQUADS.standard);
    if (!list.length || list.length > 6 || list.some(t => !Object.hasOwn(CLASSES, t))) throw Error('Invalid squad');
    return list;
}

export function sanitizeLobbyDesc(d = {}, defaults = {}) {
    const scenario = typeof d.scenario === 'string' && d.scenario.length <= 48 ? d.scenario : 'operation';
    const rawSeed = Number(d.seed);
    const seed = Number.isInteger(rawSeed) && rawSeed >= 1 && rawSeed <= 0xffffffff ? rawSeed : 1;
    const out = {
        scenario,
        seed,
        squad: d.squad || 'standard',
        debug: d.debug === true,
        intel: d.intel === true,
        tutorial: d.tutorial === true,
        asyncCoop: d.asyncCoop !== undefined ? d.asyncCoop === true : !!defaults.asyncCoop,
        support: d.support === 'orbital_laser' ? 'orbital_laser' : 'carpet_bomb'
    };
    const ttlSrc = d.turnTimeLimit !== undefined && d.turnTimeLimit !== null ? d.turnTimeLimit : defaults.turnTimeLimit;
    if (ttlSrc !== undefined && ttlSrc !== null) {
        const ttl = Number(ttlSrc);
        if (ttl === 0) out.turnTimeLimit = 0;
        else if (Number.isInteger(ttl) && ttl >= 1 && ttl <= 600) out.turnTimeLimit = ttl;
        else out.turnTimeLimit = 60;
    }
    if (scenario === 'operation') {
        const op = d.operation || {};
        out.operation = {
            plot: VALID_PLOTS.has(op.plot) ? op.plot : 'downtown',
            objective: op.objective || null,
            verticalFlow: op.verticalFlow || 'auto',
            timeOfDay: op.timeOfDay || null,
            ...(op.forceLevel ? { forceLevel: Number(op.forceLevel) } : {})
        };
    } else if (d.district) {
        out.district = d.district;
    }
    if (d.inventories !== undefined) {
        const len = squadList(out).length;
        if (!Array.isArray(d.inventories) || d.inventories.length > len) throw Error('Invalid inventory: expected one pack per soldier');
        out.inventories = d.inventories;
    }
    if (d.test && typeof d.test === 'object') out.test = d.test;
    squadList(out);
    return out;
}

function makeRoomId(existing) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    for (let attempt = 0; attempt < 16; attempt++) {
        let id = '';
        for (let i = 0; i < 8; i++) id += chars[Math.floor(Math.random() * chars.length)];
        if (!existing.has(id)) return id;
    }
    return `R${Date.now().toString(36)}`;
}

function checkContract(options) {
    if (options?.contract?.protocol !== CONTENT_CONTRACT.protocol || options?.contract?.content !== CONTENT_CONTRACT.content) {
        const err = Error('Incompatible game content. Rebuild or refresh both peers.');
        err.code = 4213;
        throw err;
    }
}

export class CoopHubCore {
    constructor({ send = () => {}, close = () => {}, setAlarm = () => {}, randomId = () => crypto.randomUUID() } = {}) {
        this.send = send;
        this.close = close;
        this.setAlarm = setAlarm;
        this.randomId = randomId;
        this.viewers = new Map();
        this.stagingRooms = new Map();
        this.missionRooms = new Map();
    }

    exportState() {
        return {
            viewers: [...this.viewers.entries()],
            stagingRooms: [...this.stagingRooms.entries()].map(([id, r]) => [id, r]),
            missionRooms: [...this.missionRooms.entries()].map(([id, r]) => [id, r])
        };
    }

    importState(data, now = Date.now()) {
        if (!data || typeof data !== 'object') return;
        this.viewers = new Map(Array.isArray(data.viewers) ? data.viewers : []);
        this.stagingRooms = new Map(Array.isArray(data.stagingRooms) ? data.stagingRooms : []);
        this.missionRooms = new Map(Array.isArray(data.missionRooms) ? data.missionRooms : []);
        for (const r of this.stagingRooms.values()) {
            for (const s of r.seats || []) s.lastSeen ||= now;
        }
        for (const r of this.missionRooms.values()) {
            for (const p of r.players || []) if (p.connected) p.lastSeen ||= now;
        }
    }

    createStagingRoom(options = {}, now = Date.now()) {
        checkContract(options);
        const desc = sanitizeLobbyDesc(options.desc || {}, { asyncCoop: true, turnTimeLimit: 60 });
        const roomId = makeRoomId(this.stagingRooms);
        this.stagingRooms.set(roomId, {
            roomId,
            host: null,
            revision: 0,
            desc,
            owners: {},
            seats: [],
            launching: false,
            launched: false,
            createdAt: now
        });
        this.scheduleNextAlarm(now);
        return { roomId };
    }

    stagingLobbyState(room) {
        return {
            host: room.host,
            revision: room.revision,
            desc: room.desc,
            owners: room.owners,
            seats: room.seats.map(({ ticket, connId, ...s }) => s),
            launching: room.launching,
            launched: room.launched
        };
    }

    publishStaging(room) {
        const payload = this.stagingLobbyState(room);
        for (const s of room.seats) {
            if (s.connId) this.send(s.connId, 'state', payload);
        }
    }

    joinStaging(roomId, connId, options = {}, now = Date.now()) {
        const room = this.stagingRooms.get(roomId);
        if (!room) throw Object.assign(Error('Lobby room not found'), { code: 4404 });
        checkContract(options);
        const sq = squadList(room.desc);
        if (room.launching || room.launched || room.seats.length >= Math.min(4, sq.length)) {
            throw Object.assign(Error('No staging seat available'), { code: 4212 });
        }
        if (typeof options.viewerId === 'string' && options.viewerId.trim()) {
            this.viewers.delete(options.viewerId.trim().slice(0, 64));
        }
        let n = 1;
        while (room.seats.some(s => s.id === `P${n}`)) n++;
        const id = `P${n}`;
        room.seats.push({
            id,
            connId,
            name: playerLabel(id),
            ready: false,
            ticket: this.randomId(),
            joinedAt: now,
            lastSeen: now
        });
        room.host ||= id;
        room.revision++;
        for (const s of room.seats) s.ready = false;
        this.send(connId, 'seat', { id });
        this.publishStaging(room);
        this.scheduleNextAlarm(now);
        return { seatId: id };
    }

    handleStagingMessage(roomId, connId, type, m = {}, now = Date.now()) {
        const room = this.stagingRooms.get(roomId);
        if (!room) return;
        const seat = room.seats.find(s => s.connId === connId);
        if (!seat) return;
        seat.lastSeen = now;
        if (type === 'hb') return;

        if (type === 'configure' || type === 'draft') {
            if (seat.id !== room.host) return this.send(connId, 'error', { message: 'Only the host can change the briefing.' });
            if (room.launching || room.launched) return this.send(connId, 'error', { message: 'Launch descriptor is frozen.' });
            const prevDesc = room.desc;
            const prevOwners = { ...room.owners };
            try {
                if (type === 'configure') {
                    room.desc = sanitizeLobbyDesc(m.desc || {}, { asyncCoop: false, turnTimeLimit: 60 });
                    room.owners = {};
                } else {
                    const len = squadList(room.desc).length;
                    if (!Number.isInteger(m.index) || m.index < 0 || m.index >= len || !room.seats.some(s => s.id === m.owner)) {
                        throw Error('Invalid soldier assignment');
                    }
                    room.owners[m.index] = m.owner;
                }
                if (squadList(room.desc).length < room.seats.length) throw Error('Squad needs one soldier per player');
                room.revision++;
                for (const s of room.seats) s.ready = false;
                this.publishStaging(room);
            } catch (err) {
                room.desc = prevDesc;
                room.owners = prevOwners;
                this.send(connId, 'error', { message: err.message });
            }
            return;
        }

        if (type === 'ready') {
            if (room.launching || room.launched) return;
            if (m.revision !== room.revision) return this.send(connId, 'error', { message: 'Lobby changed; review before readying.' });
            seat.ready = !!m.ready;
            this.publishStaging(room);
            return;
        }

        if (type === 'launch') {
            if (room.launching || room.launched) return;
            if (seat.id !== room.host) return this.send(connId, 'error', { message: 'Only the host can start the mission.' });
            if (!room.seats.length || !room.seats.every(s => s.ready)) {
                return this.send(connId, 'error', { message: 'All players must ready up before starting.' });
            }
            const roster = structuredClone(room.seats);
            const desc = structuredClone(room.desc);
            const owners = {};
            squadList(desc).forEach((_, i) => {
                owners[`p${i}`] = room.owners[i] || roster[i % roster.length].id;
            });
            room.launching = true;
            this.publishStaging(room);
            try {
                const { roomId: missionId } = this.createMissionRoom({
                    desc,
                    contract: CONTENT_CONTRACT,
                    roster,
                    owners,
                    host: room.host
                }, now);
                room.launched = true;
                room.launching = false;
                this.publishStaging(room);
                for (const s of roster) {
                    if (s.connId) {
                        this.send(s.connId, 'launched', {
                            roomId: missionId,
                            ticket: s.ticket,
                            desc,
                            owners,
                            contract: CONTENT_CONTRACT
                        });
                    }
                }
            } catch (err) {
                room.launching = false;
                this.send(connId, 'error', { message: err.message });
                this.publishStaging(room);
            }
        }
    }

    leaveStaging(roomId, connId, now = Date.now()) {
        const room = this.stagingRooms.get(roomId);
        if (!room) return;
        const seat = room.seats.find(s => s.connId === connId);
        if (!seat) return;
        room.seats = room.seats.filter(s => s.connId !== connId);
        if (room.host === seat.id) room.host = room.seats[0]?.id || null;
        for (const k of Object.keys(room.owners)) if (room.owners[k] === seat.id) delete room.owners[k];
        if (!room.seats.length) {
            this.stagingRooms.delete(roomId);
            this.scheduleNextAlarm(now);
            return;
        }
        if (!room.launching && !room.launched) {
            room.revision++;
            for (const s of room.seats) s.ready = false;
            this.publishStaging(room);
        }
        this.scheduleNextAlarm(now);
    }

    // ------------------------------------------------------------------ Mission Rooms

    createMissionRoom(options = {}, now = Date.now()) {
        checkContract(options);
        const desc = sanitizeLobbyDesc(options.desc || {}, { asyncCoop: false });
        const roomId = makeRoomId(this.missionRooms);
        const ttlSec = Number.isInteger(desc.turnTimeLimit) ? desc.turnTimeLimit : 0;
        const ttlMs = Number.isFinite(options.turnTimeLimitMs) && options.turnTimeLimitMs > 0
            ? options.turnTimeLimitMs
            : ttlSec * 1000;
        this.missionRooms.set(roomId, {
            roomId,
            roster: options.roster ? structuredClone(options.roster) : null,
            hostPlayer: options.host || 'P1',
            launchOwners: options.owners || null,
            desc,
            squadSize: squadList(desc).length,
            players: [],
            log: [],
            receipts: {},
            votes: [],
            round: 1,
            turnTimeLimitSec: ttlSec,
            turnTimeLimitMs: ttlMs,
            turnDeadlines: {},
            squadDeadline: null,
            hashes: {},
            createdAt: now
        });
        this.scheduleNextAlarm(now);
        return { roomId };
    }

    connectedPlayers(room) { return room.players.filter(p => p.connected); }

    publicPlayers(room) {
        return room.players.map(({ connId, reconnectToken, ...p }) => p);
    }

    timersPayload(room, now = Date.now()) {
        const deadlines = {};
        if (room.turnTimeLimitMs > 0) {
            if (room.desc.asyncCoop) {
                for (const [pid, dl] of Object.entries(room.turnDeadlines)) deadlines[pid] = dl;
            } else if (room.squadDeadline) {
                deadlines.squad = room.squadDeadline;
            }
        }
        return {
            asyncCoop: !!room.desc.asyncCoop,
            turnTimeLimitMs: room.turnTimeLimitMs,
            turnTimeLimitSec: room.turnTimeLimitSec,
            serverNow: now,
            deadlines
        };
    }

    missionSnapshot(room, player, now = Date.now()) {
        return {
            contract: CONTENT_CONTRACT,
            relay: true,
            desc: room.desc,
            playerId: player?.id,
            players: this.publicPlayers(room),
            log: room.log,
            seq: room.log.length,
            timers: this.timersPayload(room, now),
            reconnectToken: player?.reconnectToken
        };
    }

    broadcastMission(room, type, data, exceptConnId = null) {
        for (const p of this.connectedPlayers(room)) {
            if (exceptConnId && p.connId === exceptConnId) continue;
            if (p.connId) this.send(p.connId, type, data);
        }
    }

    commitMissionIntent(room, intent, nonce = null) {
        const entry = { seq: room.log.length + 1, intent, nonce };
        room.log.push(entry);
        if (intent.type === 'personalEnd' || (intent.type === 'endTurn' && intent.side === 'player') || intent.type === 'timeoutAutoPlay') {
            room.round++;
        }
        this.broadcastMission(room, 'intent', entry);
        return entry;
    }

    reassignMissionOwners(room) {
        const connected = this.connectedPlayers(room);
        if (!connected.length) {
            this.broadcastMission(room, 'players', { players: this.publicPlayers(room) });
            return;
        }
        const owners = {};
        for (let i = 0; i < room.squadSize; i++) {
            const uid = `p${i}`;
            const preferred = room.launchOwners?.[uid];
            owners[uid] = connected.some(p => p.id === preferred)
                ? preferred
                : connected[i % connected.length].id;
        }
        const supports = Object.fromEntries(connected.map(p => [p.id, p.support]));
        this.commitMissionIntent(room, { type: 'owners', owners, supports });
        this.broadcastMission(room, 'players', { players: this.publicPlayers(room) });
    }

    syncMissionTimers(room, now = Date.now()) {
        if (!room.turnTimeLimitMs) return;
        const connected = this.connectedPlayers(room);
        if (room.desc.asyncCoop) {
            const connectedIds = new Set(connected.map(p => p.id));
            for (const pid of Object.keys(room.turnDeadlines)) {
                if (!connectedIds.has(pid)) delete room.turnDeadlines[pid];
            }
            for (const p of connected) {
                if (!room.turnDeadlines[p.id]) room.turnDeadlines[p.id] = now + room.turnTimeLimitMs;
            }
        } else {
            if (connected.length && !room.squadDeadline) room.squadDeadline = now + room.turnTimeLimitMs;
            if (!connected.length) room.squadDeadline = null;
        }
    }

    joinMission(roomId, connId, options = {}, now = Date.now()) {
        const room = this.missionRooms.get(roomId);
        if (!room) throw Object.assign(Error('Mission room not found'), { code: 4404 });
        checkContract(options);
        if (typeof options.viewerId === 'string' && options.viewerId.trim()) {
            this.viewers.delete(options.viewerId.trim().slice(0, 64));
        }

        // Reconnect flow via reconnectionToken
        if (options.reconnectToken) {
            const existing = room.players.find(p => p.reconnectToken === options.reconnectToken);
            if (!existing) throw Object.assign(Error('Reconnection token expired'), { code: 4214 });
            existing.connected = true;
            existing.connId = connId;
            existing.disconnectedAt = null;
            existing.lastSeen = now;
            this.reassignMissionOwners(room);
            this.syncMissionTimers(room, now);
            this.broadcastMission(room, 'timers', this.timersPayload(room, now));
            this.send(connId, 'snapshot', this.missionSnapshot(room, existing, now));
            this.scheduleNextAlarm(now);
            return { playerId: existing.id, reconnectToken: existing.reconnectToken, reconnected: true };
        }

        const seat = room.roster?.find(s => s.ticket === options.ticket);
        if (room.roster && !seat) throw Object.assign(Error('Staging seat required'), { code: 4214 });
        if (seat && room.players.some(p => p.id === seat.id && p.connected)) {
            throw Object.assign(Error('Seat already occupied'), { code: 4214 });
        }

        // If seat had disconnected transiently, restore it cleanly
        const prior = seat ? room.players.find(p => p.id === seat.id) : null;
        if (prior) {
            prior.connected = true;
            prior.connId = connId;
            prior.disconnectedAt = null;
            prior.lastSeen = now;
            this.reassignMissionOwners(room);
            this.syncMissionTimers(room, now);
            this.broadcastMission(room, 'timers', this.timersPayload(room, now));
            this.send(connId, 'init', this.missionSnapshot(room, prior, now));
            this.scheduleNextAlarm(now);
            return { playerId: prior.id, reconnectToken: prior.reconnectToken };
        }

        if (room.players.length >= room.squadSize) {
            throw Object.assign(Error('No squad slot available'), { code: 4212 });
        }

        let id = seat?.id;
        if (!id) {
            let n = 1;
            while (room.players.some(p => p.id === `P${n}`)) n++;
            id = `P${n}`;
        }
        const player = {
            connected: true,
            id,
            connId,
            name: playerLabel(id),
            support: options.support === 'orbital_laser' ? 'orbital_laser' : (room.desc.support || 'carpet_bomb'),
            reconnectToken: `${roomId}:${id}:${this.randomId()}`,
            disconnectedAt: null,
            lastSeen: now
        };
        room.players.push(player);
        this.reassignMissionOwners(room);
        this.syncMissionTimers(room, now);
        this.broadcastMission(room, 'timers', this.timersPayload(room, now));
        this.send(connId, 'init', this.missionSnapshot(room, player, now));
        this.scheduleNextAlarm(now);
        return { playerId: player.id, reconnectToken: player.reconnectToken };
    }

    handleMissionMessage(roomId, connId, type, m = {}, now = Date.now()) {
        const room = this.missionRooms.get(roomId);
        if (!room) return;
        const player = room.players.find(p => p.connId === connId);
        if (!player?.connected) return;
        player.lastSeen = now;
        if (type === 'hb') return;

        if (type === 'sync') {
            this.send(connId, 'snapshot', this.missionSnapshot(room, player, now));
            return;
        }
        if (type === 'ping') {
            this.broadcastMission(room, 'ping', { ...m, from: player.id }, connId);
            return;
        }
        if (type === 'hash') {
            const seq = m?.seq, hash = m?.hash;
            if (!Number.isInteger(seq) || typeof hash !== 'string') return;
            const rec = (room.hashes[seq] ||= {});
            rec[player.id] = hash;
            const vals = new Set(Object.values(rec));
            if (vals.size > 1) {
                this.broadcastMission(room, 'desync', { seq });
            }
            const seqs = Object.keys(room.hashes).map(Number).sort((a, b) => a - b);
            while (seqs.length > 20) delete room.hashes[seqs.shift()];
            return;
        }
        if (type !== 'intent') return;

        const nonce = m?.nonce;
        const reject = reason => this.send(connId, 'reject', { nonce, reason });
        if (typeof nonce !== 'string' || nonce.length < 1 || nonce.length > 128 || !m.intent || typeof m.intent !== 'object' || Array.isArray(m.intent)) {
            return reject('bad_command');
        }
        let fingerprint;
        try { fingerprint = JSON.stringify(m.intent); } catch { return reject('bad_command'); }
        if (!fingerprint || fingerprint.length > 16384) return reject('bad_command');

        const key = `${player.id}:${nonce}`;
        const prior = room.receipts[key];
        if (prior) {
            if (prior.fingerprint !== fingerprint) return reject('nonce_reused');
            this.send(connId, 'receipt', prior.result);
            return;
        }
        if (Object.keys(room.receipts).length >= 20000) return reject('command_limit');
        if (!Number.isInteger(m.expectedSeq)) return reject('bad_command');
        if (m.expectedSeq !== room.log.length) {
            const concurrentAllowed = room.desc.asyncCoop
                && m.expectedSeq >= 0
                && m.expectedSeq < room.log.length
                && (room.log.length - m.expectedSeq) <= 6
                && room.log.slice(m.expectedSeq).every(e =>
                    e.intent.by && e.intent.by !== player.id && e.intent.by !== '*'
                    && e.intent.type !== 'owners' && e.intent.type !== 'personalEnd' && e.intent.type !== 'timeoutAutoPlay'
                );
            if (!concurrentAllowed) return reject('stale_command');
        }

        const intent = { ...(m.intent || {}), by: player.id };
        if (intent.type === 'endTurn') {
            if (room.desc.asyncCoop) {
                const entry = this.commitMissionIntent(room, { type: 'personalEnd', owner: player.id, by: player.id }, nonce);
                const receipt = { nonce, ok: true, events: [], seq: entry.seq };
                room.receipts[key] = { fingerprint, result: receipt };
                this.send(connId, 'receipt', receipt);
                if (room.turnTimeLimitMs > 0) room.turnDeadlines[player.id] = now + room.turnTimeLimitMs;
                this.broadcastMission(room, 'timers', this.timersPayload(room, now));
                this.scheduleNextAlarm(now);
                return;
            }
            if (!room.votes.includes(player.id)) room.votes.push(player.id);
            const needed = this.connectedPlayers(room).length;
            if (room.votes.length < needed) {
                this.broadcastMission(room, 'votes', { votes: [...room.votes], needed });
                const rej = { nonce, ok: false, reason: 'waiting_for_team', events: [] };
                room.receipts[key] = { fingerprint, result: rej };
                return reject('waiting_for_team');
            }
            room.votes = [];
            const entry = this.commitMissionIntent(room, { type: 'endTurn', side: 'player', by: '*' }, nonce);
            const receipt = { nonce, ok: true, events: [], seq: entry.seq };
            room.receipts[key] = { fingerprint, result: receipt };
            this.send(connId, 'receipt', receipt);
            if (room.turnTimeLimitMs > 0) room.squadDeadline = now + room.turnTimeLimitMs;
            this.broadcastMission(room, 'timers', this.timersPayload(room, now));
            this.scheduleNextAlarm(now);
            return;
        }

        if (intent.type === 'debug' && player.id !== room.hostPlayer) {
            room.receipts[key] = { fingerprint, result: { nonce, ok: false, reason: 'not_your_unit', events: [] } };
            return reject('not_your_unit');
        }
        if (['owners', 'personalEnd', 'timeoutAutoPlay'].includes(intent.type) || !ALLOWED_INTENTS.has(intent.type)) {
            room.receipts[key] = { fingerprint, result: { nonce, ok: false, reason: 'bad_intent', events: [] } };
            return reject('bad_intent');
        }

        const entry = this.commitMissionIntent(room, intent, nonce);
        const receipt = { nonce, ok: true, events: [], seq: entry.seq };
        room.receipts[key] = { fingerprint, result: receipt };
        this.send(connId, 'receipt', receipt);
    }

    leaveMission(roomId, connId, consented = false, now = Date.now()) {
        const room = this.missionRooms.get(roomId);
        if (!room) return;
        const p = room.players.find(x => x.connId === connId);
        if (!p) return;
        if (!consented) {
            p.connected = false;
            p.connId = null;
            p.disconnectedAt = now;
        } else {
            room.players = room.players.filter(x => x.id !== p.id);
        }
        room.votes = room.votes.filter(v => v !== p.id);
        delete room.turnDeadlines[p.id];

        if (!this.connectedPlayers(room).length && !room.players.length) {
            this.missionRooms.delete(roomId);
            this.scheduleNextAlarm(now);
            return;
        }

        this.reassignMissionOwners(room);
        this.syncMissionTimers(room, now);
        if (!room.desc.asyncCoop && this.connectedPlayers(room).length && room.votes.length >= this.connectedPlayers(room).length) {
            room.votes = [];
            this.commitMissionIntent(room, { type: 'endTurn', side: 'player', by: '*' });
            if (room.turnTimeLimitMs > 0) room.squadDeadline = now + room.turnTimeLimitMs;
        }
        this.broadcastMission(room, 'timers', this.timersPayload(room, now));
        this.scheduleNextAlarm(now);
    }

    reconcileConnections(liveConnIds = null, now = Date.now()) {
        let changed = false;

        for (const [id, room] of [...this.stagingRooms.entries()]) {
            const deadSeats = room.seats.filter(s =>
                (liveConnIds && !liveConnIds.has(s.connId))
                || (s.lastSeen && now - s.lastSeen > 60000)
            );
            for (const s of deadSeats) {
                this.close(s.connId, 4008, 'Connection timed out');
                this.leaveStaging(id, s.connId, now);
                changed = true;
            }
            const cur = this.stagingRooms.get(id);
            if (cur && !cur.seats.length && (cur.launched || now - cur.createdAt > 15000)) {
                this.stagingRooms.delete(id);
                changed = true;
            }
        }

        for (const [id, room] of [...this.missionRooms.entries()]) {
            const deadPlayers = room.players.filter(p =>
                p.connected && (
                    (liveConnIds && !liveConnIds.has(p.connId))
                    || (p.lastSeen && now - p.lastSeen > 60000)
                )
            );
            for (const p of deadPlayers) {
                this.close(p.connId, 4008, 'Connection timed out');
                this.leaveMission(id, p.connId, false, now);
                changed = true;
            }
            const mr = this.missionRooms.get(id);
            if (!mr) continue;
            const hasConnected = this.connectedPlayers(mr).length > 0;
            const graceMs = hasConnected ? 60000 : 15000;
            let pruned = false;
            for (const p of [...mr.players]) {
                if (!p.connected && p.disconnectedAt && now - p.disconnectedAt >= graceMs) {
                    mr.players = mr.players.filter(x => x.id !== p.id);
                    pruned = true;
                    changed = true;
                }
            }
            if (!mr.players.length && (mr.log.length > 0 || now - mr.createdAt >= 30000)) {
                this.missionRooms.delete(id);
                changed = true;
                continue;
            }
            if (pruned && this.connectedPlayers(mr).length) {
                this.reassignMissionOwners(mr);
                this.syncMissionTimers(mr, now);
            }
        }

        if (changed) this.scheduleNextAlarm(now);
        return changed;
    }

    onAlarm(now = Date.now()) {
        this.reconcileConnections(null, now);
        for (const room of this.missionRooms.values()) {
            if (!room.turnTimeLimitMs || !this.connectedPlayers(room).length) continue;
            if (room.desc.asyncCoop) {
                for (const p of this.connectedPlayers(room)) {
                    const dl = room.turnDeadlines[p.id];
                    if (!dl || now < dl) continue;
                    this.commitMissionIntent(room, { type: 'timeoutAutoPlay', owner: p.id, by: '*' });
                    this.broadcastMission(room, 'turnTimeout', { playerId: p.id, label: playerLabel(p.id), actions: 1 });
                    room.turnDeadlines[p.id] = now + room.turnTimeLimitMs;
                    this.broadcastMission(room, 'timers', this.timersPayload(room, now));
                }
            } else if (room.squadDeadline && now >= room.squadDeadline) {
                const timedOut = this.connectedPlayers(room).filter(p => !room.votes.includes(p.id)).map(p => p.id);
                this.commitMissionIntent(room, { type: 'timeoutAutoPlay', owners: timedOut, by: '*' });
                this.broadcastMission(room, 'turnTimeout', { playerId: null, timedOut, actions: 1 });
                room.votes = [];
                room.squadDeadline = now + room.turnTimeLimitMs;
                this.broadcastMission(room, 'timers', this.timersPayload(room, now));
            }
        }
        this.scheduleNextAlarm(now);
    }

    scheduleNextAlarm(now = Date.now()) {
        let earliest = Infinity;
        for (const room of this.stagingRooms.values()) {
            if (!room.seats.length) earliest = Math.min(earliest, room.createdAt + 15000);
            for (const s of room.seats) earliest = Math.min(earliest, (s.lastSeen || now) + 60000);
        }
        for (const room of this.missionRooms.values()) {
            const hasConnected = this.connectedPlayers(room).length > 0;
            const graceMs = hasConnected ? 60000 : 15000;
            for (const p of room.players) {
                if (!p.connected && p.disconnectedAt) earliest = Math.min(earliest, p.disconnectedAt + graceMs);
                if (p.connected) earliest = Math.min(earliest, (p.lastSeen || now) + 60000);
            }
            if (!room.players.length) earliest = Math.min(earliest, room.createdAt + 30000);
            if (!room.turnTimeLimitMs || !hasConnected) continue;
            if (room.desc.asyncCoop) {
                for (const dl of Object.values(room.turnDeadlines)) {
                    if (Number.isFinite(dl)) earliest = Math.min(earliest, dl);
                }
            } else if (Number.isFinite(room.squadDeadline)) {
                earliest = Math.min(earliest, room.squadDeadline);
            }
        }
        if (Number.isFinite(earliest)) this.setAlarm(Math.max(now + 50, earliest));
        else this.setAlarm(null);
    }

    getLobbies(viewerId = '', now = Date.now(), { leave = false } = {}) {
        const cleanViewer = typeof viewerId === 'string' ? viewerId.trim().slice(0, 64) : '';
        if (cleanViewer) {
            if (leave) this.viewers.delete(cleanViewer);
            else this.viewers.set(cleanViewer, now);
        }
        for (const [id, seen] of this.viewers) {
            if (now - seen > 6000) this.viewers.delete(id);
        }

        const lobbies = [];
        const activeMatches = [];
        const onlinePlayers = [];

        for (const r of this.stagingRooms.values()) {
            if (r.launched || r.launching || !r.seats.length) continue;
            const players = r.seats.map(s => ({ id: s.id, name: s.name, ready: s.ready, host: s.id === r.host }));
            lobbies.push({
                roomId: r.roomId,
                host: r.host || 'P1',
                hostLabel: playerLabel(r.host || 'P1'),
                playerCount: players.length,
                maxPlayers: Math.min(4, squadList(r.desc).length),
                players,
                allReady: players.length > 0 && players.every(p => p.ready),
                scenario: r.desc.scenario,
                plot: r.desc.operation?.plot || null,
                seed: r.desc.seed,
                asyncCoop: !!r.desc.asyncCoop,
                turnTimeLimit: r.desc.turnTimeLimit ?? 60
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

        for (const r of this.missionRooms.values()) {
            const connected = this.connectedPlayers(r);
            if (!connected.length) continue;
            activeMatches.push({
                roomId: r.roomId,
                playerCount: connected.length,
                maxPlayers: r.squadSize,
                players: connected.map(p => ({ id: p.id, name: p.name, connected: true })),
                scenario: r.desc.scenario,
                plot: r.desc.operation?.plot || null,
                round: r.round,
                asyncCoop: !!r.desc.asyncCoop,
                turnTimeLimit: r.turnTimeLimitSec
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

        const browsingCount = this.viewers.size;
        return {
            backend: 'cloudflare-do',
            serverNow: now,
            onlineCount: onlinePlayers.length + browsingCount,
            browsingCount,
            onlinePlayers,
            lobbies,
            activeMatches
        };
    }
}
