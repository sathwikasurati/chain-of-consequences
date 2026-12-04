// OWNER: Member 4 (Integration)
// THE PROTOCOL ENGINE. It decides what happens to commitments when events arrive.
//
//   createCommitment  -> Project locks a bounty (FUNDED)
//   processEvent      -> WHEN: matching commitments become TRIGGERED
//   submitWork        -> IF (1): contributor submits migration PR (WORK_SUBMITTED)
//   approve           -> IF (2) + THEN: maintainer approves, escrow pays (RELEASED)
//                        ...and emits COMMITMENT_EXECUTED, which can trigger other
//                        commitments (the cascade / "chain of consequences").
import { db, save, nextId } from "../store.js";
import * as chain from "../chain/escrowClient.js";
import { httpError } from "./errors.js";

const now = () => new Date().toISOString();

export const eventKey = ({ type, source }) => `${type}:${source}`;

function log(entry) {
  db.activity.unshift({ id: nextId("activity"), at: now(), ...entry });
}

function notify(projectId, message, commitmentId) {
  db.notifications.unshift({ id: nextId("notification"), at: now(), projectId, message, commitmentId });
  log({ kind: "NOTIFY", projectId, commitmentId, message: `Notified ${projectLabel(projectId)}: ${message}` });
}

const projectLabel = (id) => db.projects.find((p) => p.id === id)?.label || id;
const actor = (id) => db.actors.find((a) => a.id === id);

function getCommitment(id) {
  const c = db.commitments.find((x) => x.id === Number(id));
  if (!c) throw httpError(404, `Commitment #${id} not found`);
  return c;
}

export function describeWhen(when) {
  if (when.type === "CRITICAL_RELEASE") return `${projectLabel(when.source)} publishes a critical release`;
  if (when.type === "COMMITMENT_EXECUTED") return `Commitment #${when.source} is executed`;
  return `${when.type} from ${when.source}`;
}

export async function createCommitment(input) {
  const { projectId, title, when, condition, maintainerId, amountEth } = input || {};
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) throw httpError(400, "Choose a valid project");
  if (!title?.trim()) throw httpError(400, "Title is required");
  if (!when?.type || !when?.source) throw httpError(400, "WHEN condition is required");
  if (when.type === "COMMITMENT_EXECUTED" && !db.commitments.some((c) => String(c.id) === String(when.source))) {
    throw httpError(400, `Commitment #${when.source} does not exist`);
  }
  const maintainer = actor(maintainerId);
  if (!maintainer || maintainer.role !== "maintainer" || maintainer.projectId !== projectId) {
    throw httpError(400, `Maintainer must belong to ${project.label}`);
  }
  const amount = Number(amountEth);
  if (!(amount > 0) || amount > 100) throw httpError(400, "Bounty must be between 0 and 100 ETH (test ETH)");
  const treasury = db.actors.find((a) => a.role === "treasury" && a.projectId === projectId);

  const c = {
    id: nextId("commitment"),
    projectId,
    title: title.trim(),
    when: { type: when.type, source: String(when.source) },
    condition: condition?.trim() || "A migration PR is submitted and approved by the authorised maintainer",
    then: { action: "RELEASE_BOUNTY", amountEth: String(amount) },
    maintainerId,
    contributorId: null,
    workRef: null,
    status: "FUNDED",
    escrow: chain.isEnabled() ? "ON_CHAIN" : "OFF_CHAIN",
    onChainId: null,
    txs: [],
    createdAt: now(),
  };

  if (c.escrow === "ON_CHAIN") {
    const r = await chain.createCommitment({
      fromIndex: treasury.accountIndex,
      maintainerIndex: maintainer.accountIndex,
      eventKey: eventKey(c.when),
      amountEth: amount,
    });
    c.onChainId = r.onChainId;
    c.txs.push({ label: `Escrow deposit (${amount} ETH)`, hash: r.hash, block: r.block });
  }

  db.commitments.push(c);
  log({
    kind: "COMMITMENT",
    projectId,
    commitmentId: c.id,
    message: `${project.label} created commitment #${c.id}: WHEN ${describeWhen(c.when)} → THEN release ${amount} ETH` +
      (c.escrow === "ON_CHAIN" ? " (locked in smart contract)" : " (off-chain record, blockchain not connected)"),
  });
  save();
  return c;
}

// The heart of the protocol: one event can move many commitments.
export async function processEvent(evt) {
  const event = { id: nextId("event"), at: now(), ...evt };
  db.events.unshift(event);
  log({
    kind: "EVENT",
    projectId: evt.type === "COMMITMENT_EXECUTED" ? null : evt.source,
    simulated: !!evt.simulated,
    message:
      evt.type === "COMMITMENT_EXECUTED"
        ? `Event: commitment #${evt.source} executed`
        : `${evt.simulated ? "SIMULATED " : ""}${evt.type.replace("_", " ").toLowerCase()} from ${projectLabel(evt.source)}` +
          (evt.details?.version ? ` (${evt.details.version})` : ""),
  });

  const matches = db.commitments.filter(
    (c) => c.status === "FUNDED" && c.when.type === evt.type && c.when.source === String(evt.source)
  );
  if (matches.length === 0) log({ kind: "EVENT", message: "No funded commitment is waiting for this event" });

  const triggered = [];
  for (const c of matches) {
    try {
      if (c.escrow === "ON_CHAIN") {
        const r = await chain.reportEvent({ onChainId: c.onChainId, eventKey: eventKey(c.when) });
        c.txs.push({ label: "Event reported to contract", hash: r.hash, block: r.block });
      }
      c.status = "TRIGGERED";
      c.triggeredByEvent = event.id;
      triggered.push(c.id);
      notify(c.projectId, `commitment #${c.id} is now open for migration work`, c.id);
    } catch (e) {
      log({ kind: "ERROR", commitmentId: c.id, message: `Could not trigger #${c.id}: ${e.message}` });
    }
  }
  save();
  return { event, triggered };
}

export async function submitWork(id, { contributorId, workRef } = {}) {
  const c = getCommitment(id);
  if (c.status !== "TRIGGERED") throw httpError(409, `Commitment #${c.id} is ${c.status}, it does not accept work now`);
  const contributor = actor(contributorId);
  if (!contributor || contributor.role !== "contributor") throw httpError(400, "Choose a contributor");
  if (!workRef?.trim()) throw httpError(400, "Pull request link is required");

  if (c.escrow === "ON_CHAIN") {
    const r = await chain.submitWork({ fromIndex: contributor.accountIndex, onChainId: c.onChainId, workRef: workRef.trim() });
    c.txs.push({ label: "Work submitted", hash: r.hash, block: r.block });
  }
  c.contributorId = contributor.id;
  c.workRef = workRef.trim();
  c.status = "WORK_SUBMITTED";
  log({ kind: "COMMITMENT", commitmentId: c.id, projectId: c.projectId, message: `${contributor.name} submitted ${c.workRef} for #${c.id}` });
  notify(c.projectId, `migration work submitted for #${c.id}, waiting for maintainer approval`, c.id);
  save();
  return c;
}

export async function approve(id, { actorId } = {}) {
  const c = getCommitment(id);
  const approver = actor(actorId);
  if (!approver) throw httpError(400, "Choose who is approving");
  if (c.status !== "WORK_SUBMITTED") throw httpError(409, `Commitment #${c.id} is ${c.status}, nothing to approve`);

  try {
    if (c.escrow === "ON_CHAIN") {
      // We deliberately do NOT check permissions here: the smart contract enforces it.
      const r = await chain.approveAndRelease({ fromIndex: approver.accountIndex, onChainId: c.onChainId });
      c.txs.push({ label: `Approved by ${approver.name}, ${c.then.amountEth} ETH released`, hash: r.hash, block: r.block });
    } else if (approver.id !== c.maintainerId) {
      throw httpError(403, `${approver.name} is not the authorised maintainer for #${c.id} (checked by backend, off-chain mode)`);
    }
  } catch (e) {
    log({ kind: "ERROR", commitmentId: c.id, message: `Approval by ${approver.name} rejected: ${e.message}` });
    save();
    throw e;
  }

  c.status = "RELEASED";
  c.releasedAt = now();
  const contributor = actor(c.contributorId);
  log({
    kind: "COMMITMENT",
    commitmentId: c.id,
    projectId: c.projectId,
    message: `#${c.id} executed: ${c.then.amountEth} ETH released to ${contributor?.name}` +
      (c.escrow === "ON_CHAIN" ? " by the smart contract" : " (off-chain record)"),
  });
  save();

  // CASCADE: this execution is itself an event other commitments can listen to.
  const cascade = await processEvent({ type: "COMMITMENT_EXECUTED", source: String(c.id), simulated: false });
  return { commitment: c, cascadeTriggered: cascade.triggered };
}
