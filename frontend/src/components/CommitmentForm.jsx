import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";

export default function CommitmentForm({ projects, actors, commitments, busy, run, chainEnabled }) {
  const downstream = projects.filter((p) => p.id !== "library-a");
  const [projectId, setProjectId] = useState(downstream[0]?.id || "");
  const [title, setTitle] = useState("Migrate to parse-kit 2.x after critical release");
  const [whenValue, setWhenValue] = useState("CRITICAL_RELEASE|library-a");
  const [condition, setCondition] = useState("A migration PR is submitted and approved by the authorised maintainer");
  const [amountEth, setAmountEth] = useState("1");

  const maintainers = actors.filter((a) => a.role === "maintainer" && a.projectId === projectId);
  const [maintainerId, setMaintainerId] = useState(maintainers[0]?.id || "");
  useEffect(() => setMaintainerId(maintainers[0]?.id || ""), [projectId]); // eslint-disable-line

  // WHEN options: the upstream release, or the execution of any existing commitment (cascade).
  const whenOptions = useMemo(
    () => [
      { value: "CRITICAL_RELEASE|library-a", label: "Library A (parse-kit) publishes a critical release" },
      ...commitments
        .filter((c) => c.projectId !== projectId)
        .map((c) => ({ value: `COMMITMENT_EXECUTED|${c.id}`, label: `Commitment #${c.id} (${c.title}) is executed` })),
    ],
    [commitments, projectId]
  );

  const submit = async (e) => {
    e.preventDefault();
    const [type, source] = whenValue.split("|");
    await run(
      () => api.createCommitment({ projectId, title, when: { type, source }, condition, maintainerId, amountEth }),
      (c) => `Commitment #${c.id} created${c.escrow === "ON_CHAIN" ? `, ${amountEth} ETH locked in escrow` : " (off-chain record)"}`
    );
  };

  return (
    <form className="panel" onSubmit={submit}>
      <div className="panel-head">
        <h2>New commitment</h2>
        <span className={`pill ${chainEnabled ? "pill-ok" : "pill-warn"}`}>
          {chainEnabled ? "Escrow: smart contract" : "Escrow: off-chain (blockchain not connected)"}
        </span>
      </div>

      <div className="grid2">
        <label className="field">
          <span>Project</span>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {downstream.map((p) => <option key={p.id} value={p.id}>{p.label} · {p.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
      </div>

      <label className="field">
        <span className="kw">WHEN</span>
        <select value={whenValue} onChange={(e) => setWhenValue(e.target.value)}>
          {whenOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>

      <label className="field">
        <span className="kw">IF</span>
        <input value={condition} onChange={(e) => setCondition(e.target.value)} />
      </label>
      <label className="field">
        <span>Authorised maintainer</span>
        <select value={maintainerId} onChange={(e) => setMaintainerId(e.target.value)} required>
          {maintainers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>

      <label className="field">
        <span className="kw">THEN release bounty (test ETH)</span>
        <input type="number" min="0.01" step="0.01" value={amountEth} onChange={(e) => setAmountEth(e.target.value)} required />
      </label>

      <button className="btn btn-primary" disabled={busy || !maintainerId}>
        Create commitment & deposit
      </button>
    </form>
  );
}
