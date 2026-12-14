import { RingGeometry } from 'three';
import { ringFootprint } from '../../../../shared/voxel/DoubleTileCurves.js';
import { prismGeometry } from './ConnectedPieces.js';
import { box, cyl, merge } from './Geo.js';

const part = (slot, ...shapes) => ({slot, geometry: shapes.length === 1 ? shapes[0] : merge(shapes)});
const piece = build => ({meta: {group: 'lab'}, build});
const pair = fn => [-1, 1].map(fn);
const drawers = () => [
    part('frame', box(.86,.12,.68)),
    part('lacquer', box(.96,.7,.76,0,.1)),
    part('frame_white', ...[.12,.35,.58].map(y => box(.91,.205,.035,0,y,.395))),
    part('chrome', ...[.26,.49,.72].map(y => box(.42,.025,.04,0,y,.43))),
    part('frame', box(1,.075,.9,0,.8))
];
const screen = (w, h, y, z) => [
    part('screen', box(w,h,.065,0,y,z)),
    part('lab_light', ...[.1,.19,.27].map((k,i) => box(w*(.58-i*.1),.013,.008,-w*.12,y+k*h*2,z+.037)))
];
const pod = (cap, large) => {
    const r = large ? .47 : .35;
    return [
        part('frame', cyl(r,r,.17,24,0,cap ? .83 : 0), cyl(r*.85,r*.85,.08,24,0,cap ? .72 : .2)),
        part('chrome', ...pair(x => cyl(.03,.03,.96,8,x*r*.86,.02,0))),
        part('lab_light', cyl(r*.96,r*.96,.035,24,0,cap ? .79 : .17), cyl(r*.39,r*.39,.75,20,0,cap ? 0 : .25)),
        part('glass', cyl(r*.78,r*.78,.75,24,0,cap ? 0 : .25)),
        part('iron', ...pair(x=>box(.07,.81,.085,x*r*.75,cap ? 0 : .19,-.13))),
        part('lamp_amber', box(.12,.032,.012,0,cap ? .88 : .07,r))
    ];
};

export const LAB_PIECES = {
    lab_drawers: piece(drawers),
    lab_counter: piece(() => [...drawers(),
        part('porcelain', box(.32,.045,.25,-.2,.88,.05)),
        part('frame_white', ...[-.28,-.16,-.04].map(x => cyl(.048,.048,.16,8,x,.92,.06))),
        part('sign_blue', ...[-.28,-.16,-.04].map(x => cyl(.05,.05,.04,8,x,1.08,.06)))
    ]),
    lab_sink: piece(() => [...drawers(),
        part('chrome', box(.66,.035,.46,0,.88,.06), cyl(.024,.024,.29,8,0,.87,-.25), box(.05,.05,.24,0,1.13,-.14)),
        part('screen', box(.59,.016,.39,0,.91,.06)),
        part('goods_b', cyl(.055,.055,.15,8,.39,.88,-.16))
    ]),
    lab_terminal: piece(() => [...drawers(),
        part('iron', box(.08,.26,.07,0,.88,-.22), box(.5,.03,.16,0,.88,.2)),
        ...screen(.68,.39,1.02,-.18)
    ]),
    lab_reader: piece(() => [...drawers(),
        part('frame_white', box(.66,.33,.6,0,.88)),
        part('glass_dark', cyl(.29,.29,.06,16,0,1.21), box(.43,.14,.04,0,.98,.3)),
        part('lamp_cool', box(.16,.035,.02,.05,1.02,.33))
    ]),
    lab_chiller: piece(() => pod(false,false)),
    lab_chiller_top: piece(() => pod(true,false)),
    lab_atrium_inlay: piece(() => {
        const band = (a,b) => new RingGeometry(a,b,96).rotateX(-Math.PI/2).translate(0,.013,0);
        return [
            part('frame', band(.82,1.8), band(5.78,6.48)),
            part('chrome', band(1.8,1.92), band(5.68,5.78)),
            part('lab_light', band(1.92,1.98), band(6.48,6.53))
        ];
    }),
    lab_core: piece(() => [
        ...pod(false,true),
        part('frame', cyl(1.26,1.32,.038,48), cyl(.9,1.02,.045,48,0,.038)),
        part('chrome', cyl(.68,.75,.06,32,0,.083)),
        part('lab_light', cyl(1.15,1.15,.008,48,0,.038)),
        part('iron', cyl(1.09,1.09,.012,48,0,.038)),
        part('steel_yellow', ...Array.from({length: 12}, (_, i) =>
            box(.055,.015,.14,0,.04,1.22).rotateY(Math.PI*i/6)))
    ]),
    lab_threshold: piece(() => [
        part('frame', box(1,.018,.2,0,.006,.39)),
        part('steel_yellow', ...[-.36,-.12,.12,.36].map(x =>
            box(.11,.012,.18).rotateY(.42).translate(x,.025,.39))),
        part('lamp_amber',box(.34,.018,.04,0,.01,.235))
    ]),
    lab_crown: piece(() => pod(true,true)),
    lab_shelf: piece(() => [
        part('frame_white', ...pair(x=>box(.05,1,.52,x*.45,0,-.1)), ...[.05,.45,.9].map(y=>box(.92,.045,.55,0,y,-.1))),
        part('goods_b', ...pair(x=>box(.38,.18,.44,x*.22,.1,-.06))),
        part('lacquer', ...pair(x=>box(.34,.27,.4,x*.2,.5,-.06))),
        part('accent', ...pair(x=>box(.13,.09,.02,x*.2,.58,.15)))
    ]),
    lab_console: piece(() => [
        part('frame', box(.94,.9,.75),box(1,.09,.95,0,.9)),
        part('iron', ...[.2,.3,.4,.5].map(y=>box(.73,.03,.04,0,y,.38))),
        part('lamp_amber',box(.1,.035,.04,.25,.74,.39))
    ]),
    lab_screen: piece(() => [
        part('iron', box(.97,.86,.5,0,0,-.19)),
        ...screen(.81,.51,.22,.09),
        part('lamp_cool', box(.73,.038,.07,0,.8,.07)),
        part('frame_white', box(.65,.055,.2,0,.025,.24))
    ]),
    lab_parking_bay: piece(() => [
        part('frame_white', box(2.96,.012,.075,0,.012,-4.44),
            ...pair(x => box(.06,.012,4.38,x*1.47,.012,-2.22))),
        part('steel_yellow', box(1.45,.09,.15,0,.012,-4.21)),
        part('frame', ...pair(x => box(.18,.094,.16,x*.41,.012,-4.21)))
    ]),
    lab_crossing: piece(() => [
        part('frame_white', box(2.65,.012,.42,0,.012)),
        part('steel_yellow', ...pair(x => box(.08,.012,.97,x*1.65,.012)))
    ])
};

export function ringPiece(id) {
    const spec = /^ring_(glass|concrete_wall)_([0-9.]+)_(\d+)_(\d+)_(\d)$/.exec(id);
    if (!spec) return null;
    const [, material, r, x, y, level] = spec;
    const radius = Number(r), dx = Number(x), dy = Number(y);
    const poly = ringFootprint(radius, dx, dy, level === '0');
    return piece(() => {
        if (material !== 'glass') {
            if (level !== '2') return [part('self', prismGeometry(poly))];
            return [part('self', prismGeometry(poly, 0, .91)), part('frame', prismGeometry(poly, .91, 1))];
        }
        const lower = level === '1';
        const parts = [
            part('glass', prismGeometry(poly, lower ? .12 : 0, lower ? 1 : .91)),
            part('frame', prismGeometry(poly, lower ? 0 : .91, lower ? .12 : 1))
        ];
        for (let i = 0; i < 6; i++) {
            const angle = i * Math.PI / 12, u = Math.cos(angle) * radius, v = Math.sin(angle) * radius;
            if (Math.round(u) === dx && Math.round(v) === dy) {
                parts.push(part('frame', box(.43, 1, .085).rotateY(-angle).translate(u - dx, 0, v - dy)));
            }
        }
        return parts;
    });
}
