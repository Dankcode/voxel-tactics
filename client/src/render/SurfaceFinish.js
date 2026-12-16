export const CONTINUOUS_SURFACES = new Set(['stone_floor','lawn','grass','forest_floor','soil','sand','snow','gravel','concrete','paving','asphalt','road','cobble','oak_floor','ceramic','carpet','tile_dark','deck','stucco','city_wall','plaster','roof_metal']);
export function surfaceFinish(material, key='concrete', brightness=1, terrain=false) {
    const tiles=['ceramic','tile_dark'].includes(key),wood=['oak_floor','deck'].includes(key);
    const masonry=['stucco','city_wall'].includes(key),vegetation=['lawn','grass','forest_floor'].includes(key);
    const garden = terrain && (vegetation || ['paving','concrete','stone_floor'].includes(key));
    const border = garden ? `
            if (finishNormal.y > .65 && ${vegetation ? 'true' : 'vLawn > .001'}) {
                vec2 uv = fract(finishUv);
                float crown = sin(3.14159*uv.x)*sin(3.14159*uv.y);
                float field = vLawn + (grain-.5)*.09 + (surfaceGrain(finishUv*21.0)-.5)*.05*hiFade
                    + ${vegetation ? '0.33' : '-0.33'}*crown;
                float cover = smoothstep(.38,.52,field);
                float mottling = .80 + macro*.32 + (surfaceGrain(finishUv*46.0)-.5)*.22*hiFade;
                vec3 meadow = mix(vec3(.115,.224,.086), vec3(.27,.385,.146), macro)*mottling;
                diffuseColor.rgb = mix(vec3(.49,.51,.48),meadow,cover)*vColor.rgb;
            }` : '';
    const detail=tiles?`
            float fleck=surfaceGrain(finishUv*28.0);
            float terrazzo=smoothstep(0.70,0.95,fleck)*hiFade;
            diffuseColor.rgb *= 0.92+macro*0.09+fleck*0.06+terrazzo*0.14;`
        :wood?`
            vec2 plankP=vec2(finishUv.x*3.0,finishUv.y*0.6);
            float woodGrain=surfaceGrain(vec2(finishUv.x*45.0,finishUv.y*2.0));
            float seam=1.0-smoothstep(0.012,0.025+fwidth(plankP.x),min(fract(plankP.x),1.0-fract(plankP.x)));
            float boardTone=surfaceHash(vec2(floor(plankP.x),floor(plankP.y)));
            diffuseColor.rgb *= 0.84+woodGrain*0.15+boardTone*0.12;
            diffuseColor.rgb *= 1.0-seam*0.22;`
        :key==='paving'?`
            vec2 panel=finishUv*vec2(0.19,0.24);
            vec2 edge=min(fract(panel),1.0-fract(panel));
            float seam=1.0-smoothstep(0.004,0.005+max(fwidth(panel.x),fwidth(panel.y)),min(edge.x,edge.y));
            float slab=surfaceHash(floor(panel));
            float edgeWear=smoothstep(0.68,0.95,surfaceGrain(finishUv*2.9));
            diffuseColor.rgb *= 0.94+slab*0.045+macro*0.08;
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.84,0.85,0.83),edgeWear*0.14*hiFade);
            diffuseColor.rgb *= 1.0-seam*0.045;`
        :key==='cobble'?`
            float row=floor(finishUv.y*1.4);
            vec2 stoneUv=vec2(finishUv.x*1.1+mod(row,2.0)*0.5+surfaceGrain(finishUv*1.3)*0.12,finishUv.y*1.4);
            vec2 cEdge=min(fract(stoneUv),1.0-fract(stoneUv));
            float mortar=1.0-smoothstep(0.03,0.09+max(fwidth(stoneUv.x),fwidth(stoneUv.y)),min(cEdge.x,cEdge.y));
            float stoneTone=surfaceHash(floor(stoneUv));
            diffuseColor.rgb *= (0.86+stoneTone*0.16+macro*0.10)*(1.0-mortar*0.16);`
        :key==='gravel'||key==='soil'?`
            float pebble=surfaceGrain(finishUv*14.0)*0.55+surfaceGrain(finishUv*33.0)*0.45;
            float patchTone=smoothstep(0.45,0.82,macro);
            diffuseColor.rgb *= 0.80+macro*0.22+pebble*0.16*hiFade;
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.92,0.89,0.85),patchTone*0.18);`
        :key==='sand'?`
            float dune=sin(finishUv.x*0.9+finishUv.y*0.4+surfaceGrain(finishUv*0.35)*3.2)*0.5+0.5;
            float sparkle=smoothstep(0.75,0.96,surfaceGrain(finishUv*29.0))*hiFade;
            diffuseColor.rgb *= 0.86+dune*0.10+macro*0.10+sparkle*0.06;`
        :key==='snow'?`
            float drift=surfaceGrain(finishUv*0.42)*0.6+surfaceGrain(finishUv*1.2)*0.4;
            float glint=smoothstep(0.82,0.98,surfaceGrain(finishUv*24.0))*hiFade;
            diffuseColor.rgb *= 0.90+drift*0.09+glint*0.07;`
        :key==='road'?`
            float grit=surfaceGrain(finishUv*19.0);
            float track=smoothstep(0.55,0.85,surfaceGrain(finishUv*0.28));
            diffuseColor.rgb *= 0.84+macro*0.16+grit*0.12*hiFade;
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.9,0.87,0.82),track*0.16);`
        :key==='roof_metal'?`
            float rib=abs(sin(finishUv.x*10.47));
            diffuseColor.rgb *= 0.84+macro*0.12+rib*0.14;`
        :key==='concrete'?`
            float pores=smoothstep(0.82,0.98,surfaceGrain(finishUv*31.0));
            diffuseColor.rgb *= 0.91+macro*0.16-pores*0.08*hiFade;`
        :key==='asphalt'?`
            float aggregate=surfaceGrain(finishUv*42.0);
            float repair=smoothstep(0.73,0.81,surfaceGrain(finishUv*0.17));
            float crack=smoothstep(0.975,0.995,surfaceGrain(finishUv*vec2(1.3,5.0)));
            float oil=smoothstep(0.67,0.88,surfaceGrain(finishUv*0.32+vec2(7.1)));
            diffuseColor.rgb *= 0.80+aggregate*0.20*hiFade+macro*0.14;
            diffuseColor.rgb *= 1.0-repair*0.08-crack*0.08*hiFade-oil*0.13;`
        :masonry?`
            float trowel=surfaceGrain(finishUv*1.7)*0.6+surfaceGrain(finishUv*8.0)*0.4*hiFade;
            float streak=surfaceGrain(vec2(finishUv.x*5.0,finishUv.y*0.12));
            float weather=smoothstep(0.54,0.88,streak)*0.10;
            diffuseColor.rgb *= 0.85+trowel*0.22+macro*0.12-weather;`
        :key==='plaster'?`
            float roller=surfaceGrain(finishUv*18.0)*0.045*hiFade;
            float verticalSide=1.0-step(0.5,abs(finishNormal.y));
            float wainscot=smoothstep(0.18,0.22,fract(vFinishWorld.y/3.0));
            diffuseColor.rgb *= (0.94+roller)*mix(1.0,mix(0.89,1.03,wainscot),verticalSide);`
        :vegetation?`
            float blades=surfaceGrain(finishUv*37.0);
            diffuseColor.rgb *= 0.78+macro*0.28+blades*0.14*hiFade;
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.05,1.02,0.82),smoothstep(0.63,0.9,macro)*0.24);`
        :key==='carpet'?`
            float fibre=surfaceGrain(finishUv*55.0);
            diffuseColor.rgb *= 0.88+macro*0.12+fibre*0.10*hiFade;`:'';
    const previous=material.onBeforeCompile;
    material.onBeforeCompile=shader=>{
        previous(shader);
        if (garden) {
            shader.vertexShader = 'attribute float aLawn; varying float vLawn;\n' +
                shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLawn = aLawn;');
            shader.fragmentShader = 'varying float vLawn;\n' + shader.fragmentShader;
        }
        shader.vertexShader = 'varying vec3 vFinishWorld;\nvarying vec3 vFinishNormal;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
            vec4 finishP=vec4(transformed,1.0);
            vec3 finishN=normal;
            #ifdef USE_INSTANCING
                finishP=instanceMatrix*finishP;
                finishN=mat3(instanceMatrix)*finishN;
            #endif
            vFinishWorld=(modelMatrix*finishP).xyz;
            vFinishNormal=normalize(mat3(modelMatrix)*finishN);`);
        shader.fragmentShader = 'varying vec3 vFinishWorld;\nvarying vec3 vFinishNormal;\n' + shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>', `#include <common>
            float surfaceHash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
            float surfaceGrain(vec2 p) {
                vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
                return mix(mix(surfaceHash(i),surfaceHash(i+vec2(1,0)),f.x),mix(surfaceHash(i+vec2(0,1)),surfaceHash(i+vec2(1,1)),f.x),f.y);
            }`).replace('#include <color_fragment>', `#include <color_fragment>
            vec3 finishNormal=normalize(vFinishNormal);
            vec2 finishUv=abs(finishNormal.y)>0.65?vFinishWorld.xz:(abs(finishNormal.x)>abs(finishNormal.z)?vFinishWorld.zy:vFinishWorld.xy);
            float hiFade=1.0-smoothstep(0.035,0.18,max(length(dFdx(finishUv)),length(dFdy(finishUv))));
            float macro=surfaceGrain(finishUv*0.23)*0.7+surfaceGrain(finishUv*0.71)*0.3;
            float grain=surfaceGrain(finishUv*3.17);
            diffuseColor.rgb *= ${brightness.toFixed(3)} * (0.96 + grain*0.08*hiFade);
            ${detail}
            ${border}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            float finishMicro=(grain-0.5)*0.05*hiFade;
            roughnessFactor=clamp(roughnessFactor+(macro-0.5)*0.12+finishMicro,0.18,1.0);`);
    };
    material.customProgramCacheKey=()=> 'continuous-surface-v7-'+garden+'-'+key+'-'+brightness;
}
