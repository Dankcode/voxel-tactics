import fs from 'node:fs';
import express from 'express';
import { listMaps, readMap, writeMap, MAP_DIR } from '../../shared/build/MapFiles.js';
import { reviewMap } from '../../shared/build/Mission.js';

const local = (req, res, next) => (['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ? next() : res.status(403).json({ error: 'The builder only saves from this computer.' }));
const answer = fn => (req, res) => { try { res.json(fn(req)); } catch (e) { res.status(400).json({ error: e.message }); } };

export function builderRoutes(app) {
    const clients = new Set(), waiting = new Map();
    app.get('/api/builder/maps', local, answer(() => listMaps().map(id => ({ id, name: readMap(id).name }))));
    app.get('/api/builder/maps/:id', local, answer(req => readMap(req.params.id)));
    app.put('/api/builder/maps/:id', local, express.json({ limit: '4mb' }), answer(req => {
        if (req.body?.id !== req.params.id) throw Error('The map id does not match.');
        reviewMap(req.body);
        writeMap(req.body);
        return { ok: true };
    }));
    app.get('/api/builder/watch', local, (req, res) => { res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }); res.flushHeaders(); clients.add(res); req.on('close', () => clients.delete(res)); });
    fs.watch(MAP_DIR, (_, file) => {
        const id = /^(.+)\.map\.js$/.exec(file || '')?.[1]; if (!id) return;
        clearTimeout(waiting.get(id)); waiting.set(id, setTimeout(() => { for (const c of clients) c.write(`data: ${JSON.stringify({ id })}\n\n`); }, 120));
    }).unref?.();
}
