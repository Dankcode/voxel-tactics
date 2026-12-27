#!/usr/bin/env node
// Map builder over MCP (stdio). Agents get the same commands as the drag-and-drop builder, a floor plan to check their
// work, and a guide to which file holds what. Every edit is reviewed; edits that leave a room unreachable say so.
import { FRAMES } from '../../shared/build/FrameKinds.js';
import readline from 'node:readline';
import { applyEdits, emptyMap, find, COMMANDS } from '../../shared/build/Edit.js';
import { OPENINGS, PROPS, SKINS, SURFACES, WALL_MATERIALS, LOOK_SLOTS, resolveLooks } from '../../shared/build/Catalogue.js';
import { ROOM_SETS } from '../../shared/build/RoomSets.js';
import { listMaps, readMap, writeMap } from '../../shared/build/MapFiles.js';
import { makeMap, MAP_THEMES } from '../../shared/build/MapMaker.js';
import { reviewMap } from '../../shared/build/Mission.js';
import { stranded } from '../../shared/build/Roads.js';
import { outline, plan } from '../../shared/build/Describe.js';
import { makeWorld, WORLDS } from '../../shared/build/Worlds.js';
import { ALTERATIONS } from '../../shared/build/Alterations.js';
import { SURFACES_ART, FOLIAGE } from '../../shared/build/Surfaces.js';
import { LIQUIDS, STRIKES, WEATHERS } from '../../shared/content/hazards.js';
import { blockedWays } from '../../shared/build/Ways.js';
import { GARRISONS } from '../../shared/content/garrisons.js';

const history = new Map();
const remember = map => { const h = history.get(map.id) || []; h.push(map); history.set(map.id, h.slice(-40)); };
const report = map => { const r = reviewMap(map), notes = [...r.notes.map(n => `${n.level}: ${n.ref}: ${n.text}`), ...stranded(map).map(t => `warning: roads: ${t}`), ...blockedWays(r.mission.store).map(t => `warning: ${t}`)]; return `${notes.length ? notes.join('\n') : 'No problems found.'}\n${r.stats.rooms} rooms, ${r.stats.reachable} positions the squad can reach, ${r.stats.parts} parts.`; };

const GUIDE = {
    'the shape of a building, its windows, doors, floors, stairs or props': 'Not code: use edit_map. The file is maps/<id>.map.js.',
    'a new kind of window or door': 'shared/build/Catalogue.js > OPENINGS (size, sill, what fills it). Drawing: client/src/build/PartMesh.js > draw_window, draw_door, frame.',
    'a new prop': 'shared/build/Catalogue.js > PROPS (size that stops bullets, rule material, model pieces). Models: client/src/render/kit/.',
    'a new skin, texture or colour': 'shared/build/Catalogue.js > SKINS and BASE. For one map or building use edit_map with "skin" or "look" instead. Textures: client/public/assets/textures/.',
    'how walls, floors, roofs, stairs or ladders are worked out from blocks': 'shared/build/Compile.js (compileBuilding, wall, roof, pitched).',
    'cover, movement, vaulting, line of fire, collapse': 'shared/build/BuildWorld.js (coverToward, links, castRay, settle).',
    'high ground: sight range and aim from above': 'shared/battle/Elevation.js and the height values in shared/content/balance.js.',
    'room sets: which furniture a themed room has, where it goes': 'shared/build/RoomSets.js (ROOM_SETS). One room of one map: edit_map on buildings/<b>/rooms/<r> (scene, x, y, w, d, move, hide).',
    'blank room meshes': 'client/src/build/BlankMesh.js (one plain mesh per kind of furniture, no texture).',
    'generated maps: themes, how lots, terraces and cover are laid out': 'shared/build/MapMaker.js (MAP_THEMES, attempt, building, dress).',
    'hit points and what bullets go through': 'shared/voxel/Materials.js (hp, RESISTANCE).',
    'how something looks on screen': 'client/src/build/PartMesh.js (one draw_ function per kind of part), Looks.js (materials), BuildView.js (meshes, floors shown), Surround.js (streets past the edge).',
    'the edit commands themselves': 'shared/build/Edit.js > COMMANDS and FIELDS. The builder page and this server both use them.',
    'the builder page': 'client/builder.html and client/src/builder/.',
    'a new world, or its real place, colours, landmark, buildings': 'shared/build/Worlds.js > WORLDS (one W(...) line each). Layouts: shared/build/WorldLayouts.js > LAYOUTS.',
    'which weather, liquids, strikes and enemies a world can draw': 'shared/build/Climate.js > CLIMATES and FOES.',
    'how large each map is, what is cut out of it and what lies on each side': 'shared/build/Forms.js (FORMS). The kinds: shared/build/FrameKinds.js. Cutting: shared/build/Frames.js. Ground, water and cliffs on screen: client/src/build/Surround.js. What stands there: client/src/build/Beyond.js.',
    'maps with an outline of their own (bridge, ship, dam, train ...)': 'shared/build/Shapes.js (SHAPES), then one W(...) line in shared/build/Worlds.js.',
    'what a weather, liquid or strike does': 'shared/content/hazards.js (numbers and texts), shared/battle/Hazards.js (rules). Weather on screen: client/src/build/Weather.js. Liquids on screen: client/src/build/Liquids.js.',
    'what a weather, strike or liquid does to the place itself (tint, stains, drifts, broken roofs and windows, weak materials)': 'shared/content/toll.js (all numbers, colours and decals), shared/build/Toll.js (damage before the battle), shared/battle/Hazards.js > erode and batter (damage during it), client/src/build/Clutter.js > toll (marks).',
    'the changes a seed can make to a world': 'shared/build/Alterations.js > ALTERATIONS.',
    'groups of enemies': 'shared/content/garrisons.js > GARRISONS.',
    'when floors and roofs fall': 'shared/build/Structure.js (SLACK is the metres of support a piece can lose). Damage to people: shared/battle/Battle.js > settle, bury, checkFalls.',
    'buildings that start damaged': 'shared/build/Ruin.js (what a scar removes), shared/build/Wreckage.js (where scars go).',
    'landmarks built in code': 'client/src/build/Wonders.js, sizes in shared/build/Catalogue.js (w_...).',
    'textures and their colour layers': 'shared/build/Surfaces.js > SURFACES_ART (red channel light and dark, green second colour, blue third). Pictures: client/public/assets/surfaces/, painted by tools/surfaces/paint.py; any file can be swapped under the same name.',
    'spawns, objective and checks': 'shared/build/Mission.js.'
};
const EDITS = `Edits run in order; all apply or none do. Metres, x east, y south, h up from the street. Points inside a building are relative to its x,y and turn with it.
{do:"add", type, into?, item}   types: building, road, ground, steps, light, prop at map level; block, opening, wall, stair, ladder, deck, hatch, prop with into:"buildings/<id>"
{do:"set", ref, changes}        change settings; null removes one
{do:"move", ref, dx, dy, dh, rot}   {do:"copy", ref, dx, dy, skin?}   {do:"remove", ref}
{do:"merge", ref, into}         join one building into another; overlapping walls disappear
{do:"level", ref, index, height}    any height from 2.2 to 14 m; no index adds a floor; remove:true takes one away
{do:"skin", ref?, skin}         a skin name or {extends, looks}; without ref the whole map
{do:"look", ref?, slot, look}   one texture or colour, e.g. slot:"wall", look:{tex:"brick", color:"#c98"}
{do:"map", changes}             name, width, depth, surface, lighting, spawns, objective, theme, foliage, and danger: weather, strikes, lane (for train and wave), sea, toll (0 none, 1 light, 2 normal, 3 heavy: how far weather and strikes have damaged and stained the place); null clears one
                                what lies outside: frame { sides: { n, e, s, w }, bites: [{ x, y, w, d, kind }], hung: [[x, y, w, d]] }; see catalogue of:"surroundings". A bite also needs the same box in voids
{do:"level", ref, index, flood:"water"}   puts a floor under a liquid; flood:null dries it
Damage: a building with scars:[{id, x, y, level, r}] starts with that part blown away, rubble included. A pool: ground {shape:"poly", points, surface:"toxic_water", h:-0.22}.
Colours: anywhere a look is asked for, "texture:#main/#second/#third" recolours the texture layer by layer; prop art:["brushed:#6f8f80", ...] does it for landmarks, a leading ! makes it glow.
Block: {shape:"box",x,y,w,d,corner?} | {shape:"round",x,y,r} | {shape:"poly",points}, with from/to levels.
Opening: {kind, block, side:"n|e|s|w", at:0..1, level} or angle on a round block; w, h, sill override the kind.
Stair: {x,y,yaw,level,width} rises along yaw (0 east, 90 south); kind:"spiral"; h0/h1 for any two heights. Wall: {path:[[x,y],..], bulge?, level, height?, openings:[{kind,at}]}. Deck: a floor at any height h, with a railing. Ladder: {x,y,yaw,h0,h1}.
High ground: ground {shape..., h:2.4, rail:true} raises an area behind a retaining wall; steps {x,y,yaw,h0,h1,width} cut a stair into it from its foot; ground {..., h, ramp:{dir,to}} slopes. 2 m or more above the enemy counts as high ground: better aim, 1.5 m more sight per metre. Give buildings on it the same height with h.`;

const text = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `${v.name}: ${v.text || v.warn}`]));
const LISTS = {
    worlds: () => Object.fromEntries(WORLDS.map(w => [w.id, `${w.name} (${w.shelf}; after ${w.ref}): ${w.text} Layout ${w.layout}.`])), alterations: () => text(ALTERATIONS), weather: () => text(WEATHERS), surroundings: () => Object.fromEntries(Object.entries(FRAMES).map(([k, v]) => [k, `${v.name}${v.bite ? ' (only for a part cut out of the map)' : ''}`])), strikes: () => text(STRIKES), liquids: () => text(LIQUIDS), enemies: () => text(GARRISONS),
    textures: () => Object.fromEntries(Object.entries(SURFACES_ART).map(([k, a]) => [k, { label: a.label, layers: a.layers, colours: a.schemes }])), foliage: () => FOLIAGE
};
const str = { type: 'string' }, obj = { type: 'object' };
const TOOLS = [
    { name: 'list_maps', description: 'Lists the maps made with the builder.', inputSchema: { type: 'object', properties: {} }, run: () => listMaps().map(id => { const m = readMap(id); return `${id}: ${m.name}, ${m.width} x ${m.depth} m, ${m.buildings.length} buildings, skin ${JSON.stringify(m.skin)}`; }).join('\n') || 'No maps yet.' },
    { name: 'read_map', description: 'Reads a map as an outline with the ref of every item, or one item in full when ref is given.', inputSchema: { type: 'object', required: ['id'], properties: { id: str, ref: { type: 'string', description: 'For example buildings/bank or buildings/bank/openings/o3' } } }, run: ({ id, ref }) => (ref ? JSON.stringify(find(readMap(id), ref).item, null, 1) : outline(readMap(id))) },
    { name: 'floor_plan', description: 'Draws one floor as text, a character per metre, to check a layout without a screen. # wall or cover, + door, = window, / stair, H ladder, digits height in metres.', inputSchema: { type: 'object', required: ['id'], properties: { id: str, h: { type: 'number', description: 'Floor height in metres above the street. Default 0.' }, x0: { type: 'integer' }, y0: { type: 'integer' }, x1: { type: 'integer' }, y1: { type: 'integer' } } }, run: ({ id, ...o }) => plan(readMap(id), o) },
    { name: 'catalogue', description: 'Everything a map can use: openings, props, skins, wall materials, ground surfaces, look slots and room sets (themed rooms with their furniture).', inputSchema: { type: 'object', properties: { of: { type: 'string', enum: ['openings', 'props', 'skins', 'materials', 'surfaces', 'looks', 'rooms', 'worlds', 'alterations', 'weather', 'surroundings', 'strikes', 'liquids', 'enemies', 'textures', 'foliage'] }, skin: { type: 'string', description: 'With of:"looks", show the looks this skin gives.' } } }, run: ({ of, skin }) => JSON.stringify(LISTS[of] ? LISTS[of]() : of === 'rooms' ? { sets: Object.fromEntries(Object.entries(ROOM_SETS).map(([k, r]) => [k, { label: r.label, smallest: r.min, scenes: Object.fromEntries(Object.entries(r.scenes).map(([n, items]) => [n, items.map(i => i.id)])) }])) } : of === 'openings' ? OPENINGS : of === 'props' ? Object.fromEntries(Object.entries(PROPS).map(([k, p]) => [k, `${p.label}: ${p.group}${p.mat ? `, ${p.size.join(' x ')} m` : ', no cover'}`])) : of === 'skins' ? Object.fromEntries(Object.entries(SKINS).map(([k, s]) => [k, s.label])) : of === 'looks' ? resolveLooks(skin || 'downtown') : of === 'materials' ? Object.keys(WALL_MATERIALS) : of === 'surfaces' ? Object.keys(SURFACES) : { openings: Object.keys(OPENINGS), props: Object.keys(PROPS), skins: Object.keys(SKINS), materials: Object.keys(WALL_MATERIALS), surfaces: Object.keys(SURFACES), looks: LOOK_SLOTS }, null, 1) },
    { name: 'edit_map', description: `Changes a map and checks the result. ${EDITS}`, inputSchema: { type: 'object', required: ['id', 'edits'], properties: { id: str, edits: { type: 'array', items: { type: 'object', required: ['do'], properties: { do: { type: 'string', enum: Object.keys(COMMANDS) } } } }, try_only: { type: 'boolean', description: 'Check the edits without saving.' } } },
        run: ({ id, edits, try_only }) => { const before = readMap(id), { map, touched } = applyEdits(before, edits), text = report(map); if (!try_only) { remember(before); writeMap(map); } return `${try_only ? 'Not saved. Would touch' : 'Saved. Touched'}: ${touched.join(', ')}\n${text}`; } },
    { name: 'undo', description: 'Takes back the last edit made to a map in this session.', inputSchema: { type: 'object', required: ['id'], properties: { id: str } }, run: ({ id }) => { const last = history.get(id)?.pop(); if (!last) return 'Nothing to undo in this session.'; writeMap(last); return `Restored.\n${report(last)}`; } },
    { name: 'new_map', description: 'Starts a map: empty, or as a copy of another one, for example the same streets in another dimension (from + skin).', inputSchema: { type: 'object', required: ['id', 'name'], properties: { id: str, name: str, from: str, skin: { ...obj, type: ['string', 'object'] }, width: { type: 'number' }, depth: { type: 'number' }, lighting: str } }, run: ({ id, name, from, ...o }) => { if (listMaps().includes(id)) throw Error(`"${id}" already exists.`); const rest = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)), map = { ...(from ? readMap(from) : emptyMap()), ...rest, id, name }; const { map: ok } = applyEdits(map, [{ do: 'skin', skin: map.skin }]); writeMap(ok); return `Created ${id}.\n${report(ok)}`; } },
    { name: 'generate_map', description: `Makes a whole map from a theme and a seed, with raised ground, steps, joined buildings and cover, and saves it so it can be edited. Themes: ${Object.entries(MAP_THEMES).map(([k, t]) => `${k} (${t.text})`).join('; ')}`, inputSchema: { type: 'object', required: ['id', 'name', 'theme'], properties: { id: str, name: str, theme: { type: 'string', enum: Object.keys(MAP_THEMES) }, seed: { type: 'integer' } } }, run: ({ id, name, theme, seed = 1 }) => { if (listMaps().includes(id)) throw Error(`"${id}" already exists.`); const map = { ...makeMap({ theme, seed }), id, name }; writeMap(map); return `Saved.\n${report(map)}\n${outline(map)}`; } },
    { name: 'generate_world', description: 'Makes one of the worlds from a seed and saves it as a map that can be edited. See catalogue of:"worlds". The seed decides layout, weather, liquids, strikes, enemies and changes; changes can also be given by hand (catalogue of:"alterations").', inputSchema: { type: 'object', required: ['id', 'world'], properties: { id: str, name: str, world: { type: 'string', enum: WORLDS.map(w => w.id) }, seed: { type: 'integer' }, changes: { type: 'array', items: { type: 'string', enum: Object.keys(ALTERATIONS) } } } }, run: ({ id, name, world, seed = 1, changes = null }) => { if (listMaps().includes(id)) throw Error(`"${id}" already exists.`); const map = { ...makeWorld(world, seed, changes), id }; if (name) map.name = name; writeMap(map); return `Saved.\n${report(map)}\nConditions: ${map.brief.conditions.map(c => c.name).join(', ')}\n${outline(map)}`; } },
    { name: 'review_map', description: 'Finds what will not work in play: rooms nobody can reach, stairs without a landing, openings hidden by a merge.', inputSchema: { type: 'object', required: ['id'], properties: { id: str } }, run: ({ id }) => report(readMap(id)) },
    { name: 'where_to_change', description: 'Says which file and which part of it to change for a given kind of change, so nothing else has to be read first.', inputSchema: { type: 'object', properties: { about: str } }, run: ({ about = '' }) => { const words = about.toLowerCase().split(/\W+/).filter(w => w.length > 3), all = Object.entries(GUIDE), hit = all.map(e => [e, words.filter(w => `${e[0]} ${e[1]}`.toLowerCase().includes(w)).length]).filter(e => e[1]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]); return (hit.length ? hit : all).map(([k, v]) => `To change ${k}:\n  ${v}`).join('\n'); } }
];

const send = m => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
readline.createInterface({ input: process.stdin }).on('line', line => {
    let msg; try { msg = JSON.parse(line); } catch { return; }
    const { id, method, params = {} } = msg;
    if (id === undefined) return;
    if (method === 'initialize') return send({ id, result: { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'fireteam-map-builder', version: '1.0.0' }, instructions: 'Read a map with read_map, change it with edit_map, then look at floor_plan and the review text that comes back. Keep rooms reachable. Use where_to_change before opening code.' } });
    if (method === 'ping') return send({ id, result: {} });
    if (method === 'tools/list') return send({ id, result: { tools: TOOLS.map(({ run, ...t }) => t) } });
    if (method === 'tools/call') {
        const t = TOOLS.find(x => x.name === params.name);
        if (!t) return send({ id, error: { code: -32602, message: `No tool "${params.name}"` } });
        try { return send({ id, result: { content: [{ type: 'text', text: String(t.run(params.arguments || {})) }] } }); } catch (e) { return send({ id, result: { isError: true, content: [{ type: 'text', text: e.message }] } }); }
    }
    send({ id, error: { code: -32601, message: `Unknown method ${method}` } });
});
