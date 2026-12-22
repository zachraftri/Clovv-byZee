import { createHash, randomBytes } from "node:crypto";

export const sessionCookieName = process.env.SESSION_COOKIE_NAME || "nexora_session";

export function newSessionToken() {
  const token = randomBytes(32).toString("hex");
  return { token, id: createHash("sha256").update(token).digest("hex") };
}

export function sessionIdFromToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionCookieOptions() {
  const sameSite = (process.env.SESSION_COOKIE_SAME_SITE || "lax").toLowerCase();
  return {
    httpOnly: true,
    secure: process.env.SESSION_COOKIE_SECURE === "true" || process.env.NODE_ENV === "production",
    sameSite: ["strict", "lax", "none"].includes(sameSite) ? sameSite : "lax",
    path: "/",
    maxAge: Number(process.env.SESSION_TTL_DAYS || 7) * 24 * 60 * 60 * 1000,
  };
}
