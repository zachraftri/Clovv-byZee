import "dotenv/config";
import { pool } from "../db/pool.js";
import { hashPassword } from "../utils/password.js";

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";
const name = process.env.ADMIN_NAME || "NEXORA Admin";

if (!email || password.length < 12 || password.length > 128) {
  console.error("Isi ADMIN_EMAIL dan ADMIN_PASSWORD (12-128 karakter) dulu.");
  process.exit(1);
}

try {
  const hash = await hashPassword(password);
  const [rows] = await pool.execute("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
  if (rows.length) {
    await pool.execute(
      "UPDATE users SET name = ?, password_hash = ?, role = 'admin' WHERE id = ?",
      [name, hash, rows[0].id],
    );
    await pool.execute("DELETE FROM sessions WHERE user_id = ?", [rows[0].id]);
    console.log(`OK: akun ${email} diperbarui menjadi admin.`);
  } else {
    await pool.execute(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
      [name, email, hash],
    );
    console.log(`OK: akun admin ${email} dibuat.`);
  }
} catch (error) {
  console.error("Gagal:", error.code || error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}