import { decide, formationIntents, aiOrder } from '../battle/Ai.js';
import { alive } from '../battle/Units.js';

/** Run the deterministic enemy phase after a player turn ends in relay co-op mode. */
export function runDeterministicEnemyTurn(battle) {
    const events = [];
    if (!battle || battle.outcome || battle.activeSide !== 'enemy') return events;
    for (const intent of formationIntents(battle, 'enemy')) {
        const r = battle.apply({ ...intent, by: '*' });
        if (r.ok && r.events?.length) events.push(...r.events);
    }
    for (const u of aiOrder(battle, 'enemy')) {
        for (let k = 0; k < 6 && alive(u) && !battle.outcome; k++) {
            const intent = decide(battle, u);
            if (!intent) break;
            const r = battle.apply({ ...intent, by: '*' });
            if (!r.ok) break;
            if (r.events?.length) events.push(...r.events);
        }
    }
    if (!battle.outcome && battle.activeSide === 'enemy') {
        const r = battle.apply({ type: 'endTurn', side: 'enemy', by: '*' });
        if (r.ok && r.events?.length) events.push(...r.events);
    }
    return events;
}

/** Run deterministic player AI for one owner on turn timeout. */
export function runDeterministicPlayerAi(battle, ownerId) {
    const events = [];
    if (!battle || battle.outcome || battle.activeSide !== 'player' || !ownerId) return events;
    for (const u of aiOrder(battle, 'player').filter(x => x.owner === ownerId)) {
        for (let k = 0; k < 6 && alive(u) && !battle.outcome && battle.activeSide === 'player' && (u.ap + u.moveOnlyAp) > 0; k++) {
            const intent = decide(battle, u, { formations: false });
            if (!intent) break;
            const r = battle.apply({ ...intent, by: ownerId });
            if (!r.ok) break;
            if (r.events?.length) events.push(...r.events);
        }
        if (battle.outcome) break;
    }
    return events;
}

/** Apply one relay-ordered intent (including deterministic enemy/timeout phases) on a client Battle. */
export function applyRelayIntent(battle, intent) {
    if (!battle || !intent) return { ok: false, reason: 'bad_intent', events: [] };
    if (intent.type === 'timeoutAutoPlay') {
        const events = [];
        const owners = intent.owner ? [intent.owner] : (Array.isArray(intent.owners) ? intent.owners : []);
        for (const owner of owners) events.push(...runDeterministicPlayerAi(battle, owner));
        if (!battle.outcome && battle.activeSide === 'player') {
            if (intent.owner) {
                if (battle.unitsOf('player').some(u => u.owner === intent.owner)) {
                    const endRes = battle.apply({ type: 'personalEnd', owner: intent.owner, by: '*' });
                    if (endRes.ok && endRes.events?.length) events.push(...endRes.events);
                    events.push(...runDeterministicEnemyTurn(battle));
                }
            } else if (Array.isArray(intent.owners)) {
                const endRes = battle.apply({ type: 'endTurn', side: 'player', by: '*' });
                if (endRes.ok && endRes.events?.length) events.push(...endRes.events);
                events.push(...runDeterministicEnemyTurn(battle));
            }
        }
        return { ok: true, events };
    }
    const r = battle.apply(intent);
    if (!r.ok) return r;
    if ((intent.type === 'personalEnd' || (intent.type === 'endTurn' && intent.side === 'player')) && !battle.outcome && battle.activeSide === 'enemy') {
        r.events = [...r.events, ...runDeterministicEnemyTurn(battle)];
    }
    return r;
}
