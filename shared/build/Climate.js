import { createRng, hashString } from '../util/Rng.js';
import { LIQUIDS, STRIKES, WEATHERS } from '../content/hazards.js';
import { levelArea } from './Compile.js';
import * as G from './Geometry.js';

const C = (weather, strikes = '', liquids = '') => ({ weather: weather.split(' '), strikes: strikes.split(' ').filter(Boolean), liquids: liquids.split(' ').filter(Boolean) });
export const CLIMATES = Object.freeze({
    'vine-republic': C('spores fog fireflies', 'tendril'), 'last-harvest': C('dust storm stars', 'meteor', 'oil'), 'long-winter': C('snow blizzard fog', 'shard', 'ice_water'), tidewater: C('rain fog storm', 'wave', 'water red_water'),
    'quiet-spring': C('petals redrain ash', 'tremor', 'toxic_water'), 'ember-coast': C('ash embers blackrain', 'vent', 'oil molten'), 'neon-monsoon': C('rain storm redrain', 'tremor', 'water red_water'), 'cathedral-orchard': C('petals spores rain', 'tremor', 'spring'),
    'motor-lodge': C('dust sandstorm stars', 'meteor', 'water acid red_water'), 'parade-day': C('petals stars acidrain', 'shell', 'water spring'),
    'the-landing': C('stars snow storm', 'meteor', 'spring'), 'pillar-pasture': C('rain stars fog', 'tremor', 'water spring'), 'giants-rest': C('dust stars acidrain', 'tendril', 'oil'), whalefall: C('fog rain bubbles', 'tendril', 'ice_water'),
    'sleeping-faces': C('sandstorm dust stars', 'tendril', 'oil'), 'the-reaching': C('dust ash redrain', 'tendril', 'red_water'), 'old-machine': C('rain fog blackrain', 'shell', 'oil'), 'world-tree': C('petals fireflies storm', 'tendril', 'spring'),
    'the-bell-field': C('snow fog blizzard', 'lightning', 'ice_water'), 'sky-anchors': C('stars storm petals', 'meteor'),
    'long-stacks': C('paper', 'tendril'), 'soft-warrens': C('fireflies bubbles', 'tendril'), 'splash-kingdom': C('bubbles', 'vent', 'water acid red_water toxic_water'), 'grand-aquarium': C('bubbles', 'tendril', 'water'),
    'fluorescent-floor': C('dust', 'tendril'), 'departure-hall': C('paper', ''), 'night-school': C('ash redrain fog', 'tremor', 'red_water'), 'last-carriage': C('rain fog storm', 'train', 'water'), 'departed-store': C('petals dust', ''),
    'under-ice': C('bubbles snow', 'shard', 'ice_water'), 'station-nine': C('bubbles', 'vent tendril', 'toxic_water'), 'drowned-observatory': C('bubbles stars', 'tendril'), 'reef-street': C('bubbles', 'tendril vent', 'spring'), 'salt-cathedral': C('dust', 'shard'),
    'black-harbour': C('fog rain storm', 'wave', 'water oil'), 'white-silence': C('snow fog', 'shard', 'ice_water'),
    'flesh-market': C('redrain spores', 'tendril', 'red_water acid'), 'watching-hills': C('fog redrain', 'tendril', 'red_water'), 'glass-desert': C('sandstorm stars', 'shard', 'molten'), 'broken-sky': C('embers stars storm', 'meteor'),
    'spore-chapel': C('spores fog', 'tendril', 'toxic_water'), 'inverted-church': C('ash stars', 'shard'), 'tendril-sound': C('rain fog redrain', 'wave tendril', 'red_water'), 'red-tide': C('redrain dust', 'wave', 'red_water acid'),
    'three-towers': C('rain storm petals', 'shell', 'water'), 'lantern-canal': C('petals rain fireflies', 'wave', 'water'), 'sunken-temple': C('rain spores', 'tendril', 'toxic_water spring'), 'castle-gardens': C('petals rain storm', 'shell', 'water spring'),
    'dust-road': C('dust sandstorm', 'shell', 'oil'), 'hanging-monastery': C('snow fog petals', 'wave', 'ice_water spring'), 'plague-carnival': C('acidrain fog ash', 'tendril', 'toxic_water'), 'dragon-roost': C('embers ash', 'meteor', 'molten'),
    'red-colony': C('sandstorm dust', 'meteor', 'oil'), 'hydroponic-ring': C('stars', 'vent'), 'chrome-suburb': C('stars acidrain storm', 'meteor', 'acid'), 'relay-moon': C('stars', 'meteor'),
    'toll-viaduct': C('fog rain storm', 'lightning'), 'last-ferry': C('fog rain storm', 'lightning'), 'four-ways': C('rain fog acidrain', 'shell', 'oil'), 'gate-tower': C('petals fog rain', 'lightning', 'spring'), 'winding-gorge': C('dust sandstorm stars', 'tremor'), 'the-courtyard': C('rain fog ash', 'shell'),
    'the-sidings': C('rain fog blackrain', 'shell', 'oil'), 'finger-piers': C('fog rain storm', 'lightning', 'oil'), 'high-dam': C('rain fog snow', 'tremor'), 'night-express': C('snow blizzard fog', 'shard'), 'the-narrows': C('fog rain ash', 'shell'), 'the-stairs': C('petals stars rain', 'tremor')
});
const LANES = { quay: s => ({ x0: 0, y0: 24, x1: s.W, y1: 30, push: [0, -1] }), station: s => ({ x0: 0, y0: 17, x1: s.W, y1: 21.4 }) };
const FOES = {
    'Lost Earths': 'patrol raiders garrison marksmen', 'Colossal things': 'patrol machines swarm marksmen', 'Rooms without end': 'patrol pale swarm raiders', 'Deep and cold': 'swarm garrison pale marksmen', 'Rift country': 'pale raiders machines', 'Old worlds': 'raiders garrison marksmen pale', 'Off-world': 'swarm machines patrol'
};
const DRY = new Set(['hall', 'mall', 'arcade', 'isles', 'glasshouse']);

export function climateFor(w, seed) {
    const c = CLIMATES[w.id] || C('stars'), rng = createRng(hashString(`climate:${w.id}:${seed}`)), pick = l => l[Math.floor(rng.next() * l.length)] || null;
    let strikes = c.strikes.length && rng.next() < 0.72 ? pick(c.strikes) : null; const weather = pick(c.weather), liquid = pick(c.liquids), pools = liquid && !DRY.has(w.layout) && rng.next() < 0.7 ? 1 + Math.floor(rng.next() * 3) : 0;
    let garrison = pick(FOES[w.shelf].split(' ')); if (garrison === 'machines' && DRY.has(w.layout)) garrison = 'swarm';
    if (strikes && STRIKES[strikes].lane && !LANES[w.layout]) strikes = null;
    return { weather, strikes, liquid, pools, garrison };
}
const harsh = id => (LIQUIDS[id]?.risk || 0) > 12;
export function applyClimate(s, w, c) {
    const m = s.map; m.weather = c.weather; if (c.strikes) { m.strikes = c.strikes; if (STRIKES[c.strikes].lane) m.lane = LANES[w.layout](s); }
    if (c.liquid && c.liquid !== 'water') { for (const g of m.ground) if (g.surface === 'water') g.surface = c.liquid; for (const b of m.buildings) if (b.under === 'water') b.under = c.liquid; if (m.outside === 'sea') m.sea = c.liquid; }
    const mild = (CLIMATES[w.id]?.liquids || []).find(id => !harsh(id)) || 'water', o = m.objective, keep = [...m.spawns.player.flatMap(([x, y]) => [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].map(([a, b]) => [x + a, y + b])), ...(o?.zone ? [[o.zone.x0 + 1, o.zone.y0 + 1], [o.zone.x1 - 1, o.zone.y1 - 1], [(o.zone.x0 + o.zone.x1) / 2, (o.zone.y0 + o.zone.y1) / 2]] : []), ...(o?.item ? [[o.item.x, o.item.y]] : [])];
    if (m.ground.some(g => harsh(g.surface) && keep.some(p => G.pointInArea(G.shapeArea(g), ...p)))) { for (const g of m.ground) if (harsh(g.surface)) g.surface = mild; if (harsh(m.sea)) m.sea = mild; }
    for (let n = 0, tries = 0; n < c.pools && tries < 70; tries++) if (pond(s, c.liquid)) n++;
}
const flat = m => m.ground.filter(g => g.surface && LIQUIDS[g.surface]);
function pond(s, surface) {
    const m = s.map, r = s.span(1.8, 3.1), x = s.span(r + 1.5, s.W - r - 1.5), y = s.span(r + 1.5, s.D - r - 1.5), ring = Array.from({ length: 11 }, (_, i) => { const a = i / 11 * Math.PI * 2, k = r * s.span(0.72, 1.12); return [Math.round((x + Math.cos(a) * k * 1.15) * 100) / 100, Math.round((y + Math.sin(a) * k * 0.9) * 100) / 100]; });
    const probe = [[x, y], ...ring, ...ring.map(p => [x + (p[0] - x) * 1.55, y + (p[1] - y) * 1.55])], start = m.spawns.player[0] || [-99, -99];
    if (Math.hypot(start[0] - x, start[1] - y) < r + 5) return false;
    if (m.buildings.some(b => b.structure ? [...(b.decks || []), ...(b.walls || []).flatMap(q => q.path.map(p => ({ x: p[0], y: p[1], w: 0, d: 0 })))].some(k => { const cx = (b.x || 0) + (k.x || 0) + (k.w || 0) / 2, cy = (b.y || 0) + (k.y || 0) + (k.d || 0) / 2; return Math.hypot(cx - x, cy - y) < r + 1.4 + Math.max(k.w || 0, k.d || 0) / 2; }) : b.blocks?.length && (() => { const a = levelArea(b, 0); return probe.some(p => G.pointInArea(a, ...p)); })())) return false;
    if (m.roads.some(q => q.path.slice(0, -1).some((a, i) => { const b = q.path[i + 1], L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L2)); return Math.hypot(a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - y) < (q.width || 7) / 2 + (q.walk ?? 2) + r * 0.8; }))) return false;
    if (m.ground.some(g => (Math.abs((g.h ?? 0.12) - 0.12) > 0.2 || g.surface === 'asphalt') && (() => { const a = G.shapeArea(g); return probe.some(p => G.pointInArea(a, ...p)); })())) return false;
    if ((m.voids || []).some(v => { const a = G.shapeArea(v); return probe.some(p => G.pointInArea(a, ...p)); })) return false;
    if (m.steps.some(q => Math.hypot(q.x - x, q.y - y) < r + 4)) return false;
    const o = m.objective, spots = [o?.item && [o.item.x, o.item.y], o?.zone && [(o.zone.x0 + o.zone.x1) / 2, (o.zone.y0 + o.zone.y1) / 2]].filter(Boolean); if (spots.some(p => Math.hypot(p[0] - x, p[1] - y) < r + 3)) return false;
    if (m.props.some(p => p.main && Math.hypot(p.x - x, p.y - y) < r + 3)) return false; m.props = m.props.filter(p => !(Math.hypot(p.x - x, p.y - y) < r + 0.7)); m.ground.push({ id: `g${m.ground.length + 1}`, shape: 'poly', points: ring, surface, h: -0.22 });
    return true;
}
const SITE_SKIES = { metro_line: 'rain fog', prison_complex: 'fog rain snow', highway_overpass: 'rain storm dust', canal_district: 'rain fog storm', skyscraper_rooftop: 'rain storm stars', downtown: 'rain storm fog', medical_district: 'fog rain', old_quarter: 'petals rain fog', suburb: 'petals rain storm fog', cartel_compound: 'dust sandstorm', industrial: 'acidrain rain ash', harbor: 'fog rain storm', airfield: 'snow blizzard fog dust' };
const ELSEWHERE = { hollow: ['redrain spores fog', 'tendril'], rift: ['stars storm', 'shard'], ember: ['embers ash blackrain', 'meteor vent'] };
export function siteClimate(plot, seed, dimension = null, indoors = false) {
    const rng = createRng(hashString(`site-climate:${plot}:${seed}:${dimension || ''}`)), pick = l => l[Math.floor(rng.next() * l.length)], other = ELSEWHERE[dimension];
    if (other) return { weather: indoors ? null : pick(other[0].split(' ')), strikes: rng.next() < 0.6 ? pick((indoors ? 'tendril' : other[1]).split(' ')) : null };
    return { weather: !indoors && SITE_SKIES[plot] && rng.next() < 0.55 ? pick(SITE_SKIES[plot].split(' ')) : null, strikes: null };
}
export const climateNotes = m => { const out = [], w = WEATHERS[m.weather]; if (w) out.push({ kind: 'weather', name: w.name, text: w.text }); const strikes = m.strikes || w?.strikes; if (strikes && !(w?.strikes === strikes && !m.strikes)) out.push({ kind: 'strike', name: STRIKES[strikes].name, text: `${STRIKES[strikes].warn} at the end of the next round. You always see the marks one round ahead.` }); for (const id of new Set(flat(m).map(g => g.surface))) out.push({ kind: 'liquid', name: LIQUIDS[id].name, text: LIQUIDS[id].text }); return out; };
