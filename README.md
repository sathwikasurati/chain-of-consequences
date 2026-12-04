# Chain of Consequences

Event-driven economic coordination for open-source projects: WHEN an upstream event happens, IF the agreed work is approved, THEN a smart-contract escrow pays out, and that payout can trigger other projects' commitments.

```
api/        Vercel serverless entrypoint wrapping the Express app
contracts/  Solidity escrow + Hardhat tests
backend/    Express API, event adapter, engine, and JSON/Redis store
frontend/   React + Vite dashboard
shared/     escrow.json written locally by contracts/scripts/deploy.js (gitignored)
docs/       GUIDE.md: glossary, architecture, demo script, judge Q&A
```

## Run locally (Node 20+ / 22+)

### Option A: Full local stack with Hardhat on-chain escrow (3 terminals)

```bash
# Terminal 1: local blockchain (keep it open)
cd contracts && npm install && npm run node

# Terminal 2: deploy the contract (run again every time Terminal 1 restarts)
cd contracts && npm run deploy:local
# then start the API
cd ../backend && npm install && npm run dev

# Terminal 3: dashboard
cd frontend && npm install && npm run dev     # open http://localhost:5173
```

### Option B: Off-chain mode (2 terminals, no local blockchain needed)

```bash
# Terminal 1: backend API (uses backend/data/db.json)
cd backend && npm install && npm run dev

# Terminal 2: dashboard (proxies /api -> http://localhost:4000)
cd frontend && npm install && npm run dev     # open http://localhost:5173
```

If you restart the Hardhat node: run `npm run deploy:local` again, then click **Reset demo** in the UI.

## Tests

- Smart contracts: `cd contracts && npm install && npm test`
- Backend protocol engine: `cd backend && npm install && npm run selftest`
- Frontend production build: `cd frontend && npm install && npm run build`
- Workspace root build/selftest: `npm install && npm run build && npm run selftest`

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `PORT` | Backend | Express server port when run directly (default `4000`) |
| `DB_FILE` | Backend | Custom JSON database path (defaults to `backend/data/db.json` locally, or `/tmp/chain-of-consequences-db.json` on serverless) |
| `RPC_URL` | Backend | JSON-RPC URL for a live Hardhat/EVM node with unlocked demo accounts (default `http://127.0.0.1:8545` locally; skipped in serverless when unset) |
| `CORS_ORIGIN` | Backend | Optional comma-separated list of allowed origins |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Backend | Optional Redis REST credentials (or `KV_REST_API_URL` / `KV_REST_API_TOKEN`) for durable multi-instance persistence in serverless |
| `COC_STORE_KEY` | Backend | Optional Redis key name (default `coc:db:v1`) |
| `VITE_API_BASE_URL` | Frontend | Optional external API base URL if hosting frontend and backend separately (defaults to same-origin `/api`) |

## Vercel production architecture & limitations

- **Frontend**: `vercel.json` builds the React + Vite app via `npm run build` (`frontend/dist`) and serves SPA fallback rewrites to `/index.html`.
- **Backend API**: `/api/(.*)` routes to `api/index.js`, which initializes and invokes the Express app in `backend/src/server.js` as a Vercel Node.js Serverless Function without calling `app.listen()`.
- **Off-chain mode in production**: A persistent local Hardhat node does not run on Vercel, so production runs in clearly labelled **off-chain mode** unless an accessible EVM JSON-RPC endpoint with unlocked accounts (`RPC_URL`) and deployed `shared/escrow.json` are provided. Real ETH transfers and smart-contract enforcement occur only when connected to a live Hardhat/EVM node (`npm run node` + `npm run deploy:local`).
- **Simulated events**: Clicking *Simulate critical release* generates a GitHub-style release payload (`simulated: true`) and routes it through `fromGithubRelease()` in `backend/src/engine/eventAdapter.js`; no live GitHub webhook listener is connected by default.
- **Serverless state persistence**: Because serverless function bundles are read-only, `backend/src/store.js` stores demo state in `/tmp/chain-of-consequences-db.json` and instance memory when `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are not set. State persists across requests handled by the same warm instance, but is ephemeral across cold starts and separate serverless instances unless an external store (such as Upstash Redis) is configured.
