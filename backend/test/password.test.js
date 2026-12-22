import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { parseDateQuery } from "../utils/validation.js";

test("scrypt password hashes validate only the original password", async () => {
  const hash = await hashPassword("SangatAman123!");
  assert.notEqual(hash, "SangatAman123!");
  assert.equal(await verifyPassword("SangatAman123!", hash), true);
  assert.equal(await verifyPassword("kata-sandi-salah", hash), false);
});

test("password verification rejects malformed stored hashes", async () => {
  assert.equal(await verifyPassword("password", "not-a-hash"), false);
});

test("date query validation rejects impossible calendar dates", () => {
  assert.equal(parseDateQuery("2024-02-29", "from"), "2024-02-29");
  assert.throws(() => parseDateQuery("2025-02-29", "from"), { status: 422 });
  assert.throws(() => parseDateQuery("2025-13-01", "from"), { status: 422 });
});
