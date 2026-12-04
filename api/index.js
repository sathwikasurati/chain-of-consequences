import app, { ensureInitialized } from "../backend/src/server.js";

export default async function handler(req, res) {
  await ensureInitialized();
  return app(req, res);
}
