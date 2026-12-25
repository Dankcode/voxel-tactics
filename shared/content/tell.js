const pc = k => `${Math.round(Math.abs(k - 1) * 100)}%`, num = v => String(+Math.abs(v).toFixed(2));
const MUL = {
    damage: k => [k > 1, `${pc(k)} ${k > 1 ? 'more' : 'less'} damage`], spread: k => [k < 1, `${pc(k)} ${k < 1 ? 'steadier' : 'wilder'} aim`], range: k => [k > 1, `${pc(k)} ${k > 1 ? 'more' : 'less'} range`],
    noise: k => [k < 1, `${pc(k)} ${k < 1 ? 'quieter' : 'louder'}`], ammo: k => [k > 1, k === 2 ? 'holds twice as much' : `holds ${pc(k)} ${k > 1 ? 'more' : 'less'}`], voxel: k => [k > 1, `${k === 2 ? 'twice' : `${k} times`} the damage to cover`],
    'recoil.climb': k => [k < 1, `kicks ${pc(k)} ${k < 1 ? 'less' : 'harder'}`]
};
const ADD = {
    damage: n => [n > 0, `${num(n)} ${n > 0 ? 'more' : 'less'} damage`], pierce: n => [n > 0, `goes through ${num(n)} ${n > 0 ? 'more' : 'less'} armour`], shred: n => [n > 0, `tears off ${num(n)} more armour`], knockback: n => [n > 0, `knocks people ${num(n)} squares further`],
    ap: n => [n < 0, `costs ${num(n)} action point ${n < 0 ? 'less, never below 1' : 'more'}`], reloadAp: n => [n < 0, `reloading costs ${num(n)} ${n < 0 ? 'less' : 'more'}`],
    watchReach: n => [n > 0, `overwatch ${num(n)} squares ${n > 0 ? 'further' : 'shorter'}`], watchWide: n => [n > 0, `overwatch ${num(n)}° ${n > 0 ? 'wider' : 'narrower'}`], move: n => [n > 0, `${num(n)} ${n > 0 ? 'faster' : 'slower'}`], weight: n => [n < 0, `${num(n)} kg ${n < 0 ? 'lighter' : 'heavier'}`]
};
const PERK = {
    seen: k => [k < 1, `enemies notice you ${k < 1 ? 'later' : 'sooner'}`], lamp: () => [true, 'darkness does not spoil your aim']
};
const SET = {
    thermal: () => [true, 'aims through smoke and darkness'], hidden: () => [true, 'enemies who hear the shot cannot tell where it came from'], slug: () => [true, 'one heavy hit instead of pellets'],
    element: v => [true, v === 'pyro' ? 'sets people and floors alight' : 'chills, and freezes anyone wet'], noise: () => [true, 'makes no noise'], pierce: () => [false, 'no longer goes through armour'], watchSpread: k => [true, `overwatch shots ${pc(k)} steadier`]
};
const upper = s => s.charAt(0).toUpperCase() + s.slice(1);

export function tellPart({ stats = {}, perk = {} }) {
    const all = [];
    const say = (table, obj) => { for (const [k, v] of Object.entries(obj || {})) if (table[k]) all.push(table[k](v)); };
    say(SET, stats.set);
    if (stats.near) all.push([stats.near.k < 1, `${pc(stats.near.k)} ${stats.near.k < 1 ? 'steadier' : 'wilder'} within ${stats.near.within} squares`]);
    if (stats.far) all.push([stats.far.k < 1, `${pc(stats.far.k)} ${stats.far.k < 1 ? 'steadier' : 'wilder'} beyond ${stats.far.beyond} squares`]);
    if (stats.still) all.push([true, `${pc(stats.still)} steadier if you have not moved this turn`]);
    say(MUL, stats.mul); say(ADD, stats.add); say(PERK, perk);
    return { gain: upper(all.filter(([good]) => good).map(([, s]) => s).join(', ')), cost: upper(all.filter(([good]) => !good).map(([, s]) => s).join(', ')) };
}
