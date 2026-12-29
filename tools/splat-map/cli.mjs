import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { buildMap } from './build.mjs';
import { describe, Desktop } from './comfy.mjs';
import { deep, readLayout, wide } from './layout.mjs';
import { paintMap } from './paint.mjs';
import { readSpz, toGame } from './splat.mjs';

const HELP = `Makes a game map from a sentence, or from a splat you already have.

  npm run splat-map -- "an abandoned desert motel with an empty pool" --id dust-motel
  npm run splat-map -- --splat output/splat-map/m2.spz --id crossroads --name "The Crossroads"

  --id        short name for files and the play link (needed)
  --name      name shown in the game
  --count     how many pictures to try, the best one is kept (2)
  --seed      picture seed (3)
  --use       rooms inside: home, work, shop, clinic, school (home)
  --weather   snow, fog, rain, dust ... (snow is found by itself)
  --light     day, overcast, dawn, dusk, night (overcast)
  --metres    size of the longest side (found from the height of the buildings)
  --splat     use this .spz file and skip the desktop
  --pick      keep this picture number instead of the best one
  --job       pick up a desktop job that was still running
  --dry       only read the splat and draw what was found`;
const root = fileURLToPath(new URL('../../', import.meta.url)), log = text => console.log(text);
const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { id: { type: 'string' }, name: { type: 'string' }, count: { type: 'string', default: '2' }, seed: { type: 'string', default: '3' }, use: { type: 'string', default: 'home' }, weather: { type: 'string', default: '' }, light: { type: 'string', default: 'overcast' }, metres: { type: 'string' }, splat: { type: 'string' }, pick: { type: 'string' }, job: { type: 'string' }, dry: { type: 'boolean', default: false }, help: { type: 'boolean', default: false } } });
const theme = positionals.join(' ').trim(); if (o.help || !o.id || !theme && !o.splat && !o.job) { log(HELP); process.exit(o.help ? 0 : 1); } if (!/^[a-z0-9-]+$/.test(o.id)) throw Error('--id may only hold small letters, digits and dashes.');
const work = `${root}output/splat-map/${o.id}`, name = o.name || o.id.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' '), clock = () => { const t = Date.now(); return () => ((Date.now() - t) / 1000).toFixed(1); };
await mkdir(work, { recursive: true });

async function drawing(S, L, file) {
    const T = L.top, k = 24, box = (r, c, t) => `<rect x="${r[0] * k}" y="${r[1] * k}" width="${wide(r) * k}" height="${deep(r) * k}" fill="none" stroke="${c}" stroke-width="3"/><text x="${r[0] * k + 5}" y="${r[1] * k + 18}" font-size="16" fill="${c}">${t}</text>`, dots = (list, c, r) => list.map(p => `<circle cx="${p.at[0] * k}" cy="${p.at[1] * k}" r="${r}" fill="none" stroke="${c}" stroke-width="4"/>`).join('');
    const marks = L.buildings.map(b => b.parts.map(p => box(p.r, '#e00', b.kind)).join('')).join('') + L.pools.map(p => box(p.r, '#0cc', 'pool')).join('') + L.canopies.map(c => box(c.r, '#f80', 'shelter roof')).join('') + L.objects.map(q => `<g transform="translate(${q.at[0] * k} ${q.at[1] * k}) rotate(${q.angle * 180 / Math.PI})"><rect x="${-q.w * k / 2}" y="${-q.d * k / 2}" width="${q.w * k}" height="${q.d * k}" fill="none" stroke="#04f" stroke-width="3"/><text font-size="14" fill="#04f">${q.kind}</text></g>`).join('') + dots(L.trees, '#080', 14) + dots(L.posts, '#c0c', 6);
    const plain = await sharp(Buffer.from(Uint8Array.from(T.rgb, v => Math.min(1, v) ** (1 / 2.2) * 255)), { raw: { width: T.W, height: T.H, channels: 3 } }).resize(T.W * 3, T.H * 3).png().toBuffer(); await sharp(plain).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T.W * 3}" height="${T.H * 3}">${marks}</svg>`) }]).jpeg({ quality: 88 }).toFile(file);
}

const all = clock(); let splats = [];
if (o.splat) splats = [{ n: 0, splat: await readFile(o.splat) }]; else {
    const desk = new Desktop(), count = Math.max(1, Math.min(6, Number(o.count))), seeds = Array.from({ length: count }, (_, i) => Number(o.seed) + i * 11), { seconds, out } = o.job ? await desk.collect(o.job, count) : await desk.make(describe(theme), seeds, `voxel-tactics/${o.id}`, { log }); log(`Desktop finished in ${seconds.toFixed(0)} s.`);
    for (const [n, q] of out.entries()) { await sharp(q.picture).jpeg({ quality: 92 }).toFile(`${work}/${n}-concept.jpg`); await writeFile(`${work}/${n}.spz`, q.splat); splats.push({ n, splat: q.splat }); }
}
const tried = [];
for (const { n, splat } of splats) {
    if (o.pick != null && Number(o.pick) !== n) continue; const t = clock();
    try {
        let size = Number(o.metres) || 50, S = toGame(readSpz(splat), size), L = readLayout(S); if (!o.metres && L.fit < 0.9) { size = Math.round(size * Math.max(0.78, L.fit)); S = toGame(readSpz(splat), size); L = readLayout(S); } await drawing(S, L, `${work}/${n}-found.jpg`); const built = o.dry ? null : buildMap(L, { id: o.id, name, use: o.use, weather: o.weather, lighting: o.light, seed: 1, text: theme ? `${theme[0].toUpperCase()}${theme.slice(1).replace(/\.$/, '')}.` : '' });
        const score = (built?.errors.length ? -100 : 0) + L.buildings.length * 6 + L.buildings.reduce((s, b) => s + Math.min(6, b.openings.length) + b.storeys, 0) + Math.min(14, L.objects.length) + L.canopies.length * 3; tried.push({ n, S, L, built, score });
        log(`${n}: ${L.buildings.map(b => `${b.kind} ${wide(b.r).toFixed(0)}x${deep(b.r).toFixed(0)} m, ${b.storeys} floor${b.storeys > 1 ? 's' : ''}, ${b.openings.length} openings`).join('; ') || 'no buildings'}; ${L.canopies.length} shelter roofs, ${L.objects.length} objects, ${L.trees.length} trees, ${S.width}x${S.depth} m. ${built ? built.errors.length ? `Not playable: ${built.errors[0].text}` : `Playable, ${built.enemies} enemies.` : ''} (${t()} s)`);
    } catch (e) { log(`${n}: could not be read. ${e.message}`); if (process.env.SPLAT_DEBUG) console.error(e); }
}
if (o.dry) { log(`Drawings are in output/splat-map/${o.id}`); process.exit(0); }
const best = tried.filter(q => !q.built.errors.length && q.L.buildings.length).sort((a, b) => b.score - a.score)[0]; if (!best) { log('None of these make a playable map. Try another seed, or more pictures with --count.'); process.exit(2); }
const t = clock(), paint = await paintMap(best.S, best.L, best.built, `${root}client/public/assets/worlds/splat-${o.id}`), folder = `${root}shared/build/splats`; await mkdir(folder, { recursive: true });
await writeFile(`${folder}/${o.id}.json.js`, `export default ${JSON.stringify(JSON.stringify({ ...best.built.map, paint: `splat-${o.id}` }))};\n`);
const files = (await readdir(folder)).filter(f => f.endsWith('.json.js')).sort(); await writeFile(`${folder}/index.js`, `${files.map((f, i) => `import m${i} from './${f}';`).join('\n')}\n\nexport const SPLAT_MAPS = Object.freeze([${files.map((_, i) => `m${i}`).join(', ')}].map(text => JSON.parse(text)));\n`);
log(`Painted number ${best.n} in ${t()} s: ${((paint.picture + paint.json) / 1024).toFixed(0)} KB. Whole run ${all()} s.`); log(`Play it with ?play=splat-${o.id}`);
