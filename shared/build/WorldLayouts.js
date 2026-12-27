import { HALLS } from './Halls.js';
import { HEIGHTS } from './Heights.js';
import { TOWNS } from './Towns.js';
import { COMPLEXES } from './Complexes.js';
import { mallHall } from './StorySites.js';
import { goal } from './LayoutKit.js';
import { REPUBLIC } from './Republic.js';
import { SHAPES } from './Shapes.js';

export const LAYOUTS = Object.freeze({ ...HEIGHTS, ...TOWNS, ...HALLS, ...COMPLEXES, ...REPUBLIC, ...SHAPES, arcade: { ...mallHall, grow: null, make: (s, w) => mallHall.make(s, w, { goal }) } });
