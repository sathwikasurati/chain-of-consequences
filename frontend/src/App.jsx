import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import DependencyGraph from "./components/DependencyGraph.jsx";
import CommitmentForm from "./components/CommitmentForm.jsx";
import CommitmentCard from "./components/CommitmentCard.jsx";
import ActivityLog from "./components/ActivityLog.jsx";
import ChainPanel from "./components/ChainPanel.jsx";
import EventSimulator from "./components/EventSimulator.jsx";

export default function App() {
  const [state, setState] = useState(null);
  const [status, setStatus] = useState(null);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [s, st] = await Promise.all([api.state(), api.status()]);
      setState(s);
      setStatus(st);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 3000); // keeps every open laptop in sync
    return () => clearInterval(timer);
  }, [refresh]);

  // Runs an action, shows a success/error message, then reloads data.
  const run = useCallback(
    async (action, successMessage) => {
      setBusy(true);
      try {
        const result = await action();
        setToast({ type: "success", text: typeof successMessage === "function" ? successMessage(result) : successMessage });
        await refresh();
        return true;
      } catch (e) {
        setToast({ type: "error", text: e.message });
        await refresh();
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh]
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.type === "error" ? 9000 : 5000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!state) {
    return (
      <div className="loading">
        {offline ? "Cannot reach the backend API. Locally, start it with: cd backend && npm run dev" : "Loading…"}
      </div>
    );
  }

  const actorsById = Object.fromEntries(state.actors.map((a) => [a.id, a]));
  const projectsById = Object.fromEntries(state.projects.map((p) => [p.id, p]));

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <div className="brand">Chain of Consequences</div>
          <div className="tagline">Event-driven commitments between open-source projects</div>
        </div>
        <div className="topbar-right">
          {offline && <span className="pill pill-error">Backend unreachable</span>}
          <ChainPanel status={status} compact />
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Clear all commitments and activity?")) run(api.reset, "Demo data reset");
            }}
          >
            Reset demo
          </button>
        </div>
      </header>

      {toast && <div className={`toast toast-${toast.type}`}>{toast.text}</div>}

      <main className="layout">
        <section className="col">
          <div className="panel">
            <h2>Ecosystem</h2>
            <DependencyGraph projects={state.projects} dependencies={state.dependencies} commitments={state.commitments} />
          </div>
          <EventSimulator busy={busy} run={run} />
          <ChainPanel status={status} actors={state.actors} run={run} busy={busy} />
        </section>

        <section className="col col-wide">
          <div className="panel">
            <div className="panel-head">
              <h2>Commitments</h2>
              <span className="muted">{state.commitments.length} total</span>
            </div>
            {state.commitments.length === 0 && (
              <p className="empty">No commitments yet. Create one below. Start with Project B.</p>
            )}
            {state.commitments.map((c) => (
              <CommitmentCard key={c.id} c={c} actors={state.actors} actorsById={actorsById} projectsById={projectsById} busy={busy} run={run} />
            ))}
          </div>
          <CommitmentForm
            projects={state.projects}
            actors={state.actors}
            commitments={state.commitments}
            busy={busy}
            run={run}
            chainEnabled={!!status?.chain?.enabled}
          />
        </section>

        <section className="col">
          <ActivityLog activity={state.activity} />
        </section>
      </main>
    </div>
  );
}
