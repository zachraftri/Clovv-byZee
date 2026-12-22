import { HttpError } from "../utils/httpError.js";

export function notFound(req, res, next) {
  next(new HttpError(404, "Endpoint tidak ditemukan."));
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error?.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ message: "Data sudah terdaftar atau referensi sudah digunakan." });
  }
  if (error?.type === "entity.parse.failed" || error instanceof SyntaxError && "body" in error) {
    return res.status(400).json({ message: "Format JSON tidak valid." });
  }

  const status = Number.isInteger(error?.status) ? error.status : 500;
  if (status >= 500) {
    console.error("API request failed", {
      method: req.method,
      path: req.path,
      code: error?.code || "INTERNAL_ERROR",
      ...(process.env.NODE_ENV !== "production" ? { stack: error?.stack } : {}),
    });
  }
  const message = status >= 500 ? "Terjadi kesalahan pada server." : error.message;
  const response = { message };
  if (error instanceof HttpError && error.errors) response.errors = error.errors;
  return res.status(status).json(response);
}
