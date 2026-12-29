import m0 from './crossroads.json.js';
import m1 from './dust-motel.json.js';
import m2 from './rust-harbour.json.js';

export const SPLAT_MAPS = Object.freeze([m0, m1, m2].map(text => JSON.parse(text)));
