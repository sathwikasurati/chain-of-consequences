// All calls from the browser to our backend API live here.
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

async function request(path, { method = "GET", body } = {}) {
  const res = await fetch(`${API_BASE}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  state: () => request("/state"),
  status: () => request("/status"),
  reconnect: () => request("/chain/reconnect", { method: "POST" }),
  reset: () => request("/reset", { method: "POST" }),
  createCommitment: (body) => request("/commitments", { method: "POST", body }),
  simulateRelease: (body) => request("/events/simulate-release", { method: "POST", body }),
  submitWork: (id, body) => request(`/commitments/${id}/submit`, { method: "POST", body }),
  approve: (id, body) => request(`/commitments/${id}/approve`, { method: "POST", body }),
};
