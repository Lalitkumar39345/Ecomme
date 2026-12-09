import dns from "node:dns/promises";
import { HttpError } from "../middleware/errorHandler.js";

const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "burnermail.io",
  "costcrown.com",
  "dispostable.com",
  "dropmail.me",
  "emailondeck.com",
  "ertinc.com",
  "fakeinbox.com",
  "getairmail.com",
  "getnada.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "harakirimail.com",
  "inboxbear.com",
  "maildrop.cc",
  "mailinator.com",
  "mailnesia.com",
  "mintemail.com",
  "moakt.com",
  "mohmal.com",
  "mytemp.email",
  "sharklasers.com",
  "temp-mail.io",
  "temp-mail.org",
  "tempmail.com",
  "tempmail.net",
  "tempmailo.com",
  "throwawaymail.com",
  "trashmail.com",
  "yopmail.com",
  "yopmail.fr",
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function validateDeliverableEmail(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    throw new HttpError(400, "Please enter a valid email address");
  }

  const domain = normalized.split("@")[1] ?? "";
  if (!domain) {
    throw new HttpError(400, "Invalid email domain");
  }

  if (DISPOSABLE_DOMAINS.has(domain)) {
    throw new HttpError(
      400,
      "Temporary / disposable email addresses are not allowed. Please use a permanent email (e.g. Gmail, Outlook)."
    );
  }

  try {
    const mxPromise = dns.resolveMx(domain);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("DNS_TIMEOUT")), 4000)
    );
    const mxRecords = await Promise.race([mxPromise, timeoutPromise]);
    if (!Array.isArray(mxRecords) || mxRecords.length === 0) {
      throw new HttpError(
        400,
        "This email domain does not have valid mail servers (MX records)"
      );
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const code = (err as { code?: string }).code ?? "";
    if (code === "ENOTFOUND" || code === "ENODATA" || code === "NXDOMAIN") {
      throw new HttpError(
        400,
        "Email domain does not exist or cannot receive emails"
      );
    }
    throw new HttpError(
      400,
      "Could not verify email domain mail server. Please check your email address."
    );
  }
}
