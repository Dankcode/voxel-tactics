// PLAN-17: gzip for the big static files the game fetches (the baked tile set is 6.4 MB raw, 0.8 MB gzipped; map
// packages and bakes are JSON). express.static sends them uncompressed and there is no compression dependency, so
// this compresses each file once, keeps the result in memory (keyed by size + mtime, so an edited file is
// recompressed) and answers with Content-Encoding: gzip. It also marks Vite's content-hashed bundles immutable.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const COMPRESSIBLE = new Map([
    ['.glb', 'model/gltf-binary'], ['.gltf', 'model/gltf+json'], ['.json', 'application/json'],
    ['.js', 'text/javascript'], ['.mjs', 'text/javascript'], ['.css', 'text/css'], ['.html', 'text/html'],
    ['.svg', 'image/svg+xml'], ['.wav', 'audio/wav'], ['.bin', 'application/octet-stream']
]);
const MIN_BYTES = 1024;
const HASHED = /\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.(js|css)$/;

/**
 * @param {string[]} roots  directories to serve from, first match wins (the build in production; public/ in dev)
 * @param {{ maxCacheBytes?: number, only?: RegExp }} options  `only` limits which URL paths are handled
 */
export function staticCompression(roots, { maxCacheBytes = 96 * 1024 * 1024, only = null } = {}) {
    const cache = new Map();   // file → { stamp, gz }
    let cached = 0;
    return (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        let pathname;
        try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return next(); }
        if (only && !only.test(pathname)) return next();
        const type = COMPRESSIBLE.get(path.extname(pathname).toLowerCase());
        if (!type || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
        for (const root of roots) {
            const file = path.join(root, pathname);
            if (!file.startsWith(root + path.sep)) return next();          // no escaping the root
            let stat;
            try { stat = fs.statSync(file); } catch { continue; }
            if (!stat.isFile() || stat.size < MIN_BYTES) return next();
            const stamp = `${stat.size}:${stat.mtimeMs}`;
            let entry = cache.get(file);
            if (!entry || entry.stamp !== stamp) {
                const gz = zlib.gzipSync(fs.readFileSync(file), { level: 6 });
                if (gz.length >= stat.size * 0.9) return next();          // not worth it (already-compressed audio etc.)
                if (entry) cached -= entry.gz.length;
                entry = { stamp, gz, etag: `W/"gz-${stat.size.toString(16)}-${Math.round(stat.mtimeMs).toString(16)}"` };
                if (cached + gz.length <= maxCacheBytes) { cache.set(file, entry); cached += gz.length; }
            }
            res.setHeader('Vary', 'Accept-Encoding');
            res.setHeader('ETag', entry.etag);
            res.setHeader('Cache-Control', HASHED.test(pathname) ? 'public, max-age=31536000, immutable' : 'no-cache');
            if (req.headers['if-none-match'] === entry.etag) { res.statusCode = 304; return res.end(); }
            res.setHeader('Content-Type', type);
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Content-Length', entry.gz.length);
            return req.method === 'HEAD' ? res.end() : res.end(entry.gz);
        }
        return next();
    };
}
