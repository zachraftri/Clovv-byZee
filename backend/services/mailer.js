import nodemailer from "nodemailer";

let transport;

function getTransport() {
  if (transport) return transport;
  if (!process.env.SMTP_HOST) return null;
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD || "",
    } : undefined,
  });
  return transport;
}

export async function sendPasswordResetEmail(email, token) {
  const smtp = getTransport();
  if (!smtp) return false;
  const resetUrl = new URL("/reset-password", process.env.FRONTEND_URL || "http://localhost:8443");
  resetUrl.searchParams.set("token", token);
  await smtp.sendMail({
    from: process.env.SMTP_FROM || "NEXORA <no-reply@nexora.local>",
    to: email,
    subject: "Reset kata sandi NEXORA",
    text: `Gunakan tautan ini untuk membuat kata sandi baru. Tautan berlaku terbatas dan hanya dapat digunakan sekali:\n\n${resetUrl.toString()}`,
  });
  return true;
}
