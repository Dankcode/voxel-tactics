"""Blender background stage. Simplify, align to the kit pivot and transfer existing material slots."""
import os
import json
import math
import subprocess
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parent))
from symmetry import mirrored_parts, constrain_offsets

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

piece = sys.argv[-1]
vehicle_work=os.environ.get('VOXEL_VEHICLE_WORK')
if vehicle_work:
    work=Path(vehicle_work)
    folder=work/piece
    inventory=work/'vehicles.json'
    source_file=folder/'geometry.json'
else:
    work=Path('output/prop-jobs')
    folder=work/'jobs'/piece
    inventory=Path('art/props/queue.json')
    source_file=work/'geometry'/(piece+'.json')
job=next(j for j in json.loads(inventory.read_text()) if j['id']==piece)
reference=json.loads(source_file.read_text())
slots = [f[0] for f in reference]
source = np.array([f[1:] for f in reference]).reshape(-1,3)
source_faces = np.arange(len(source)).reshape(-1,3)

def tree(points, faces):
    return BVHTree.FromPolygons(points.tolist(),faces.tolist(),all_triangles=True)

def silhouette(points, faces, bounds):
    lo, hi = bounds
    unit = (points-lo)/np.maximum(hi-lo,1e-7)
    bvh = tree(unit, faces)
    mask = []
    for axis in range(3):
        direction = np.eye(3)[axis]
        for u in range(32):
            for v in range(32):
                origin = [0.,0.,0.]
                origin[axis] = -1.
                origin[(axis+1)%3] = (u+.47)/32
                origin[(axis+2)%3] = (v+.53)/32
                mask.append(bvh.ray_cast(origin,direction,3)[0] is not None)
    return np.array(mask).reshape(3,-1)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str((folder/'raw.glb').resolve()))
objects = [o for o in bpy.context.scene.objects if o.type=='MESH']
for obj in objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = objects[0]
if len(objects)>1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
obj.data.calc_loop_triangles()
raw_count = len(obj.data.loop_triangles)
bm=bmesh.new()
bm.from_mesh(obj.data)
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-5)
remaining=set(bm.verts)
islands=[]
while remaining:
    seed=remaining.pop()
    island=[seed]
    for vert in island:
        for edge in vert.link_edges:
            other=edge.other_vert(vert)
            if other in remaining:
                remaining.remove(other)
                island.append(other)
    islands.append(island)
minimum=max(4,max(map(len,islands))*.002)
debris=[v for island in islands if len(island)<minimum for v in island]
bmesh.ops.delete(bm,geom=debris,context='VERTS')
bm.to_mesh(obj.data)
bm.free()
obj.data.calc_loop_triangles()
def simplify():
    dec = obj.modifiers.new('Mobile triangle budget','DECIMATE')
    dec.ratio = min(1.,job['budget']/max(len(obj.data.loop_triangles),1))
    dec.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec.name)
    obj.data.calc_loop_triangles()

simplify()
if len(obj.data.loop_triangles)>job['budget'] and len(reference)>job['budget']:
    extent=np.ptp(np.array([tuple(v.co) for v in obj.data.vertices]),axis=0)
    obj.data.remesh_voxel_size=float(max(extent)/48)
    bpy.ops.object.voxel_remesh()
    obj.data.calc_loop_triangles()
    simplify()
faces = np.array([tuple(f.vertices) for f in obj.data.loop_triangles],dtype=int)
world = np.array([tuple(obj.matrix_world @ v.co) for v in obj.data.vertices])
points = world[:,[0,2,1]].copy()
points[:,2] *= -1
bounds = np.array(job['bounds'])
target = silhouette(source,source_faces,bounds)
if not vehicle_work and len(reference)>job['budget']:
    # Remove coplanar subdivisions per material before conforming the lightweight kit to the render.
    sharp=json.loads(subprocess.check_output(['node',str(Path(__file__).with_name('sharp-reference.mjs')),piece]))
    reduced=[]
    for slot in dict.fromkeys(slots):
        mesh=bmesh.new()
        lookup={}
        for face in sharp:
            if face[0]!=slot:
                continue
            corners=[]
            for k in (1,4,7):
                key=tuple(round(v,5) for v in face[k:k+3])
                if key not in lookup:
                    lookup[key]=mesh.verts.new(key)
                corners.append(lookup[key])
            if len(set(corners))==3 and mesh.faces.get(corners) is None:
                mesh.faces.new(corners)
        mesh.normal_update()
        bmesh.ops.dissolve_limit(mesh,angle_limit=.001,verts=list(mesh.verts),edges=list(mesh.edges))
        bmesh.ops.triangulate(mesh,faces=list(mesh.faces))
        reduced.extend([slot,*[v for vert in f.verts for v in vert.co]] for f in mesh.faces)
        mesh.free()
    if len(reduced)<=job['budget'] and {f[0] for f in reduced}==set(slots):
        reference=reduced
        slots=[f[0] for f in reduced]
        source=np.array([f[1:] for f in reduced]).reshape(-1,3).round(5)
        source_faces=np.arange(len(source)).reshape(-1,3)
rules = mirrored_parts(source,slots,bounds,job)
best = -1
for angle in [0,.36,-.36,math.pi/2,math.pi/2+.36,math.pi/2-.36,math.pi,math.pi+.36,-math.pi/2,-math.pi/2+.36]:
    c,s=math.cos(angle),math.sin(angle)
    rotated=points @ np.array([[c,0,-s],[0,1,0],[s,0,c]])
    fitted=bounds[0]+(rotated-rotated.min(0))/np.maximum(np.ptp(rotated,axis=0),1e-8)*(bounds[1]-bounds[0])
    observed=silhouette(fitted,faces,bounds)
    overlap=(observed & target).sum(1)/np.maximum((observed | target).sum(1),1)
    if overlap.mean()>best:
        best=overlap.mean()
        chosen=fitted
        scores=overlap.tolist()
original=tree(source,source_faces)
parts={}
for f in faces:
    verts=chosen[f]
    nearest=original.find_nearest(verts.mean(0))
    parts.setdefault(slots[nearest[2]],[]).extend(verts.round(6).flatten().tolist())
accepted=min(scores)>=0.65 and set(parts)==set(slots)
method='decimation'
if (rules or not accepted or len(faces)>job['budget']) and len(reference)<=job['budget']:
    surface=tree(chosen,faces)
    span=np.maximum(bounds[1]-bounds[0],1e-7)
    unique,inverse=np.unique(source,axis=0,return_inverse=True)
    # Bound each displacement by adjacent edge lengths to keep thin posts and glass solid.
    clearance=np.full(len(unique),np.inf)
    for indices in inverse.reshape(-1,3):
        for a,b in zip(indices,np.roll(indices,-1)):
            length=np.linalg.norm(unique[a]-unique[b])
            if length>1e-6:
                clearance[a]=min(clearance[a],length*.12)
                clearance[b]=min(clearance[b],length*.12)
    fitted=[]
    for vertex,point in enumerate(unique):
        nearest=surface.find_nearest(point)
        delta=np.array(nearest[0])-point
        # Preserve the authored clearance between layered vehicle trim, hubs and bodywork.
        limit=np.minimum(span*.10, .0015) if vehicle_work else np.minimum(span*.10,clearance[vertex])
        delta=np.clip(np.clip(delta,-limit,limit),bounds[0]-point,bounds[1]-point)
        for axis in range(3):
            at_edge=any(abs(point[axis]-edge)<1e-5 for edge in bounds[:,axis])
            # Keep the base footprint and height. Upper box corners can follow the generated surface.
            pin=vehicle_work or axis==1 or len(reference)>24 or point[1]<=bounds[:,1].mean()
            if at_edge and pin:
                delta[axis]=0
        fitted.append(point+delta)
    offsets=constrain_offsets(np.array(fitted)-unique,rules)
    vertices=(unique+offsets)[inverse]
    full=vertices
    for weight in (1,.5,.25,.125,.0625,.03125,.015625):
        vertices=source+(full-source)*weight
        mask=silhouette(vertices,source_faces,bounds)
        scores=((mask & target).sum(1)/np.maximum((mask | target).sum(1),1)).tolist()
        if min(scores)>=.85:
            break
    moved=float(np.abs(vertices-source).max())
    parts={}
    for slot,triangle in zip(slots,vertices.reshape(-1,9)):
        parts.setdefault(slot,[]).extend(triangle.round(6).tolist())
    accepted=moved>1e-5 and min(scores)>=.85
    method='surface-fitted reference topology'
    faces=source_faces
else:
    accepted=accepted and 4<=len(faces)<=job['budget']
# Verify reflected displacements on the final output, including independently decimated meshes.
mirror_error=0.
if rules:
    anchors=np.unique(source,axis=0)
    mesh_tree=tree(vertices,faces) if method=='surface-fitted reference topology' else tree(chosen,faces)
    corrections=vertices.reshape(-1,3)[np.unique(source,axis=0,return_index=True)[1]]-anchors if method=='surface-fitted reference topology' else np.array([mesh_tree.find_nearest(v)[0] for v in anchors])-anchors
    for axis,left,right in rules:
        reflected=corrections[right].copy()
        reflected[:,axis]*=-1
        mirror_error=max(mirror_error,float(np.max(np.abs(corrections[left]-reflected))))
    tolerance=1e-5 if method=='surface-fitted reference topology' else .015*np.max(bounds[1]-bounds[0])
    accepted=accepted and mirror_error<=tolerance
result={'mirrorGroups':len(rules),'mirrorError':mirror_error,'accepted':bool(accepted),'method':method,'triangles':len(faces),'rawTriangles':raw_count,'silhouettes':scores,'slots':list(parts)}
if accepted:
    (folder/'parts.json').write_text(json.dumps(parts))
(folder/'candidate.json').write_text(json.dumps(result))
print(piece,result)
