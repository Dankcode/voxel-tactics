import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const KIT_URL = '/assets/characters/soldier-kit.glb', GUN_URL = '/assets/weapons/ranger-preview/gun-kit.glb', TEX = '/assets/characters/soldier/';
const TEXTURES = { camo: 'camo', cloth: 'cloth', gear: 'cordura', armor: 'armor' };

export const SOLDIER_KIT = { ready: false, meshes: new Map(), guns: new Map(), textures: {} };
let loading = null;

export function loadSoldierKit() {
    if (loading) return loading;
    if (typeof document === 'undefined' || typeof fetch === 'undefined') return Promise.resolve(SOLDIER_KIT);
    const gltf = new GLTFLoader(), tex = new THREE.TextureLoader();
    const image = (file, srgb) => tex.loadAsync(TEX + file).then(t => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        return t;
    }).catch(() => null);
    loading = Promise.all([
        gltf.loadAsync(KIT_URL), gltf.loadAsync(GUN_URL),
        ...Object.entries(TEXTURES).map(async ([k, f]) => { SOLDIER_KIT.textures[k] = { map: await image(`${f}.jpg`, true), normal: await image(`${f}_n.jpg`, false) }; })
    ]).then(([kit, guns]) => {
        kit.scene.traverse(o => { if (o.isMesh) SOLDIER_KIT.meshes.set(o.name, o.geometry); });
        guns.scene.updateMatrixWorld(true);
        guns.scene.traverse(o => { if (o.isMesh) SOLDIER_KIT.guns.set(o.name, paintedWhite(onAxis(o.geometry.clone().applyMatrix4(o.matrixWorld).rotateY(Math.PI)))); });
        SOLDIER_KIT.textures.camo?.map?.repeat.setScalar(.5);
        SOLDIER_KIT.ready = SOLDIER_KIT.meshes.size > 0;
        return SOLDIER_KIT;
    }).catch(err => { console.warn('Soldier kit unavailable; using the simple figures.', err); return SOLDIER_KIT; });
    return loading;
}

function onAxis(g) {
    if (!g.index) return g;
    const p = g.attributes.position, ids = g.index.array, keep = [];
    for (let i = 0; i < ids.length; i += 3) if (![0, 1, 2].some(k => Math.abs(p.getX(ids[i + k])) > .062)) keep.push(ids[i], ids[i + 1], ids[i + 2]);
    if (keep.length < ids.length) g.setIndex(keep);
    return g;
}
function paintedWhite(g) {
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4));
    return g;
}

const merged = new Map();
export function bonePieces(bone, variants) {
    const key = `${bone}|${variants.join(',')}`;
    if (merged.has(key)) return merged.get(key);
    const slots = new Map();
    for (const [name, geometry] of SOLDIER_KIT.meshes) {
        const [b, v, slot] = name.split('__');
        if (b === bone && variants.includes(v)) (slots.get(slot) || slots.set(slot, []).get(slot)).push(geometry);
    }
    const out = [...slots].map(([slot, list]) => [slot, list.length > 1 ? mergeGeometries(list) : list[0]]);
    merged.set(key, out);
    return out;
}

const ref = (family, grip, support, muzzle, more = {}) => ({ family, support, muzzle, grip, ...more });
export const FIELD_WEAPONS = {
    rifle: ref('rifle', [0, -.035, -.005], [0, .055, .265], [0, .104, .517], { parts: ['rifle_receiver', 'rifle_stock', 'rifle_grip', 'rifle_foregrip', 'rifle_magazine', 'rifle_barrel', 'rifle_sight'] }),
    sniper: ref('sniper', [0, -.03, -.01], [0, .035, .300], [0, .0964, .880], { parts: ['sniper_body', 'sniper_scope'] }),
    shotgun: ref('shotgun', [0, -.02, -.01], [0, .020, .330], [0, .068, .748], { parts: ['shotgun_body'] }),
    lmg: ref('lmg', [0, -.03, 0], [0, .025, .310], [0, .062, .745], { kit: 'lmg' }),
    launcher: ref('launcher', [0, -.025, 0], [0, -.01, .330], [0, .088, .520], { kit: 'launcher' }),
    flamer: ref('flamer', [0, -.025, 0], [0, -.005, .230], [0, .050, .605], { kit: 'flamer' }),
    pistol: ref('pistol', [0, -.035, -.004], [.022, -.045, .004], [0, .052, .172], { kit: 'pistol', pistol: true }),
    maul: ref('maul', [0, -.02, -.12], [0, -.02, .24], [0, -.02, .60], { kit: 'maul', twoHanded: true, melee: true }),
    blade: ref('blade', [0, 0, 0], null, [0, 0, .42], { kit: 'blade', melee: true }),
    baton: ref('baton', [0, 0, 0], null, [0, 0, .44], { kit: 'baton', melee: true }),
    bare: ref('bare', [0, 0, 0], null, [0, 0, .3], { bare: true, melee: true })
};
const FIELD_FAMILY = {
    blunderbuss: 'shotgun', auto_shotgun: 'shotgun', longrifle: 'sniper', anti_materiel: 'sniper', lmg: 'lmg', grenade_launcher: 'launcher',
    firelance: 'flamer', handcannon: 'pistol', maul: 'maul', sword: 'blade', shock_baton: 'baton', strider_claws: 'blade',
    coach_gun: 'shotgun', rib_bow: 'sniper', lamp_rifle: 'sniper', crystal_splitter: 'sniper', crank_gun: 'lmg', meteor_sling: 'launcher', hose_cannon: 'flamer', cold_lance: 'flamer', flare_pistol: 'pistol',
    fire_axe: 'maul', bell_hammer: 'maul', boat_hook: 'maul',
    subsonic_rifle: 'sniper', semi_sniper: 'sniper', coil_rifle: 'sniper', slug_gun: 'shotgun', squad_mg: 'lmg', riot_launcher: 'launcher', smoke_launcher: 'launcher',
    machine_pistol: 'pistol', heavy_revolver: 'pistol', stun_gun: 'pistol', machete: 'blade', doorkicker: 'shotgun', carpet_roll: 'launcher', thunderhead: 'lmg', long_goodbye: 'sniper', faultline_maul: 'maul',
    long_maw: 'bare', thin_fingers: 'bare', raking_claws: 'bare', gate_fists: 'bare', dead_hands: 'bare', hound_teeth: 'bare'
};
export const fieldWeapon = id => FIELD_WEAPONS[FIELD_FAMILY[id] || 'rifle'];

const TAN = 0xa58c64;
export const OUTFITS = Object.freeze({
    vanguard: { top: 0xa3a38e, pants: 0xa3a38e, camo: true, gear: TAN, gear2: 0x8f7a56, helmet: 0x7d8462, hard: 0x6d7259, mask: 0x2b2d2f, trim: 0x35c4e6, head: ['balaclava', 'helmet', 'headset'], torso: ['std', 'vest', 'collar', 'smallpack', 'radio'], pads: true },
    grenadier: { top: 0x93937e, pants: 0x93937e, camo: true, gear: 0x6f6d50, gear2: 0x7a6a49, helmet: 0x6c7156, hard: 0x62664f, mask: 0x33342f, trim: 0xffb347, head: ['balaclava', 'helmet', 'headset', 'goggles'], torso: ['std', 'vest', 'collar', 'pack'], pads: true },
    marksman: { top: 0xaea68c, pants: 0x98937f, camo: true, gear: 0x8a7a58, gear2: 0x77694c, helmet: 0x8d8a68, hard: 0x5c5a49, mask: 0x3b3c36, trim: 0x6ce5e8, head: ['gaiter', 'boonie', 'headset'], torso: ['std', 'vest', 'collar', 'smallpack', 'radio'] },
    warden: { top: 0x86877a, pants: 0x86877a, camo: true, gear: 0x5f6350, gear2: 0x6b6048, helmet: 0x5c624e, hard: 0x565c4b, mask: 0x282a2b, trim: 0x7cb8ff, head: ['balaclava', 'helmet', 'headset', 'nods'], torso: ['std', 'vest', 'collar', 'pack', 'radio'], pads: true, shield: 0x3b4140 },
    cultist: { top: 0x4a4b4f, pants: 0x46536a, gear: TAN, gear2: 0x86734f, mask: 0x26272a, hard: 0x3b3b3c, trim: 0xd8402f, head: ['balaclava', 'hood'], torso: ['std', 'vest', 'smallpack'] },
    archer: { top: 0x9a8258, pants: 0x46536a, gear: 0x4b4c4c, gear2: 0x424344, mask: 0x2c2c2e, hard: 0x3f3f40, trim: 0xd8402f, trim2: 0x7a2530, head: ['balaclava', 'beanie'], torso: ['std', 'vest', 'hoodroll', 'pack'] },
    pyromancer: { top: 0xd9682a, pants: 0xd0622a, gear: 0x47433f, gear2: 0x3f3b38, mask: 0x2a2a2a, hard: 0x3a3835, trim: 0xe03524, trim2: 0x8f2f22, metal: 0xb4b7b8, head: ['hazmat'], torso: ['std', 'collar', 'tanks'], pads: true },
    brute: { top: 0x9fa0a2, pants: 0x46484c, gear: 0x35363a, gear2: 0x3c3d42, mask: 0x2d2e33, hard: 0x3a3a3e, trim: 0xe0382c, head: ['bald', 'gaiter'], torso: ['heavy', 'vest_heavy'], heavy: true, bare: true, pads: true },
    warden_foe: { top: 0x4a4b4e, pants: 0x424347, gear: 0x55534c, gear2: 0x48474a, helmet: 0x4d4e52, mask: 0x222326, hard: 0x3d3e42, trim: 0xe23428, head: ['balaclava', 'riot'], torso: ['std', 'vest', 'collar', 'smallpack'], pads: true, shield: 0x8d9499 },
    tech: { top: 0x4f6486, pants: 0x3c3f45, gear: 0x7a5238, gear2: 0x6d4a34, mask: 0x2b2c30, hard: 0x3a3a3c, trim: 0xe0762c, trim2: 0x8c3a34, lens: 0xe39a34, head: ['gaiter', 'cap', 'goggles', 'headset'], torso: ['std', 'vest', 'collar', 'techpack'] }
});
const variant = (base, more) => Object.freeze({ ...OUTFITS[base], ...more });
const ROLE_OUTFITS = {
    climber: variant('marksman', { top: 0x6d5f4d, pants: 0x4c4a45, camo: false, gear: 0x9a5c38, gear2: 0x7d4b30, helmet: 0xb0803c, trim: 0xe5a04a, head: ['gaiter', 'helmet', 'goggles'], torso: ['std', 'vest', 'collar', 'hoodroll'] }),
    bellringer: variant('vanguard', { top: 0x4f4a55, pants: 0x3f3c44, camo: false, gear: 0xa58546, gear2: 0x7f673a, mask: 0x2a272d, trim: 0xe8cf86, head: ['balaclava', 'hood'], torso: ['std', 'vest', 'collar', 'smallpack'] }),
    tidewright: variant('vanguard', { top: 0xc6a43f, pants: 0x3f5561, camo: false, gear: 0x39474e, gear2: 0x2f3b41, helmet: 0x3f5561, trim: 0x74c7e6, head: ['gaiter', 'beanie', 'goggles'], torso: ['std', 'collar', 'tanks'] }),
    waykeeper: variant('warden', { top: 0x59657a, pants: 0x3b4250, camo: false, gear: 0x7a6d8f, gear2: 0x5f5672, trim: 0xb9a6e6, shield: 0, head: ['gaiter', 'cap', 'headset'], torso: ['std', 'vest', 'collar', 'techpack'] }),
    officer: variant('warden_foe', { top: 0x5a564c, head: ['gaiter', 'cap', 'headset'], torso: ['std', 'vest', 'collar', 'smallpack', 'radio'], trim: 0xff9b3d, shield: 0 }),
    heavy_gunner: variant('brute', { top: 0x55585f, bare: false, head: ['balaclava', 'helmet', 'faceplate'], helmet: 0x4c4e54, torso: ['heavy', 'vest_heavy', 'pack'], trim: 0xff7043 }),
    breacher: variant('warden_foe', { trim: 0xff3d5a, shield: 0, torso: ['std', 'vest', 'collar', 'smallpack', 'radio'] }),
    sniper: variant('archer', { top: 0x5d6350, gear: 0x4c4a3d, trim2: 0x2c2f2c, trim: 0xc45ad8, head: ['balaclava', 'hood'], torso: ['std', 'vest', 'smallpack'] }),
    medic: variant('tech', { top: 0x6f7f80, trim: 0x4de89b, trim2: 0xb03030, lens: 0x4b5a5c, head: ['gaiter', 'cap', 'headset'], torso: ['std', 'vest', 'collar', 'pack'] }),
    cordon_rifle: variant('vanguard', { top: 0x5d6b58, pants: 0x555f50, gear: 0x3f4438, gear2: 0x4b4f40, helmet: 0x4c5647, mask: 0x25282a, trim: 0xe0b85a, head: ['balaclava', 'helmet', 'nods'], torso: ['std', 'vest', 'collar', 'pack', 'radio'] }),
    cordon_marksman: variant('marksman', { top: 0x5d6b58, pants: 0x4b5447, gear: 0x3f4438, gear2: 0x4b4f40, trim: 0xe0b85a, head: ['gaiter', 'boonie', 'headset'] }),
    cordon_shield: variant('warden_foe', { top: 0x55624f, pants: 0x444c40, gear: 0x3f4438, helmet: 0x4c5647, trim: 0xe0b85a, shield: 0x59634f }),
    cordon_hose: variant('pyromancer', { top: 0x77806a, pants: 0x5d6452, trim: 0xe0b85a, trim2: 0x3c5c6e, metal: 0x8fa3a8 }),
    cordon_sapper: variant('brute', { top: 0x5d6b58, pants: 0x444c40, bare: false, head: ['balaclava', 'helmet', 'goggles'], helmet: 0x4c5647, torso: ['heavy', 'vest_heavy', 'pack'], trim: 0xe0b85a }),
    shambler: variant('cultist', { top: 0x6b6a5c, pants: 0x4d4a44, gear: 0x55503f, trim: 0x6b6a5c, skin: 0x8b9180, head: ['bald'], torso: ['std'], body: { size: [.98, .97, .98], slouch: .30 } }),
    runner: variant('cultist', { top: 0x7a4a42, pants: 0x3a3c42, gear: 0x4a4038, trim: 0x7a4a42, skin: 0x979883, head: ['bald'], torso: ['std'], bare: true, body: { size: [.88, .98, .88], slouch: .42 } }),
    bloater: variant('brute', { top: 0x77785a, pants: 0x4a463c, gear: 0x55503f, trim: 0xa7b65a, skin: 0x9a9d74, head: ['bald'], torso: ['std'], bare: true, body: { size: [1.12, .98, 1.12], slouch: .1, belly: 0xa0a27c } }),
    gravecaller: variant('cultist', { top: 0x2f2b33, pants: 0x25232a, gear: 0x3d3730, trim: 0x9fd36a, skin: 0x7d8474, head: ['bald', 'hood'], torso: ['std', 'collar'], body: { size: [.86, 1.12, .86], slouch: .2, glow: 0x9fd36a } }),
    howler: variant('cultist', { top: 0xa79f94, pants: 0x8b8379, gear: 0x9a9187, trim: 0xc9bfb0, skin: 0xcfc6b8, head: ['bald'], torso: ['std'], bare: true, body: { size: [.84, 1.17, .84], slouch: .22, head: [1, 1.14, 1.04], mouth: true } }),
    corner_thief: variant('cultist', { top: 0x1d1c22, pants: 0x19181d, gear: 0x232128, gear2: 0x232128, mask: 0x141318, trim: 0x9a6bff, skin: 0x2a2830, head: ['balaclava', 'hood'], torso: ['std'], body: { size: [.8, 1.16, .74], slouch: .14, glow: 0xb48cff } }),
    lampjaw: variant('brute', { top: 0x3d4a4c, pants: 0x2f3839, gear: 0x3a4142, trim: 0xffd98a, skin: 0x6f7d7c, head: ['bald'], torso: ['heavy'], bare: true, body: { size: [1.05, 1.06, 1.1], slouch: .34, lamp: 0xffdf9a, jaw: true } }),
    gatebreaker: variant('brute', { top: 0x5b3f38, pants: 0x3d312d, gear: 0x4a3f3a, trim: 0xd8543c, skin: 0x7a5548, hard: 0x6e675c, helmet: 0x6e675c, head: ['bald', 'faceplate'], torso: ['heavy', 'vest_heavy'], bare: true, body: { size: [1.34, 1.2, 1.36], slouch: .3, horns: true } }),
    demolisher: variant('pyromancer', { top: 0xb58a3c, pants: 0x4b4a45, trim: 0xffab00, trim2: 0x5d4a28, torso: ['std', 'vest', 'collar', 'pack'] })
};
export const outfitFor = unit => ROLE_OUTFITS[unit.type] || OUTFITS[unit.type] || (unit.side === 'player' ? OUTFITS.vanguard : OUTFITS.cultist);

export class SoldierMaterials {
    constructor(outfit, clipping, skin = 0xc99c7c) {
        this.outfit = outfit; this.clipping = clipping; this.skin = skin; this.bySlot = new Map();
    }
    get(slot) {
        if (this.bySlot.has(slot)) return this.bySlot.get(slot);
        const o = this.outfit, T = SOLDIER_KIT.textures;
        const [color, tex, roughness, metalness, normal, glow] = {
            top: [o.top, o.camo ? T.camo : T.cloth, .92, 0, 1],
            pants: [o.pants, o.camo ? T.camo : T.cloth, .94, 0, 1],
            gear: [o.gear, T.gear, .88, 0, .9], gear2: [o.gear2, T.cloth, .9, 0, .8],
            helmet: [o.helmet ?? o.hard, T.armor, .72, .05, .6], hard: [o.hard, T.armor, .7, .08, .7],
            boot: [0x5d4c3a, T.cloth, .8, 0, .7], glove: [0x4a4b46, T.cloth, .88, 0, .9], mask: [o.mask, T.cloth, .95, 0, .9],
            dark: [0x3a3d3f, T.armor, .66, .08, .4], gun: [0x5a5f63, T.armor, .5, .3, .35], wood: [0x8a5a34, T.armor, .7, 0, .5],
            metal: [o.metal ?? 0x9da2a5, T.armor, .38, .75, .4], skin: [this.skin, null, .62, 0, 0], white: [0xb9b2a6, null, .45, 0, 0],
            lens: [o.lens ?? 0x1d2b30, null, .12, .35, 0], trim: [o.trim, null, .5, .05, 0, .22], trim2: [o.trim2 ?? o.gear2, T.cloth, .9, 0, .9]
        }[slot] || [0x888888, null, .8, 0, 0];
        const m = new THREE.MeshStandardMaterial({
            color, roughness, metalness, vertexColors: true, clippingPlanes: this.clipping || null,
            map: tex?.map || null, normalMap: normal ? tex?.normal || null : null, normalScale: new THREE.Vector2(normal || 0, normal || 0)
        });
        if (m.map) m.color.multiplyScalar(1.75);
        if (slot === 'lens') m.envMapIntensity = 2.2;
        if (glow) { m.emissive.setHex(color); m.emissiveIntensity = glow; }
        this.bySlot.set(slot, m);
        return m;
    }
}

const UP = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
export function solveArm(upper, fore, shoulder, hand, pole, L1 = .27, L2 = .275) {
    _d.subVectors(hand, shoulder);
    const reach = Math.min(_d.length(), (L1 + L2) * .995); _d.normalize();
    const a = Math.max(0, (reach * reach + L1 * L1 - L2 * L2) / (2 * reach)), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    _x.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
    _e.copy(shoulder).addScaledVector(_d, a).addScaledVector(_x, h);
    aimLimb(upper, shoulder, _e, _x);
    aimLimb(fore, _e, _y.copy(shoulder).addScaledVector(_d, reach), _x);
    return _e;
}
function aimLimb(node, from, to, back) {
    const y = _z.subVectors(from, to).normalize().clone();
    const z = back.clone().addScaledVector(y, -back.dot(y)).negate().normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    node.position.copy(from);
    node.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z));
}
export { UP };

const CASINGS = { powder_bomb: ['frag', 0x59633d, 0x59633d], fire_flask: ['can', 0x7c2c22, 0xd9d3c4], frost_flask: ['can', 0x8fa9b5, 0xe8f6fb], water_flask: ['can', 0x33607c, 0xbfe2f0], gale_flask: ['can', 0x33373a, 0xd9dde0], smoke_pot: ['can', 0x6c7478, 0xe2e4e2], tar_jug: ['can', 0x2b2622, 0x8a6a3a], spore_puff: ['frag', 0x9db35a, 0x6b7a3a], vortex_jar: ['can', 0x55496e, 0xb9a6e6], flashbang: ['can', 0x3a3f42, 0xd8dcdd], tear_gas: ['can', 0x7d8a86, 0xc9b25a], noise_maker: ['can', 0x4a4a44, 0xd9a441], motion_sensor: ['frag', 0x3c464a, 0x7fb0b8], rubble: ['frag', 0x7d776d, 0x5f5a52] };
export function grenadeModel(itemId, size = 0) {
    const [variant, shell, band] = CASINGS[itemId] || CASINGS.powder_bomb, root = new THREE.Group();
    const color = { shell, trim: band, metal: 0x9da2a5 };
    if (SOLDIER_KIT.ready) for (const [slot, geometry] of bonePieces('prop', [variant])) root.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: color[slot] ?? shell, roughness: .55, metalness: slot === 'metal' ? .7 : .15, vertexColors: true })));
    else root.add(new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), new THREE.MeshStandardMaterial({ color: shell })));
    root.traverse(o => { o.castShadow = o.isMesh; });
    root.scale.setScalar(size ? 9 * size : 2);
    return root;
}
