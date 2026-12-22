import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt$${salt}$${Buffer.from(derivedKey).toString("hex")}`;
}

export async function verifyPassword(password, encodedHash) {
  if (typeof encodedHash !== "string") return false;
  const [algorithm, salt, storedHex, extra] = encodedHash.split("$");
  if (algorithm !== "scrypt" || !salt || !storedHex || extra || !/^[a-f0-9]{128}$/i.test(storedHex)) return false;
  const derivedKey = Buffer.from(await scrypt(password, salt, KEY_LENGTH));
  const storedKey = Buffer.from(storedHex, "hex");
  return storedKey.length === derivedKey.length && timingSafeEqual(storedKey, derivedKey);
}