import { makeShowroom, SHOWROOM } from '../build/Showroom.js';
import { FROST_STOP, makeFrostStop, makePaintTest, PAINT_TEST } from '../build/PaintTest.js';
import { makeWorld, WORLDS } from '../build/Worlds.js';
import { checked } from '../build/Sites.js';
import {buildParkDistrict,buildMallDistrict,buildDrainageDistrict,buildTerraceHeights,buildSuburbDistrict,buildDowntownDistrict,buildDocksideDistrict,buildHighwayDistrict} from './LargeDistricts.js';
import { buildSunkenBoulevard,buildFreightTerraces,buildSunkenJunction } from './ConnectingDistricts.js';

import { buildArchitectureYard, ARCHITECTURE_YARD_ID } from './ArchitectureYard.js';
import { buildCedarClose, CEDAR_CLOSE_ID } from './CedarClose.js';
import { buildProvingGrounds, PROVING_GROUNDS_ID } from './ProvingGrounds.js';
import { buildTutorialGrounds, TUTORIAL_GROUNDS_ID } from './TutorialGrounds.js';
import { buildMainStreet, MAIN_STREET_ID } from './MainStreet.js';
import { buildHarbor, HARBOR_ID } from './Harbor.js';
import { buildRoute9, ROUTE9_ID } from './Route9.js';
import { buildSkyscraperRooftop, SKYSCRAPER_ROOFTOP_ID } from './SkyscraperRooftop.js';
import { buildPrisonBlock, PRISON_BLOCK_ID } from './PrisonBlock.js';

import { BUILD_MAPS } from '../../maps/index.js';
import { makeMap, MAP_THEMES } from '../build/MapMaker.js';
import { SPLAT_MAPS } from '../build/splats/index.js';
import { missionFromMap } from '../build/Mission.js';
import { buildPackagedMap } from '../mapgen/PackageBuilder.js';
import { MAP_PACKAGES } from './generated/PackageCatalog.js';
import { placeMapDefs } from './PlaceMaps.js';

export const MAPS = Object.freeze([
    ...Object.entries(MAP_THEMES).map(([id, t]) => ({ id: `made-${id}`, name: t.name, theme: t.theme, text: t.text, built: true, made: id, build: ({ seed = 1 } = {}) => missionFromMap(makeMap({ theme: id, seed }), { seed }) })),
    ...WORLDS.map(w => ({ id: `world-${w.id}`, name: w.name, theme: w.shelf, text: w.text, built: true, made: 'world', world: w.id, build: ({ seed = 1 } = {}) => { const map = makeWorld(w.id, seed); return checked.get(map) || missionFromMap(map, { seed }); } })),
    { ...SHOWROOM, built: true, made: 'showroom', build: ({ seed = 1 } = {}) => missionFromMap(makeShowroom(seed), { seed }) },
    { ...PAINT_TEST, built: true, made: 'paint-test', build: ({ seed = 1 } = {}) => { const map = makePaintTest(seed); return checked.get(map) || missionFromMap(map, { seed }); } },
    { ...FROST_STOP, built: true, made: 'splat-world', build: ({ seed = 1 } = {}) => { const map = makeFrostStop(); return checked.get(map) || missionFromMap(map, { seed }); } },
    ...SPLAT_MAPS.map(map => ({ id: map.id, name: map.name, theme: map.theme, text: map.text, built: true, made: 'splat-world', build: ({ seed = 1 } = {}) => missionFromMap(map, { seed }) })),
    ...BUILD_MAPS.map(map => ({ id: map.id, name: map.name, theme: map.theme || 'Built', text: map.text || '', built: true, build: opts => missionFromMap(map, opts) })),
    {id:'park-district',name:'Civic District',theme:'Large districts',text:'96 × 72 rectangle: street-level shop rows, lots and yards solved as parcel mixes.',build:buildParkDistrict},
    {id:'mall-district',name:'Market Arcade',theme:'Large districts',text:'96 × 72 L footprint: merged shopping interiors, retail parcels with their lots and service paths.',build:buildMallDistrict},
    {id:'drainage-district',name:'Drainage Quarter',theme:'Large districts',text:'96 × 72 T footprint: turning water channels, dry banks, stair entrances and shortcut ladders.',build:buildDrainageDistrict},
    {id:'suburb-district',name:'Maple Heights',theme:'Large districts',text:'A suburb on two avenues: houses with driveways and fenced yards, semis, a fire station, sports court and corner shops.',build:buildSuburbDistrict},
    {id:'downtown-district',name:'Downtown Core',theme:'Large districts',text:'A dense grid of 2–3 storey shop rows, offices, plazas and a parking deck, joined by skybridges over busy streets.',build:buildDowntownDistrict},
    {id:'dockside-district',name:'Dockside Yards',theme:'Large districts',text:'A quay on deep water: warehouses with catwalks, container stacks, a scrapyard, bus depot and loading aprons.',build:buildDocksideDistrict},
    {id:'highway-district',name:'Interstate Strip',theme:'Large districts',text:'A four-lane highway strip: motel, gas stations, car dealership, car wash, diner drive-thru and a police compound.',build:buildHighwayDistrict},
    {id:'terrace-district',name:'Hillside Terraces',theme:'Large districts',text:'Three generated levels: sunken yards, a street terrace and high ground, joined by road ramps, stairs, split-level buildings and ladders.',build:buildTerraceHeights},
    {id:'sunken-junction',name:'Sunken Junction',theme:'Split-level districts',text:'Linked sunken boulevards with a T-junction, covered crossings, rounded retail and square industrial parcels.',build:buildSunkenJunction},
    {id:'sunken-boulevard',name:'Sunken Boulevard',theme:'Split-level districts',text:'A lower street passes beneath an upper boulevard, with road ramps and a covered crossing.',build:buildSunkenBoulevard},
    {id:'freight-terraces',name:'Freight Terraces',theme:'Split-level districts',text:'Low warehouses, raised loading decks, cargo lanes and a service catwalk.',build:buildFreightTerraces},
    {id:ARCHITECTURE_YARD_ID,name:"Architecture Yard",theme:"Training",text:"Walk through full glass, vault solid window sills, inspect window families and rounded facades.",build:buildArchitectureYard},

    ...placeMapDefs(),
    ...MAP_PACKAGES.map(pkg => ({id:pkg.manifest.id,name:pkg.manifest.name,theme:pkg.manifest.theme,text:pkg.design.mission.briefing,concept:pkg.manifest.reference?`/maps/${pkg.manifest.id}/${pkg.manifest.reference}`:null,build: options => buildPackagedMap(pkg, { ...options, strict: false })})),
    { id: CEDAR_CLOSE_ID, name: 'Cedar Close', theme: 'Suburbs', text: 'Two modern homes on a quiet close. Glass walls, gardens, a residential street.', build: buildCedarClose },
    { id: MAIN_STREET_ID, name: 'Main Street', theme: 'Downtown', text: 'Shops, a diner and an office block on a main road. Storefront glass, roadworks, a parking lot.', build: buildMainStreet },
    { id: HARBOR_ID, name: 'Harbor Yard', theme: 'Industrial', text: 'A container yard on the quay at night: stacked containers, a warehouse with roller doors, fuel drums.', build: buildHarbor },
    { id: ROUTE9_ID, name: 'Route 9 Stop', theme: 'Roadside', text: 'A gas station, a motel and its parking lot beside the highway. The pumps explode.', build: buildRoute9 },
    { id: SKYSCRAPER_ROOFTOP_ID, name: 'Skyscraper Rooftop', theme: 'Highrise', text: 'High-rise roof combat: 2-storey glass penthouse, east helipad, HVAC cover, and a 3-block-lower maintenance ledge.', build: buildSkyscraperRooftop },
    { id: PRISON_BLOCK_ID, name: 'Black-Site Prison', theme: 'Prison', text: 'Multi-wing Panopticon Penitentiary: West Sally Port, open Exercise Yard, two-tier Cellblock, Mess & Infirmary wing, central 3-storey Control Tower, and Warden Command.', build: buildPrisonBlock },
    { id: PROVING_GROUNDS_ID, name: 'Training Facility', theme: 'Training', text: 'Every system in one map: firing range, bunker, fuel store, watchtower, pond, hill.', build: buildProvingGrounds },
    { id: TUTORIAL_GROUNDS_ID, name: 'Field Training Compound', theme: 'Training', text: 'Interactive field training: recon, enemy deduction, movement, cover, destruction, breaching, and squad tactics.', build: buildTutorialGrounds }
]);

export const DEFAULT_MAP = 'burger-district';

export const FIXTURE_IDS = Object.freeze([PROVING_GROUNDS_ID, ARCHITECTURE_YARD_ID]);

const LEGACY_PLOTS = { 'suburb-district': 'suburb', 'cedar-close': 'suburb', 'cedar-image': 'suburb', 'highway-district': 'highway_overpass', 'route-9': 'suburb',
    'dockside-district': 'harbor', 'harbor-yard': 'harbor', 'freight-terraces': 'industrial', 'drainage-district': 'canal_district', 'proving-grounds': 'industrial', 'tutorial-grounds': 'downtown', 'metro-hub': 'metro_line', 'sunken-boulevard': 'highway_overpass', 'sunken-junction': 'highway_viaduct', 'prison-block': 'prison_complex', 'skyscraper-rooftop': 'skyscraper_rooftop' };
const THEME_PLOTS = { Suburbs: 'suburb', Industrial: 'industrial', Downtown: 'downtown', Roadside: 'suburb', Waterfront: 'harbor', Alpine: 'hillside_avenue', Historic: 'old_quarter', Transit: 'metro_line', Metro: 'metro_line', Desert: 'industrial', Highrise: 'skyscraper_rooftop', Overpass: 'highway_overpass', Prison: 'prison_complex', Canal: 'canal_district', Hillside: 'hillside_avenue', Sewer: 'sewer_works', Tunnel: 'tunnel_pass', Facility: 'lab_descent', Medical: 'medical_district', Outpost: 'military_outpost', Compound: 'cartel_compound', Border: 'border_crossing', Village: 'mountain_village', Airfield: 'airfield' };
export function plotForMap(id) { const m = mapById(id); return LEGACY_PLOTS[id] || (m && THEME_PLOTS[m.theme]) || 'downtown'; }
export const mapById = id => MAPS.find(m => m.id === (id === 'spaceship-deck' ? PRISON_BLOCK_ID : id)) || null;
