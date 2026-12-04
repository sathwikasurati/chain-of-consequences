// OWNER: Member 4 (Integration)
// Runs the whole protocol flow in OFF-CHAIN mode, with no server and no blockchain.
// Usage (inside backend/):  npm run selftest
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";

process.env.DB_FILE = path.join(os.tmpdir(), `coc-selftest-${Date.now()}.json`);
const { db, resetDb } = await import("../store.js");
const engine = await import("./commitments.js");
const { fromGithubRelease, simulatedGithubRelease } = await import("./eventAdapter.js");

resetDb();

const b = await engine.createCommitment({
  projectId: "project-b", title: "Migrate to parse-kit 2.x", maintainerId: "priya", amountEth: "1",
  when: { type: "CRITICAL_RELEASE", source: "library-a" },
});
const c = await engine.createCommitment({
  projectId: "project-c", title: "Adopt invoice-api migration", maintainerId: "meera", amountEth: "0.5",
  when: { type: "COMMITMENT_EXECUTED", source: String(b.id) },
});
assert.equal(b.status, "FUNDED");
console.log("✔ commitments created (FUNDED)");

const evt = fromGithubRelease(simulatedGithubRelease(), { simulated: true });
assert.equal(evt.type, "CRITICAL_RELEASE");
const r = await engine.processEvent(evt);
assert.deepEqual(r.triggered, [b.id]);
assert.equal(c.status, "FUNDED", "Project C must NOT react to the release directly");
console.log("✔ simulated critical release triggered only Project B");

await assert.rejects(engine.submitWork(c.id, { contributorId: "arjun", workRef: "x" }), /does not accept work/);
await engine.submitWork(b.id, { contributorId: "arjun", workRef: "https://github.com/demo-org/invoice-api/pull/42" });
assert.equal(b.status, "WORK_SUBMITTED");
console.log("✔ work submitted");

await assert.rejects(engine.approve(b.id, { actorId: "arjun" }), /not the authorised maintainer/);
await assert.rejects(engine.approve(b.id, { actorId: "meera" }), /not the authorised maintainer/);
assert.equal(b.status, "WORK_SUBMITTED");
console.log("✔ unauthorised approvals rejected");

const res = await engine.approve(b.id, { actorId: "priya" });
assert.equal(b.status, "RELEASED");
assert.deepEqual(res.cascadeTriggered, [c.id]);
assert.equal(c.status, "TRIGGERED");
console.log("✔ maintainer approval released bounty and cascaded to Project C");

console.log(`\nAll checks passed. Activity log has ${db.activity.length} entries.`);
