// OWNER: Member 4 (Integration)
// EVENT ADAPTER: translates "outside world" events (here: a GitHub release
// webhook payload) into the protocol's own simple event format:
//     { type: "CRITICAL_RELEASE", source: "library-a", details: {...} }
// Today we feed it a SIMULATED payload. Tomorrow a real GitHub webhook can
// call fromGithubRelease() with the real payload and nothing else changes.

import { httpError } from "./errors.js";

// Which GitHub repository belongs to which project in our ecosystem.
const REPO_TO_PROJECT = {
  "parse-kit": "library-a",
  "invoice-api": "project-b",
  "ledger-sync": "project-c",
};

const CRITICAL_PATTERN = /\b(critical|security|vulnerability|cve-\d{4}-\d+)\b/i;

export function fromGithubRelease(payload, { simulated = false } = {}) {
  const repo = payload?.repository?.name;
  const source = REPO_TO_PROJECT[repo];
  if (!source) throw httpError(400, `Event adapter: unknown repository "${repo}"`);

  const release = payload.release || {};
  const text = `${release.name || ""} ${release.body || ""}`;
  const critical = CRITICAL_PATTERN.test(text);

  return {
    type: critical ? "CRITICAL_RELEASE" : "RELEASE",
    source,
    simulated,
    details: {
      repository: repo,
      version: release.tag_name,
      title: release.name,
      notes: release.body,
    },
  };
}

// Builds the same shape GitHub sends for a "release published" webhook.
export function simulatedGithubRelease({ repository = "parse-kit", version = "2.0.0", advisory } = {}) {
  return {
    action: "published",
    repository: { name: repository, full_name: `demo-org/${repository}` },
    release: {
      tag_name: `v${version}`,
      name: `v${version} — critical security release`,
      body: advisory || "Fixes CVE-2026-0001 (critical): unsafe YAML tag resolution. Breaking change: parse() is now async.",
    },
  };
}
