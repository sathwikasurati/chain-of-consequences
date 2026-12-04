// OWNER: Member 2 (Backend)
// Express API server. It only receives HTTP requests and hands them to the engine.
import express from "express";
import cors from "cors";
import { db, resetDb } from "./store.js";
import * as engine from "./engine/commitments.js";
import { fromGithubRelease, simulatedGithubRelease } from "./engine/eventAdapter.js";
import * as chain from "./chain/escrowClient.js";

const app = express();
app.use(cors());
app.use(express.json());

// Lets async route handlers send errors to the error handler at the bottom.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

app.get("/api/health", (req, res) => res.json({ ok: true }));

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
  res.json({ chain: chain.status(), balances: await chain.balances(db.actors).catch(() => []) });
}));

app.post("/api/chain/reconnect", wrap(async (req, res) => res.json(await chain.initChain())));

app.post("/api/commitments", wrap(async (req, res) => {
  res.status(201).json(await engine.createCommitment(req.body));
}));

// SIMULATED upstream release. Goes through the same event adapter a real webhook would use.
app.post("/api/events/simulate-release", wrap(async (req, res) => {
  const payload = simulatedGithubRelease(req.body || {});
  const event = fromGithubRelease(payload, { simulated: true });
  res.json(await engine.processEvent(event));
}));

app.post("/api/commitments/:id/submit", wrap(async (req, res) => {
  res.json(await engine.submitWork(req.params.id, req.body));
}));

app.post("/api/commitments/:id/approve", wrap(async (req, res) => {
  res.json(await engine.approve(req.params.id, req.body));
}));

// Clears commitments/activity. Use after restarting the Hardhat node.
app.post("/api/reset", wrap(async (req, res) => {
  resetDb();
  res.json({ ok: true, chain: await chain.initChain() });
}));

app.use((err, req, res, next) => {
  if (!err.status || err.status >= 500) console.error(err);
  res.status(err.status || 500).json({ error: err.message });
});

const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, async () => {
  console.log(`API running on http://localhost:${PORT}`);
  const s = await chain.initChain();
  console.log(s.enabled ? `Blockchain connected: escrow at ${s.address} (chainId ${s.chainId})` : `Blockchain OFF: ${s.reason}`);
});
