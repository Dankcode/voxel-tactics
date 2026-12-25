import * as THREE from 'three';

export const liquidTime = { value: 0 };
const NOISE = `float lqHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float lqNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lqHash(i), lqHash(i + vec2(1.0, 0.0)), f.x), mix(lqHash(i + vec2(0.0, 1.0)), lqHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float lqWave(vec2 p, float t){ return lqNoise(p * 0.55 + vec2(t * 0.16, t * 0.07)) * 0.6 + lqNoise(p * 1.35 - vec2(t * 0.12, -t * 0.19)) * 0.4; }\n`;
const STYLE = {
    calm: `float line = 1.0 - smoothstep(0.0, 0.05, abs(w - 0.5)); vec3 lq = mix(uTone * 0.62, uTone * 1.18, w) + line * 0.1 * (uTone + 0.25); float shine = uShine * (0.6 + w);`,
    toxic: `vec2 cell = floor(vLiquid * 1.1), at = fract(vLiquid * 1.1) - 0.5; float seed = lqHash(cell), phase = fract(uTime * (0.16 + seed * 0.2) + seed * 7.0), ring = 1.0 - smoothstep(0.0, 0.05, abs(length(at + (vec2(seed, fract(seed * 13.0)) - 0.5) * 0.5) - phase * 0.24));
        vec3 lq = mix(uTone * 0.5, uTone * 1.25, w) + ring * (1.0 - phase) * step(0.45, seed) * (uTone * 0.8 + 0.15); float shine = uShine * (0.5 + w);`,
    oil: `vec3 film = 0.5 + 0.5 * cos(6.2831 * (w * 2.2 + vec3(0.0, 0.33, 0.67))); vec3 lq = uTone * (0.7 + 0.6 * w) + film * 0.045 * smoothstep(0.35, 0.65, w); float shine = 0.0;`,
    molten: `float crust = smoothstep(0.44, 0.6, lqWave(vLiquid * 1.4, uTime * 0.35)); vec3 lq = mix(uTone * (0.8 + 0.5 * w), vec3(0.09, 0.05, 0.045), crust); float shine = uShine * (1.0 - crust);`
};
export function liquid(m, look) {
    const style = STYLE[look.liquid] ? look.liquid : 'calm', tone = new THREE.Color(look.color || '#2f5964'), shine = look.glow ?? 0;
    m.emissive.set('#000000'); m.color.set('#ffffff'); m.depthWrite = false;
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { uTime: liquidTime, uTone: { value: tone }, uShine: { value: shine } });
        shader.vertexShader = `varying vec2 vLiquid;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLiquid = position.xz;')}`;
        shader.fragmentShader = `uniform float uTime, uShine; uniform vec3 uTone; varying vec2 vLiquid; vec3 lqGlow = vec3(0.0);\n${NOISE}${shader.fragmentShader
            .replace('#include <color_fragment>', `#include <color_fragment>\nfloat w = lqWave(vLiquid, uTime); ${STYLE[style]} diffuseColor.rgb *= lq; lqGlow = lq * shine;`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ float e = 0.22, h = lqWave(vLiquid, uTime); normal = normalize(normal + (viewMatrix * vec4(h - lqWave(vLiquid + vec2(e, 0.0), uTime), 0.0, h - lqWave(vLiquid + vec2(0.0, e), uTime), 0.0)).xyz * ${style === 'molten' ? '0.6' : '0.32'}); }`)
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lqGlow;')}`;
    };
    m.customProgramCacheKey = () => `liquid-${style}`;
    return m;
}
