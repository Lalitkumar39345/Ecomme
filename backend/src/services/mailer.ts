import nodemailer from "nodemailer";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";

export interface EmailAttachment {
  filename: string;
  content: Buffer | string;
  contentType?: string;
}

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: EmailAttachment[];
}

export interface EmailSendResult {
  delivered: boolean;
  status: "sent" | "logged" | "failed";
  error?: string;
}

interface SmtpSettingsRow extends RowDataPacket {
  store_name: string | null;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_user: string | null;
  smtp_pass: string | null;
  smtp_from: string | null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface EmailTemplateOptions {
  storeName?: string;
  badge: string;
  badgeColor?: string;
  title: string;
  greeting: string;
  paragraphs: string[];
  highlightLabel?: string;
  highlightValue?: string;
  rows?: Array<{ label: string; value: string; bold?: boolean }>;
  footerNote?: string;
}

export function renderEmailTemplate(opts: EmailTemplateOptions): string {
  const store = escapeHtml(opts.storeName || "Ecomme");
  const badgeColor = opts.badgeColor ?? "#4f46e5";

  const paragraphsHtml = opts.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.6;">${escapeHtml(
          p
        )}</p>`
    )
    .join("");

  const highlightHtml =
    opts.highlightValue !== undefined
      ? `<div style="margin:22px 0;padding:18px 20px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;text-align:center;">
          ${
            opts.highlightLabel
              ? `<div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#4f46e5;margin-bottom:8px;">${escapeHtml(
                  opts.highlightLabel
                )}</div>`
              : ""
          }
          <div style="font-size:30px;font-weight:800;letter-spacing:8px;color:#0f172a;font-family:'Courier New',monospace;">${escapeHtml(
            opts.highlightValue
          )}</div>
        </div>`
      : "";

  const rowsHtml =
    opts.rows && opts.rows.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;overflow:hidden;background:#f8fafc;">
          ${opts.rows
            .map(
              (r, idx) =>
                `<tr>
                  <td style="padding:10px 14px;font-size:14px;color:${
                    r.bold ? "#0f172a" : "#475569"
                  };font-weight:${r.bold ? "700" : "500"};${
                    idx > 0 ? "border-top:1px solid #e2e8f0;" : ""
                  }">${escapeHtml(r.label)}</td>
                  <td align="right" style="padding:10px 14px;font-size:14px;color:#0f172a;font-weight:${
                    r.bold ? "800" : "600"
                  };${idx > 0 ? "border-top:1px solid #e2e8f0;" : ""}">${escapeHtml(
                  r.value
                )}</td>
                </tr>`
            )
            .join("")}
        </table>`
      : "";

  const footerText =
    opts.footerNote ??
    `This is an automated message from ${opts.storeName || "Ecomme"}. Please do not reply directly to this email.`;

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
            <tr>
              <td style="background:#0f172a;padding:24px 28px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="color:#ffffff;font-size:20px;font-weight:800;letter-spacing:-0.3px;">
                      ${store}<span style="color:#818cf8;">.</span>
                    </td>
                    <td align="right">
                      <span style="display:inline-block;padding:5px 11px;border-radius:999px;background:${badgeColor};color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.7px;text-transform:uppercase;">
                        ${escapeHtml(opts.badge)}
                      </span>
                    </td>
                  </tr>
                </table>
                <div style="margin-top:14px;color:#f8fafc;font-size:20px;font-weight:700;line-height:1.3;">
                  ${escapeHtml(opts.title)}
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 14px;color:#0f172a;font-size:16px;font-weight:700;">
                  ${escapeHtml(opts.greeting)}
                </p>
                ${paragraphsHtml}
                ${highlightHtml}
                ${rowsHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px;line-height:1.5;">
                ${escapeHtml(footerText)}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function resolveSmtpConfig(): Promise<{
  storeName: string;
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}> {
  let storeName = "Ecomme";
  try {
    const [rows] = await pool.query<SmtpSettingsRow[]>(
      "SELECT store_name, smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from FROM store_settings WHERE id = 1"
    );
    const dbCfg = rows[0];
    if (dbCfg?.store_name) {
      storeName = dbCfg.store_name.trim();
    }
    if (dbCfg?.smtp_host && dbCfg.smtp_user && dbCfg.smtp_pass) {
      return {
        storeName,
        host: dbCfg.smtp_host.trim(),
        port: Number(dbCfg.smtp_port ?? 587),
        user: dbCfg.smtp_user.trim(),
        pass: dbCfg.smtp_pass,
        from:
          dbCfg.smtp_from?.trim() ||
          `${storeName} <${dbCfg.smtp_user.trim()}>`,
      };
    }
  } catch {
    // fallback to env
  }

  return {
    storeName,
    host: env.smtp.host,
    port: env.smtp.port,
    user: env.smtp.user,
    pass: env.smtp.pass,
    from:
      env.smtp.from ||
      (env.smtp.user ? `${storeName} <${env.smtp.user}>` : ""),
  };
}

export async function getStoreBrandName(): Promise<string> {
  const cfg = await resolveSmtpConfig();
  return cfg.storeName;
}

export async function isSmtpConfigured(): Promise<boolean> {
  const cfg = await resolveSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

export async function sendNotificationEmail(
  payload: EmailPayload
): Promise<EmailSendResult> {
  const { to, subject, text, html, attachments } = payload;
  const smtp = await resolveSmtpConfig();

  const renderedHtml =
    html ??
    renderEmailTemplate({
      storeName: smtp.storeName,
      badge: "Notification",
      title: subject,
      greeting: "Hello,",
      paragraphs: text.split(/\n+/).filter(Boolean),
    });

  let status: "sent" | "logged" | "failed" = "logged";
  let delivered = false;
  let errorMessage: string | undefined;

  if (smtp.host && smtp.user && smtp.pass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: {
          user: smtp.user,
          pass: smtp.pass,
        },
      });

      await transporter.sendMail({
        from: smtp.from || smtp.user,
        to,
        subject,
        text,
        html: renderedHtml,
        ...(attachments && attachments.length > 0 ? { attachments } : {}),
      });
      status = "sent";
      delivered = true;
    } catch (err) {
      status = "failed";
      errorMessage =
        err instanceof Error ? err.message : "SMTP delivery failed";
      console.error("Nodemailer SMTP error:", err);
    }
  } else {
    console.log(`[Email Not Sent - SMTP Missing -> ${to}] ${subject}`);
  }

  try {
    await pool.query(
      "INSERT INTO email_logs (recipient_email, subject, body, status) VALUES (?, ?, ?, ?)",
      [to, subject, text, status]
    );
  } catch (err) {
    console.error("Failed to record email log:", err);
  }

  return errorMessage
    ? { delivered, status, error: errorMessage }
    : { delivered, status };
}
