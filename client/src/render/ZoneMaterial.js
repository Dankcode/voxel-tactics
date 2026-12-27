import * as THREE from 'three';
import { CLOCK } from './Holo.js';

export const ZONE_EDGE = 0.1, ZONE_ROUND = 0.34;

export function zoneMaterial({ clipping = null, ghost = false } = {}) {
    return new THREE.ShaderMaterial({
        uniforms: { uTime: CLOCK, uHover: { value: new THREE.Vector4(0, 0, 0, 0) }, uEdge: { value: ZONE_EDGE }, uRound: { value: ZONE_ROUND }, uStrong: { value: ghost ? 0.5 : 1 } },
        vertexShader: `attribute vec4 aTint; attribute vec2 aCell; attribute vec4 aOpen; attribute vec4 aCorner; attribute float aPlain;
            varying vec4 vTint; varying vec2 vCell; varying vec4 vOpen; varying vec4 vCorner; varying float vPlain; varying vec3 vWorld;
            #include <clipping_planes_pars_vertex>
            void main(){ vTint = aTint; vCell = aCell; vOpen = aOpen; vCorner = aCorner; vPlain = aPlain; vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
            #include <clipping_planes_vertex>
            }`,
        fragmentShader: `uniform float uTime; uniform vec4 uHover; uniform float uEdge; uniform float uRound; uniform float uStrong;
            varying vec4 vTint; varying vec2 vCell; varying vec4 vOpen; varying vec4 vCorner; varying float vPlain; varying vec3 vWorld;
            #include <clipping_planes_pars_fragment>
            float turn(float a, float b, vec2 q, float d){ return a * b > 0.5 && q.x < uRound && q.y < uRound ? uRound - length(uRound - q) : d; }
            void main(){
            #include <clipping_planes_fragment>
            if (vPlain > 0.5) { gl_FragColor = vec4(vTint.rgb, vTint.a * uStrong);
            } else {
            vec2 p = vCell, r = 1.0 - p; float d = 2.0;
            if (vOpen.x > 0.5) d = min(d, p.y); if (vOpen.y > 0.5) d = min(d, r.y); if (vOpen.z > 0.5) d = min(d, p.x); if (vOpen.w > 0.5) d = min(d, r.x);
            if (vCorner.x > 0.5) d = min(d, length(p)); if (vCorner.y > 0.5) d = min(d, length(vec2(r.x, p.y))); if (vCorner.z > 0.5) d = min(d, length(vec2(p.x, r.y))); if (vCorner.w > 0.5) d = min(d, length(r));
            d = turn(vOpen.x, vOpen.z, p, d); d = turn(vOpen.x, vOpen.w, vec2(r.x, p.y), d); d = turn(vOpen.y, vOpen.z, vec2(p.x, r.y), d); d = turn(vOpen.y, vOpen.w, r, d);
            float f = max(0.004, min(0.06, fwidth(vCell.x) + fwidth(vCell.y))) * 0.6;
            float inside = smoothstep(-f, f, d), line = inside * (1.0 - smoothstep(uEdge - f, uEdge + f, d));
            float glow = inside * pow(clamp(1.0 - d / 0.98, 0.0, 1.0), 2.4);
            float wave = pow(0.5 + 0.5 * sin((vWorld.x + vWorld.z) * 0.55 - uTime * 1.3), 6.0);
            float gap = length(vWorld.xz - uHover.xy), near = uHover.w * (1.0 - smoothstep(0.7, 1.3, abs(vWorld.y - uHover.z)));
            float pool = near * exp(-gap * gap * 1.9);
            vec2 q = min(p, r); float tick = (1.0 - smoothstep(0.012, 0.012 + f, min(q.x, q.y))) * (1.0 - smoothstep(0.07, 0.1, max(q.x, q.y)));
            float a = inside * vTint.a + glow * (0.4 + 0.12 * wave) + pool * inside * 0.6 + tick * inside * 0.16;
            a = max(a, line * (0.86 + 0.14 * wave));
            vec3 c = mix(vTint.rgb, vec3(1.0), clamp(line * (0.14 + 0.3 * wave) + pool * 0.3, 0.0, 1.0));
            if (a < 0.004) discard;
            gl_FragColor = vec4(c, min(1.0, a) * uStrong);
            }
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, depthTest: !ghost, side: THREE.DoubleSide, toneMapped: false, clipping: !ghost && !!clipping, clippingPlanes: ghost ? null : clipping || null,
        polygonOffset: !ghost, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
}
