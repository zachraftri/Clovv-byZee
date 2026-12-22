import { HttpError } from "./httpError.js";

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function requiredString(value, field, { min = 1, max = 255 } = {}) {
  if (typeof value !== "string") {
    throw new HttpError(422, "Data tidak valid.", { [field]: [`${field} harus berupa teks.`] });
  }
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new HttpError(422, "Data tidak valid.", { [field]: [`${field} harus memiliki ${min}-${max} karakter.`] });
  }
  return normalized;
}

export function emailValue(value) {
  const email = normalizeEmail(value);
  if (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(422, "Data tidak valid.", { email: ["Alamat email tidak valid."] });
  }
  return email;
}

export function passwordValue(value) {
  if (typeof value !== "string" || value.length < 12 || value.length > 128) {
    throw new HttpError(422, "Data tidak valid.", { password: ["Kata sandi harus memiliki 12-128 karakter."] });
  }
  return value;
}

export function positiveInteger(value, field, max = 1000000000) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) {
    throw new HttpError(422, "Data tidak valid.", { [field]: [`${field} harus berupa bilangan bulat positif.`] });
  }
  return number;
}

export function nonNegativeInteger(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new HttpError(500, "Nilai nominal database tidak valid.");
  }
  return number;
}

export function signedInteger(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new HttpError(500, "Nilai nominal database tidak valid.");
  return number;
}

export function parseDateQuery(value, field) {
  if (value === undefined) return null;
  const date = String(value);
  const parsed = Date.parse(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) {
    throw new HttpError(422, "Data tidak valid.", { [field]: ["Tanggal harus berformat YYYY-MM-DD."] });
  }
  return date;
}

export function objectValue(value, field) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(422, "Data tidak valid.", { [field]: ["Nilai harus berupa objek JSON."] });
  }
  return value;
}
