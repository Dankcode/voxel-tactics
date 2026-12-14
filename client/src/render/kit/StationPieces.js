import { box, cyl, merge } from './Geo.js';

const piece = build => ({ meta: {group: 'station'}, build });
const part = (slot,...shapes) => ({slot,geometry:shapes.length === 1 ? shapes[0] : merge(shapes)});
const pair = fn => [-1,1].map(fn);

export const STATION_PIECES = {
    metro_edge: piece(() => [
        part('steel_yellow',box(2,.016,.16,0,.002,.13)),
        part('frame_white',box(2,.025,.1,0,.002,.44)),
        part('accent',...Array.from({length:16},(_,i)=>box(.035,.015,.095,i/8-.935,.018,.13)))
    ]),
    metro_strip: piece(() => [
        part('frame',box(2.7,.1,.23,0,-.07)),
        part('lamp_cool',box(2.6,.025,.18,0,-.09))
    ]),
    metro_seat: piece(() => [
        part('chrome',box(.98,.06,.19,0,.27),...pair(x=>box(.075,.29,.23,x*.31)),...pair(x=>box(.06,.25,.38,x*.41,.33))),
        part('sign_blue',box(.76,.085,.54,0,.33),box(.76,.39,.07,0,.395,-.23)),
        part('frame_white',box(.76,.04,.07,0,.78,-.23))
    ]),
    metro_gate: piece(() => [
        part('chrome',box(.31,.8,.66),...pair(z=>cyl(.155,.155,.8,12,0,0,z*.33))),
        part('frame',box(.32,.065,.99,0,.8)),
        part('sign_green',box(.22,.065,.18,0,.86,.33),box(.15,.18,.03,0,.54,.49)),
        part('glass',...pair(x=>box(.18,.53,.04,x*.245,.24))),
        part('lamp_cool',box(.12,.015,.055,0,.93,.33))
    ]),
    metro_ticket: piece(() => [
        part('frame',box(.85,1.44,.56),box(.78,.16,.12,0,.42,.31)),
        part('sign_blue',box(.87,.18,.59,0,1.28),box(.85,.32,.035,0,.1,.29)),
        part('lamp_cool',box(.53,.05,.02,0,1.345,.3)),
        part('screen',box(.6,.48,.05,-.05,.7,.29),box(.32,.045,.04,0,.48,.36)),
        part('lab_light',box(.48,.05,.01,-.07,1,.32),box(.27,.03,.01,-.17,.9,.32)),
        part('steel_yellow',box(.11,.12,.045,.32,.72,.31))
    ]),
    metro_counter: piece(() => [
        part('frame',box(.96,.76,.58)),
        part('frame_white',box(1,.08,.74,0,.76)),
        part('sign_blue',box(.96,.18,.035,0,.52,.29)),
        part('screen',box(.4,.28,.06,0,.84)),
        part('chrome',box(.48,.04,.24,0,.84,.19))
    ])
};
