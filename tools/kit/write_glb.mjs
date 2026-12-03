export function writeGlb(pieces) {
    const chunks = [], bufferViews = [], accessors = [], meshes = [], nodes = [], materials = [], matIndex = new Map();
    let offset = 0;
    const push = (typed, target) => {
        const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
        const pad = (4 - (bytes.length % 4)) % 4;
        chunks.push(bytes, Buffer.alloc(pad));
        bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) });
        offset += bytes.length + pad;
        return bufferViews.length - 1;
    };
    const material = slot => {
        if (!matIndex.has(slot)) { matIndex.set(slot, materials.length); materials.push({ name: slot, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.8, 0.8, 1], metallicFactor: 0, roughnessFactor: 0.9 } }); }
        return matIndex.get(slot);
    };
    for (const [id, parts] of pieces) {
        const primitives = [];
        for (const { slot, geometry } of parts) {
            const g = geometry.index ? geometry : indexify(geometry);
            const pos = new Float32Array(g.attributes.position.array), nor = new Float32Array(g.attributes.normal.array);
            const uv = g.attributes.uv ? new Float32Array(g.attributes.uv.array) : new Float32Array(pos.length / 3 * 2);
            const idx = new Uint32Array(g.index.array);
            const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
            for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
            const a = name => accessors.length;
            const pa = a(); accessors.push({ bufferView: push(pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max });
            const na = a(); accessors.push({ bufferView: push(nor, 34962), componentType: 5126, count: nor.length / 3, type: 'VEC3' });
            const ua = a(); accessors.push({ bufferView: push(uv, 34962), componentType: 5126, count: uv.length / 2, type: 'VEC2' });
            const ia = a(); accessors.push({ bufferView: push(idx, 34963), componentType: 5125, count: idx.length, type: 'SCALAR' });
            primitives.push({ attributes: { POSITION: pa, NORMAL: na, TEXCOORD_0: ua }, indices: ia, material: material(slot) });
        }
        meshes.push({ name: id, primitives });
        nodes.push({ name: id, mesh: meshes.length - 1 });
    }
    const bin = Buffer.concat(chunks);
    const json = { asset: { version: '2.0', generator: 'voxel-tactics bake_tileset' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }],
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
