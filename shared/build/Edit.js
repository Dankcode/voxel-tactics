import { LIQUIDS, STRIKES, WEATHERS } from '../content/hazards.js';
import { OPENINGS, PROPS, SKINS, SURFACES, WALL_MATERIALS, LOOK_SLOTS, ROOM_STYLES } from './Catalogue.js';
import { FRAMES } from './FrameKinds.js';
import { ROOM_SETS } from './RoomSets.js';
import { buildingLevels, levelHeights, LEVEL_HEIGHT } from './Compile.js';

export const FORMAT = 'fireteam.map/1';
export const emptyMap = (o = {}) => ({ format: FORMAT, id: 'new-map', name: 'New map', skin: 'downtown', width: 40, depth: 32, surface: 'paving', lighting: 'dusk', ground: [], steps: [], roads: [], buildings: [], props: [], lights: [], spawns: { player: [[4.5, 16.5]], enemy: [] }, objective: { kind: 'eliminate', text: 'Clear the area.' }, ...o });

const LISTS = { block: 'blocks', opening: 'openings', wall: 'walls', stair: 'stairs', ladder: 'ladders', deck: 'decks', prop: 'props', hatch: 'hatches', room: 'rooms' };
const TOP = { building: 'buildings', prop: 'props', road: 'roads', ground: 'ground', steps: 'steps', light: 'lights' };
const fail = text => { throw Error(text); };
const need = (cond, text) => cond || fail(text);
const isNum = v => typeof v === 'number' && Number.isFinite(v);

export function find(map, ref) {
    const bits = String(ref).split('/').filter(Boolean);
    let list = map, item = null, owner = null;
    for (let i = 0; i < bits.length; i += 2) {
        const key = bits[i], id = bits[i + 1];
        owner = item || map; list = owner[key];
        if (!Array.isArray(list)) fail(`There is no list "${key}" at "${ref}".`);
        item = list.find(e => e.id === id);
        if (!item) fail(`Nothing at "${ref}". ${key} has: ${list.map(e => e.id).join(', ') || 'nothing yet'}.`);
    }
    return { item, list, owner };
}
export function nextId(list, stem) { const used = new Set((list || []).map(e => e.id)); let n = 1; while (used.has(`${stem}${n}`)) n++; return `${stem}${n}`; }

const FIELDS = {
    building: { x: 'n', y: 'n', rot: 'n', h: 'n', name: 's', skin: 'skin', material: 'material', levels: 'a', blocks: 'a', openings: 'a', walls: 'a', stairs: 'a', ladders: 'a', decks: 'a', props: 'a', hatches: 'a', gaps: 'a', scars: 'a', rooms: 'a', finish: 'any', theme: 's', inner: 'any', roof: 'o', under: 'surface', solid: 'b', structure: 'b' },
    block: { rects: 'a', shape: 's', x: 'n', y: 'n', w: 'n', d: 'n', r: 'n', corner: 'n', rot: 'n', from: 'n', to: 'n', points: 'a' },
    opening: { point: 'a', kind: 'opening', block: 's', side: 's', at: 'n', angle: 'n', edge: 'n', level: 'n', w: 'n', h: 'n', sill: 'n', panes: 'n', locked: 'b' },
    wall: { path: 'a', bulge: 'n', level: 'n', height: 'n', lift: 'n', thickness: 'n', material: 'material', openings: 'a', skin: 'skin' },
    stair: { kind: 's', x: 'n', y: 'n', yaw: 'n', level: 'n', width: 'n', run: 'n', r: 'n', h0: 'n', h1: 'n', open: 'b' },
    ladder: { x: 'n', y: 'n', yaw: 'n', level: 'n', h0: 'n', h1: 'n' },
    deck: { look: 's', rects: 'a', shape: 's', x: 'n', y: 'n', w: 'n', d: 'n', r: 'n', corner: 'n', rot: 'n', h: 'n', level: 'n', rail: 'b', posts: 'b', material: 's', points: 'a' },
    hatch: { rects: 'a', shape: 's', x: 'n', y: 'n', w: 'n', d: 'n', r: 'n', level: 'n', rail: 'b' },
    room: { set: 'roomset', scene: 's', theme: 's', look: 'any', move: 'any', hide: 'a', lamps: 'b', style: 'style', level: 'n', x: 'n', y: 'n', w: 'n', d: 'n' },
    prop: { piece: 's', pieces: 'a', w: 'n', d: 'n', tall: 'n', mat: 's', round: 'b', lift: 'n', kind: 'prop', x: 'n', y: 'n', h: 'n', yaw: 'n', scale: 'n', level: 'n', tint: 's', color: 's', art: 'a' },
    road: { path: 'a', width: 'n', walk: 'n', curve: 'b', paint: 'b', surface: 'surface', crossings: 'a' },
    ground: { rects: 'a', shape: 's', x: 'n', y: 'n', w: 'n', d: 'n', r: 'n', corner: 'n', rot: 'n', points: 'a', surface: 'surface', h: 'n', ramp: 'o', rail: 'b' },
    steps: { x: 'n', y: 'n', yaw: 'n', h0: 'n', h1: 'n', width: 'n', run: 'n' },
    light: { x: 'n', y: 'n', h: 'n', color: 's', range: 'n', power: 'n' }
};
const SHAPES = ['box', 'round', 'poly', 'rects'];
function check(type, o) {
    const f = FIELDS[type];
    for (const [k, v] of Object.entries(o)) {
        if (k === 'id' || v === undefined || v === null) continue;
        const t = f[k]; if (!t) fail(`A ${type} has no setting "${k}". It has: ${Object.keys(f).join(', ')}.`);
        if (t === 'n' && !isNum(v)) fail(`${type}.${k} must be a number.`);
        if (t === 'a' && !Array.isArray(v)) fail(`${type}.${k} must be a list.`);
        if (t === 'roomset') need(ROOM_SETS[v], `Unknown room set "${v}". Use one of: ${Object.keys(ROOM_SETS).join(', ')}.`);
        if (t === 'style') need(ROOM_STYLES[v], `Unknown room style "${v}". Use one of: ${Object.keys(ROOM_STYLES).join(', ')}.`);
        if (t === 'opening') need(OPENINGS[v], `Unknown opening "${v}". Use one of: ${Object.keys(OPENINGS).join(', ')}.`);
        if (t === 'prop') need(PROPS[v], `Unknown prop "${v}". Use one of: ${Object.keys(PROPS).join(', ')}.`);
        if (t === 'surface') need(SURFACES[v], `Unknown surface "${v}". Use one of: ${Object.keys(SURFACES).join(', ')}.`);
        if (t === 'material') need(WALL_MATERIALS[v], `Unknown material "${v}". Use one of: ${Object.keys(WALL_MATERIALS).join(', ')}.`);
        if (t === 'skin') checkSkin(v);
    }
    if (['block', 'deck', 'ground', 'hatch'].includes(type)) {
        o.shape ||= o.rects ? 'rects' : o.points ? 'poly' : o.r && !o.w ? 'round' : 'box';
        need(SHAPES.includes(o.shape), `shape must be box, round, poly or rects.`);
        if (o.shape === 'box') need(o.w >= 0.5 && o.d >= 0.5, `A box ${type} needs w and d of at least 0.5 m.`);
        if (o.shape === 'round') need(o.r >= 0.5, `A round ${type} needs r of at least 0.5 m.`);
        if (o.shape === 'rects') need(o.rects?.length && o.rects.every(r => r.length === 4 && r[2] > 0 && r[3] > 0), `A ${type} made of rects needs a list of [x, y, w, d].`);
        if (o.shape === 'poly') need(o.points?.length >= 3, `A poly ${type} needs at least three points.`);
    }
    if (type === 'road' || type === 'wall') need(o.path?.length >= 2, `A ${type} needs a path of at least two points.`);
    return o;
}
export function checkSkin(s) {
    if (typeof s === 'string') return need(SKINS[s], `Unknown skin "${s}". Use one of: ${Object.keys(SKINS).join(', ')}, or { extends, looks }.`);
    need(s && typeof s === 'object', 'A skin is a name or { extends, looks }.');
    if (s.extends) checkSkin(s.extends);
    for (const k of Object.keys(s.looks || {})) need(LOOK_SLOTS.includes(k), `Unknown look "${k}". Slots: ${LOOK_SLOTS.join(', ')}.`);
    return true;
}
const listOf = (map, type, into) => {
    if (into) { const { item } = find(map, into); const k = LISTS[type] || fail(`A ${type} cannot go inside a building.`); return item[k] ||= []; }
    const k = TOP[type] || fail(`A ${type} belongs to a building: give "into", for example "buildings/b1".`); return map[k] ||= [];
};

export const COMMANDS = {
    add(map, { type, into = null, item = {} }) {
        need(FIELDS[type], `Unknown type "${type}". Use one of: ${Object.keys(FIELDS).join(', ')}.`);
        const list = listOf(map, type, into), o = check(type, structuredClone(item));
        if (type === 'building' && !o.blocks?.length && !o.structure) o.blocks = [{ id: 'a', shape: 'box', x: 0, y: 0, w: 8, d: 6 }];
        if (type === 'building') for (const [t, k] of Object.entries(LISTS)) for (const e of o[k] || []) { check(t, e); e.id ||= nextId(o[k], t[0]); }
        if (type === 'opening') { const { item: b } = find(map, into); o.block ||= b.blocks[0].id; need(b.blocks.some(k => k.id === o.block), `Building has no block "${o.block}". It has: ${b.blocks.map(k => k.id).join(', ')}.`); }
        o.id ||= nextId(list, { building: 'b', prop: 'p', opening: 'o', block: 'k' }[type] || type);
        need(!list.some(e => e.id === o.id), `"${o.id}" is already used here.`);
        list.push(o);
        return `${into ? `${into}/${LISTS[type]}` : TOP[type]}/${o.id}`;
    },
    set(map, { ref, changes }) {
        const { item } = find(map, ref), type = typeOf(ref);
        const next = { ...item, ...structuredClone(changes) };
        for (const [k, v] of Object.entries(next)) if (v === null) delete next[k];
        check(type, next);
        for (const k of Object.keys(item)) delete item[k];
        Object.assign(item, next);
        return ref;
    },
    move(map, { ref, dx = 0, dy = 0, dh = 0, rot = 0 }) {
        const { item } = find(map, ref), r = v => Math.round(v * 1000) / 1000;
        if (item.path) item.path = item.path.map(([x, y]) => [r(x + dx), r(y + dy)]);
        else { item.x = r((item.x || 0) + dx); item.y = r((item.y || 0) + dy); }
        if (dh) item.h = r((item.h ?? (typeOf(ref) === 'building' ? 0.2 : 0)) + dh);
        if (rot) { const k = 'yaw' in item || ['prop', 'stair', 'ladder', 'steps'].includes(typeOf(ref)) ? 'yaw' : 'rot'; item[k] = r(((item[k] || 0) + rot) % 360); }
        return ref;
    },
    remove(map, { ref }) {
        const { item, list, owner } = find(map, ref);
        list.splice(list.indexOf(item), 1);
        if (typeOf(ref) === 'block') { need(owner.blocks.length, 'A building needs at least one block. Remove the building instead.'); owner.openings = (owner.openings || []).filter(o => o.block !== item.id); }
        return ref;
    },
    copy(map, { ref, dx = 2, dy = 2, skin = null }) {
        const { item, list } = find(map, ref), c = structuredClone(item);
        c.id = nextId(list, String(item.id).replace(/\d+$/, '') || 'c');
        if (skin) { checkSkin(skin); c.skin = skin; }
        list.push(c);
        const to = ref.split('/').slice(0, -1).concat(c.id).join('/');
        return COMMANDS.move(map, { ref: to, dx, dy });
    },
    merge(map, { ref, into }) {
        const a = find(map, ref), b = find(map, into).item, s = a.item;
        need(s !== b, 'Pick two different buildings.');
        const rot = (b.rot || 0) * Math.PI / 180, turn = (s.rot || 0) - (b.rot || 0), t = turn * Math.PI / 180;
        const at = (x, y) => {
            const px = x * Math.cos((s.rot || 0) * Math.PI / 180) - y * Math.sin((s.rot || 0) * Math.PI / 180) + (s.x || 0) - (b.x || 0), py = x * Math.sin((s.rot || 0) * Math.PI / 180) + y * Math.cos((s.rot || 0) * Math.PI / 180) + (s.y || 0) - (b.y || 0);
            return [px * Math.cos(-rot) - py * Math.sin(-rot), px * Math.sin(-rot) + py * Math.cos(-rot)].map(v => Math.round(v * 1000) / 1000);
        };
        void t;
        const blockNames = new Map();
        for (const [type, k] of Object.entries(LISTS)) for (const e of s[k] || []) {
            const c = structuredClone(e), list = b[k] ||= [];
            c.id = list.some(q => q.id === c.id) ? nextId(list, type[0]) : c.id;
            if (type === 'block') blockNames.set(e.id, c.id);
            if (type === 'opening') c.block = blockNames.get(c.block);
            else if (c.path) c.path = c.path.map(p => at(...p));
            else { [c.x, c.y] = at(c.x || 0, c.y || 0); if (turn) { const a2 = ['stair', 'ladder', 'prop'].includes(type) ? 'yaw' : 'rot'; c[a2] = (c[a2] || 0) + turn; } }
            if (type === 'block' && buildingLevels(b).length !== buildingLevels(s).length) { c.from ??= 0; c.to ??= buildingLevels(s).length - 1; }
            list.push(c);
        }
        if (buildingLevels(b).length !== buildingLevels(s).length) for (const k of b.blocks) k.to ??= buildingLevels(b).length - 1;
        while (buildingLevels(b).length < buildingLevels(s).length) { b.levels = buildingLevels(b); b.levels.push({ height: buildingLevels(s)[b.levels.length].height }); }
        a.list.splice(a.list.indexOf(s), 1);
        return into;
    },
    level(map, { ref, index, height, flood, remove = false }) {
        const b = find(map, ref).item, levels = buildingLevels(b).map(l => ({ ...l }));
        if (remove) { need(levels.length > 1, 'A building needs at least one level.'); levels.splice(index ?? levels.length - 1, 1); }
        else if (index == null || index >= levels.length) { levels.push({ height: height || LEVEL_HEIGHT }); for (const k of b.blocks) if (k.to === levels.length - 2) delete k.to; }
        else if (height != null) levels[index].height = height;
        if (flood !== undefined) { need(flood === null || LIQUIDS[flood], `A floor can be under: ${Object.keys(LIQUIDS).join(', ')}.`); const l = levels[index ?? 0]; if (flood) l.flood = flood; else delete l.flood; }
        need(levels.every(l => l.height >= 2.2 && l.height <= 14), 'A level is between 2.2 and 14 m high.');
        b.levels = levels; return ref;
    },
    skin(map, { ref = null, skin }) { checkSkin(skin); if (ref) find(map, ref).item.skin = structuredClone(skin); else map.skin = structuredClone(skin); return ref || 'map'; },
    look(map, { ref = null, slot, look }) {
        need(LOOK_SLOTS.includes(slot), `Unknown look "${slot}". Slots: ${LOOK_SLOTS.join(', ')}.`);
        const o = ref ? find(map, ref).item : map, s = typeof o.skin === 'object' && o.skin ? o.skin : { extends: o.skin || undefined, looks: {} };
        o.skin = { ...s, looks: { ...(s.looks || {}), [slot]: { ...(s.looks?.[slot] || {}), ...look } } };
        return ref || 'map';
    },
    map(map, { changes }) {
        const ok = ['name', 'width', 'depth', 'surface', 'lighting', 'spawns', 'objective', 'theme', 'outside', 'voids', 'weather', 'strikes', 'lane', 'sea', 'foliage', 'sky', 'vines', 'frame', 'toll'];
        for (const [k, v] of Object.entries(changes)) {
            need(ok.includes(k), `Map settings are: ${ok.join(', ')}.`); need(k !== 'weather' || v == null || WEATHERS[v], `Weather is one of: ${Object.keys(WEATHERS).join(', ')}.`); need(k !== 'strikes' || v == null || STRIKES[v], `Strikes are one of: ${Object.keys(STRIKES).join(', ')}.`); need(k !== 'sea' || v == null || LIQUIDS[v], `The sea is one of: ${Object.keys(LIQUIDS).join(', ')}.`);
            if (k === 'frame' && v) checkFrame(v); need(k !== 'toll' || v == null || Number.isInteger(v) && v >= 0 && v <= 3, 'toll is 0 (none), 1 (light), 2 (normal) or 3 (heavy): how much the weather and the strikes have already damaged and stained the place.'); if (v == null) delete map[k]; else map[k] = structuredClone(v);
        }
        need(map.width >= 16 && map.width <= 128 && map.depth >= 16 && map.depth <= 128, 'A map is between 16 and 128 m on each side.');
        return 'map';
    }
};
const SIDE = ['n', 'e', 's', 'w'], sidesOf = () => Object.keys(FRAMES).filter(k => !FRAMES[k].bite), bitesOf = () => Object.keys(FRAMES);
function checkFrame(v) {
    for (const [k, kind] of Object.entries(v.sides || {})) need(SIDE.includes(k) && sidesOf().includes(kind), `frame.sides takes n, e, s and w, each one of: ${sidesOf().join(', ')}.`);
    for (const b of v.bites || []) need([b.x, b.y, b.w, b.d].every(Number.isFinite) && bitesOf().includes(b.kind), `Each of frame.bites is { x, y, w, d, kind }, the kind one of: ${bitesOf().join(', ')}. Give the same box in voids.`);
}
const typeOf = ref => { const k = String(ref).split('/').filter(Boolean).at(-2); return Object.entries({ ...LISTS, ...TOP }).find(([, v]) => v === k)?.[0] || fail(`Cannot tell what "${ref}" is.`); };
export { typeOf };

export function applyEdits(map, edits) {
    const next = structuredClone(map), touched = [];
    edits.forEach((e, i) => {
        const { do: name, ...args } = e, fn = COMMANDS[name];
        if (!fn) fail(`Edit ${i + 1}: unknown command "${name}". Use one of: ${Object.keys(COMMANDS).join(', ')}.`);
        try { touched.push(fn(next, args)); } catch (err) { throw Error(`Edit ${i + 1} (${name}): ${err.message}`); }
    });
    return { map: next, touched };
}
export { levelHeights };
