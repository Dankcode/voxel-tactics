import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export function lensPass() {
    const pass = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1.6 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uAspect; varying vec2 vUv;
            float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            void main(){ vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0); float r2 = dot(p, p), edge = r2 / (0.25 * uAspect * uAspect + 0.25);
            float k = (1.0 + 0.34 * r2) / (1.0 + 0.34 * (0.25 * uAspect * uAspect + 0.25)); vec2 q = p * k / vec2(uAspect, 1.0), spread = q * 0.0055 * edge;
            vec3 c = vec3(texture2D(tDiffuse, 0.5 + q + spread).r, texture2D(tDiffuse, 0.5 + q).g, texture2D(tDiffuse, 0.5 + q - spread).b);
            float grey = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(grey), c, 0.8); c = (c * 1.22 - 0.5) * 1.06 + 0.5 + vec3(0.004, 0.012, 0.004);
            float f = floor(uTime * 24.0); c += (hash(gl_FragCoord.xy + f * 17.0) - 0.5) * (0.07 - 0.04 * grey);
            c *= 1.0 - 0.012 * step(0.5, fract(gl_FragCoord.y * 0.25));
            c *= 1.0 - smoothstep(0.42, 1.08, edge) * 0.72;
            gl_FragColor = vec4(c, 1.0); }`
    });
    pass.enabled = false;
    return pass;
}
