import * as THREE from 'three';
import { box, cyl, merge } from './Geo.js';

const P = (meta, build) => ({ meta, build });

export const RAILING_STYLES = Object.freeze(['highway', 'canal', 'transit', 'industrial', 'prison']);

export const RAILING_PIECES = {

    rail_highway_post: P({ group: 'railing', overhang: true, text: 'Highway W-beam guardrail H-post with anchored concrete curb' }, () => [
        { slot: 'plinth', geometry: box(0.22, 0.32, 0.22, 0, -0.10) },
        { slot: 'iron', geometry: merge([
            box(0.16, 0.04, 0.16, 0, 0.20),
            box(0.11, 0.70, 0.032, 0, 0.20, -0.046),
            box(0.11, 0.70, 0.032, 0, 0.20, 0.046),
            box(0.035, 0.70, 0.09, 0, 0.20, 0),
            box(0.13, 0.04, 0.13, 0, 0.88)
        ]) },
        { slot: 'steel_yellow', geometry: box(0.055, 0.09, 0.145, 0, 0.78) }
    ]),
    rail_highway_span: P({ group: 'railing', overhang: true, text: 'Highway W-beam crash guardrail span with concrete splash curb' }, () => [
        { slot: 'plinth', geometry: box(1, 0.26, 0.18, 0.5, -0.06) },
        { slot: 'chrome', geometry: merge([
            box(1, 0.09, 0.115, 0.5, 0.37),
            box(1, 0.07, 0.105, 0.5, 0.48),
            box(1, 0.08, 0.115, 0.5, 0.57),
            box(1, 0.26, 0.045, 0.5, 0.38)
        ]) },
        { slot: 'iron', geometry: merge([
            box(1, 0.06, 0.095, 0.5, 0.84),
            box(0.08, 0.66, 0.085, 0.5, 0.20)
        ]) }
    ]),

    rail_canal_post: P({ group: 'railing', overhang: true, text: 'Municipal canal balustrade post anchored in coping curb' }, () => [
        { slot: 'plinth', geometry: box(0.20, 0.28, 0.20, 0, -0.10) },
        { slot: 'frame', geometry: merge([
            box(0.14, 0.04, 0.14, 0, 0.16),
            box(0.085, 0.74, 0.085, 0, 0.18),
            box(0.12, 0.045, 0.12, 0, 0.905)
        ]) }
    ]),
    rail_canal_span: P({ group: 'railing', overhang: true, text: 'Municipal canal balustrade span with coping curb and protective apron' }, () => [
        { slot: 'plinth', geometry: box(1, 0.22, 0.16, 0.5, -0.06) },
        { slot: 'iron', geometry: box(1, 0.22, 0.055, 0.5, 0.16) },
        { slot: 'frame', geometry: merge([
            box(1, 0.036, 0.058, 0.5, 0.38),
            box(1, 0.036, 0.058, 0.5, 0.63),
            box(0.038, 0.49, 0.038, 0.34, 0.38),
            box(0.038, 0.49, 0.038, 0.68, 0.38)
        ]) },
        { slot: 'self', geometry: box(1, 0.055, 0.105, 0.5, 0.86) }
    ]),

    rail_transit_post: P({ group: 'railing', overhang: true, text: 'Stainless steel transit stanchion anchored in deck shoe' }, () => [
        { slot: 'frame', geometry: merge([
            box(0.18, 0.22, 0.18, 0, -0.08),
            box(0.11, 0.05, 0.11, 0, 0.18),
            box(0.11, 0.05, 0.11, 0, 0.76)
        ]) },
        { slot: 'chrome', geometry: cyl(0.042, 0.045, 0.81, 10, 0, 0.12) }
    ]),
    rail_transit_span: P({ group: 'railing', overhang: true, text: 'Transit barrier span with tactile edge, safety glass and stainless rail' }, () => [
        { slot: 'frame', geometry: merge([
            box(1, 0.18, 0.14, 0.5, -0.06),
            box(1, 0.045, 0.075, 0.5, 0.12),
            box(1, 0.04, 0.07, 0.5, 0.78)
        ]) },
        { slot: 'steel_yellow', geometry: box(1, 0.035, 0.155, 0.5, 0.04) },
        { slot: 'glass', geometry: box(0.96, 0.61, 0.024, 0.5, 0.17) },
        { slot: 'chrome', geometry: new THREE.CylinderGeometry(0.034, 0.034, 1, 10).rotateZ(Math.PI / 2).translate(0.5, 0.90, 0) }
    ]),

    rail_industrial_post: P({ group: 'railing', overhang: true, text: 'Industrial bolted steel stanchion' }, () => [
        { slot: 'iron', geometry: merge([
            box(0.18, 0.16, 0.18, 0, -0.08),
            box(0.075, 0.80, 0.075, 0, 0.08)
        ]) },
        { slot: 'steel_yellow', geometry: box(0.095, 0.065, 0.095, 0, 0.87) }
    ]),
    rail_industrial_span: P({ group: 'railing', overhang: true, text: 'Industrial safety railing span with steel toe-board and hazard rail' }, () => [
        { slot: 'iron', geometry: merge([
            box(1, 0.28, 0.10, 0.5, -0.06),
            box(1, 0.045, 0.065, 0.5, 0.54),
            box(0.045, 0.34, 0.055, 0.5, 0.56)
        ]) },
        { slot: 'frame', geometry: box(1, 0.30, 0.045, 0.5, 0.26) },
        { slot: 'steel_yellow', geometry: merge([
            box(1, 0.055, 0.11, 0.5, 0.21),
            box(1, 0.055, 0.085, 0.5, 0.87)
        ]) }
    ]),

    rail_prison_post: P({ group: 'railing', overhang: true, text: 'Heavy gunmetal prison security stanchion anchored in concrete curb' }, () => [
        { slot: 'plinth', geometry: box(0.22, 0.28, 0.22, 0, -0.10) },
        { slot: 'iron', geometry: merge([
            box(0.14, 0.05, 0.14, 0, 0.16),
            box(0.095, 0.72, 0.095, 0, 0.18)
        ]) },
        { slot: 'frame', geometry: box(0.125, 0.045, 0.125, 0, 0.855) }
    ]),
    rail_prison_span: P({ group: 'railing', overhang: true, text: 'Heavy gunmetal detention balustrade with solid kickplate, vertical bars and heavy top rail' }, () => [
        { slot: 'plinth', geometry: box(1, 0.24, 0.18, 0.5, -0.06) },
        { slot: 'iron', geometry: merge([
            box(1, 0.24, 0.065, 0.5, 0.15),
            box(0.038, 0.50, 0.038, 0.20, 0.36),
            box(0.038, 0.50, 0.038, 0.40, 0.36),
            box(0.038, 0.50, 0.038, 0.60, 0.36),
            box(0.038, 0.50, 0.038, 0.80, 0.36)
        ]) },
        { slot: 'frame', geometry: merge([
            box(1, 0.045, 0.075, 0.5, 0.38),
            box(1, 0.06, 0.11, 0.5, 0.84)
        ]) }
    ])
};
