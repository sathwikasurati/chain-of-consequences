import { api } from "../api.js";

// compact = small badge in the header; otherwise a panel with balances.
export default function ChainPanel({ status, actors, run, busy, compact }) {
  const chain = status?.chain;
  if (compact) {
    return (
      <span className={`pill ${chain?.enabled ? "pill-ok" : "pill-warn"}`} title={chain?.reason || chain?.address}>
        {chain?.enabled ? `Local chain ${chain.chainId} · connected` : "Blockchain: off-chain mode"}
      </span>
    );
  }

  const byId = Object.fromEntries((actors || []).map((a) => [a.id, a]));
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Blockchain</h2>
        <button className="btn btn-ghost" disabled={busy} onClick={() => run(api.reconnect, (s) => (s.enabled ? "Blockchain connected" : `Still off-chain: ${s.reason}`))}>
          Reconnect
        </button>
      </div>
      {chain?.enabled ? (
        <>
          <div className="small">Escrow contract <span className="mono">{chain.address}</span></div>
          <div className="muted small">Local Hardhat network (chainId {chain.chainId}). Test ETH only, no real money.</div>
          <table className="txs">
            <tbody>
              {status.balances.filter((b) => byId[b.actorId]?.role !== "adapter").map((b) => (
                <tr key={b.actorId}>
                  <td>{byId[b.actorId]?.name}</td>
                  <td className="mono num">{Number(b.eth).toFixed(4)} ETH</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <>
          <p className="muted small">
            Not connected: {chain?.reason || "unknown"}. The app still works and labels every commitment as an off-chain record.
          </p>
          {status?.persistence && !status.persistence.durable && (
            <p className="muted small">
              Demo persistence: ephemeral serverless memory/tmp (state may reset across cold starts or instances unless an external store is configured).
            </p>
          )}
        </>
      )}
    </div>
  );
}
