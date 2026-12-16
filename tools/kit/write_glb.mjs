export function writeGlb(pieces) {
    const chunks = [], bufferViews = [], accessors = [], meshes = [], nodes = [], materials = [], matIndex = new Map();
    let offset = 0;
    const push = (typed, target, byteStride) => {
        const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
        const pad = (4 - (bytes.length % 4)) % 4;
        chunks.push(bytes, Buffer.alloc(pad));
        bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}), ...(byteStride ? { byteStride } : {}) });
        offset += bytes.length + pad;
        return bufferViews.length - 1;
    };
    const material = slot => {
        if (!matIndex.has(slot)) { matIndex.set(slot, materials.length); materials.push({ name: slot, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.8, 0.8, 1], metallicFactor: 0, roughnessFactor: 0.9 } }); }
        return matIndex.get(slot);
    };
    const meshByKey = new Map();
    const turnY = (pos, nor, k) => {
        const p = new Float32Array(pos), n = new Float32Array(nor);
        for (let t = 0; t < k; t++) for (const a of [p, n]) for (let i = 0; i < a.length; i += 3) { const x = a[i], z = a[i + 2]; a[i] = z; a[i + 2] = -x; }
        return [p, n];
    };
    const keyOf = prims => prims.map(({ slot, pos, nor, uv, idx }) => {
        let h = 2166136261;
        const mix = v => { h ^= v; h = Math.imul(h, 16777619) >>> 0; };
        for (const a of [pos, nor, uv]) for (let i = 0; i < a.length; i++) mix(Math.round(a[i] * 4096) | 0);
        for (let i = 0; i < idx.length; i++) mix(idx[i]);
        return `${slot}:${pos.length}:${idx.length}:${h}`;
    }).join('|');
    for (const [id, parts] of pieces) {
        const prims = parts.map(({ slot, geometry }) => {
            const g = geometry.index ? geometry : indexify(geometry);
            const pos = new Float32Array(g.attributes.position.array), nor = new Float32Array(g.attributes.normal.array);
            const uv = g.attributes.uv ? new Float32Array(g.attributes.uv.array) : new Float32Array(pos.length / 3 * 2);
            return { slot, ...weld(pos, nor, uv, g.index.array) };
        });
        let shared = null;
        for (let k = 0; k < 4 && !shared; k++) {
            const rot = k ? prims.map(p => { const [pos, nor] = turnY(p.pos, p.nor, k); return { ...p, pos, nor }; }) : prims;
            const hit = meshByKey.get(keyOf(rot));
            if (hit != null) shared = { mesh: hit, k };
        }
        if (shared) {
            const ang = shared.k * Math.PI / 2;
            nodes.push({ name: id, mesh: shared.mesh, ...(shared.k ? { rotation: [0, Math.sin(-ang / 2), 0, Math.cos(-ang / 2)] } : {}) });
            continue;
        }
        const primitives = [];
        for (const { slot, pos, nor, uv, idx: rawIdx } of prims) {
            const n = pos.length / 3, idx = n < 65536 ? new Uint16Array(rawIdx) : new Uint32Array(rawIdx);
            const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
            for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
            const a = () => accessors.length;
            const pa = a(); accessors.push({ bufferView: push(pos, 34962), componentType: 5126, count: n, type: 'VEC3', min, max });
            const qn = new Int8Array(n * 4);
            for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) qn[v * 4 + c] = Math.max(-127, Math.min(127, Math.round(nor[v * 3 + c] * 127)));
            const na = a(); accessors.push({ bufferView: push(qn, 34962, 4), componentType: 5120, normalized: true, count: n, type: 'VEC3' });
            const ua = a(); accessors.push({ bufferView: push(uv, 34962), componentType: 5126, count: uv.length / 2, type: 'VEC2' });
            const ia = a(); accessors.push({ bufferView: push(idx, 34963), componentType: idx instanceof Uint16Array ? 5123 : 5125, count: idx.length, type: 'SCALAR' });
            primitives.push({ attributes: { POSITION: pa, NORMAL: na, TEXCOORD_0: ua }, indices: ia, material: material(slot) });
        }
        meshes.push({ name: id, primitives });
        meshByKey.set(keyOf(prims), meshes.length - 1);
        nodes.push({ name: id, mesh: meshes.length - 1 });
    }
    const bin = Buffer.concat(chunks);
    const json = { asset: { version: '2.0', generator: 'voxel-tactics bake_tileset' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }],
        nodes, meshes, materials, accessors, bufferViews, buffers: [{ byteLength: bin.length }] };
    let jsonBuf = Buffer.from(JSON.stringify(json));
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
    const header = Buffer.alloc(12); header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    return Buffer.concat([header, jh, jsonBuf, bh, bin]);
}
function indexify(g) {
    const n = g.attributes.position.count, idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    g.setIndex(Array.from(idx));
    return g;
}

function weld(pos, nor, uv, idx) {
    const map = new Map(), P = [], N = [], U = [], out = new Uint32Array(idx.length);
    const r = v => Math.round(v * 1e5);
    for (let t = 0; t < idx.length; t++) {
        const i = idx[t], key = `${r(pos[i * 3])},${r(pos[i * 3 + 1])},${r(pos[i * 3 + 2])},${r(nor[i * 3])},${r(nor[i * 3 + 1])},${r(nor[i * 3 + 2])},${r(uv[i * 2])},${r(uv[i * 2 + 1])}`;
        let j = map.get(key);
        if (j === undefined) { j = P.length / 3; map.set(key, j); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); U.push(uv[i * 2], uv[i * 2 + 1]); }
        out[t] = j;
    }
    return { pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(U), idx: out };
}
