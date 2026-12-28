import * as THREE from 'three';
import { CLOCK } from './Holo.js';
import { TINT } from '../ui/Palette.js';

export const ZONE_EDGE = 0.11;

export function zoneMaterial({ clipping = null, ghost = false } = {}) {
    return new THREE.ShaderMaterial({
        uniforms: { uTime: CLOCK, uHover: { value: new THREE.Vector4(0, 0, 0, 0) }, uEdge: { value: ZONE_EDGE }, uStrong: { value: ghost ? 0.45 : 1 }, uNear: TINT.near, uFar: TINT.far },
        vertexShader: `attribute vec2 aReach; varying vec2 vReach; varying vec3 vWorld;
            #include <clipping_planes_pars_vertex>
            void main(){ vReach = aReach; vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
            #include <clipping_planes_vertex>
            }`,
        fragmentShader: `uniform float uTime; uniform vec4 uHover; uniform float uEdge; uniform float uStrong; uniform vec3 uNear; uniform vec3 uFar; varying vec2 vReach; varying vec3 vWorld;
            #include <clipping_planes_pars_fragment>
            float rim(float d, float w, float f){ return smoothstep(-f, f, d) * (1.0 - smoothstep(w - f, w + f, d)); }
            void main(){
            #include <clipping_planes_fragment>
            float a = vReach.x, b = vReach.y, f = clamp(fwidth(a) + fwidth(b), 0.004, 0.05) * 0.7;
            float inside = smoothstep(-f, f, a), first = inside * smoothstep(-f, f, b), second = inside - first;
            float wave = pow(0.5 + 0.5 * sin((vWorld.x + vWorld.z) * 0.5 - uTime * 1.2), 6.0);
            float da = max(0.0, min(a, b)), glowA = first * pow(clamp(1.0 - da / 1.15, 0.0, 1.0), 2.2), glowB = second * pow(clamp(1.0 - a / 1.15, 0.0, 1.0), 2.2);
            float lineA = first * rim(min(a, b), uEdge, f), lineB = second * rim(a, uEdge * 0.85, f);
            float gap = length(vWorld.xz - uHover.xy), pool = uHover.w * (1.0 - smoothstep(0.7, 1.3, abs(vWorld.y - uHover.z))) * exp(-gap * gap * 1.6);
            float alpha = first * 0.07 + second * 0.035 + glowA * 0.34 + glowB * 0.3 + pool * inside * 0.45;
            alpha = max(alpha, max(lineA * (0.85 + 0.15 * wave), lineB * (0.85 + 0.15 * wave)));
            vec3 c = mix(uFar, uNear, first / max(inside, 0.001)); c = mix(c, vec3(1.0), clamp((lineA + lineB) * (0.1 + 0.3 * wave) + pool * 0.3, 0.0, 1.0));
            float dark = 0.34 * (1.0 - smoothstep(0.0, 0.13, -a)) * step(a, 0.0) + 0.22 * (first * rim(min(a, b) - uEdge, 0.06, 0.03) + second * rim(a - uEdge * 0.85, 0.06, 0.03));
            float whole = alpha + dark * (1.0 - alpha);
            if (whole < 0.004) discard;
            gl_FragColor = vec4(c * alpha / whole, min(1.0, whole) * uStrong);
            #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, depthTest: !ghost, side: THREE.DoubleSide, toneMapped: false, clipping: !ghost && !!clipping, clippingPlanes: ghost ? null : clipping || null,
        polygonOffset: !ghost, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
}
