// OWNER: Member 2 (Backend)
// Very small "database": one JSON file on disk (backend/data/db.json).
// Good enough for a demo; can be swapped for MongoDB later without touching the engine.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seed } from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = process.env.DB_FILE || path.join(__dirname, "..", "data", "db.json");

export const db = {};

function emptyDynamicData() {
  return { commitments: [], events: [], activity: [], notifications: [], counters: {} };
}

function applySeed() {
  // Static data always comes from seed.js, so edits to seed.js show up after a restart.
  db.projects = structuredClone(seed.projects);
  db.dependencies = structuredClone(seed.dependencies);
  db.actors = structuredClone(seed.actors);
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
  Object.assign(db, stored);
  applySeed();
}

export function save() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

export function resetDb() {
  for (const key of Object.keys(db)) delete db[key];
  Object.assign(db, emptyDynamicData());
  applySeed();
  save();
}

export function nextId(name) {
  db.counters[name] = (db.counters[name] || 0) + 1;
  return db.counters[name];
}

load();
