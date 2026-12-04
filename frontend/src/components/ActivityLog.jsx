const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

export default function ActivityLog({ activity }) {
  return (
    <div className="panel">
      <h2>Activity</h2>
      {activity.length === 0 && <p className="empty">Nothing has happened yet.</p>}
      <ul className="activity">
        {activity.map((a) => (
          <li key={a.id} className={`act act-${a.kind}`}>
            <span className="act-time">{time(a.at)}</span>
            <span className="act-kind">{a.kind}{a.simulated ? " · SIM" : ""}</span>
            <span className="act-msg">{a.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
