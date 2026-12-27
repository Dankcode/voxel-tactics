const mark = (ids, ink, w, o = {}) => ({ ids: ids.split(' '), ink: ink.split(' '), w, ...o });
export const TOLL_LEVELS = Object.freeze(['none', 'light', 'normal', 'heavy']);
export const TOLL_SHARE = Object.freeze([0, 0.5, 1, 1.8]);
export const GROUND_LOOKS = Object.freeze(['road', 'paving', 'cobble', 'gravel', 'slab', 'plate', 'kerb', 'coping', 'soil', 'lawn', 'moss', 'sand', 'ash', 'boards']);
export const ROOF_LOOKS = Object.freeze(['roof', 'pitched']);

export const WEATHER_TOLL = Object.freeze({
    rain: { film: ['#3b4246', 0.12, 0.1], foot: mark('grime_a grime_b', '#4d4a3f #5b6248', 1.1, { share: 0.22 }), eave: mark('drips_a drips_b', '#5b564b #4f5148', 1.6, { share: 0.18 }), roof: mark('puddle_a puddle_b', '#5f6a70 #5f6a70', [1.2, 2.4], { every: 60 }) },
    storm: { film: ['#363d42', 0.16, 0.13], foot: mark('grime_a grime_b', '#474539 #55603f', 1.2, { share: 0.26 }), eave: mark('drips_a drips_b', '#524e44 #4f5148', 1.7, { share: 0.24 }), roof: mark('puddle_a puddle_b puddle_c', '#5a656b #5a656b', [1.4, 2.8], { every: 40 }), panes: 0.1, holes: 1 },
    redrain: { film: ['#6b2723', 0.2, 0.12], eave: mark('drips_a drips_b', '#6d1f1c #4d1513', 1.8, { share: 0.34 }), foot: mark('grime_a splatter_a', '#5e1c19 #7a2b25', 1.1, { share: 0.16 }), roof: mark('puddle_a puddle_b', '#7a211e #7a211e', [1.2, 2.6], { every: 40 }), wear: { metal: 0.12 } },
    acidrain: { film: ['#8f9646', 0.26, 0.13], eave: mark('drips_a drips_b', '#93a03a #5e6b22', 1.9, { share: 0.4 }), foot: mark('grime_a grime_b', '#7f8a35 #59612a', 1.1, { share: 0.26 }), ground: mark('stain_a stain_b splatter_b', '#8a9638 #5c6724', [1.2, 2.6], { every: 60, strength: 0.75 }), roof: mark('stain_a holes puddle_b', '#97a33c #4d5722', [1.1, 2.4], { every: 26 }), wear: { metal: 0.35, plant: 0.4, glass: 0.2 }, holes: 3, frail: { metal: 1.35 }, eats: { families: ['metal'], count: 2, harm: 2 }, bite: 'The rain ate through' },
    blackrain: { film: ['#1c191d', 0.36, 0.2], eave: mark('drips_a drips_b', '#17141a #2a2630', 1.9, { share: 0.42 }), foot: mark('grime_a oil_b', '#1b181d #2d2933', 1.1, { share: 0.24 }), ground: mark('oil_a oil_b oil_c', '#17141a #3a3342', [1.3, 2.8], { every: 55 }), roof: mark('oil_a oil_c puddle_a', '#17141a #2d2833', [1.4, 2.8], { every: 34 }), frail: { wood: 1.2, plant: 1.3 } },
    snow: { film: ['#e4eaef', 0.6, 0.26], foot: mark('grime_a grime_b', '#eef3f7 #cfdae2', 1.5, { share: 0.42, tall: 0.75 }), ground: mark('dust_a dust_b footprints', '#eef3f7 #d3dee6', [1.6, 3.2], { every: 34 }), frail: { glass: 1.2 } },
    blizzard: { film: ['#eaf0f5', 0.78, 0.44], foot: mark('grime_a grime_b', '#f3f7fa #d6e1e9', 1.9, { share: 0.7, tall: 1.05 }), ground: mark('dust_a dust_b', '#f3f7fa #d9e3ea', [2, 4], { every: 22 }), eave: mark('drips_a drips_b', '#e8f3fa #b9d3e2', 1.7, { share: 0.3 }), panes: 0.12, frail: { metal: 1.25, glass: 1.5, stone: 1.15 }, eats: { families: ['glass'], count: 1, harm: 1 }, bite: 'The frost cracked' },
    ash: { film: ['#7a7570', 0.5, 0.3], foot: mark('grime_a grime_b', '#8b8681 #5f5b57', 1.4, { share: 0.36, tall: 0.6 }), ground: mark('dust_a dust_b footprints', '#8d8883 #64605c', [1.6, 3], { every: 34 }), holes: 1, wear: { plant: 0.3 } },
    embers: { film: ['#3a322c', 0.24, 0.13], ground: mark('scorch_b scorch_a dust_a', '#2c2622 #5a4a3e', [1.2, 2.8], { every: 90 }), roof: mark('scorch_a scorch_b', '#241f1c #4c3f35', [1.4, 3], { every: 42 }), eave: mark('drips_b grime_a', '#2b2420 #4c3f35', 1.4, { share: 0.14 }), wear: { wood: 0.3, plant: 0.6 }, holes: 3, frail: { wood: 1.25, plant: 1.5 } },
    dust: { film: ['#b79c6e', 0.24, 0.14], foot: mark('grime_a grime_b', '#c2a878 #98805a', 1.3, { share: 0.26, tall: 0.55 }), ground: mark('dust_a dust_b', '#c2a878 #a08860', [1.4, 2.8], { every: 60 }), panes: 0.04 },
    sandstorm: { film: ['#cba266', 0.5, 0.32], foot: mark('grime_a grime_b', '#d9b377 #b08850', 1.8, { share: 0.6, tall: 0.95 }), ground: mark('dust_a dust_b', '#d9b377 #b58d55', [2, 4], { every: 26 }), roof: mark('dust_a dust_b', '#d9b377 #b58d55', [1.8, 3.4], { every: 34 }), panes: 0.22, wear: { wood: 0.15, glass: 0.4, plant: 0.4 }, frail: { glass: 1.5 }, eats: { families: ['glass', 'plant'], count: 3, harm: 1, gust: true }, bite: 'The gust tore away' },
    fog: { film: ['#59625c', 0.1, 0.06], foot: mark('moss_a grime_b', '#5d6a45 #4e5743', 1.2, { share: 0.22 }) },
    spores: { film: ['#7d9a4e', 0.24, 0.12], foot: mark('moss_a moss_b weeds_a', '#7f9a48 #a9bd63', 1.4, { share: 0.42 }), ground: mark('growth_a growth_b moss_b', '#6f8a3e #b4c86c', [1.3, 2.8], { every: 60 }), roof: mark('moss_a moss_b', '#7f9a48 #a9bd63', [1.4, 3], { every: 30 }), wear: { wood: 0.25, plant: 0.2 }, frail: { wood: 1.25 }, eats: { families: ['wood'], count: 1, harm: 1 }, bite: 'Rot brought down' },
    petals: { roof: mark('leaves_a leaves_b leaves_c', '#efb9c6 #d991a5', [1.2, 2.4], { every: 40 }), ground: mark('leaves_a leaves_b leaves_c', '#efb9c6 #d991a5', [1.2, 2.6], { every: 60 }) },
    bubbles: { foot: mark('moss_a grime_b', '#4f7268 #3e5a55', 1.2, { share: 0.2 }) }, paper: { ground: mark('papers litter_c', '#e6dcc2 #b5a98a', [1, 2], { every: 40 }) }, stars: {}, fireflies: {}
});

export const STRIKE_TOLL = Object.freeze({
    lightning: { past: 3, wound: 1.5, core: mark('scorch_a scorch_b', '#231f1d #4d443c', 2.8), rays: mark('crack_long crack_b', '#2b2724 #2b2724', [1.4, 2.4], { n: 3, reach: 1.7 }), hits: { power: 9, radius: 1.4 } },
    meteor: { past: 2, wound: 2.9, core: mark('scorch_a', '#1f1b19 #54483e', 5), rays: mark('crack_a crack_b crack_c pebbles_a pebbles_b', '#3b3530 #6d6256', [1.6, 3], { n: 7, reach: 3 }) },
    shell: { past: 3, wound: 2.5, core: mark('scorch_a', '#262220 #5a4f45', 4), rays: mark('pebbles_a pebbles_b dust_b crack_c', '#4a443d #857a6b', [1.4, 2.6], { n: 6, reach: 2.6 }) },
    shard: { past: 2, wound: 1.9, core: mark('rift_crack', '#7fd4e6 #dff8ff', 3), rays: mark('glass pebbles_a crack_a', '#a9ecf4 #4d8b99', [1.2, 2.2], { n: 5, reach: 1.9 }), hits: { power: 11, radius: 1.5 } },
    vent: { past: 3, wound: 0, core: mark('crack_a crack_b', '#2e2a27 #2e2a27', 2.8), rays: mark('stain_a dust_b splatter_b', '#d8d3c4 #b3ac9a', [1.4, 2.4], { n: 5, reach: 1.8 }), hits: { power: 10, radius: 1.7 } },
    tendril: { past: 3, wound: 2, core: mark('tendrils_in tendrils_a', '#5a2d33 #b0454a', 3.4), rays: mark('growth_a tendrils_b crack_c splatter_b', '#5a2d33 #9c4a44', [1.4, 2.6], { n: 5, reach: 2.2 }), hits: { power: 13, radius: 1.6 } },
    tremor: { past: 3, wound: 2.7, core: mark('crack_a crack_c', '#35312c #35312c', 3.4), rays: mark('crack_long crack_b dust_a pebbles_b', '#3d3832 #6f675a', [1.6, 3], { n: 6, reach: 3 }), ground: mark('crack_a crack_b crack_c crack_long', '#35312c #35312c', [1.8, 3.6], { every: 45 }) },
    train: { past: 0, wound: 0, core: null, rays: mark('oil_b skid_a pebbles_c', '#2a2726 #3f3a37', [1.4, 2.6], { n: 6, reach: 3 }), hits: { power: 40, radius: 0 } },
    wave: { past: 0, wound: 0, core: mark('puddle_c', '#5f7a80 #5f7a80', 4), rays: mark('puddle_a puddle_b dust_a weeds_b', '#6b7d74 #8a8468', [1.6, 3], { n: 8, reach: 4 }), hits: { power: 5, radius: 0 } }
});

export const LIQUID_TOLL = Object.freeze({
    acid: mark('stain_a splatter_b crack_b', '#a5b13e #5f6a22', [1, 1.9], { every: 1.5 }), toxic_water: mark('moss_b growth_b stain_a', '#78933f #adc45e', [1, 1.8], { every: 1.8 }), red_water: mark('splatter_a stain_b', '#5e1c19 #7a2b25', [1, 1.9], { every: 2.2 }), oil: mark('oil_a oil_b oil_c', '#1a171b #3b3442', [0.9, 2], { every: 1.6 }),
    molten: mark('scorch_a scorch_b crack_b', '#201b19 #5b3a2a', [1.4, 2.6], { every: 1.3 }), ice_water: mark('dust_a glass', '#e6f1f7 #bcd6e4', [1.1, 2], { every: 1.8 }), water: mark('stain_a weeds_b', '#4f4d42 #5f6b45', [0.9, 1.6], { every: 3.2 }), spring: mark('moss_a weeds_a', '#6f8a4c #93ab62', [1, 1.7], { every: 2 })
});
export const tollLevel = v => (Number.isInteger(v) && v >= 0 && v < TOLL_SHARE.length ? v : 2);
