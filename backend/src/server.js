// OWNER: Member 2 (Backend)
// Express API server. It only receives HTTP requests and hands them to the engine.
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { db, resetDb, storeStatus, syncRemote, flushRemote } from "./store.js";
import * as engine from "./engine/commitments.js";
import { fromGithubRelease, simulatedGithubRelease } from "./engine/eventAdapter.js";
import * as chain from "./chain/escrowClient.js";

const app = express();
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean)
  : null;
app.use(cors(allowedOrigins ? { origin: allowedOrigins } : undefined));
app.use(express.json());

let initPromise = null;
export function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await syncRemote();
      return chain.initChain();
    })();
  }
  return initPromise;
}

// Lets async route handlers and middleware forward errors to the error handler at the bottom.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.use("/api", wrap(async (req, res, next) => {
  await ensureInitialized();
  if (req.method === "GET") await syncRemote();
  next();
}));

app.get("/api/health", (req, res) => {
  res.json({ ok: true, persistence: storeStatus(), chain: chain.status() });
});

// Everything the dashboard needs in one call.
app.get("/api/state", (req, res) => {
  res.json({
    projects: db.projects,
    dependencies: db.dependencies,
    actors: db.actors,
    commitments: db.commitments.map((c) => ({ ...c, whenText: engine.describeWhen(c.when) })),
    activity: db.activity.slice(0, 60),
  });
});

app.get("/api/status", wrap(async (req, res) => {
  res.json({
    chain: chain.status(),
    balances: await chain.balances(db.actors).catch(() => []),
    persistence: storeStatus(),
  });
}));

app.post("/api/chain/reconnect", wrap(async (req, res) => res.json(await chain.initChain())));

app.post("/api/commitments", wrap(async (req, res) => {
  const created = await engine.createCommitment(req.body);
  await flushRemote();
  res.status(201).json(created);
}));

// SIMULATED upstream release. Goes through the same event adapter a real webhook would use.
app.post("/api/events/simulate-release", wrap(async (req, res) => {
  const payload = simulatedGithubRelease(req.body || {});
  const event = fromGithubRelease(payload, { simulated: true });
  const result = await engine.processEvent(event);
  await flushRemote();
  res.json(result);
}));

app.post("/api/commitments/:id/submit", wrap(async (req, res) => {
  const updated = await engine.submitWork(req.params.id, req.body);
  await flushRemote();
  res.json(updated);
}));

app.post("/api/commitments/:id/approve", wrap(async (req, res) => {
  const result = await engine.approve(req.params.id, req.body);
  await flushRemote();
  res.json(result);
}));

// Clears commitments/activity. Use after restarting the Hardhat node.
app.post("/api/reset", wrap(async (req, res) => {
  resetDb();
  await flushRemote();
  res.json({ ok: true, chain: await chain.initChain() });
}));

app.use("/api", (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, req, res, next) => {
  if (!err.status || err.status >= 500) console.error(err);
  res.status(err.status || 500).json({ error: err.message });
});

const isDirectRun =
  !process.env.VERCEL &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const PORT = Number(process.env.PORT) || 4000;
  app.listen(PORT, async () => {
    console.log(`API running on http://localhost:${PORT}`);
    const s = await ensureInitialized();
    console.log(s.enabled ? `Blockchain connected: escrow at ${s.address} (chainId ${s.chainId})` : `Blockchain OFF: ${s.reason}`);
  });
}

export default app;
