import { missionFromMap } from '../build/Mission.js';
import { VoxelStore } from '../voxel/VoxelStore.js';
import { registerVehicleCollision } from '../voxel/VehicleCollision.js';
const recent = new Map();
function builtOnce({ map, seed }) {
    const key = `${seed}|${JSON.stringify(map)}`;
    if (!recent.has(key)) { recent.set(key, missionFromMap(map, { seed })); if (recent.size > 2) recent.delete(recent.keys().next().value); }
    return recent.get(key);
}
export function packMission(mission) {
    const { store, ...data } = mission;
    if (store.build) return { ...structuredClone(data), store: null, built: { map: mission.map, seed: mission.meta.seed } };
    const voxels = [];
    for (let i = 0; i < store.mat.length;) {
        let end = i + 1;
        while (end < store.mat.length && store.mat[end] === store.mat[i] &&
            store.hp[end] === store.hp[i] && store.rooms[end] === store.rooms[i]) end++;
        voxels.push(end - i, store.mat[i], store.hp[i], store.rooms[i]);
        i = end;
    }
    return { ...structuredClone(data), store: {
        width: store.width, depth: store.depth, height: store.height,
        datum: store.datum, version: store.version,
        supportGroups: structuredClone(store.supportGroups || []), windowOpenings: [...store.windowOpenings], squareCorners:[...store.squareCorners], posts:[...(store.posts||[])], curveCells:structuredClone([...store.curveCells]), vehicleCollision:structuredClone([...store.vehicleCollision]), voxels,
    } };
}
export function unpackMission(snapshot) {
    if (snapshot.built) { const { built, store: none, ...data } = snapshot, m = builtOnce(built); return { ...structuredClone({ ...m, store: null }), ...structuredClone(data), store: m.store.clone() }; }
    const { store: packed, ...data } = snapshot;
    const store = new VoxelStore(packed.width, packed.depth, packed.height);
    let at = 0;
    for (let i = 0; i < packed.voxels.length; i += 4) {
        const [count, mat, hp, room] = packed.voxels.slice(i, i + 4);
        store.mat.fill(mat, at, at + count);
        store.hp.fill(hp, at, at + count);
        store.rooms.fill(room, at, at + count);
        at += count;
    }
    if (at !== store.mat.length) throw Error('Incomplete mission snapshot');
    store.datum = packed.datum;
    store.version = packed.version;
    store.supportGroups = structuredClone(packed.supportGroups || []);
    store.windowOpenings = new Map(packed.windowOpenings || []);
    store.squareCorners=new Set(packed.squareCorners||[]);
    store.posts=new Set(packed.posts||[]);
    store.curveCells=new Map(packed.curveCells||[]);
    store.vehicleCollision=new Map(packed.vehicleCollision||[]);
    if(!packed.vehicleCollision)for(const hint of Object.values(data.visual?.hints||{}))if(hint.cells)registerVehicleCollision(store,hint.piece,hint.cells,hint.materials||[]);
    return { ...structuredClone(data), store };
}
