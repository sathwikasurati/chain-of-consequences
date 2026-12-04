import { useState } from "react";
import { api } from "../api.js";

export default function EventSimulator({ busy, run }) {
  const [version, setVersion] = useState("2.0.0");

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Upstream events</h2>
        <span className="pill pill-sim">SIMULATED</span>
      </div>
      <p className="muted small">
        Sends a GitHub-style "release published" payload for <b>parse-kit</b> (Library A) through the event adapter.
        No real GitHub repository is monitored today.
      </p>
      <label className="field">
        <span>Release version</span>
        <input value={version} onChange={(e) => setVersion(e.target.value)} />
      </label>
      <button
        className="btn btn-danger"
        disabled={busy || !version.trim()}
        onClick={() =>
          run(
            () => api.simulateRelease({ repository: "parse-kit", version: version.trim() }),
            (r) => r.triggered.length
              ? `Critical release processed. Triggered commitment #${r.triggered.join(", #")}`
              : "Critical release processed. No funded commitment was waiting for it"
          )
        }
      >
        Simulate critical release of Library A
      </button>
    </div>
  );
}
