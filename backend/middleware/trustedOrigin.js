import { HttpError } from "../utils/httpError.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export function trustedOrigin(req, res, next) {
  if (safeMethods.has(req.method) || !req.get("origin")) return next();
  const allowed = (process.env.FRONTEND_ORIGINS || "http://localhost:8443")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (!allowed.includes(req.get("origin"))) {
    return next(new HttpError(403, "Origin tidak diizinkan."));
  }
  return next();
}
