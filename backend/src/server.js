import "dotenv/config";
import app from "./app.js";
import { pool } from "../db/pool.js";

const port = Number(process.env.PORT || 4000);
const server = app.listen(port, () => {
  console.log(`NEXORA API listening on port ${port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received; closing NEXORA API.`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
