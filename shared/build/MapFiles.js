import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FORMAT } from './Edit.js';

export const MAP_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../maps');
const HEAD = 'export default ';
const safe = id => { if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(id)) throw Error('A map id uses small letters, digits and dashes.'); return id; };
export const fileOf = id => path.join(MAP_DIR, `${safe(id)}.map.js`);
export function listMaps() { return fs.readdirSync(MAP_DIR).filter(f => f.endsWith('.map.js')).map(f => f.slice(0, -7)).sort(); }
export function readMap(id) {
    const f = fileOf(id); if (!fs.existsSync(f)) throw Error(`No map "${id}". There are: ${listMaps().join(', ') || 'none yet'}.`);
    const text = fs.readFileSync(f, 'utf8');
    return JSON.parse(text.slice(text.indexOf(HEAD) + HEAD.length).replace(/;\s*$/, ''));
}
export function format(v, pad = '') {
    const flat = JSON.stringify(v);
    if (flat === undefined || flat.length < 110 - pad.length || typeof v !== 'object' || v === null) return flat;
    const next = `${pad}  `;
    if (Array.isArray(v)) return `[\n${v.map(e => next + format(e, next)).join(',\n')}\n${pad}]`;
    return `{\n${Object.entries(v).filter(([, e]) => e !== undefined).map(([k, e]) => `${next}${JSON.stringify(k)}: ${format(e, next)}`).join(',\n')}\n${pad}}`;
}
export function writeMap(map) {
    if (map.format !== FORMAT) throw Error(`Not a map file (format must be "${FORMAT}").`);
    const f = fileOf(map.id), tmp = `${f}.tmp`;
    fs.writeFileSync(tmp, `// Built with the map builder. Edit it there, over MCP, or by hand.\n${HEAD}${format(map)};\n`); fs.renameSync(tmp, f);
    writeIndex();
    return f;
}
export function writeIndex() {
    const ids = listMaps(), name = id => id.replace(/-(\w)/g, (_, c) => c.toUpperCase()).replace(/^(\d)/, 'm$1');
    const text = `// Written by the map tools: every *.map.js in this folder.\n${ids.map(id => `import ${name(id)} from './${id}.map.js';`).join('\n')}\n\nexport const BUILD_MAPS = [${ids.map(name).join(', ')}];\n`;
    const f = path.join(MAP_DIR, 'index.js');
    if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text) fs.writeFileSync(f, text);
}
export const urlOf = id => pathToFileURL(fileOf(id)).href;
