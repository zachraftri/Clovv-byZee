import { pool } from "../db/pool.js";
import { HttpError } from "../utils/httpError.js";
import { sessionCookieName, sessionIdFromToken, sessionCookieOptions } from "../utils/session.js";

export async function optionalAuth(req, res, next) {
  const token = req.cookies?.[sessionCookieName];
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    req.user = null;
    return next();
  }

  try {
    const [rows] = await pool.execute(
      `SELECT u.id, u.name, u.email, u.role, u.whatsapp_number
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > NOW()
       LIMIT 1`,
      [sessionIdFromToken(token)],
    );
    if (!rows.length) {
      res.clearCookie(sessionCookieName, sessionCookieOptions());
      req.user = null;
      return next();
    }

    req.user = {
      id: String(rows[0].id),
      name: rows[0].name,
      email: rows[0].email,
      role: rows[0].role,
      whatsapp: rows[0].whatsapp_number || undefined,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) return next(new HttpError(401, "Sesi tidak valid atau telah berakhir."));
  return next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new HttpError(401, "Sesi tidak valid atau telah berakhir."));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, "Anda tidak memiliki izin untuk tindakan ini."));
    return next();
  };
}

export function requireOwnership(resolveOwnerId) {
  return async (req, res, next) => {
    if (!req.user) return next(new HttpError(401, "Sesi tidak valid atau telah berakhir."));
    try {
      const ownerId = await resolveOwnerId(req);
      if (ownerId === null || ownerId === undefined) return next(new HttpError(404, "Data tidak ditemukan."));
      if (String(ownerId) !== String(req.user.id)) {
        return next(new HttpError(403, "Anda tidak memiliki akses ke data ini."));
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
