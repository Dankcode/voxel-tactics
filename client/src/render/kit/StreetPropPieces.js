// Real-street props (geo import maps, usable by any map). Same contract as ModernPieces: one cell ≈ 0.9 m, pivot at the
// cell-floor centre, FRONT is +Z (the side facing the street / the viewer), multi-cell objects authored around their
// footprint centre. Low-poly and rounded where it reads; slots come from KitLibrary.SLOTS.
//
//   traffic_signal     mast-arm signal: pole on the corner, arm out over the road along +Z, three signal heads
//   signal_post        pedestal signal with a pedestrian head (median islands, narrow corners)
//   stop_sign          octagonal stop sign on a post
//   street_sign        twin street-name blades on a post (an intersection corner)
//   utility_pole       wooden pole with a crossarm, insulators and a transformer can
//   storefront_awning  fabric awning over a shop front, projecting toward +Z (1 cell; runs repeat it)
//   shopping_cart      a cart left in a lot
//   cart_corral        3-cell pipe-rail cart return with a sign (half cover; solid voxels under it)
//   plaza_sign         shopping-centre pylon sign with tenant panels (tall, overhangs its cell)
import * as THREE from 'three';
import { box, softBox, merge, cyl, disc } from './Geo.js';

const P = (meta, build) => ({ meta, build });
const sb = (w, h, d, r, x = 0, y = 0, z = 0, seg = 1) => softBox(w, h, d, r, seg).translate(x, y + h / 2, z);
// a three-lamp signal head facing +Z, its box centred at (x, y, z)
const head = (x, y, z) => ({
    body: sb(0.3, 0.9, 0.24, 0.04, x, y - 0.45, z),
    visor: merge([0.28, 0, -0.28].map(o => box(0.26, 0.03, 0.16, x, y + o + 0.1, z + 0.18))),
    lamps: [0.28, 0, -0.28].map(o => disc(0.09, 0.03, 12, x, y + o, z + 0.13))
});
const octagon = (r, t) => { const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); };

export const STREET_PROP_PIECES = {
    traffic_signal: P({ group: 'decor', overhang: true, text: 'Simplified mast-arm traffic signal: corner pole, clean arm over road (+Z), dual signal heads; visual only' }, () => {
        const heads = [1.4, 2.3].map(z => head(0, 4.35, z));
        return [
            { slot: 'iron', geometry: merge([cyl(0.085, 0.115, 4.6, 10), cyl(0.22, 0.24, 0.12, 10), cyl(0.055, 0.065, 2.55, 8).rotateX(Math.PI / 2).translate(0, 4.48, 0.05), box(0.04, 0.48, 0.04, 0, 4.12, 0.35).rotateX(-0.6)]) },
            { slot: 'self_dark', geometry: merge([...heads.map(h => h.body), ...heads.map(h => h.visor), box(0.2, 0.28, 0.16, 0.14, 2.2, 0.08)]) },
            { slot: 'red', geometry: merge(heads.map(h => h.lamps[0])) },
            { slot: 'steel_yellow', geometry: merge(heads.map(h => h.lamps[1])) },
            { slot: 'lamp_cool', geometry: merge(heads.map(h => h.lamps[2])) }
        ];
    }),
    signal_post: P({ group: 'decor', overhang: true, text: 'Pedestal signal with a pedestrian head; visual only' }, () => {
        const h = head(0, 3.0, 0.12);
        return [
            { slot: 'iron', geometry: merge([cyl(0.065, 0.085, 3.2, 10), cyl(0.18, 0.2, 0.1, 10)]) },
            { slot: 'self_dark', geometry: merge([h.body, h.visor, sb(0.26, 0.28, 0.18, 0.03, 0, 1.55, 0.11)]) },
            { slot: 'red', geometry: h.lamps[0] }, { slot: 'steel_yellow', geometry: h.lamps[1] }, { slot: 'lamp_cool', geometry: h.lamps[2] },
            { slot: 'lamp', geometry: box(0.18, 0.18, 0.02, 0, 1.61, 0.21) }
        ];
    }),
    stop_sign: P({ group: 'decor', overhang: true, text: 'Octagonal stop sign on slim post (faces ±Z); visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.032, 0.036, 2.35, 10), cyl(0.1, 0.12, 0.06, 10)]) },
        { slot: 'red', geometry: octagon(0.32, 0.035).translate(0, 2.25, -0.017) },
        { slot: 'canvas_white', geometry: octagon(0.355, 0.026).translate(0, 2.25, -0.013) }
    ]),
    street_sign: P({ group: 'decor', overhang: true, text: 'Slim intersection corner pole with two rounded green street-name blades; visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.034, 0.04, 2.88, 10), cyl(0.11, 0.13, 0.07, 10), cyl(0.06, 0.06, 0.07, 8, 0, 2.86)]) },
        { slot: 'sign_green', geometry: merge([sb(1.05, 0.2, 0.04, 0.015, 0.48, 2.6, 0), sb(0.04, 0.2, 1.05, 0.015, 0, 2.36, 0.48)]) },
        { slot: 'canvas_white', geometry: merge([box(0.86, 0.055, 0.046, 0.48, 2.68, 0), box(0.046, 0.055, 0.86, 0, 2.44, 0.48)]) }
    ]),
    speed_sign: P({ group: 'decor', overhang: true, text: 'Circular regulatory speed limit sign on slim post; visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.032, 0.036, 2.35, 10), cyl(0.1, 0.12, 0.06, 10)]) },
        { slot: 'red', geometry: disc(0.31, 0.03, 20, 0, 2.25, 0) },
        { slot: 'canvas_white', geometry: disc(0.23, 0.036, 20, 0, 2.25, 0) },
        { slot: 'self_dark', geometry: merge([box(0.09, 0.18, 0.042, -0.07, 2.16, 0), box(0.09, 0.18, 0.042, 0.07, 2.16, 0)]) }
    ]),
    no_entry_sign: P({ group: 'decor', overhang: true, text: 'Circular Do Not Enter road sign on slim post; visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.032, 0.036, 2.35, 10), cyl(0.1, 0.12, 0.06, 10)]) },
        { slot: 'red', geometry: disc(0.31, 0.03, 20, 0, 2.25, 0) },
        { slot: 'canvas_white', geometry: box(0.42, 0.09, 0.038, 0, 2.21, 0) }
    ]),
    roundabout_sign: P({ group: 'decor', overhang: true, text: 'Circular blue advisory traffic sign on slim post; visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.032, 0.036, 2.35, 10), cyl(0.1, 0.12, 0.06, 10)]) },
        { slot: 'sign_blue', geometry: merge([disc(0.31, 0.03, 20, 0, 2.25, 0), disc(0.11, 0.04, 16, 0, 2.25, 0)]) },
        { slot: 'canvas_white', geometry: disc(0.19, 0.035, 18, 0, 2.25, 0) }
    ]),
    metro_roundel: P({ group: 'decor', overhang: true, text: 'Circular Metro rapid-transit station roundel emblem on post; visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.042, 0.052, 3.05, 10), cyl(0.14, 0.16, 0.08, 10)]) },
        { slot: 'red', geometry: disc(0.38, 0.035, 22, 0, 3.12, 0) },
        { slot: 'canvas_white', geometry: merge([disc(0.22, 0.04, 18, 0, 3.12, 0), box(0.76, 0.045, 0.056, 0, 3.1, 0)]) },
        { slot: 'sign_blue', geometry: sb(0.92, 0.2, 0.048, 0.02, 0, 3.02, 0) }
    ]),
    highway_gantry_sign: P({ group: 'decor', overhang: true, text: 'Overhead cantilevered green highway directional sign board with circular route badge; visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.07, 0.095, 4.55, 10), cyl(0.2, 0.22, 0.14, 10), box(0.1, 0.1, 3.25, 0, 4.45, 1.55), box(0.06, 0.6, 0.06, 0, 4.1, 0.35).rotateX(-0.55)]) },
        { slot: 'sign_green', geometry: sb(2.2, 0.88, 0.08, 0.025, 0, 3.68, 2.05) },
        { slot: 'canvas_white', geometry: merge([box(2.05, 0.04, 0.09, 0, 4.5, 2.05), box(2.05, 0.04, 0.09, 0, 3.74, 2.05), box(1.15, 0.08, 0.095, 0.3, 4.22, 2.05), box(0.88, 0.06, 0.095, 0.3, 3.98, 2.05), disc(0.26, 0.095, 18, -0.7, 4.14, 2.05)]) },
        { slot: 'red', geometry: disc(0.19, 0.102, 16, -0.7, 4.14, 2.05) }
    ]),
    highway_exit_sign: P({ group: 'decor', overhang: true, text: 'Simplified dual-post green highway sign board paired with circular exit badge; visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.036, 0.042, 2.55, 8, -0.55, 0, 0), cyl(0.036, 0.042, 2.55, 8, 0.55, 0, 0)]) },
        { slot: 'sign_green', geometry: sb(1.65, 0.68, 0.07, 0.02, 0, 1.85, 0) },
        { slot: 'canvas_white', geometry: merge([box(1.5, 0.035, 0.08, 0, 2.46, 0), box(1.5, 0.035, 0.08, 0, 1.9, 0), box(0.95, 0.07, 0.082, -0.15, 2.22, 0), box(0.75, 0.055, 0.082, -0.2, 2.06, 0), disc(0.22, 0.084, 16, 0.58, 2.48, 0)]) },
        { slot: 'sign_blue', geometry: disc(0.17, 0.09, 16, 0.58, 2.48, 0) }
    ]),
    metro_track_tie: P({ group: 'decor', overhang: true, text: 'Twin elevated metro steel running rails on concrete sleepers + insulated third rail (+X); visual only' }, () => [
        { slot: 'plinth', geometry: merge([-0.75, -0.25, 0.25, 0.75].map(x => box(0.2, 0.06, 1.32, x, 0, 0))) },
        { slot: 'chrome', geometry: merge([box(2.0, 0.09, 0.07, 0, 0.06, -0.38), box(2.0, 0.09, 0.07, 0, 0.06, 0.38)]) },
        { slot: 'steel_yellow', geometry: box(2.0, 0.11, 0.06, 0, 0.05, 0.54) }
    ]),
    metro_catenary: P({ group: 'decor', overhang: true, text: 'Elevated metro overhead power portal arch spanning twin tracks; visual only' }, () => [
        { slot: 'iron', geometry: merge([cyl(0.06, 0.075, 3.15, 8, 0, 0, -1.75), cyl(0.06, 0.075, 3.15, 8, 0, 0, 1.75), box(0.1, 0.12, 3.65, 0, 3.05, 0)]) },
        { slot: 'chrome', geometry: merge([box(0.04, 0.04, 3.1, 0, 2.86, 0), box(2.2, 0.03, 0.03, 0, 2.75, -0.75), box(2.2, 0.03, 0.03, 0, 2.75, 0.75)]) },
        { slot: 'lamp_cool', geometry: box(0.16, 0.12, 0.12, 0.08, 2.88, -1.35) }
    ]),
    utility_pole: P({ group: 'decor', overhang: true, text: 'Wooden utility pole: crossarm, insulators, transformer can; visual only' }, () => [
        { slot: 'wood', geometry: merge([cyl(0.13, 0.17, 9, 10), box(2.2, 0.12, 0.12, 0, 8.2), box(0.06, 0.06, 0.9, 0.55, 7.7, 0).rotateX(0.0)]) },
        { slot: 'porcelain', geometry: merge([-0.95, -0.4, 0.4, 0.95].map(x => cyl(0.05, 0.06, 0.16, 8, x, 8.32))) },
        { slot: 'iron', geometry: merge([cyl(0.28, 0.28, 0.8, 12, 0.32, 6.6), box(0.1, 0.4, 0.1, 0.16, 6.9)]) },
        { slot: 'self_dark', geometry: merge([box(0.03, 3.2, 0.03, 0.05, 0.1, 0.14)]) }
    ]),
    storefront_awning: P({ group: 'decor', overhang: true, text: 'Fabric shop awning projecting 1 cell toward +Z (place one per front cell); visual only' }, () => {
        const sloped = box(1, 0.04, 1.05, 0, 0, 0.52).rotateX(0.32).translate(0, 2.25, 0.05);
        return [
            { slot: 'canvas', geometry: merge([sloped, box(1, 0.24, 0.03, 0, 1.85, 1.0)]) },
            { slot: 'iron', geometry: merge([box(1, 0.04, 0.04, 0, 2.48, -0.45), box(0.03, 0.03, 1.0, -0.47, 2.15, 0.5).rotateX(0.32), box(0.03, 0.03, 1.0, 0.47, 2.15, 0.5).rotateX(0.32)]) }
        ];
    }),
    shopping_cart: P({ group: 'decor', text: 'Shopping cart (handle toward −Z); visual only' }, () => [
        { slot: 'chrome', geometry: merge([box(0.48, 0.34, 0.03, 0, 0.42, 0.3), box(0.48, 0.34, 0.03, 0, 0.42, -0.3), box(0.03, 0.34, 0.6, -0.24, 0.42), box(0.03, 0.34, 0.6, 0.24, 0.42), box(0.48, 0.02, 0.6, 0, 0.42), box(0.5, 0.03, 0.03, 0, 0.9, -0.42), box(0.03, 0.42, 0.03, -0.22, 0.12, 0.25), box(0.03, 0.42, 0.03, 0.22, 0.12, 0.25), box(0.03, 0.55, 0.03, -0.22, 0.12, -0.3), box(0.03, 0.55, 0.03, 0.22, 0.12, -0.3)]) },
        { slot: 'red', geometry: box(0.5, 0.04, 0.05, 0, 0.92, -0.42) },
        { slot: 'tyre', geometry: merge([[-0.2, 0.25], [0.2, 0.25], [-0.2, -0.3], [0.2, -0.3]].map(([x, z]) => disc(0.06, 0.04, 8, x, 0.06, z).rotateY(Math.PI / 2))) }
    ]),
    cart_corral: P({ group: 'street-cover', overhang: true, footprint: [3, 1], text: 'Cart return: pipe rails over 3 cells with a sign (concealment; rounds pass the rails)' }, () => [
        { slot: 'chrome', geometry: merge([...[-1.35, 1.35].flatMap(x => [box(0.06, 0.95, 0.06, x, 0, -0.38), box(0.06, 0.95, 0.06, x, 0, 0.38)]), box(2.8, 0.06, 0.06, 0, 0.92, -0.38), box(2.8, 0.06, 0.06, 0, 0.92, 0.38), box(2.8, 0.05, 0.05, 0, 0.45, -0.38), box(2.8, 0.05, 0.05, 0, 0.45, 0.38), box(0.06, 0.06, 0.82, -1.35, 0.92), box(0.06, 0.06, 0.82, 1.35, 0.92)]) },
        { slot: 'red', geometry: box(0.7, 0.4, 0.04, 1.35, 1.05, 0) },
        { slot: 'canvas_white', geometry: box(0.5, 0.08, 0.045, 1.35, 1.2, 0) }
    ]),
    plaza_sign: P({ group: 'decor', overhang: true, text: 'Shopping-centre pylon sign with tenant panels (faces ±Z); visual only' }, () => [
        { slot: 'self_dark', geometry: merge([sb(0.5, 6.2, 0.5, 0.06, -0.85), sb(0.5, 6.2, 0.5, 0.06, 0.85)]) },
        { slot: 'frame', geometry: merge([sb(2.4, 0.5, 0.6, 0.05, 0, 6.2), sb(2.3, 0.3, 0.45, 0.04, 0, 0.0)]) },
        { slot: 'red', geometry: box(2.0, 0.9, 0.42, 0, 5.15) },
        { slot: 'canvas_white', geometry: merge([box(2.0, 0.6, 0.42, 0, 4.4), box(2.0, 0.6, 0.42, 0, 3.7), box(2.0, 0.6, 0.42, 0, 3.0)]) },
        { slot: 'accent', geometry: merge([box(2.02, 0.05, 0.44, 0, 4.35), box(2.02, 0.05, 0.44, 0, 3.65), box(2.02, 0.05, 0.44, 0, 2.95)]) },
        { slot: 'lamp', geometry: box(1.7, 0.12, 0.44, 0, 5.75) }
    ])
};
export const STREET_PROP_TALL = Object.freeze([
    'traffic_signal', 'signal_post', 'utility_pole', 'plaza_sign', 'street_sign', 'stop_sign', 'storefront_awning',
    'speed_sign', 'no_entry_sign', 'roundabout_sign', 'metro_roundel', 'highway_gantry_sign', 'highway_exit_sign', 'metro_catenary'
]);
