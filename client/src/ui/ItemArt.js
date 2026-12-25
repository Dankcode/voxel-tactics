import { FIELD_ART, FIELD_WEAPON_ART } from './FieldArt.js';
const GLYPH = {
    fire: 'M20 42C11 42 7 36 7 30C7 23 13 20 14 12C20 15 21 20 20 24C23 23 24 20 24 18C30 22 33 27 33 31C33 38 28 42 20 42Z',
    frost: 'M18.6 14h2.8v7.6l6.6-3.8 1.4 2.4-6.6 3.8 6.6 3.8-1.4 2.4-6.6-3.8V34h-2.8v-7.6L12 30.2l-1.4-2.4 6.6-3.8-6.6-3.8 1.4-2.4 6.6 3.8Z',
    water: 'M20 12C26 21 30 26 30 31.5A10 10 0 0 1 10 31.5C10 26 14 21 20 12Z',
    stun: 'M23 12L10 29h8l-2 13 14-18h-9Z',
    smoke: 'M11 38a6 6 0 0 1-1-11.9 8 8 0 0 1 14.5-4.5A7 7 0 0 1 31 28a5.2 5.2 0 0 1-1 10Z'
};
const can = glyph => [40, 80, `<path d="M14 3h11v5h8l5 5v13h-3V15l-3-3h-7v4H14Z"/><path fill-rule="evenodd" d="M8 18h24l3 4v50l-4 5H9l-4-5V22Z"/><path class="cut" transform="translate(0 18)" d="${GLYPH[glyph]}"/>`];
const vest = (body, extra = '') => [90, 90, `<path d="${body}"/>${extra}`];
const ART = {
    fire_flask: can('fire'), frost_flask: can('frost'), water_flask: can('water'), gale_flask: can('stun'), smoke_pot: can('smoke'),
    powder_bomb: [60, 76, '<path d="M22 4h14v5h9l8 9v18h-4V20l-6-6h-7v6H22Z"/><path d="M29 23c15 0 23 11 23 25S42 74 29 74 6 62 6 48 14 23 29 23Z"/><path class="line" d="M9 40h40M7 54h44M19 26v46M29 23v51M39 26v46"/>'],
    medkit: [80, 72, '<path d="M28 12V7a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v5h-6V9H34v3Z"/><rect x="3" y="12" width="74" height="57" rx="6"/><path class="cut" d="M34 24h12v11h11v12H46v11H34V47H23V35h11Z"/>'],
    breach_charge: [120, 70, '<rect x="4" y="14" width="112" height="46" rx="4"/><path class="line" d="M24 14v46M96 14v46"/><rect class="cut" x="42" y="23" width="36" height="28" rx="2"/><path class="wire" d="M60 23C60 4 90 2 90 14"/><circle cx="51" cy="37" r="4"/><path d="M60 32h12v3H60ZM60 39h12v3H60Z"/>'],
    ammo_ar: [50, 64, '<path d="M9 4h25l1 20c1 14 4 24 9 34l-24 4C13 50 10 38 9 24Z"/><path class="line" d="M10 12h24M16 26c1 13 4 22 8 32"/>'],
    ammo_high: [70, 72, [5, 27, 49].map(x => `<path d="M${x + 2} 26C${x + 3} 14 ${x + 6} 6 ${x + 8} 2C${x + 10} 6 ${x + 13} 14 ${x + 14} 26Z"/><path d="M${x} 29h16v36H${x}ZM${x - 1} 66h18v4H${x - 1}Z"/>`).join('')],
    ammo_shotgun: [84, 62, [4, 31, 58].map(x => `<path d="M${x} 6a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v36H${x}ZM${x} 45h22v11H${x}ZM${x - 1} 57h24v3H${x - 1}Z"/>`).join('')],
    helmet_patrol: [90, 74, '<path d="M8 46C6 20 22 6 45 6S85 20 83 46l-6 3H62l-4 8-10-6H12Z"/><path class="line" d="M12 42h50l6-9M45 6v10"/><path class="wire" d="M18 50c2 12 10 20 22 20M58 56c-2 8-8 13-18 14"/>'],
    helmet_heavy: [90, 74, '<path d="M8 40C6 16 22 4 45 4S85 16 83 40v8H7Z"/><path d="M11 52h68l-4 14-14 6H29l-14-6Z"/><path class="line" d="M30 58v8M38 58v9M46 58v9M54 58v9M12 40h66"/>'],
    armor_light: vest('M22 4h10l3 14h20l3-14h10l3 24 9 8v48H10V36l9-8Z', '<path class="line" d="M20 38h50M20 48h50M20 62h50M45 62v22"/>'),
    armor_heavy: vest('M18 4h16l3 12h16l3-12h16l12 14 3 20-9 4v42H12V42l-9-4 3-20Z', '<path class="line" d="M24 28h42v26H24ZM22 62h46M36 62v22M54 62v22M14 20l8 16M76 20l-8 16"/>'),
    rig: vest('M20 4h9l6 26h20l6-26h9l4 32v48H16V36Z', '<path class="line" d="M16 44h58M31 44v40M45 44v40M59 44v40M18 54h12M33 54h11M47 54h11M61 54h12"/>'),
    pack: [70, 84, '<path d="M25 10V6a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v4h-5V7H30v3Z"/><path d="M20 10h30c9 0 13 6 13 15v49c0 5-3 8-8 8H15c-5 0-8-3-8-8V25c0-9 4-15 13-15Z"/><path class="line" d="M8 38h54M16 52h38v22H16ZM16 60h38M28 38v8M42 38v8"/>'],
    pouch_utility: [60, 70, '<rect x="6" y="8" width="48" height="58" rx="6"/><path class="line" d="M6 34h18v8h12v-8h18"/>'],
    optic_scope: [120, 44, '<path d="M2 6h22l6 5h52l8-7h28v30H90l-8-7H30l-6 5H2Z"/><path d="M50 2h14v8H50ZM40 28h10v12H40ZM70 28h10v12H70Z"/>'],
    barrel_precision: [140, 26, '<path d="M2 4h26v18H2ZM30 8h84v10H30ZM116 5h22v16h-22Z"/><path class="line" d="M122 5v16M130 5v16"/>'],
    rifle: [220, 78, '<path d="M4 24h30l8 4h22v-6h46v-7h8v7h42v4h38v-9h5v9h13v6h-13v2h-41v5H112l-1 4h-7l4 27-19 4-6-31h-9l-9 25H51l7-27-14-3-10 4H4Z"/><path d="M66 12h38v6H66ZM76 4h20v8H76Z"/><path class="line" d="M118 28h42M70 29h28"/>'],
    ak: [220, 78, '<path d="M4 26l38-3 22-1 6-5h46l6 5h28v-7h5v7h38v-9h5v9h18v5h-41l-6 9h-49l-4 3c2 12 8 22 18 30l-16 8C105 66 99 54 97 39h-9l-9 27H65l6-27-12-4L8 50Z"/><path class="line" d="M124 28h40M76 26h34"/>'],
    carbine: [220, 72, '<path d="M4 22h8v6h26v-6h64v-6h6v6h30v3h78v13h-78v3h-36l3 25-17 3-6-28h-9l-8 24H51l6-24-19-3v-5H12v12H4Z"/><path d="M58 10h34v7H58Z"/><path class="line" d="M142 25v13M150 31h58"/>'],
    smg: [170, 84, '<path d="M4 22h34v-6h74v6h32v5h22v7h-22v6h-32v4h-12v36H84V44h-8l-6 24H56l5-26-20-8H12v14H4Z"/><path class="line" d="M118 28h22M50 25h50"/>'],
    dmr: [240, 74, '<path d="M4 26l14-3h38l8-5h62v4h50v5h60v5h-62v5h-50l-6 4h-6l2 20H94l-3-21h-9l-8 22H60l5-24-22-1-24 14H4Z"/><path d="M66 4h62v8h-6v4h-8v-4H82v4h-8v-4h-8Z"/><path class="line" d="M130 29h42"/>'],
    sniper: [260, 70, '<path d="M4 28l16-4h46l8-5h50v4h104v-3h26v11h-26v-2H124v6H96l-6 6-16-1-7 17H53l4-19-20 1-19 12H4Z"/><path d="M60 5h18l5 3h38l6-4h16v13h-16l-6-4H83l-5 3H60Z"/><path d="M150 32l-10 28h5l12-28Z"/>'],
    heavy_sniper: [270, 76, '<path d="M4 20h34v-4h90v6h96v-5h42v15h-42v-5H128v10h-20l2 20H88l-2-20h-8l-8 22H56l5-22-21-3v14H4Z"/><path d="M58 2h70v9h-8v4h-8v-4H78v4h-8v-4H58Z"/><path d="M146 28l-14 40h6l16-40ZM160 28l14 40h-6l-16-40Z"/><path class="line" d="M236 17v15M246 17v15M256 17v15"/>'],
    shotgun: [240, 58, '<path d="M4 28L44 16l18-3h54v4h118v6H118v3h108v6H172v5h-48v-5l-10 1-4 6H88c-3 6-9 9-15 6l-3-4L20 52 4 54Z"/><path class="line" d="M130 27v9M138 27v9M146 27v9M154 27v9M162 27v9M78 17h32"/>'],
    auto_shotgun: [230, 84, '<path d="M4 22h30l8 4h20v-8h64v5h52v-4h48v12h-48v3h-52v5h-12v3h-12a19 19 0 1 1-24 0h-6l-8 24H50l6-25-14-3-8 4H4Z"/><circle class="cut" cx="96" cy="58" r="7"/><path d="M70 8h40v6H70Z"/><path class="line" d="M136 27h38"/>'],
    lmg: [260, 84, '<path d="M4 24h34l10-5h88v5h50v-7h6v7h64v6h-70v8h-50v4h-10v26H92V42h-8l-8 24H62l5-25-19-2-12 9H4Z"/><path d="M60 8h54v7H60Z"/><path d="M196 32l-16 44h6l18-44ZM206 32l16 44h-6l-18-44Z"/><path class="line" d="M142 28h42M98 50h22M98 58h22"/>'],
    launcher: [190, 78, '<path d="M4 24h34v-5h40v-5h50v6h54v14h-54v8a14 14 0 0 1-14 14H92a14 14 0 0 1-14-14h-8l-8 26H48l6-28-12-3-8 6H4Z"/><circle class="cut" cx="94" cy="28" r="5"/><circle class="cut" cx="110" cy="28" r="5"/><circle class="cut" cx="94" cy="43" r="5"/><circle class="cut" cx="110" cy="43" r="5"/>'],
    flamer: [220, 78, '<path d="M4 24h54v-6h54v6h74v-6h20v20h-20v-6h-60v6h-20l-4 24H90l2-24H76l-8 24H54l4-24H4Z"/><rect x="22" y="44" width="30" height="28" rx="8"/><path d="M206 22c8 0 6-6 12-8-2 6 0 8 0 13s-6 7-12 7Z"/>'],
    pistol: [100, 78, '<path d="M4 8h88v20H76v5H58l-3 9H42l-8 32H8l9-36-9-6Z"/><path class="line" d="M14 28h60M18 12v11M24 12v11M30 12v11"/><path class="cut" d="M42 33h11l-2 6H40Z"/>'],
    blade: [150, 30, '<path d="M4 9h44v14H8c-4-4-5-9-4-14ZM50 4h6v24h-6ZM58 8h66c12 1 18 6 22 14H58Z"/>'],
    maul: [200, 60, '<path d="M4 26h150v8H4ZM150 6h38l6 6v36l-6 6h-38Z"/><path class="line" d="M10 26v8M18 26v8M26 26v8"/>'],
    baton: [170, 26, '<path d="M4 5h50v16H4ZM56 9h72v8H56ZM130 6h34v14h-34Z"/><path class="line" d="M12 5v16M20 5v16M28 5v16M138 6v14M146 6v14M154 6v14"/>'],
    ...FIELD_ART
};
const WEAPON = {
    repeater: 'rifle', musket: 'ak', crossbow: 'carbine', smg: 'smg', shortbow: 'dmr', longrifle: 'sniper', anti_materiel: 'heavy_sniper', blunderbuss: 'shotgun', auto_shotgun: 'auto_shotgun',
    lmg: 'lmg', grenade_launcher: 'launcher', firelance: 'flamer', handcannon: 'pistol', sword: 'blade', strider_claws: 'blade', maul: 'maul', shock_baton: 'baton', ...FIELD_WEAPON_ART
};
const SHARED = { armor_hide: 'armor_light', armor_medium: 'armor_light', armor_plate: 'armor_heavy', rig_scout: 'rig', rig_patrol: 'rig', rig_assault: 'rig', pack_day: 'pack', pack_recon: 'pack', pack_raid: 'pack' };
const draw = (name, attrs = '') => { const [w, h, body] = ART[name] || ART.pouch_utility; return `<svg class="item-art" viewBox="0 0 ${w} ${h}" aria-hidden="true" ${attrs}>${body}</svg>`; };
const nameOf = id => id.startsWith('weapon_') ? WEAPON[id.slice(7)] || 'rifle' : SHARED[id] || id;
export const weaponArt = id => draw(WEAPON[id] || 'rifle', 'preserveAspectRatio="xMinYMid"');
export const gearArt = id => draw(nameOf(id));
export const relicArt = id => draw(id);
export function itemImage(itemId, w, h) {
    const name = nameOf(itemId), [aw, ah] = ART[name] || ART.pouch_utility, turned = w !== h && (aw > ah) !== (w > h);
    return draw(name, `style="--w:${turned ? h : w};--h:${turned ? w : h}${turned ? ';--turn:-90deg' : ''}"`);
}
