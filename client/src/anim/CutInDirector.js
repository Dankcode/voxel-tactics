import * as THREE from 'three';
import { SpriteWeapon, sortedSpriteLayers, spriteLayerOrder } from './SpriteWeapon.js';
import { WorldAimSprite, worldAimSide } from './WorldAimSprite.js';
import { PRESETS } from './CutInTimeline.js';
import { loadCharacterCutin } from '../units/UnitView.js';
import { projectedSpreadRadius } from '../ui/AimReticle.js';

export const CUTIN_MODES = ['always'];

export const DEFAULT_MUZZLE = [0.98, 0.35];

export const BAR_SHARE = 0.11;

export function backshotPlacement(cutin, aim, view, { bars = BAR_SHARE, scale = 1, fit = true } = {}) {
    const [u, v] = cutin.muzzle || DEFAULT_MUZZLE;
    const aspect = (cutin.width || 512) / (cutin.height || 768);
    if(cutin.staticPose){
        const availableHeight=view.height*(1-bars);
        const height=Math.min((cutin.screenHeight||1)*Math.min(view.height,view.width/aspect)*scale,availableHeight);
        return {left:0,top:availableHeight-height,width:height*aspect,height,origin:'0% 100%'};
    }
    if (cutin.crosshair) {

        const [cx, cy] = cutin.crosshair, x = cutin.mirror ? 1 - cx : cx;
        const height = (cutin.screenHeight || 1) * view.height * scale, width = height * aspect;
        return { left: aim.x - x * width, top: aim.y - cy * height, width, height, origin: `${(x * 100).toFixed(1)}% ${(cy * 100).toFixed(1)}%` };
    }
    const floorY = view.height * (1 - bars);
    let height = (cutin.screenHeight || 0.6) * view.height * scale;
    if (fit && v < 1) height = Math.max(height, (floorY - aim.y) / (1 - v));
    height = Math.min(height, view.height * 0.9);
    const width = height * aspect;

    if (cutin.cropEdges?.includes('left')) return { left: cutin.mirror ? view.width - width : 0,
        top: floorY - height, width, height, origin: `${u * 100}% ${v * 100}%` };
    return { left: aim.x - u * width, top: aim.y - v * height, width, height, origin: `${(u * 100).toFixed(1)}% ${(v * 100).toFixed(1)}%` };
}

export function sideCutin(cutin, shoulder = 'right') {
    const v = shoulder === 'left' ? cutin.variants?.left : null;
    return v ? { ...cutin, ...v, variants: undefined } : cutin;
}

export function projectToScreen(camera, point, view) {
    const p = point.clone().project(camera);
    return { x: (p.x + 1) * view.width / 2, y: (1 - p.y) * view.height / 2, behind: p.z > 1 };
}
function paintFigure(fig, art) {
    const content = document.createElement('div'); content.className = 'sprite-content';
    if (art.cutin.mirror) content.classList.add('sprite-mirrored');
    for (const layer of sortedSpriteLayers(art.cutin.layers)) {
        if (!layer.image || layer.blend) continue;
        const img = document.createElement('img'); img.src = art.base + layer.image; img.draggable = false;
        img.style.zIndex = String(spriteLayerOrder(layer));
        if (layer.bone) img.dataset.bone = layer.bone;
        content.appendChild(img);
    }
    fig.appendChild(content); return content;
}
const viewport = () => ({ width: globalThis.innerWidth || 1280, height: globalThis.innerHeight || 720 });

export class CutInDirector {
    constructor(root, cameraDirector) {
        this.root = root; this.cameraDirector = cameraDirector;
        this.mode = 'always';
        this.current = null;
        this.aiming = null;
        this.shownThisTurn = new Set();
        this.root.addEventListener('click', () => this.skip());
    }
    newTurn() { this.shownThisTurn.clear(); }

    async beginAim() { this.endAim(); }
    tracerOrigin(fallback) { return fallback; }
    placeAim() {}
    endAim() {
        this.aiming?.world?.dispose?.();this.aiming?.weapon?.dispose?.();this.aiming?.figure?.remove?.();this.aiming=null;
        if(!this.current)this.cameraDirector.hidden=new Set();
    }
    skip() { if (this.current) this.current.t = this.current.timeline.duration; }

    async play() {}
}
