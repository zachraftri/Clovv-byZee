import { createHash, randomBytes } from "node:crypto";
import { pool, withTransaction } from "../db/pool.js";
import { sendPasswordResetEmail } from "../services/mailer.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { HttpError } from "../utils/httpError.js";
import { emailValue, passwordValue, requiredString } from "../utils/validation.js";
import { newSessionToken, sessionCookieName, sessionCookieOptions, sessionIdFromToken } from "../utils/session.js";

const userFields = "id, name, email, role, whatsapp_number";

function publicUser(user) {
  return {
    id: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    whatsapp: user.whatsapp_number || undefined,
  };
}

export async function register(req, res, next) {
  try {
    const name = requiredString(req.body?.name, "name", { min: 2, max: 120 });
    const email = emailValue(req.body?.email);
    const password = passwordValue(req.body?.password);
    const passwordHash = await hashPassword(password);
    const [result] = await pool.execute(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'customer')`,
      [name, email, passwordHash],
    );
    const [rows] = await pool.execute(`SELECT ${userFields} FROM users WHERE id = ?`, [result.insertId]);
    return res.status(201).json({ user: publicUser(rows[0]) });
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const email = emailValue(req.body?.email);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const [rows] = await pool.execute(
      `SELECT ${userFields}, password_hash
       FROM users WHERE email = ? LIMIT 1`,
      [email],
    );
    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      throw new HttpError(401, "Email atau kata sandi salah.");
    }

    const { token, id } = newSessionToken();
    const ttlDays = Math.max(1, Number(process.env.SESSION_TTL_DAYS || 7));
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
    await pool.execute(
      `INSERT INTO sessions (id, user_id, ip_address, user_agent, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, user.id, req.ip || null, String(req.get("user-agent") || "").slice(0, 255), expiresAt],
    );
    res.cookie(sessionCookieName, token, sessionCookieOptions());
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
}

export async function currentSession(req, res) {
  return res.json({ user: req.user });
}

export async function logout(req, res, next) {
  try {
    const token = req.cookies?.[sessionCookieName];
    if (token && /^[a-f0-9]{64}$/i.test(token)) {
      await pool.execute("DELETE FROM sessions WHERE id = ?", [sessionIdFromToken(token)]);
    }
    res.clearCookie(sessionCookieName, sessionCookieOptions());
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const email = emailValue(req.body?.email);
    const [rows] = await pool.execute(
      "SELECT id, email FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (rows.length) {
      const token = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const ttlMinutes = Math.max(5, Number(process.env.PASSWORD_RESET_TTL_MINUTES || 60));
      const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
      await withTransaction(async (connection) => {
        await connection.execute("DELETE FROM password_reset_tokens WHERE user_id = ?", [rows[0].id]);
        await connection.execute(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
           VALUES (?, ?, ?)`,
          [rows[0].id, tokenHash, expiresAt],
        );
      });
      try {
        const sent = await sendPasswordResetEmail(rows[0].email, token);
        if (!sent) console.warn("Password reset email not sent: SMTP is not configured.");
      } catch (mailError) {
        console.error("Password reset email delivery failed", { code: mailError?.code || "MAIL_ERROR" });
      }
    }
    return res.status(202).json({ message: "Jika email terdaftar, instruksi reset akan dikirim." });
  } catch (error) {
    return next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const token = requiredString(req.body?.token, "token", { min: 32, max: 256 });
    const password = passwordValue(req.body?.password);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const passwordHash = await hashPassword(password);

    await withTransaction(async (connection) => {
      const [rows] = await connection.execute(
        `SELECT id, user_id FROM password_reset_tokens
         WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
         LIMIT 1 FOR UPDATE`,
        [tokenHash],
      );
      if (!rows.length) throw new HttpError(422, "Token reset tidak valid atau telah kedaluwarsa.");
      const reset = rows[0];
      const [result] = await connection.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        [passwordHash, reset.user_id],
      );
      if (result.affectedRows !== 1) throw new HttpError(422, "Token reset tidak valid atau telah kedaluwarsa.");
      await connection.execute("UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?", [reset.id]);
      await connection.execute("DELETE FROM sessions WHERE user_id = ?", [reset.user_id]);
    });

    res.clearCookie(sessionCookieName, sessionCookieOptions());
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}
