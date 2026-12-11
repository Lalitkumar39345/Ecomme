import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const dbHost = process.env.DB_HOST ?? "localhost";
const isLocalDb = ["localhost", "127.0.0.1", "::1"].includes(dbHost);
const rawCors = process.env.CORS_ORIGIN ?? "http://localhost:5173";
const corsOrigins = rawCors
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

export const env = {
  port: Number(process.env.PORT ?? 5000),
  db: {
    host: dbHost,
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "ecomme_db",
    ssl:
      process.env.DB_SSL === "true" ||
      (process.env.DB_SSL !== "false" && !isLocalDb),
  },
  jwtSecret: process.env.JWT_SECRET ?? "ecomme-dev-secret-change-in-production",
  corsOrigin: corsOrigins[0] ?? "http://localhost:5173",
  corsOrigins,
  apiPublicUrl: (
    process.env.API_PUBLIC_URL ??
    process.env.RENDER_EXTERNAL_URL ??
    ""
  ).replace(/\/+$/, ""),
  smtp: {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? "",
    pass: process.env.SMTP_PASS ?? "",
    from: process.env.SMTP_FROM ?? "Ecomme Store <no-reply@ecomme.local>",
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID ?? "",
    keySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
  },
  oauth: {
    googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    facebookAppId: process.env.FACEBOOK_APP_ID ?? "",
    facebookAppSecret: process.env.FACEBOOK_APP_SECRET ?? "",
    githubClientId: process.env.GITHUB_CLIENT_ID ?? "",
    githubClientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
  },
} as const;
