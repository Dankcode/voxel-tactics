import { CONTENT_CONTRACT } from '../../../shared/session/ContentContract.js';
import { replayBattle } from '../../../shared/session/BattleReplay.js';
import { createBattle, scenarioId, OPERATION_ID, isWorld } from '../../../shared/session/Scenarios.js';
import { applyRelayIntent } from '../../../shared/session/RelayStep.js';
import { preloadBaked } from '../../../shared/mission/BakedMaps.js';
import { PLACE_IDS } from '../../../shared/mission/PlaceMaps.js';
import { ensureMap } from './MapGeneration.js';
import { openMissionRoom, reconnectMissionRoom, getViewerId } from './CoopTransport.js';

export class OnlineSession {
    static async hydrateBattle(snapshot) {
        if (!snapshot.relay) return replayBattle(snapshot);
        if (snapshot.contract?.content !== CONTENT_CONTRACT.content || snapshot.contract?.protocol !== CONTENT_CONTRACT.protocol) {
            throw Error('Incompatible game content');
        }
        const desc = snapshot.desc || {};
        if (PLACE_IDS.has(desc.scenario)) await preloadBaked(desc.scenario, desc.seed ?? 1);
        else if (isWorld(desc) || scenarioId(desc.scenario) === OPERATION_ID) await ensureMap(desc);
        const battle = createBattle(desc);
        let seq = 0;
        for (const entry of snapshot.log || []) {
            if (entry.seq !== ++seq) {
                battle.light.dispose();
                throw Error('Invalid battle replay');
            }
            applyRelayIntent(battle, entry.intent);
        }
        return battle;
    }

    static async connect({ url, desc = null, roomId = null, name = 'Player', support = 'carpet_bomb', ticket = null }) {
        const { room, client } = await openMissionRoom({
            serverUrl: url,
            roomId,
            desc,
            name,
            support,
            ticket,
            contract: CONTENT_CONTRACT,
            viewerId: getViewerId()
        });
        const early = [];
        room.onMessage('intent', m => early.push(m));
        room.onMessage('hash', () => {});
        room.onMessage('players', () => {});
        room.onMessage('timers', () => {});
        const init = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error('Server did not send init')), 35000);
            room.onMessage('init', m => { clearTimeout(timer); resolve(m); });
            room.onError((code, msg) => { clearTimeout(timer); reject(Error(`${code} ${msg}`)); });
        });
        const battle = await OnlineSession.hydrateBattle(init);
        const s = new OnlineSession(room, init, battle, client, url);
        for (const m of early) s.applyRemote(m, true);
        return s;
    }

    constructor(room, init, battle, client, url = '') {
        this.client = client;
        this.url = url;
        this.relay = !!init.relay;
        this.desc = init.desc;
        this.playerId = init.playerId;
        this.roomId = room.roomId;
        this.battle = battle;
        this.local = false;
        this.seq = init.seq;
        this.pending = new Map();
        this.players = init.players || [];
        this.state = 'connected';
        this.closed = false;
        this.timers = init.timers || null;
        this.clockOffset = init.timers?.serverNow ? init.timers.serverNow - Date.now() : 0;
        this._onPageHide = () => this.leave();
        if (typeof window !== 'undefined') window.addEventListener('pagehide', this._onPageHide);
        this.bind(room);
    }

    setState(state) { this.state = state; this.onState?.(state); }

    settle(nonce, result) {
        const pending = this.pending.get(nonce);
        if (pending) { clearTimeout(pending.timer); this.pending.delete(nonce); pending.resolve(result); }
    }

    bind(room) {
        this.room = room;
        room.onMessage('intent', m => this.applyRemote(m));
        room.onMessage('reject', m => {
            this.settle(m.nonce, { ok: false, reason: m.reason, events: [] });
            if (m.reason === 'stale_command') this.recover();
        });
        room.onMessage('receipt', m => this.settle(m.nonce, m));
        room.onMessage('players', m => { this.players = m.players; });
        room.onMessage('votes', m => this.onVotes?.(m));
        room.onMessage('ping', m => this.onPing?.(m));
        room.onMessage('timers', m => {
            this.timers = m;
            this.clockOffset = m?.serverNow ? m.serverNow - Date.now() : 0;
            this.onTimers?.(m);
        });
        room.onMessage('turnTimeout', m => this.onTurnTimeout?.(m));
        room.onMessage('desync', () => this.recover());
        room.onMessage('snapshot', m => { this.restoring = (this.restoring || Promise.resolve()).then(() => this.restore(m)); });
        room.onMessage('hash', m => { if (this.state === 'connected' && m.seq === this.seq && m.hash !== this.battle.hash()) this.recover(); });
        room.onLeave(code => { if (!this.closed && code !== 1000) this.reconnect(); else if (!this.closed) this.setState('disconnected'); });
    }

    recover() {
        if (this.state !== 'connected') return;
        this.buffer = []; this.setState('recovering'); this.room.send('sync');
    }

    async restore(snapshot) {
        if (this.state === 'connected' && snapshot.seq < this.seq) return;
        this.buffer ||= []; this.setState('recovering');
        try {
            const battle = await OnlineSession.hydrateBattle(snapshot);
            this.battle.light.dispose(); this.battle = battle; this.seq = snapshot.seq; this.players = snapshot.players;
            if (snapshot.timers) {
                this.timers = snapshot.timers;
                this.clockOffset = snapshot.timers.serverNow ? snapshot.timers.serverNow - Date.now() : 0;
            }
            for (const [nonce] of this.pending) this.settle(nonce, { ok: false, reason: 'state_restored', events: [] });
            await this.onRecovered?.();
            const buffered = this.buffer; this.buffer = []; this.setState('connected');
            for (const m of buffered) this.applyRemote(m);
        } catch (error) { this.setState('disconnected'); this.onError?.(error.message); }
    }

    async reconnect() {
        this.buffer = []; this.setState('reconnecting');
        for (const [nonce] of this.pending) this.settle(nonce, { ok: false, reason: 'connection_lost', events: [] });
        const token = this.room.reconnectionToken;
        for (let attempt = 0; attempt < 5 && !this.closed; attempt++) {
            try {
                const room = await reconnectMissionRoom({
                    serverUrl: this.url,
                    roomId: this.roomId,
                    token,
                    client: this.client,
                    contract: CONTENT_CONTRACT
                });
                this.bind(room);
                if (this.client) room.send('sync');
                return;
            } catch { await new Promise(r => setTimeout(r, 1000 * (attempt + 1))); }
        }
        this.setState('disconnected');
    }

    applyRemote(m, replay = false) {
        if (this.state !== 'connected') { this.buffer?.push(m); return; }
        if (m.seq <= this.seq) return;
        if (m.seq !== this.seq + 1) { this.recover(); return; }
        if (this.relay) {
            const r = applyRelayIntent(this.battle, m.intent);
            this.seq = m.seq;
            if (this.pending.has(m.nonce)) this.settle(m.nonce, r);
            else if (!replay && r.ok && r.events?.length) this.onEvents?.(r.events);
            if (!replay) this.room.send('hash', { seq: this.seq, hash: this.battle.hash() });
            return;
        }
        const r = this.battle.apply(m.intent);
        if (!r.ok) { this.recover(); return; }
        this.seq = m.seq;
        if (this.pending.has(m.nonce)) this.settle(m.nonce, r);
        else if (!replay && r.events.length) this.onEvents?.(r.events);
    }

    submit(intent) {
        const sent = this.send(intent);
        return intent.type === 'endTurn' ? sent.then(r => (r.reason === 'stale_command' ? this.endAgain(intent, r) : r)) : sent;
    }
    async endAgain(intent, first) {
        for (let i = 0; i < 40 && !this.closed && this.state !== 'connected'; i++) await new Promise(r => setTimeout(r, 100));
        return this.state === 'connected' && this.battle.activeSide === 'player' ? this.send(intent) : first;
    }

    send(intent) {
        if (this.state !== 'connected') return Promise.resolve({ ok: false, reason: this.state, events: [] });
        if (this.relay) {
            const why = intent.type === 'endTurn'
                ? (this.battle.activeSide !== 'player' ? 'not_your_turn' : null)
                : this.battle.validate({ ...intent, by: this.playerId });
            if (why) return Promise.resolve({ ok: false, reason: why, events: [] });
        }
        const nonce = `${this.playerId}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`;
        return new Promise(resolve => {
            const timer = setTimeout(() => { this.settle(nonce, { ok: false, reason: 'command_timeout', events: [] }); this.recover(); }, 10000);
            this.pending.set(nonce, { resolve, timer });
            this.room.send('intent', { nonce, expectedSeq: this.seq, intent });
        });
    }

    canAct() { return this.state === 'connected' && this.battle.activeSide === 'player'; }

    leave() {
        this.closed = true;
        if (this._onPageHide && typeof window !== 'undefined') {
            window.removeEventListener('pagehide', this._onPageHide);
            this._onPageHide = null;
        }
        for (const [nonce] of this.pending) this.settle(nonce, { ok: false, reason: 'left_room', events: [] });
        this.room.leave();
    }
}
