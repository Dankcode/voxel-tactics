import { roadVehicle, abandonedCar } from './RoadVehicles.js';
import {box,softBox,merge,disc,cyl} from './Geo.js';
import {VEHICLE_SPECS} from '../../../../shared/mapgen/StreetDressing.js';
const P=(meta,build)=>({meta:{overhang:true,...meta},build});
export const TRAFFIC_PIECES={};
for (const [type,spec] of Object.entries(VEHICLE_SPECS)) {
    if (type==='car') continue;
    TRAFFIC_PIECES[type]=P({group:'vehicle',wheelCount:type==='eighteen_wheeler'?18:spec.axles*2,
        footprint:[spec.length,spec.width],text:'Whole '+type.replaceAll('_',' ')},
        type==='abandoned_car'?abandonedCar:()=>roadVehicle(type,spec));
}
TRAFFIC_PIECES.supply_crates=P({group:'street-cover',footprint:[2,1]},()=>[{slot:'crate',geometry:merge([softBox(.85,.8,.85,.04,1).translate(-.5,.4,0),softBox(.85,.65,.85,.04,1).translate(.5,.325,0)])},{slot:'iron',geometry:merge([box(1.9,.04,.06,0,.72,.35),box(1.9,.04,.06,0,.1,-.35)])}]);
TRAFFIC_PIECES.bike_rack=P({group:'street-cover',footprint:[2,1]},()=>[{slot:'iron',geometry:merge([box(1.85,.06,.55,0,.03),...[-.7,0,.7].flatMap(x=>[box(.04,.75,.04,x,0,-.25),box(.04,.75,.04,x,0,.25),box(.04,.04,.5,x,.72)])])}]);
TRAFFIC_PIECES.utility_cabinet=P({group:'street-cover',footprint:[2,1]},()=>[{slot:'frame',geometry:merge([box(1.85,.9,.75),...[-.4,.4].map(x=>box(.8,.75,.03,x,.08,.39))])},{slot:'lamp',geometry:box(.3,.05,.04,0,.65,.41)}]);
TRAFFIC_PIECES.parcel_locker=P({group:'street-cover',footprint:[2,1]},()=>[{slot:'carpaint',geometry:box(1.85,.92,.75)},{slot:'frame',geometry:merge([box(.04,.9,.04,0,0,.39),... [.3,.6].map(h=>box(1.85,.03,.04,0,h,.39))])}]);
TRAFFIC_PIECES.transit_shelter=P({group:'street-cover',footprint:[3,1]},()=>[{slot:'frame',geometry:merge([box(2.9,.12,.9,0,1.85),...[-1.3,1.3].map(x=>box(.06,1.9,.06,x,0,.35))])},{slot:'glass',geometry:box(2.8,1.6,.04,0,.18,.35)},{slot:'lamp',geometry:box(.65,.35,.06,1.1,1.1,-.3)}]);

TRAFFIC_PIECES.rooftop_ac=P({group:'street-cover',footprint:[2,2]},()=>[{slot:'frame',geometry:box(1.85,1.75,1.85)},{slot:'iron',geometry:merge([box(1.8,.08,1.8,0,1.8),...[-.5,0,.5].map(x=>box(.03,1.3,1.87,x,.3))])}]);

export const CARRIAGE = Object.freeze({ length: 14, width: 4, doors: [2, 3, 6, 7, 10, 11], floor: 1, eave: 3, roof: 3.55 });

export function metroCarriage() {
    const L = CARRIAGE.length, half = L / 2, hw = CARRIAGE.width / 2 - 0.06, F = CARRIAGE.floor, E = CARRIAGE.eave;
    const doorAt = i => CARRIAGE.doors.includes(i);
    const body = [], glass = [], frame = [], stripe = [], seats = [], chrome = [], lamps = [], tails = [], dark = [];
    dark.push(box(L - 0.6, F - 0.5, hw * 2 - 0.5, 0, 0.42));
    for (const x of [-half + 2.2, half - 2.2]) {
        dark.push(box(2.4, 0.42, 2.1, x, 0.05));
        for (const dx of [-0.75, 0.75]) for (const s of [-1, 1]) chrome.push(disc(0.34, 0.1, 10, x + dx, 0.36, s * 0.72));
    }
    for (const side of [-1, 1]) {
        const z = side * hw;
        for (let i = 0; i < L; i++) {
            const x0 = -half + i, xc = x0 + 0.5;
            if (doorAt(i)) {
                const left = !doorAt(i - 1);
                frame.push(box(0.08, E - F, 0.14, left ? x0 + 0.04 : x0 + 0.96, F, z));
                frame.push(box(1, 0.06, 0.06, xc, F, z));
                body.push(box(1, E - F - 2.05, 0.1, xc, F + 2.05, z));
                continue;
            }
            body.push(box(1, 0.62, 0.1, xc, F, z));
            body.push(box(1, E - F - 1.95, 0.1, xc, F + 1.95, z));
            if (i > 0 && i < L - 1) {
                glass.push(box(0.94, 1.3, 0.04, xc, F + 0.64, z));
                frame.push(box(0.06, 1.33, 0.12, x0 + 0.03, F + 0.62, z));
                seats.push(box(1, 0.08, 0.62, xc, F + 0.42, z - side * 0.36));
                seats.push(box(1, 0.55, 0.08, xc, F + 0.48, z - side * 0.06));
                dark.push(box(0.96, 0.42, 0.5, xc, F, z - side * 0.36));
            } else body.push(box(1, 1.33, 0.1, xc, F + 0.62, z));
        }
        stripe.push(box(L - 0.2, 0.16, 0.02, 0, F + 0.5, z + side * 0.06));
        stripe.push(box(L - 0.2, 0.08, 0.02, 0, E - 0.28, z + side * 0.06));
    }
    for (const end of [-1, 1]) {
        const x = end * (half - 0.05), cab = end > 0;
        body.push(box(0.1, 0.62, hw * 2, x, F));
        body.push(box(0.1, E - F - 1.95, hw * 2, x, F + 1.95));
        if (cab) glass.push(box(0.04, 1.3, hw * 2 - 0.5, x + 0.02, F + 0.64));
        else {
            glass.push(box(0.04, 1.2, 0.9, x, F + 0.7, -1.1), box(0.04, 1.2, 0.9, x, F + 0.7, 1.1));
            frame.push(box(0.14, 1.95, 1.1, x, F));
        }
        for (const s of [-1, 1]) (cab ? lamps : tails).push(box(0.05, 0.16, 0.36, x + end * 0.05, F + 0.25, s * 1.2));
        frame.push(box(0.16, 0.24, hw * 2 + 0.06, x + end * 0.06, F - 0.24));
    }
    body.push(box(L, 0.1, hw * 2 + 0.06, 0, E));
    body.push(box(L - 0.3, 0.42, hw * 2 - 0.7, 0, E + 0.1));
    frame.push(box(L - 0.4, 0.12, hw * 2 - 1.2, 0, E + 0.52));
    for (const x of [-4, 0, 4]) frame.push(box(1.6, 0.3, 1.2, x, E + 0.52));
    for (let i = 0; i < L; i++) if (doorAt(i) && !doorAt(i - 1)) for (const z of [-0.5, 0.5]) chrome.push(cyl(0.035, 0.035, E - F, 8, -half + i + 1, F + (E - F) / 2, z));
    for (const z of [-0.95, 0.95]) chrome.push(box(L - 1, 0.04, 0.04, 0, E - 0.35, z));
    return [
        { slot: 'carpaint', geometry: merge(body) }, { slot: 'glass_dark', geometry: merge(glass) },
        { slot: 'frame', geometry: merge(frame) }, { slot: 'sign_blue', geometry: merge(stripe) },
        { slot: 'upholstery', geometry: merge(seats) }, { slot: 'chrome', geometry: merge(chrome) },
        { slot: 'tyre', geometry: merge(dark) }, { slot: 'lamp', geometry: merge(lamps) },
        { slot: 'tail', geometry: merge(tails) }
    ];
}
TRAFFIC_PIECES.metro_carriage = P({ group: 'vehicle', footprint: [CARRIAGE.length, CARRIAGE.width], text: 'Walk-in metro carriage' }, metroCarriage);
