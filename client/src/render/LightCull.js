import * as THREE from 'three';

const chunk = THREE.ShaderChunk.lights_fragment_begin, head = chunk.indexOf('#pragma unroll_loop_start', chunk.indexOf('NUM_POINT_LIGHTS')), tail = chunk.indexOf('#pragma unroll_loop_end', head), CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
export const culled = head > 0 && tail > head && chunk.slice(head, tail).includes(CALL) && chunk.indexOf('NUM_SPOT_LIGHTS') > tail;
if (culled) THREE.ShaderChunk.lights_fragment_begin = `${chunk.slice(0, head)}for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		if ( pointLight.color == vec3( 0.0 ) ) continue;
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) ${CALL}
	}${chunk.slice(tail + '#pragma unroll_loop_end'.length)}`;
