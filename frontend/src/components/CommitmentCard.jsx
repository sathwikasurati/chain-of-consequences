import { useState } from "react";
import { api } from "../api.js";

const STEPS = ["FUNDED", "TRIGGERED", "WORK_SUBMITTED", "RELEASED"];
const STEP_LABEL = { FUNDED: "Funded", TRIGGERED: "Triggered", WORK_SUBMITTED: "Work submitted", RELEASED: "Released" };

const short = (h) => `${h.slice(0, 10)}…${h.slice(-6)}`;

export default function CommitmentCard({ c, actors, actorsById, projectsById, busy, run }) {
  const contributors = actors.filter((a) => a.role === "contributor");
  const [contributorId, setContributorId] = useState(contributors[0]?.id || "");
  const [workRef, setWorkRef] = useState(`https://github.com/demo-org/${projectsById[c.projectId]?.name}/pull/42`);
  const [approverId, setApproverId] = useState(c.maintainerId);
  const stepIndex = STEPS.indexOf(c.status);

  return (
    <article className={`card card-${c.status}`}>
      <div className="card-head">
        <div>
          <span className="card-id">#{c.id}</span> <b>{c.title}</b>
          <div className="muted small">
            {projectsById[c.projectId]?.label} · {c.escrow === "ON_CHAIN" ? `on-chain escrow id ${c.onChainId}` : "off-chain record"}
          </div>
        </div>
        <span className={`status status-${c.status}`}>{STEP_LABEL[c.status] || c.status}</span>
      </div>

      <div className="rule">
        <div><span className="kw">WHEN</span> {c.whenText}</div>
        <div><span className="kw">IF</span> {c.condition} <span className="muted">(maintainer: {actorsById[c.maintainerId]?.name})</span></div>
        <div><span className="kw">THEN</span> release {c.then.amountEth} ETH to the contributor</div>
      </div>

      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i <= stepIndex ? "done" : ""}>{STEP_LABEL[s]}</li>
        ))}
      </ol>

      {c.workRef && (
        <div className="small">Work: <a href={c.workRef} target="_blank" rel="noreferrer">{c.workRef}</a> by {actorsById[c.contributorId]?.name}</div>
      )}

      {c.status === "FUNDED" && <div className="muted small">Waiting for: {c.whenText}</div>}

      {c.status === "TRIGGERED" && (
        <div className="action">
          <select value={contributorId} onChange={(e) => setContributorId(e.target.value)}>
            {contributors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input value={workRef} onChange={(e) => setWorkRef(e.target.value)} placeholder="Pull request link" />
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() => run(() => api.submitWork(c.id, { contributorId, workRef }), `Work submitted for #${c.id}`)}
          >
            Submit migration work
          </button>
        </div>
      )}

      {c.status === "WORK_SUBMITTED" && (
        <div className="action">
          <label className="small muted">Approve as (demo identity)</label>
          <select value={approverId} onChange={(e) => setApproverId(e.target.value)}>
            {actors.filter((a) => a.role !== "adapter").map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <button
            className="btn btn-success"
            disabled={busy}
            onClick={() =>
              run(
                () => api.approve(c.id, { actorId: approverId }),
                (r) => `#${c.id} approved and paid.` + (r.cascadeTriggered.length ? ` Cascade triggered #${r.cascadeTriggered.join(", #")}` : "")
              )
            }
          >
            Approve & release
          </button>
        </div>
      )}

      {c.txs.length > 0 && (
        <table className="txs">
          <tbody>
            {c.txs.map((t) => (
              <tr key={t.hash}>
                <td>{t.label}</td>
                <td className="mono" title={t.hash}>{short(t.hash)}</td>
                <td className="muted">block {t.block}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  );
}
