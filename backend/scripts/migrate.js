import "dotenv/config";
import { pool } from "../db/pool.js";

async function hasColumn(connection, table, column) {
  const [rows] = await connection.execute(
    `SELECT 1 FROM information_schema.columns
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, column],
  );
  return rows.length > 0;
}

async function migrate() {
  const connection = await pool.getConnection();
  let lockAcquired = false;
  try {
    const [locks] = await connection.execute("SELECT GET_LOCK('nexora.schema-migration', 10) AS acquired");
    lockAcquired = Number(locks[0]?.acquired) === 1;
    if (!lockAcquired) throw new Error("Tidak dapat mengunci proses migrasi.");

    if (!(await hasColumn(connection, "cart_items", "variant_key"))) {
      await connection.execute(
        "ALTER TABLE cart_items ADD COLUMN variant_key VARCHAR(120) NOT NULL DEFAULT '' AFTER package_id",
      );
      await connection.execute(
        `UPDATE cart_items ci
         INNER JOIN product_packages pp ON pp.id = ci.package_id
         SET ci.variant_key = pp.name
         WHERE ci.variant_key = ''`,
      );
      console.log("Added cart_items.variant_key for variable service options.");
    } else {
      console.log("cart_items.variant_key already exists.");
    }
    await connection.execute(
      `CREATE TABLE IF NOT EXISTS manual_expenses (
        id CHAR(36) NOT NULL PRIMARY KEY,
        description VARCHAR(160) NOT NULL,
        amount BIGINT UNSIGNED NOT NULL,
        entry_type ENUM('expense', 'cash_adjustment') NOT NULL DEFAULT 'expense',
        expense_date DATE NOT NULL,
        category VARCHAR(60) NOT NULL,
        created_by VARCHAR(64) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_manual_expenses_date (expense_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
    if (!(await hasColumn(connection, "manual_expenses", "entry_type"))) {
      await connection.execute(
        "ALTER TABLE manual_expenses ADD COLUMN entry_type ENUM('expense', 'cash_adjustment') NOT NULL DEFAULT 'expense' AFTER amount",
      );
    }
    console.log("manual_expenses table is ready.");
  } finally {
    if (lockAcquired) await connection.execute("SELECT RELEASE_LOCK('nexora.schema-migration')");
    connection.release();
  }
}

migrate()
  .catch((error) => {
    console.error(`Migration failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => pool.end());
