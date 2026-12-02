// Lockstep co-op room (PLAN-01 §8, §10).
//
// The server builds the mission from the descriptor, keeps the authoritative Battle, validates every
// intent (ownership, rules) by applying it, and broadcasts accepted intents with a sequence number.
// Clients hydrate the server’s compiled mission and apply the same stream, reaching the same state hash
// (broadcast after each intent for desync detection). AI turns are decided here and streamed too.
//
// Squad units are dealt round-robin. Experimental co-op ends a personal turn without a vote,
// then streams the enemy response and refreshes only that owner's squad. Classic mode retains
// team votes. Late joins replay the full log; dropped connections have a 60-second grace period.
import colyseus from 'colyseus';
import { CONTENT_CONTRACT } from '../../shared/session/ContentContract.js';
import { hashString } from '../../shared/util/Rng.js';
import { createBattle, sanitizeDesc, playerLabel } from '../../shared/session/Scenarios.js';
import { unpackMission } from '../../shared/session/MissionSnapshot.js';
import { buildMissionAsync } from './MissionBuilder.js';
import { decide, formationIntents, aiOrder } from '../../shared/battle/Ai.js';
import { alive } from '../../shared/battle/Units.js';
import { aiProfileFor, recordAiMatch } from './AiCache.js';
import { playstyleFromBattle } from '../../shared/session/Playstyle.js';

const { Room } = colyseus;
export class MissionRoom extends Room {
    async onCreate(options = {}) {
        this.checkContract(options);
        this.roster = options.roster || null;
        this.hostPlayer = options.host || 'P1';
        this.launchOwners = options.owners || null;
        if (this.roster) {
            this.autoDispose = false;
            this.clock.setTimeout(() => { if (!this.clients.length) this.disconnect(); }, 60000);
        }
        this.maxClients = 4;
        const d = options.desc || {};
        try {
            // PLAN-09: the server's AI cache decides what the AI expects (clients cannot send their own profile).
            this.desc = sanitizeDesc({ ...d, aiProfile: options.aiCache === false ? null : aiProfileFor((this.roster || []).map(s => s.name).filter(Boolean)) });
            this.initialMission=await buildMissionAsync(this.desc);
            this.battle=createBattle(this.desc,unpackMission(this.initialMission));
        }catch(error){throw new colyseus.ServerError(4211,error.message);}
        this.mapHash = hashString(JSON.stringify(this.initialMission)).toString(16);
        this.receipts = new Map();
        this.log = [];             // [{ seq, intent, nonce }]
        this.players = [];         // [{ id, sessionId, name }]
        this.votes = new Set();
        this.turnTimeLimitSec = Number.isInteger(this.desc.turnTimeLimit) ? this.desc.turnTimeLimit : 0;
        this.turnTimeLimitMs = Number.isFinite(options.turnTimeLimitMs) && options.turnTimeLimitMs > 0
            ? options.turnTimeLimitMs
            : this.turnTimeLimitSec * 1000;
        this.turnDeadlines = new Map();
        this.squadDeadline = null;
        this._handlingTimeout = false;
        if (this.turnTimeLimitMs > 0) this.clock.setInterval(() => this.checkTurnTimers(), 100);
        this.onMessage('sync', client => client.send('snapshot', this.snapshot(client)));
        this.onMessage('intent', (client, m) => this.onIntent(client, m));
        this.onMessage('ping', (client, m) => this.broadcast('ping', { ...m, from: this.playerOf(client)?.id }, { except: client }));
        this.updateMetadata();
    }
    checkContract(options) {
        if (options?.contract?.protocol !== CONTENT_CONTRACT.protocol || options?.contract?.content !== CONTENT_CONTRACT.content)
            throw new colyseus.ServerError(4213, 'Incompatible game content. Rebuild or refresh both peers.');
    }
    onAuth(client, options) {
        this.checkContract(options);
        if (this.roster && !this.roster.some(s=>s.ticket===options.ticket)) throw new colyseus.ServerError(4214,'Staging seat required');
        return true;
    }
    timersPayload() {
        const deadlines = {};
        if (this.turnTimeLimitMs > 0 && !this.battle?.outcome) {
            if (this.battle?.asyncCoop) {
                for (const [pid, dl] of this.turnDeadlines) deadlines[pid] = dl;
            } else if (this.squadDeadline) {
                deadlines.squad = this.squadDeadline;
            }
        }
        return {
            asyncCoop: !!this.battle?.asyncCoop,
            turnTimeLimitMs: this.turnTimeLimitMs,
            turnTimeLimitSec: this.turnTimeLimitSec,
            serverNow: Date.now(),
            deadlines
        };
    }
    broadcastTimers() { this.broadcast('timers', this.timersPayload()); }
    updateMetadata() {
        this.setMetadata?.({
            players: this.players.map(p => ({ id: p.id, name: p.name, connected: p.connected })),
            scenario: this.desc?.scenario || 'operation',
            plot: this.desc?.operation?.plot || null,
            round: this.battle?.round ?? 1,
            asyncCoop: !!this.battle?.asyncCoop,
            turnTimeLimit: this.turnTimeLimitSec
        });
    }
    ownerHasLivingUnits(ownerId) {
        return this.battle.unitsOf('player').some(u => u.owner === ownerId);
    }
    syncTimersAfterJoinOrLeave() {
        if (!this.turnTimeLimitMs || this.battle.outcome || this.battle.activeSide !== 'player') return;
        const now = Date.now();
        if (this.battle.asyncCoop) {
            for (const p of this.connectedPlayers()) {
                if (this.ownerHasLivingUnits(p.id)) {
                    if (!this.turnDeadlines.has(p.id)) this.turnDeadlines.set(p.id, now + this.turnTimeLimitMs);
                } else {
                    this.turnDeadlines.delete(p.id);
                }
            }
        } else if (!this.squadDeadline && this.connectedPlayers().length) {
            this.squadDeadline = now + this.turnTimeLimitMs;
        }
    }
    snapshot(client) {
        return { contract: CONTENT_CONTRACT, mapHash: this.mapHash, desc: this.desc, mission: this.initialMission,
            playerId: this.playerOf(client)?.id, players: this.players, log: this.log, seq: this.log.length, hash: this.battle.hash(), timers: this.timersPayload() };
    }
    connectedPlayers() { return this.players.filter(p => p.connected); }
    playerOf(client) { return this.players.find(p => p.sessionId === client.sessionId) || null; }
    onJoin(client, options = {}) {
        this.autoDispose = true;
        const seat = this.roster?.find(s=>s.ticket===options.ticket);
        if (seat && this.players.some(p=>p.id===seat.id)) throw new colyseus.ServerError(4214,'Seat already occupied');
        let id = seat?.id;
        if (!id) {
            let n = 1;
            while (this.players.some(p => p.id === `P${n}`)) n++;
            id = `P${n}`;
        }
        const player = { connected: true, id, sessionId: client.sessionId, name: playerLabel(id), support: options.support === 'orbital_laser' ? 'orbital_laser' : (this.desc.support || 'carpet_bomb') };
        if(this.players.length>=this.battle.units.filter(u=>u.side==='player').length)throw new colyseus.ServerError(4212,'No squad slot available');
        this.players.push(player);
        // Deal units first so the joining peer's init log already contains the ownership intent.
        this.reassignOwners();
        this.syncTimersAfterJoinOrLeave();
        this.updateMetadata();
        this.broadcastTimers();
        client.send('init', this.snapshot(client));
    }
    async onLeave(client, consented) {
        const p = this.playerOf(client);
        if (!consented && p) {
            p.connected = false;
            this.votes.delete(p.id);
            this.turnDeadlines.delete(p.id);
            this.reassignOwners();
            this.syncTimersAfterJoinOrLeave();
            this.maybeEndPlayerTurn();
            this.updateMetadata();
            this.broadcastTimers();
            try {
                const restored = await this.allowReconnection(client, 60);
                p.connected = true;
                p.sessionId = restored.sessionId;
                this.reassignOwners();
                this.syncTimersAfterJoinOrLeave();
                this.updateMetadata();
                this.broadcastTimers();
                restored.send('snapshot', this.snapshot(restored));
                return;
            } catch { /* timed out */ }
        }
        this.players = this.players.filter(x => x.sessionId !== client.sessionId);
        this.votes.delete(p?.id);
        if (p?.id) this.turnDeadlines.delete(p.id);
        this.reassignOwners();
        this.syncTimersAfterJoinOrLeave();
        this.maybeEndPlayerTurn();
        this.updateMetadata();
        this.broadcastTimers();
    }
    /** Deal living squad units round-robin to connected players (a lockstep intent, so every peer agrees). */
    reassignOwners() {
        const connected = this.connectedPlayers();
        if (!connected.length) { this.broadcast('players', { players: this.players }); return; }
        const owners = {};
        this.battle.units.filter(u => u.side === 'player').forEach((u, i) => { owners[u.id] = connected.some(p=>p.id===this.launchOwners?.[u.id]) ? this.launchOwners[u.id] : connected[i % connected.length].id; });
        this.commit({ type: 'owners', owners, supports:Object.fromEntries(connected.map(p=>[p.id,p.support])) });
        this.broadcast('players', { players: this.players });
    }
    commit(intent, nonce = null) {
        const r = this.battle.apply(intent);
        if (!r.ok) return r;
        if (this.battle.outcome && !this.aiRecorded) {
            this.aiRecorded = true;
            const pLeft = this.battle.unitsOf('player').filter(u => !u.drone).length;
            const eLeft = this.battle.unitsOf('enemy').filter(u => !u.drone).length;
            try { recordAiMatch(playstyleFromBattle(this.battle), { outcome: this.battle.outcome.winner, scenario: this.desc.scenario, biome: this.battle.biome, tuning: this.battle.aiTuning, margin: Math.max(1, Math.abs(pLeft - eLeft)) }, this.players.map(p => p.name)); }
            catch (error) { console.warn('AI cache:', error.message); }
        }
        const entry = { seq: this.log.length + 1, intent, nonce };
        this.log.push(entry);
        this.broadcast('intent', entry);
        this.broadcast('hash', { seq: entry.seq, hash: this.battle.hash() });
        return r;
    }
    onIntent(client, m) {
        const player = this.playerOf(client);
        if (!player?.connected) return;
        const nonce = m?.nonce;
        const reject = reason => client.send('reject', { nonce, reason });
        if (typeof nonce !== 'string' || nonce.length < 1 || nonce.length > 128 || !m.intent || typeof m.intent !== 'object' || Array.isArray(m.intent)) return reject('bad_command');
        let fingerprint;
        try { fingerprint = JSON.stringify(m.intent); } catch { return reject('bad_command'); }
        if (!fingerprint || fingerprint.length > 16384) return reject('bad_command');
        const key = `${player.id}:${nonce}`;
        const prior = this.receipts.get(key);
        if (prior) {
            if (prior.fingerprint !== fingerprint) return reject('nonce_reused');
            client.send('receipt', prior.result);
            return;
        }
        if (this.receipts.size >= 20000) return reject('command_limit');
        if (!Number.isInteger(m.expectedSeq)) return reject('bad_command');
        if (m.expectedSeq !== this.log.length) {
            const concurrentAllowed = this.battle.asyncCoop
                && m.expectedSeq >= 0
                && m.expectedSeq < this.log.length
                && (this.log.length - m.expectedSeq) <= 6
                && this.log.slice(m.expectedSeq).every(e =>
                    e.intent.by && e.intent.by !== player.id && e.intent.by !== '*'
                    && e.intent.type !== 'owners' && e.intent.type !== 'personalEnd'
                );
            if (!concurrentAllowed) return reject('stale_command');
        }
        // Reserve the nonce before executing so retries cannot repeat votes, AP costs, or AI turns.
        const before = this.log.length;
        this.receipts.set(key, { fingerprint, result: { nonce, ok: false, reason: 'rejected', events: [] } });
        try {
            this.executeIntent(client, m);
        } catch (err) {
            console.error('executeIntent error:', err);
            this.rejectCommand(client, nonce, 'server_error');
            return;
        }
        const accepted = this.log.slice(before).find(entry => entry.nonce === nonce);
        const result = accepted ? { nonce, ok: true, events: [] } : this.receipts.get(key).result;
        this.receipts.get(key).result = result;
        if (result.ok) client.send('receipt', result);
    }
    rejectCommand(client, nonce, reason) {
        const key = `${this.playerOf(client)?.id}:${nonce}`;
        const receipt = this.receipts.get(key);
        if (receipt) receipt.result = { nonce, ok: false, reason, events: [] };
        client.send('reject', { nonce, reason });
    }
    executeIntent(client, m) {
        const p = this.playerOf(client);
        const intent = { ...(m?.intent || {}), by: p?.id };
        if (!p || this.battle.outcome) return this.rejectCommand(client, m.nonce, 'battle_over' );
        if (intent.type === 'endTurn') {
            if (this.battle.activeSide !== 'player') return this.rejectCommand(client, m.nonce, 'not_your_turn' );
            if(this.battle.asyncCoop){
                const r=this.commit({type:'personalEnd',owner:p.id,by:p.id},m.nonce);
                if(!r.ok)return this.rejectCommand(client, m.nonce, r.reason);
                this.runEnemyTurn();
                if (!this.battle.outcome && this.turnTimeLimitMs > 0 && this.ownerHasLivingUnits(p.id)) {
                    this.turnDeadlines.set(p.id, Date.now() + this.turnTimeLimitMs);
                } else {
                    this.turnDeadlines.delete(p.id);
                }
                this.updateMetadata();
                this.broadcastTimers();
                return;
            }
            this.votes.add(p.id);
            if (this.votes.size < this.connectedPlayers().length) {
                this.broadcast('votes', { votes: [...this.votes], needed: this.connectedPlayers().length });
                return this.rejectCommand(client, m.nonce, 'waiting_for_team' );
            }
            return this.endPlayerTurn(m.nonce);
        }
        if (intent.type === 'debug' && p.id !== this.hostPlayer) return this.rejectCommand(client, m.nonce, 'not_your_unit' );
        if (['owners','personalEnd'].includes(intent.type) || !['setFireMode','inventoryMove','equipCargo','mark','formation_plan','move','shoot','melee','throw','overwatch','reload','gadget','wait','switchWeapon','ability','door','breach','formation','formation_break','formation_swap','formation_switch','face','extract','recover','debug'].includes(intent.type)) return this.rejectCommand(client, m.nonce, 'bad_intent' );
        const r = this.commit(intent, m.nonce);
        if (!r.ok) this.rejectCommand(client, m.nonce, r.reason );
    }
    maybeEndPlayerTurn() { if (this.battle.activeSide === 'player' && this.connectedPlayers().length && this.votes.size >= this.connectedPlayers().length) this.endPlayerTurn(null); }
    endPlayerTurn(nonce) {
        this.votes.clear();
        this.commit({ type: 'endTurn', side: 'player', by: '*' }, nonce);
        this.runEnemyTurn();
        this.squadDeadline = (!this.battle.outcome && this.turnTimeLimitMs > 0 && this.connectedPlayers().length)
            ? Date.now() + this.turnTimeLimitMs
            : null;
        this.updateMetadata();
        this.broadcastTimers();
    }
    runPlayerAiForOwner(ownerId) {
        const b = this.battle;
        let actions = 0;
        if (b.outcome || b.activeSide !== 'player') return actions;
        for (const u of aiOrder(b, 'player').filter(u => u.owner === ownerId)) {
            for (let k = 0; k < 6 && alive(u) && !b.outcome && b.activeSide === 'player' && (u.ap + u.moveOnlyAp) > 0; k++) {
                const intent = decide(b, u, { formations: false });
                if (!intent) break;
                const r = this.commit({ ...intent, by: ownerId });
                if (!r.ok) break;
                actions++;
            }
            if (b.outcome) break;
        }
        return actions;
    }
    checkTurnTimers() {
        if (this._handlingTimeout || !this.turnTimeLimitMs || this.battle.outcome || this.battle.activeSide !== 'player') return;
        this._handlingTimeout = true;
        try {
            const now = Date.now();
            if (this.battle.asyncCoop) {
                for (const p of this.connectedPlayers()) {
                    const deadline = this.turnDeadlines.get(p.id);
                    if (!deadline) continue;
                    if (!this.ownerHasLivingUnits(p.id)) {
                        this.turnDeadlines.delete(p.id);
                        continue;
                    }
                    if (now < deadline) continue;
                    const actions = this.runPlayerAiForOwner(p.id);
                    this.broadcast('turnTimeout', { playerId: p.id, label: playerLabel(p.id), actions });
                    if (!this.battle.outcome && this.battle.activeSide === 'player' && this.ownerHasLivingUnits(p.id)) {
                        this.commit({ type: 'personalEnd', owner: p.id, by: '*' });
                        this.runEnemyTurn();
                    }
                    if (!this.battle.outcome && this.ownerHasLivingUnits(p.id)) {
                        this.turnDeadlines.set(p.id, Date.now() + this.turnTimeLimitMs);
                    } else {
                        this.turnDeadlines.delete(p.id);
                    }
                    this.updateMetadata();
                    this.broadcastTimers();
                    break;
                }
            } else if (this.squadDeadline && now >= this.squadDeadline) {
                const timedOut = this.connectedPlayers().filter(p => !this.votes.has(p.id));
                let actions = 0;
                for (const p of timedOut) actions += this.runPlayerAiForOwner(p.id);
                this.broadcast('turnTimeout', { playerId: null, timedOut: timedOut.map(p => p.id), actions });
                if (!this.battle.outcome && this.battle.activeSide === 'player') this.endPlayerTurn(null);
                else {
                    this.squadDeadline = null;
                    this.updateMetadata();
                    this.broadcastTimers();
                }
            }
        } finally {
            this._handlingTimeout = false;
        }
    }
    /** Enemy AI on the server; every decision is streamed as an intent. */
    runEnemyTurn() {
        const b = this.battle;
        if (b.outcome || b.activeSide !== 'enemy') return;
        for (const intent of formationIntents(b, 'enemy')) this.commit({ ...intent, by: '*' });   // PLAN-09 enemy formations
        for (const u of aiOrder(b, 'enemy')) {
            for (let k = 0; k < 6 && alive(u) && !b.outcome; k++) {
                const intent = decide(b, u);
                if (!intent) break;
                if (!this.commit({ ...intent, by: '*' }).ok) break;
            }
        }
        if (!b.outcome && b.activeSide === 'enemy') this.commit({ type: 'endTurn', side: 'enemy', by: '*' });
    }
}
