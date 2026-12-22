import "dotenv/config";
import { pool } from "../db/pool.js";
import { hashPassword } from "../utils/password.js";
import { emailValue, passwordValue, requiredString } from "../utils/validation.js";

async function seedAdmin() {
  const name = requiredString(process.env.SEED_ADMIN_NAME, "SEED_ADMIN_NAME", { min: 2, max: 120 });
  const email = emailValue(process.env.SEED_ADMIN_EMAIL);
  const password = passwordValue(process.env.SEED_ADMIN_PASSWORD);
  const connection = await pool.getConnection();
  let lockAcquired = false;
  try {
    const [locks] = await connection.execute("SELECT GET_LOCK('nexora.seed-admin', 10) AS acquired");
    lockAcquired = Number(locks[0]?.acquired) === 1;
    if (!lockAcquired) throw new Error("Tidak dapat mengunci proses seed admin.");

    const [admins] = await connection.execute("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    if (admins.length) throw new Error("Akun admin sudah ada; seed awal dibatalkan.");

    const passwordHash = await hashPassword(password);
    const [result] = await connection.execute(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'admin')`,
      [name, email, passwordHash],
    );
    console.log(`Admin pertama berhasil dibuat (user id ${result.insertId}).`);
  } finally {
    if (lockAcquired) await connection.execute("SELECT RELEASE_LOCK('nexora.seed-admin')");
    connection.release();
  }
}

seedAdmin()
  .catch((error) => {
    console.error(`Seed admin gagal: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => pool.end());