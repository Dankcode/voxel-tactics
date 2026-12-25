"""Re-pack the exported GLBs with WebP pictures and write objects.json. Needs Pillow."""
import glob, io, json, os, struct, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prompts import ASSETS
D, W = 'client/public/assets/objects', os.environ.get('ASSETS3D_OUT', 'output/assets3d')
CREATURES = {'mossback', 'lampjaw', 'boiler_saint', 'kiln_knight'}
out = {}


def only(g, name):
    """Keep one object and what it uses."""
    node = next(k for k in g['nodes'] if 'mesh' in k and k['name'].split('.')[0] == name)
    mesh = g['meshes'][node['mesh']]
    acc, mats = [], []
    def take(i, old, new):
        if i not in new: new.append(i)
        return new.index(i)
    for p in mesh['primitives']:
        p['attributes'] = {k: take(v, None, acc) for k, v in p['attributes'].items()}
        p['indices'] = take(p['indices'], None, acc)
        p['material'] = take(p['material'], None, mats)
    accessors = [g['accessors'][i] for i in acc]
    views = []
    for a in accessors: a['bufferView'] = take(a['bufferView'], None, views)
    for im in g['images']: im['bufferView'] = take(im['bufferView'], None, views)
    node.update(mesh=0, name=name); mesh['name'] = name
    material = [g['materials'][i] for i in mats]
    for m in material: m['name'] = name
    keep = {k: g[k] for k in ('asset', 'textures', 'images', 'samplers', 'extensionsUsed', 'extensionsRequired') if k in g}
    return {**keep, 'scene': 0, 'scenes': [{'name': name, 'nodes': [0]}], 'nodes': [node], 'meshes': [mesh], 'materials': material, 'accessors': accessors, 'bufferViews': [g['bufferViews'][i] for i in views]}


for f in sorted(glob.glob(D + '/*.glb')):
    n = os.path.basename(f)[:-4]
    b = open(f, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20 + jl]); data = b[28 + jl:]
    g = only(g, n)
    views, blob = [], b''
    pics = {im['bufferView']: im for im in g.get('images', [])}
    for i, v in enumerate(g['bufferViews']):
        d = data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        if i in pics:
            o = io.BytesIO(); im = Image.open(io.BytesIO(d)).convert('RGB')
            im.save(o, 'WEBP', quality=84 if not pics[i]['name'].endswith('_n') else 80, method=6); d = o.getvalue(); pics[i]['mimeType'] = 'image/webp'
        blob += b'\0' * (-len(blob) % 4)
        views.append({**v, 'byteOffset': len(blob), 'byteLength': len(d)}); blob += d
    g['bufferViews'] = views
    for t in g.get('textures', []):
        if 'source' in t: t['extensions'] = {'EXT_texture_webp': {'source': t.pop('source')}}
    for k in ('extensionsUsed', 'extensionsRequired'): g[k] = ['EXT_texture_webp']
    blob += b'\0' * (-len(blob) % 4); g['buffers'] = [{'byteLength': len(blob)}]
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(f, 'wb').write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(j) + len(blob), len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)
    info = json.load(open(f'{W}/info_{n}.json')); x, h, z = info['size']
    out[n] = {'file': n + '.glb', 'kind': 'creature' if n in CREATURES else 'prop', 'size': [round(x, 2), round(h, 2), round(z, 2)], 'squares': [max(1, round(x)), max(1, round(z))],
              'cover': None if n in CREATURES else 'full' if h >= 1.6 and n not in ('console', 'gurney') else 'half', 'triangles': info['triangles'], 'front': '+Z'}
    print(n, len(b) // 1024, '->', os.path.getsize(f) // 1024, 'KB', [(i['mimeType'], i['name']) for i in g['images']])
json.dump(out, open(D + '/objects.json', 'w'), indent=1)
