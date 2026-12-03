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

export function staticCompression(roots, { maxCacheBytes = 96 * 1024 * 1024, only = null } = {}) {
    const cache = new Map();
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
            if (!file.startsWith(root + path.sep)) return next();
            let stat;
            try { stat = fs.statSync(file); } catch { continue; }
            if (!stat.isFile() || stat.size < MIN_BYTES) return next();
            const stamp = `${stat.size}:${stat.mtimeMs}`;
            let entry = cache.get(file);
            if (!entry || entry.stamp !== stamp) {
                const gz = zlib.gzipSync(fs.readFileSync(file), { level: 6 });
                if (gz.length >= stat.size * 0.9) return next();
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
