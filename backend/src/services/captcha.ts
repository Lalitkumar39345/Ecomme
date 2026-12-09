import crypto from "node:crypto";
import { env } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";

const CAPTCHA_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const usedNonces = new Map<string, number>();

function cleanupExpiredNonces(): void {
  const now = Date.now();
  for (const [nonce, exp] of usedNonces.entries()) {
    if (exp <= now) {
      usedNonces.delete(nonce);
    }
  }
}

function signCaptchaPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", env.jwtSecret)
    .update(`captcha:${payloadB64}`)
    .digest("hex");
}

function buildCaptchaSvg(code: string): string {
  const width = 180;
  const height = 56;
  const colors = ["#1e1b4b", "#4338ca", "#0f766e", "#b45309", "#be123c"];

  const noiseLines = Array.from({ length: 6 }, () => {
    const x1 = crypto.randomInt(0, width);
    const y1 = crypto.randomInt(0, height);
    const x2 = crypto.randomInt(0, width);
    const y2 = crypto.randomInt(0, height);
    const color = colors[crypto.randomInt(0, colors.length)] ?? "#4338ca";
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.4" opacity="0.35" />`;
  }).join("");

  const dots = Array.from({ length: 18 }, () => {
    const cx = crypto.randomInt(6, width - 6);
    const cy = crypto.randomInt(6, height - 6);
    const color = colors[crypto.randomInt(0, colors.length)] ?? "#64748b";
    return `<circle cx="${cx}" cy="${cy}" r="1.4" fill="${color}" opacity="0.45" />`;
  }).join("");

  const chars = code
    .split("")
    .map((ch, idx) => {
      const x = 22 + idx * 24 + crypto.randomInt(-2, 3);
      const y = 37 + crypto.randomInt(-4, 5);
      const rot = crypto.randomInt(-18, 19);
      const color = colors[crypto.randomInt(0, colors.length)] ?? "#1e1b4b";
      return `<text x="${x}" y="${y}" fill="${color}" font-size="25" font-weight="800" font-family="monospace, sans-serif" transform="rotate(${rot} ${x} ${y})">${ch}</text>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="100%" height="100%" rx="10" fill="#f1f5f9" />
    ${noiseLines}
    ${dots}
    ${chars}
  </svg>`;
}

export function createCaptchaChallenge(): {
  captchaToken: string;
  svg: string;
} {
  cleanupExpiredNonces();

  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += CAPTCHA_CHARS[crypto.randomInt(0, CAPTCHA_CHARS.length)] ?? "A";
  }

  const nonce = crypto.randomBytes(10).toString("hex");
  const expiresAt = Date.now() + CAPTCHA_TTL_MS;
  const answerHash = crypto
    .createHmac("sha256", env.jwtSecret)
    .update(code.toUpperCase())
    .digest("hex");

  const payloadB64 = Buffer.from(
    JSON.stringify({ nonce, answerHash, expiresAt }),
    "utf8"
  ).toString("base64url");
  const sig = signCaptchaPayload(payloadB64);

  return {
    captchaToken: `${payloadB64}.${sig}`,
    svg: buildCaptchaSvg(code),
  };
}

export function verifyCaptchaChallenge(
  captchaToken: string | undefined,
  captchaAnswer: string | undefined
): void {
  cleanupExpiredNonces();

  if (!captchaToken || !captchaAnswer?.trim()) {
    throw new HttpError(400, "Please solve the CAPTCHA");
  }

  const parts = captchaToken.split(".");
  if (parts.length !== 2) {
    throw new HttpError(400, "Invalid CAPTCHA token");
  }

  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) {
    throw new HttpError(400, "Invalid CAPTCHA token");
  }

  const expectedSig = signCaptchaPayload(payloadB64);
  if (expectedSig !== sig) {
    throw new HttpError(400, "Invalid CAPTCHA signature");
  }

  let parsed: { nonce: string; answerHash: string; expiresAt: number };
  try {
    parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { nonce: string; answerHash: string; expiresAt: number };
  } catch {
    throw new HttpError(400, "Corrupted CAPTCHA token");
  }

  if (Date.now() > parsed.expiresAt) {
    throw new HttpError(400, "CAPTCHA has expired. Please refresh it.");
  }

  if (usedNonces.has(parsed.nonce)) {
    throw new HttpError(400, "CAPTCHA already used. Please refresh it.");
  }

  const candidateHash = crypto
    .createHmac("sha256", env.jwtSecret)
    .update(captchaAnswer.trim().toUpperCase())
    .digest("hex");

  if (candidateHash !== parsed.answerHash) {
    throw new HttpError(400, "Incorrect CAPTCHA text. Please try again.");
  }

  usedNonces.set(parsed.nonce, parsed.expiresAt);
}
