import nodemailer from "nodemailer";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
}

export async function sendNotificationEmail(
  payload: EmailPayload
): Promise<void> {
  const { to, subject, text } = payload;
  let status: "sent" | "logged" | "failed" = "logged";

  if (env.smtp.host && env.smtp.user && env.smtp.pass) {
    try {
      const transporter = nodemailer.createTransport({
        host: env.smtp.host,
        port: env.smtp.port,
        secure: env.smtp.port === 465,
        auth: {
          user: env.smtp.user,
          pass: env.smtp.pass,
        },
      });

      await transporter.sendMail({
        from: env.smtp.from,
        to,
        subject,
        text,
      });
      status = "sent";
    } catch (err) {
      status = "failed";
      console.error("Nodemailer SMTP error:", err);
    }
  } else {
    console.log(`[Email Preview -> ${to}] ${subject}\n${text}`);
  }

  try {
    await pool.query(
      "INSERT INTO email_logs (recipient_email, subject, body, status) VALUES (?, ?, ?, ?)",
      [to, subject, text, status]
    );
  } catch (err) {
    console.error("Failed to record email log:", err);
  }
}
