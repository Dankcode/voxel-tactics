const REACH = 1.7;
export function barrelPoint(view, muzzle, to) {
    const g = view?.getMuzzleWorldPos?.();
    if (!g || Math.hypot(g.x - muzzle.x, g.y - muzzle.y, g.h - muzzle.h) > REACH) return muzzle;
    return (to.x - g.x) * (to.x - muzzle.x) + (to.y - g.y) * (to.y - muzzle.y) + (to.h - g.h) * (to.h - muzzle.h) > 0.01 ? g : muzzle;
}

export const GUN_SIDE = 0.09, SHIFT = 0.44;
export function stanceSpot(muzzle, cell, aim) {
    const at = muzzle?.step || cell, spot = { x: at.x, y: at.y, z: at.z ?? cell.z, ...(at.via ? { via: at.via } : {}) };
    let ox = muzzle.x - at.x - 0.5, oy = muzzle.y - at.y - 0.5;
    if (muzzle.lean === 'over' || Math.hypot(ox, oy) < 0.03) return spot;
    const dx = aim.x - muzzle.x, dy = aim.y - muzzle.y, l = Math.hypot(dx, dy) || 1; ox += dy / l * GUN_SIDE; oy -= dx / l * GUN_SIDE;
    const far = Math.hypot(ox, oy), k = far > SHIFT ? SHIFT / far : 1;
    return { ...spot, x: spot.x + ox * k, y: spot.y + oy * k };
}
