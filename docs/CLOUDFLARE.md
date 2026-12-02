# Cloudflare hosting

Live game & co-op lobby: https://voxel-tactics.lxu4354.workers.dev/

## Free-plan co-op + static assets (default)

`wrangler.jsonc` publishes the full client build (`npm run build`) via Cloudflare
Workers Static Assets alongside a lightweight Cloudflare Worker (`cloudflare/coop-worker.js`)
and SQLite-backed Durable Object (`CoopHub`) on the Free plan. No Container or paid
Docker host is required.

```sh
npm ci
npx wrangler login
npm run deploy:check
npm run deploy
```

Wrangler builds `client/dist` with co-op enabled, bundles `cloudflare/coop-worker.js`,
and deploys to `https://voxel-tactics.<account-subdomain>.workers.dev`.

- `GET /api/lobbies` and `GET /rooms` return live online players, open staging rooms,
  and active matches from the `CoopHub` Durable Object.
- `/ws/staging/:roomId` and `/ws/mission/:roomId` handle WebSocket lobbies (`Player 1`,
  `Player 2`, ready-up gating, independent turns, and 1-minute default turn timers with
  Durable Object `alarm()` AI auto-play).
- Peers build deterministic battles locally from the room's sanitized descriptor and
  apply the server-ordered intent stream via `shared/session/RelayStep.js`, verifying
  per-step state hashes with the hub.
- Local development continues to use `npm run dev` on port 2567 (Colyseus backend).
- `npm run build:solo` remains available if you ever want a static-only build without co-op.

## Optional full Colyseus container hosting

`wrangler.coop.jsonc`, `cloudflare/worker.js`, and `Dockerfile` preserve the separate
Container deployment option (Node + Colyseus server-side battle simulation) if you
later move to Workers Paid + Containers.
