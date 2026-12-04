// OWNER: Member 2 (Backend)
// Very small "database": one JSON file on disk locally (backend/data/db.json),
// an ephemeral /tmp file in read-only serverless environments, or optional
// Upstash Redis REST storage when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
// (or KV_REST_API_URL + KV_REST_API_TOKEN) are configured.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seed } from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DB_FILE =
  process.env.DB_FILE ||
  (IS_SERVERLESS
    ? path.join(os.tmpdir(), "chain-of-consequences-db.json")
    : path.join(__dirname, "..", "data", "db.json"));

const REDIS_URL = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").replace(/\/$/, "");
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
const REMOTE_KEY = process.env.COC_STORE_KEY || "coc:db:v1";
const HAS_REMOTE_STORE = Boolean(REDIS_URL && REDIS_TOKEN);

export const db = {};
let remoteSynced = false;

export function storeStatus() {
  if (HAS_REMOTE_STORE) {
    return { mode: "upstash-redis", durable: true, detail: "Synced with external Redis REST store" };
  }
  if (IS_SERVERLESS && !process.env.DB_FILE) {
    return {
      mode: "serverless-ephemeral",
      durable: false,
      detail: "Using serverless instance memory and /tmp (not shared across instances or durable across cold starts)",
    };
  }
  return { mode: "local-file", durable: true, detail: DB_FILE };
}

function emptyDynamicData() {
  return { commitments: [], events: [], activity: [], notifications: [], counters: {} };
}

function applySeed() {
  // Static data always comes from seed.js, so edits to seed.js show up after a restart.
  db.projects = structuredClone(seed.projects);
  db.dependencies = structuredClone(seed.dependencies);
  db.actors = structuredClone(seed.actors);
}

function hydrateFromObject(raw) {
  const stored = { ...emptyDynamicData(), ...(raw || {}) };
  for (const key of Object.keys(db)) delete db[key];
  Object.assign(db, stored);
  applySeed();
}

export function load() {
  let stored = emptyDynamicData();
  if (fs.existsSync(DB_FILE)) {
    try {
      stored = { ...stored, ...JSON.parse(fs.readFileSync(DB_FILE, "utf8")) };
    } catch {
      console.warn(`[store] ${DB_FILE} is unreadable, starting empty`);
    }
  }
  hydrateFromObject(stored);
}

export async function syncRemote() {
  if (!HAS_REMOTE_STORE) return;
  try {
    const res = await fetch(`${REDIS_URL}/get/${encodeURIComponent(REMOTE_KEY)}`, {
      headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data?.result === "string" && data.result.length > 0) {
      hydrateFromObject(JSON.parse(data.result));
    } else if (!remoteSynced) {
      await flushRemote();
    }
    remoteSynced = true;
  } catch (err) {
    console.warn(`[store] Remote store sync failed, continuing with local state: ${err.message}`);
  }
}

export async function flushRemote() {
  if (!HAS_REMOTE_STORE) return;
  try {
    const payload = JSON.stringify({
      commitments: db.commitments,
      events: db.events,
      activity: db.activity,
      notifications: db.notifications,
      counters: db.counters,
    });
    await fetch(`${REDIS_URL}/set/${encodeURIComponent(REMOTE_KEY)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${REDIS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });
  } catch (err) {
    console.warn(`[store] Remote store write failed: ${err.message}`);
  }
}

export function save() {
  try {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  } catch (err) {
    console.warn(`[store] Could not write ${DB_FILE}: ${err.message}`);
  }
}

export function resetDb() {
  hydrateFromObject(emptyDynamicData());
  save();
}

export function nextId(name) {
  db.counters[name] = (db.counters[name] || 0) + 1;
  return db.counters[name];
}

load();
