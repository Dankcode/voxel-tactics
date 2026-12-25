import { CLASSES, ABILITIES } from '../../../shared/content/units.js';
import { WEAPONS } from '../../../shared/content/weapons.js';
import { GEAR } from '../../../shared/content/gear.js';
import { RELICS } from '../../../shared/content/relics.js';
import { JEWELS, KEYSTONES, LINES, jewelsFor, clash } from '../../../shared/content/jewels.js';
import { TRIALS, FITTINGS, GEAR_SLOTS, fittingsFor, partSlots } from '../../../shared/content/workshop.js';
import { PART_SLOTS, PART_STOCK } from '../../../shared/content/gunparts.js';
import { modsOf, plan } from '../../../shared/battle/Jewels.js';
import { WEAR, socketsOf, wearOptions, defaultWear, defaultSide, fixedArms, squadSkills, soldierPreview, watchOf } from '../../../shared/battle/Kit.js';
import { carryWeight, loadPenalty, spaceOf } from '../../../shared/inventory/Equipment.js';
import { mobilityPerAp } from '../../../shared/battle/Units.js';
import { skillOf } from '../../../shared/battle/Perks.js';
import { armOf } from '../../../shared/battle/FireControl.js';
import { ICONS } from './Icons.js';
import { weaponArt, gearArt, relicArt } from './ItemArt.js';
import { fittingOpen, relicOwned, jewelOpen, keystoneOpen, gearOpen, armOpen, trialOpen, workshop, openEverything, allowedKit } from './WorkshopStore.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n = (v, digits = 1) => String(+v.toFixed(digits));
export const freshKit = type => ({ worn: defaultWear(type), side: defaultSide(type), relic: null, fits: {}, jewels: {}, keystone: null });
const seated = (worn, jewels = {}) => Object.fromEntries(Object.keys(LINES).map(l => [l, (jewels[l] || []).filter((id, i, all) => JEWELS[id]?.on.includes(l) && !all.slice(0, i).some(o => clash(o, id))).slice(0, socketsOf(worn, l))]).filter(([, list]) => list.length));
const wearable = (type, kit) => { const base = defaultWear(type); return Object.fromEntries(GEAR_SLOTS.map(s => [s, gearOpen(kit.worn[s]) ? kit.worn[s] : base[s]])); };
export function packedKit(type, kit) {
    const base = defaultWear(type), open = allowedKit(kit), full = wearable(type, kit), jewels = seated(full, open.jewels), worn = Object.fromEntries(GEAR_SLOTS.filter(s => full[s] !== base[s]).map(s => [s, full[s]]));
    const out = { ...(Object.keys(worn).length ? { worn } : {}), ...(open.side && open.side !== defaultSide(type) ? { side: open.side } : {}), ...(Object.keys(jewels).length ? { jewels } : {}), ...(open.keystone ? { keystone: open.keystone } : {}), ...(open.relic ? { relic: open.relic } : {}), ...(Object.keys(open.fits).length ? { fits: open.fits } : {}) };
    return Object.keys(out).length ? out : null;
}
export function unpackKit(type, kit) {
    const out = freshKit(type);
    if (!kit) return out;
    for (const s of GEAR_SLOTS) if (wearOptions(type, s).includes(kit.worn?.[s])) out.worn[s] = kit.worn[s];
    if (CLASSES[type].sideOptions?.includes(kit.side)) out.side = kit.side;
    if (RELICS[kit.relic]) out.relic = kit.relic;
    if (KEYSTONES[kit.keystone]) out.keystone = kit.keystone;
    out.jewels = seated(out.worn, kit.jewels);
    for (const [k, id] of Object.entries(kit.fits || {})) { const key = WEAPONS[k] && FITTINGS[id]?.slot ? `${k}.${FITTINGS[id].slot}` : k; if (fittingsFor(key).some(f => f.id === id)) out.fits[key] = id; }
    return out;
}
export const kitSoldier = (type, primary, kit, inventory = null) => soldierPreview(type, { primary, kit: packedKit(type, kit), inventory });

function gunStats(u, id) {
    const w = armOf(u, id);
    if (w.kind === 'melee') return [['Damage', w.damage], ['Goes through', w.pierce, 1, ' armour'], ['Costs', w.ap, -1, ' AP'], ['Reach', w.reachTiles || 1], ['Noise', w.noise, -1], ['Weight', w.weight || 1, -1, ' kg']];
    const lane = watchOf(u, id), auto = w.fireModes?.some(m => m !== 'single');
    return [['Damage', (w.damage || 0) * (w.pellets || 1) + (w.blast?.damage || 0), 1, auto ? ' a round' : ''], ['Goes through', w.pierce || 0, 1, ' armour'], ['Costs', w.ap, -1, ' AP'], ['Range', w.range, 1, ' squares'], ['Overwatch', lane.range, 1, ' squares'], ['Watches', lane.halfAngleDeg * 2, 1, '° wide'],
        ['Aim', w.spread, -1, '° spread'], ['Kick', w.recoil?.climb || 0, -1], ['Noise', w.noise, -1, ' squares'], ['Holds', w.ammo, 1], ['Reload', w.boltAction ? 0 : w.reloadAp, -1, ' AP'], ['Weight', w.weight, -1, ' kg']];
}
function statTable(type, primary, kit, id) {
    const now = gunStats(kitSoldier(type, primary, kit), id), bare = gunStats(kitSoldier(type, primary, { ...kit, fits: Object.fromEntries(Object.entries(kit.fits).filter(([k]) => !k.startsWith(`${id}.`))) }), id);
    return `<dl class="kit-stats">${now.map(([name, v, way = 1, unit = ''], i) => { const old = bare[i][1], d = n(v, 2) === n(old, 2) ? 0 : Math.sign(v - old) * way; return `<div><dt>${name}</dt><dd class="${d > 0 ? 'better' : d < 0 ? 'worse' : ''}">${d ? `<s>${n(old, name === 'Aim' || name === 'Kick' ? 2 : 1)}</s> ` : ''}${n(v, name === 'Aim' || name === 'Kick' ? 2 : 1)}${unit}</dd></div>`; }).join('')}</dl>`;
}
function blastLine(u, line, armId) {
    const m = modsOf(u, line, armId); if (!m) return '';
    const flat = { store: { inBounds: () => true, surfaceNear: () => null, datum: 0 } }, count = m.boom || line === 'throw' ? plan(flat, m, 2, [{ x: 0, y: 0, h: 5 }, ...(m.twin ? [{ x: 9, y: 0, h: 5 }] : [])], [1, 0]).length : 0;
    const what = { gun: m.cap ? 'round' : 'shot', throw: 'grenade', skill: 'skill' }[line];
    return count > 1 ? `One ${what} makes ${count} blasts${count >= 40 ? ', the most one action can make' : ''}.` : '';
}
const gunLine = w => [`${n((w.damage || 0) * (w.pellets || 1) + (w.blast?.damage || 0))} damage${w.fireModes?.some(m => m !== 'single') ? ' a round' : ''}`, `${w.ap} AP`, w.kind === 'melee' ? (w.reachTiles ? `reaches ${w.reachTiles}` : 'next to you') : `range ${n(w.range)}`, w.ammo ? `holds ${w.ammo}` : '', `${n(w.weight || 1)} kg`].filter(Boolean).join(', ');
function wearLine(id) {
    const { protection: p, storage: s, weight, move = 0, perk = {} } = GEAR[id], takes = perk.takes || {}, pocket = -2 * (takes.pockets || 0);
    const cover = p ? (p.torso !== undefined ? `chest ${p.torso}, arms ${p.armL}` : p.legs !== undefined ? `legs ${p.legs}` : `head ${p.head}`) : s ? `${s.width * s.height} squares` : '';
    return [cover, `${n(weight)} kg`, move ? `${n(Math.abs(move), 2)} ${move > 0 ? 'faster' : 'slower'}` : '', takes.backpack ? `takes ${takes.backpack} row${takes.backpack > 1 ? 's' : ''} of the pack` : '', takes.rig ? `takes ${takes.rig} column${takes.rig > 1 ? 's' : ''} of the rig` : '', pocket ? `${Math.abs(pocket)} ${pocket > 0 ? 'more' : 'fewer'} pocket squares` : ''].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase());
}
function skillLine(u, id) {
    const a = skillOf(u, id), reach = a.range > 1.6 && a.range < 40 ? a.range : a.reach || a.radius;
    return [`${a.ap} AP`, `${a.wp} Will`, reach ? `reaches ${n(reach)} squares` : '', a.cooldown ? `every ${a.cooldown} rounds` : ''].filter(Boolean).join(', ');
}

export function rowsOf(type, primary, kit) {
    const parts = id => Object.entries(kit.fits).filter(([k]) => k.startsWith(`${id}.`)).length;
    const gun = (key, id) => { const c = parts(id); return { key, arm: id, name: WEAPONS[id].name, art: weaponArt(id), note: c ? `${c} part${c > 1 ? 's' : ''} fitted` : '' }; };
    const row = (key, name, art, fitKey = key) => ({ key, name, art, note: FITTINGS[kit.fits[fitKey]]?.name || '', fitKey });
    return [
        gun('primary', primary),
        ...fixedArms(type).filter(id => id !== primary).map(id => gun(id, id)),
        kit.side ? gun('side', kit.side) : CLASSES[type].sideOptions ? { key: 'side', name: 'No second weapon', art: '', note: '' } : null,
        ...GEAR_SLOTS.map(s => row(s, GEAR[kit.worn[s]].name, gearArt(kit.worn[s]))),
        row('relic', kit.relic ? RELICS[kit.relic].name : 'No artifact', kit.relic ? relicArt(kit.relic) : '', kit.relic),
        ...Object.entries(LINES).map(([line, name]) => { const on = kit.jewels[line] || []; return { key: `line:${line}`, line, name: `${name.replace(/s$/, '')} jewels`, art: '', note: on.map(id => JEWELS[id].name).join(', ') }; }),
        { key: 'keystone', name: KEYSTONES[kit.keystone]?.name || 'No keystone', art: '', note: '' },
        ...squadSkills(type).map(id => row(id, ABILITIES[id].name, ICONS[id] || ICONS.ability))
    ].filter(Boolean);
}

function choices(type, key, primary, kit) {
    const u = { type, equipment: kit.worn, kit };
    if (key === 'primary') return CLASSES[type].primaryOptions.map(id => ({ id, name: WEAPONS[id].name, art: weaponArt(id), on: id === primary, line: gunLine(armOf(u, id)), text: WEAPONS[id].text, locked: armOpen(id) ? '' : TRIALS[WEAPONS[id].trial].how }));
    if (key === 'side') return CLASSES[type].sideOptions.map(id => ({ id, name: WEAPONS[id].name, art: weaponArt(id), on: id === kit.side, line: gunLine(armOf(u, id)), text: WEAPONS[id].text, locked: armOpen(id) ? '' : TRIALS[WEAPONS[id].trial].how }));
    if (WEAR[key]) return wearOptions(type, key).map(id => ({ id, name: GEAR[id].name, art: gearArt(id), on: id === kit.worn[key], line: wearLine(id), text: GEAR[id].text, locked: gearOpen(id) ? '' : TRIALS[GEAR[id].trial].how }));
    if (key === 'relic') return [{ id: '', name: 'None', art: '', on: !kit.relic, text: '' }, ...Object.values(RELICS).sort((a, b) => relicOwned(b.id) - relicOwned(a.id)).map(r => ({ id: r.id, name: r.name, art: relicArt(r.id), on: r.id === kit.relic, line: r.toll, text: r.text, locked: relicOwned(r.id) ? '' : `Win in a world from the shelf “${r.shelf}”` }))];
    return [];
}
function summary(u) {
    const p = u.parts, kg = carryWeight(u), late = Math.round(loadPenalty(u) * 100), room = root => { const s = spaceOf(u, root); return s.width * s.height; };
    const cells = [['Hit points', u.maxHp], ['Will', u.maxWill], ['Speed', `${n(mobilityPerAp(u))} squares per AP`], ['Weight', `${n(kg)} kg${late ? `, ${late}% slower` : ''}`, late > 20], ['Armour', `head ${p.head.armor}, chest ${p.torso.armor}, arms ${p.armL.armor}, legs ${p.legs.armor}`], ['Space', `pack ${room('backpack')}, rig ${room('rig')}, pockets ${room('pockets')}`]];
    return `<dl class="kit-summary">${cells.map(([k, v, bad]) => `<div><dt>${k}</dt><dd class="${bad ? 'worse' : ''}">${v}</dd></div>`).join('')}</dl>`;
}

export function kitMarkup(type, primary, rawKit, open, part) {
    const allowed = allowedKit(rawKit), kit = { ...rawKit, ...allowed, worn: wearable(type, rawKit), relic: allowed.relic || null }, rows = rowsOf(type, primary, kit), row = rows.find(r => r.key === open) || rows[0], own = workshop();
    const list = choices(type, row.key, primary, kit), skill = ABILITIES[row.key], slots = row.arm ? partSlots(row.arm).filter(s => fittingsFor(`${row.arm}.${s}`).length) : [], swapping = row.arm && part === 'swap' && list.length;
    const upgrade = (f, key) => { const ok = !f.trial || fittingOpen(f.id), on = kit.fits[key] === f.id; return `<button class="kit-upgrade${on ? ' on' : ''}" data-kit-fit="${f.id}" data-kit-key="${key}" ${ok ? '' : 'disabled'} aria-pressed="${on}"><b>${esc(f.name)}</b><span>${ok ? esc(f.gain) : esc(TRIALS[f.trial].how)}</span>${ok ? `<i>${esc(f.cost)}</i>` : ''}</button>`; };
    const upgrades = key => `<div class="kit-upgrades">${[...fittingsFor(key)].sort((a, b) => (!b.trial || fittingOpen(b.id)) - (!a.trial || fittingOpen(a.id))).map(f => upgrade(f, key)).join('')}</div>`;
    const pick = (def, on, ok, data) => `<button class="kit-upgrade${on ? ' on' : ''}" ${data} ${ok ? '' : 'disabled'} aria-pressed="${on}"><b>${esc(def.name)}</b><span>${ok ? esc(def.gain) : esc(TRIALS[def.trial].how)}</span>${ok ? `<i>${esc(def.cost)}</i>` : ''}</button>`;
    const byOpen = (list, open) => [...list].sort((a, b) => open(b.id) - open(a.id));
    const jewels = line => { const on = kit.jewels[line] || [], room = socketsOf(kit.worn, line), says = blastLine(kitSoldier(type, primary, kit), line, line === 'gun' ? primary : null); return `<p class="kit-skill">${on.length} of ${room} set.${says ? ` ${says}` : ''}</p><div class="kit-upgrades jewels">${byOpen(jewelsFor(line), jewelOpen).map(j => pick(j, on.includes(j.id), jewelOpen(j.id), `data-kit-jewel="${j.id}" data-kit-line="${line}"`)).join('')}</div>`; };
    const stones = () => `<div class="kit-upgrades jewels">${byOpen(Object.values(KEYSTONES), keystoneOpen).map(k => pick(k, kit.keystone === k.id, keystoneOpen(k.id), `data-kit-stone="${k.id}"`)).join('')}</div>`;
    const option = c => `<button class="kit-option${c.on ? ' on' : ''}" data-kit-pick="${esc(c.id)}" ${c.locked ? 'disabled' : ''}><span class="kit-art">${c.art}</span><span class="kit-words"><b>${esc(c.name)}</b>${c.text ? `<span>${esc(c.text)}</span>` : ''}${c.line || c.locked ? `<i>${esc(c.locked || c.line)}</i>` : ''}</span></button>`;
    const options = () => `<div class="kit-options">${list.map(option).join('')}</div>`;
    const gun = () => `<div class="kit-gun"><span class="kit-art">${weaponArt(row.arm)}</span>${list.length ? '<button data-kit-part="swap">Change weapon</button>' : ''}</div>${statTable(type, primary, kit, row.arm)}
        <div class="kit-parts">${slots.map(s => { const key = `${row.arm}.${s}`, now = FITTINGS[kit.fits[key]], isOpen = part === s; return `<button class="kit-part${isOpen ? ' on' : ''}" data-kit-part="${s}" aria-expanded="${isOpen}"><span>${PART_SLOTS[s]}</span><b class="${now ? '' : 'none'}">${esc(now?.name || PART_STOCK[s])}</b></button>${isOpen ? upgrades(key) : ''}`; }).join('')}</div>`;
    const detail = row.line ? jewels(row.line) : row.key === 'keystone' ? stones() : swapping ? options() : row.arm ? gun() : `${skill && !list.length ? `<p class="kit-skill">${esc(skill.text)}${skill.intel ? ' Needs the Intel co-op rules.' : ''}<i>${skillLine(kitSoldier(type, primary, kit), row.key)}</i></p>` : ''}${row.fitKey && fittingsFor(row.fitKey).length ? upgrades(row.fitKey) : ''}${list.length ? options() : ''}`;
    return `${summary(kitSoldier(type, primary, kit))}<div class="kit"><div class="kit-rows" role="tablist" aria-label="What this soldier carries">${rows.map(r => `<button role="tab" class="${r.key === row.key ? 'on' : ''}" data-kit-row="${r.key}" aria-selected="${r.key === row.key}"><span class="kit-art">${r.art}</span><span><b>${esc(r.name)}</b>${r.note ? `<i>${esc(r.note)}</i>` : ''}</span></button>`).join('')}</div>
        <div class="kit-detail">${detail}</div></div>
        <details class="kit-trials" ${kitMarkup.trials ? 'open' : ''}><summary>How upgrades are opened: ${Object.keys(TRIALS).filter(trialOpen).length} of ${Object.keys(TRIALS).length}</summary><ul>${Object.values(TRIALS).map(t => `<li class="${trialOpen(t.id) ? 'done' : ''}"><b>${esc(t.name)}</b> ${esc(t.how)}</li>`).join('')}</ul><label><input type="checkbox" data-kit-all ${own.all ? 'checked' : ''}> Open everything, for testing</label></details>`;
}

export function kitClick(target, type, state) {
    const b = target.closest('button'), box = target.closest('[data-kit-all]');
    if (box) { openEverything(box.checked); return true; }
    if (!b) return false;
    const kit = state.kit = { ...state.kit, worn: { ...state.kit.worn }, fits: { ...state.kit.fits }, jewels: { ...state.kit.jewels } };
    if (b.dataset.kitRow) { state.open = b.dataset.kitRow; state.part = null; return true; }
    if (b.dataset.kitPart) { state.part = state.part === b.dataset.kitPart ? null : b.dataset.kitPart; return true; }
    if (b.dataset.kitPick !== undefined) {
        const id = b.dataset.kitPick, key = state.open || 'primary';
        if (key === 'primary') { state.primary = id; state.part = null; } else if (key === 'side') { kit.side = id; state.part = null; } else if (key === 'relic') kit.relic = id || null; else { kit.worn[key] = id; kit.jewels = seated(kit.worn, kit.jewels); }
        return true;
    }
    if (b.dataset.kitStone) { kit.keystone = kit.keystone === b.dataset.kitStone ? null : b.dataset.kitStone; return true; }
    if (b.dataset.kitJewel) {
        const line = b.dataset.kitLine, id = b.dataset.kitJewel, on = kit.jewels[line] || [], room = socketsOf(kit.worn, line);
        kit.jewels[line] = on.includes(id) ? on.filter(o => o !== id) : [...on.filter(o => !clash(o, id)), id].slice(-Math.max(1, room));
        if (!kit.jewels[line].length || !room) delete kit.jewels[line];
        return true;
    }
    if (b.dataset.kitFit) { const key = b.dataset.kitKey; if (kit.fits[key] === b.dataset.kitFit) delete kit.fits[key]; else kit.fits[key] = b.dataset.kitFit; return true; }
    return false;
}
