// Draws the ecosystem as a small SVG graph. Arrow = "depends on".
const POSITIONS = {
  "library-a": { x: 200, y: 60 },
  "project-b": { x: 85, y: 230 },
  "project-c": { x: 315, y: 230 },
};
const W = 150;
const H = 62;

const STATUS_ORDER = ["WORK_SUBMITTED", "TRIGGERED", "FUNDED", "RELEASED"];

function nodeStatus(projectId, commitments) {
  const mine = commitments.filter((c) => c.projectId === projectId);
  if (!mine.length) return null;
  const top = STATUS_ORDER.find((s) => mine.some((c) => c.status === s));
  return { count: mine.length, status: top };
}

export default function DependencyGraph({ projects, dependencies, commitments }) {
  const pos = (id, i) => POSITIONS[id] || { x: 80 + i * 140, y: 360 };

  return (
    <svg viewBox="0 0 400 320" className="graph" role="img" aria-label="Dependency graph">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="#8a94a6" />
        </marker>
      </defs>

      {dependencies.map((d) => {
        const from = pos(d.from, 0);
        const to = pos(d.to, 0);
        // stop the line at the edge of the target box
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const scale = Math.min(Math.abs((W / 2 + 4) / (dx || 1e-9)), Math.abs((H / 2 + 4) / (dy || 1e-9)));
        const x2 = to.x - dx * scale;
        const y2 = to.y - dy * scale;
        const x1 = from.x + dx * scale;
        const y1 = from.y + dy * scale;
        return (
          <g key={`${d.from}-${d.to}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} className="edge" markerEnd="url(#arrow)" />
            <text x={(x1 + x2) / 2 + 6} y={(y1 + y2) / 2} className="edge-label">{d.range}</text>
          </g>
        );
      })}

      {projects.map((p, i) => {
        const { x, y } = pos(p.id, i);
        const s = nodeStatus(p.id, commitments);
        return (
          <g key={p.id} transform={`translate(${x - W / 2}, ${y - H / 2})`}>
            <rect width={W} height={H} rx="8" className={`node ${s ? `node-${s.status}` : ""}`} />
            <text x="10" y="18" className="node-label">{p.label}</text>
            <text x="10" y="36" className="node-name">{p.name}@{p.version}</text>
            <text x="10" y="52" className="node-meta">
              {s ? `${s.count} commitment${s.count > 1 ? "s" : ""} · ${s.status.replace("_", " ")}` : p.kind}
            </text>
          </g>
        );
      })}
      <text x="8" y="312" className="edge-label">Arrow = depends on</text>
    </svg>
  );
}
