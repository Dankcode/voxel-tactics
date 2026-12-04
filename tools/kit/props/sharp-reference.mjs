// Supply the kit's own sharp-edged LOD for fitting props above the mobile budget.
import { PIECES } from '../../../client/src/render/kit/KitPieces.js';
import { withSharpEdges } from '../../../client/src/render/kit/Geo.js';
import { container } from '../../../client/src/render/kit/ModernPieces.js';

const [id, variant] = process.argv[2].split('#');
const parts = withSharpEdges(() => id === 'container' ? container(12) : PIECES[id].build(Number(variant ?? 0))).value;
const triangles = [];
for (const {slot, geometry} of parts) {
    const positions = geometry.attributes.position;
    const indices = geometry.index;
    for (let i = 0; i < (indices?.count ?? positions.count); i += 3) {
        const face = [slot];
        for (let corner = i; corner < i + 3; corner++) {
            const v = indices ? indices.getX(corner) : corner;
            face.push(positions.getX(v), positions.getY(v), positions.getZ(v));
        }
        triangles.push(face);
    }
}
process.stdout.write(JSON.stringify(triangles));
