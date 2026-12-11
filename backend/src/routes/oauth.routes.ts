import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";
import { signToken } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import {
  getStoreBrandName,
  renderEmailTemplate,
  sendNotificationEmail,
} from "../services/mailer.js";
import type { UserRole } from "../types/index.js";

type OAuthProvider = "google" | "facebook" | "github";

interface OAuthCreds {
  clientId: string;
  clientSecret: string;
}

interface SettingsOAuthRow extends RowDataPacket {
  allow_registration: number;
  google_client_id: string | null;
  google_client_secret: string | null;
  facebook_app_id: string | null;
  facebook_app_secret: string | null;
  github_client_id: string | null;
  github_client_secret: string | null;
}

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: number;
  auth_provider: string;
}

function isValidProvider(val: string): val is OAuthProvider {
  return val === "google" || val === "facebook" || val === "github";
}

function signState(payload: {
  provider: OAuthProvider;
  from: string;
  exp: number;
  nonce: string;
}): string {
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", env.jwtSecret)
    .update(`oauth:${b64}`)
    .digest("hex");
  return `${b64}.${sig}`;
}

function verifyState(rawState: string, expectedProvider: OAuthProvider): string {
  const [b64, sig] = rawState.split(".");
  if (!b64 || !sig) {
    throw new HttpError(400, "Invalid OAuth state");
  }

  const expected = crypto
    .createHmac("sha256", env.jwtSecret)
    .update(`oauth:${b64}`)
    .digest("hex");
  if (expected !== sig) {
    throw new HttpError(400, "OAuth state signature mismatch");
  }

  const parsed = JSON.parse(
    Buffer.from(b64, "base64url").toString("utf8")
  ) as {
    provider: OAuthProvider;
    from: string;
    exp: number;
  };

  if (parsed.provider !== expectedProvider || Date.now() > parsed.exp) {
    throw new HttpError(400, "OAuth session expired. Please try again.");
  }

  return parsed.from.startsWith("/") ? parsed.from : "/";
}

async function resolveProviderCreds(
  provider: OAuthProvider
): Promise<OAuthCreds & { allowRegistration: boolean }> {
  const [rows] = await pool.query<SettingsOAuthRow[]>(
    `SELECT allow_registration,
            google_client_id, google_client_secret,
            facebook_app_id, facebook_app_secret,
            github_client_id, github_client_secret
     FROM store_settings WHERE id = 1`
  );
  const s = rows[0];
  const allowRegistration = (s?.allow_registration ?? 1) === 1;

  if (provider === "google") {
    return {
      allowRegistration,
      clientId: s?.google_client_id?.trim() || env.oauth.googleClientId,
      clientSecret:
        s?.google_client_secret?.trim() || env.oauth.googleClientSecret,
    };
  }
  if (provider === "facebook") {
    return {
      allowRegistration,
      clientId: s?.facebook_app_id?.trim() || env.oauth.facebookAppId,
      clientSecret:
        s?.facebook_app_secret?.trim() || env.oauth.facebookAppSecret,
    };
  }
  return {
    allowRegistration,
    clientId: s?.github_client_id?.trim() || env.oauth.githubClientId,
    clientSecret:
      s?.github_client_secret?.trim() || env.oauth.githubClientSecret,
  };
}

function callbackUri(provider: OAuthProvider, req?: Request): string {
  if (env.apiPublicUrl) {
    return `${env.apiPublicUrl}/api/auth/oauth/${provider}/callback`;
  }
  const base = env.corsOrigin.replace(/\/+$/, "");
  if (req && !base.includes("localhost") && !base.includes("127.0.0.1")) {
    const host = req.get("host");
    if (host) {
      return `${req.protocol}://${host}/api/auth/oauth/${provider}/callback`;
    }
  }
  return `${base}/api/auth/oauth/${provider}/callback`;
}

function redirectLoginError(res: Response, message: string): void {
  const base = env.corsOrigin.replace(/\/+$/, "");
  res.redirect(`${base}/login?oauthError=${encodeURIComponent(message)}`);
}

const router = Router();

router.get(
  "/providers",
  asyncHandler(async (_req, res: Response) => {
    const [google, facebook, github] = await Promise.all([
      resolveProviderCreds("google"),
      resolveProviderCreds("facebook"),
      resolveProviderCreds("github"),
    ]);

    res.json({
      google: Boolean(google.clientId && google.clientSecret),
      facebook: Boolean(facebook.clientId && facebook.clientSecret),
      github: Boolean(github.clientId && github.clientSecret),
    });
  })
);

router.get(
  "/:provider",
  asyncHandler(async (req, res: Response) => {
    const providerParam = String(req.params.provider ?? "").toLowerCase();
    if (!isValidProvider(providerParam)) {
      throw new HttpError(404, "Unsupported OAuth provider");
    }

    const creds = await resolveProviderCreds(providerParam);
    const redirectUri = callbackUri(providerParam, req);

    if (!creds.clientId || !creds.clientSecret) {
      const label =
        providerParam.charAt(0).toUpperCase() + providerParam.slice(1);
      redirectLoginError(
        res,
        `${label} login is not configured yet. Admin can add ${label} Client ID & Secret in Admin Panel → Settings (Redirect URI: ${redirectUri}).`
      );
      return;
    }

    const from =
      typeof req.query.from === "string" && req.query.from.startsWith("/")
        ? req.query.from
        : "/";

    const state = signState({
      provider: providerParam,
      from,
      exp: Date.now() + 10 * 60 * 1000,
      nonce: crypto.randomBytes(8).toString("hex"),
    });

    if (providerParam === "google") {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.searchParams.set("client_id", creds.clientId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "openid email profile");
      url.searchParams.set("state", state);
      url.searchParams.set("prompt", "select_account");
      res.redirect(url.toString());
      return;
    }

    if (providerParam === "facebook") {
      const url = new URL("https://www.facebook.com/v19.0/dialog/oauth");
      url.searchParams.set("client_id", creds.clientId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("scope", "email,public_profile");
      url.searchParams.set("state", state);
      res.redirect(url.toString());
      return;
    }

    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", creds.clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", "read:user user:email");
    url.searchParams.set("state", state);
    res.redirect(url.toString());
  })
);

router.get(
  "/:provider/callback",
  asyncHandler(async (req, res: Response) => {
    const providerParam = String(req.params.provider ?? "").toLowerCase();
    if (!isValidProvider(providerParam)) {
      redirectLoginError(res, "Unsupported OAuth provider");
      return;
    }

    try {
      const errParam =
        typeof req.query.error_description === "string"
          ? req.query.error_description
          : typeof req.query.error === "string"
            ? req.query.error
            : "";
      if (errParam) {
        redirectLoginError(res, `OAuth cancelled: ${errParam}`);
        return;
      }

      const code = typeof req.query.code === "string" ? req.query.code : "";
      const rawState =
        typeof req.query.state === "string" ? req.query.state : "";
      if (!code || !rawState) {
        redirectLoginError(res, "Missing OAuth authorization code");
        return;
      }

      const from = verifyState(rawState, providerParam);
      const creds = await resolveProviderCreds(providerParam);
      if (!creds.clientId || !creds.clientSecret) {
        redirectLoginError(res, `${providerParam} OAuth is not configured`);
        return;
      }

      const redirectUri = callbackUri(providerParam, req);
      let profileName = "";
      let profileEmail = "";
      let providerId = "";

      if (providerParam === "google") {
        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: creds.clientId,
            client_secret: creds.clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        const tokenData = (await tokenRes.json()) as {
          access_token?: string;
          error_description?: string;
        };
        if (!tokenData.access_token) {
          redirectLoginError(
            res,
            tokenData.error_description ?? "Google token exchange failed"
          );
          return;
        }

        const userRes = await fetch(
          "https://www.googleapis.com/oauth2/v3/userinfo",
          {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          }
        );
        const profile = (await userRes.json()) as {
          sub?: string;
          name?: string;
          email?: string;
          email_verified?: boolean;
        };
        if (!profile.email || profile.email_verified === false) {
          redirectLoginError(res, "Google account email is not verified");
          return;
        }
        providerId = profile.sub ?? "";
        profileEmail = profile.email.toLowerCase();
        profileName = profile.name?.trim() || profileEmail.split("@")[0] || "User";
      } else if (providerParam === "facebook") {
        const tokenUrl = new URL(
          "https://graph.facebook.com/v19.0/oauth/access_token"
        );
        tokenUrl.searchParams.set("client_id", creds.clientId);
        tokenUrl.searchParams.set("client_secret", creds.clientSecret);
        tokenUrl.searchParams.set("redirect_uri", redirectUri);
        tokenUrl.searchParams.set("code", code);

        const tokenRes = await fetch(tokenUrl.toString());
        const tokenData = (await tokenRes.json()) as {
          access_token?: string;
          error?: { message?: string };
        };
        if (!tokenData.access_token) {
          redirectLoginError(
            res,
            tokenData.error?.message ?? "Facebook token exchange failed"
          );
          return;
        }

        const userUrl = new URL("https://graph.facebook.com/me");
        userUrl.searchParams.set("fields", "id,name,email");
        userUrl.searchParams.set("access_token", tokenData.access_token);

        const userRes = await fetch(userUrl.toString());
        const profile = (await userRes.json()) as {
          id?: string;
          name?: string;
          email?: string;
        };
        if (!profile.email) {
          redirectLoginError(
            res,
            "Facebook did not provide an email address for this account"
          );
          return;
        }
        providerId = profile.id ?? "";
        profileEmail = profile.email.toLowerCase();
        profileName = profile.name?.trim() || profileEmail.split("@")[0] || "User";
      } else {
        const tokenRes = await fetch(
          "https://github.com/login/oauth/access_token",
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              client_id: creds.clientId,
              client_secret: creds.clientSecret,
              code,
              redirect_uri: redirectUri,
            }),
          }
        );
        const tokenData = (await tokenRes.json()) as {
          access_token?: string;
          error_description?: string;
        };
        if (!tokenData.access_token) {
          redirectLoginError(
            res,
            tokenData.error_description ?? "GitHub token exchange failed"
          );
          return;
        }

        const ghHeaders = {
          Authorization: `Bearer ${tokenData.access_token}`,
          "User-Agent": "Ecomme-OAuth",
        };
        const [userRes, emailsRes] = await Promise.all([
          fetch("https://api.github.com/user", { headers: ghHeaders }),
          fetch("https://api.github.com/user/emails", { headers: ghHeaders }),
        ]);

        const profile = (await userRes.json()) as {
          id?: number;
          name?: string;
          login?: string;
          email?: string;
        };
        const emails = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primaryVerified =
          emails.find((e) => e.primary && e.verified) ??
          emails.find((e) => e.verified);
        const chosenEmail = primaryVerified?.email || profile.email || "";

        if (!chosenEmail) {
          redirectLoginError(
            res,
            "No verified email address found on GitHub account"
          );
          return;
        }
        providerId = profile.id ? String(profile.id) : "";
        profileEmail = chosenEmail.toLowerCase();
        profileName =
          profile.name?.trim() ||
          profile.login?.trim() ||
          profileEmail.split("@")[0] ||
          "User";
      }

      const [existingRows] = await pool.query<UserRow[]>(
        "SELECT id, name, email, role, is_active, auth_provider FROM users WHERE email = ?",
        [profileEmail]
      );
      let user = existingRows[0];

      if (user) {
        if (user.role === "admin") {
          redirectLoginError(
            res,
            "Admin accounts must sign in using the Admin Login page (/admin/login)"
          );
          return;
        }
        if (user.is_active === 0) {
          redirectLoginError(res, "Your account has been suspended by admin");
          return;
        }

        await pool.query(
          "UPDATE users SET email_verified = 1, auth_provider = COALESCE(NULLIF(auth_provider, 'local'), ?), provider_id = COALESCE(provider_id, ?) WHERE id = ?",
          [providerParam, providerId || null, user.id]
        );
      } else {
        if (!creds.allowRegistration) {
          redirectLoginError(
            res,
            "New customer registrations are currently disabled by admin"
          );
          return;
        }

        const [insertRes] = await pool.query<ResultSetHeader>(
          `INSERT INTO users
            (name, email, password_hash, auth_provider, provider_id, role, is_active, email_verified)
           VALUES (?, ?, NULL, ?, ?, 'customer', 1, 1)`,
          [profileName, profileEmail, providerParam, providerId || null]
        );

        user = {
          id: insertRes.insertId,
          name: profileName,
          email: profileEmail,
          role: "customer",
          is_active: 1,
          auth_provider: providerParam,
        } as UserRow;

        const storeName = await getStoreBrandName();
        void sendNotificationEmail({
          to: profileEmail,
          subject: `Welcome to ${storeName}!`,
          text: `Hi ${profileName},\n\nYour account has been created via ${providerParam.toUpperCase()} sign-in. Enjoy shopping!\n`,
          html: renderEmailTemplate({
            storeName,
            badge: "Social Sign Up",
            badgeColor: "#16a34a",
            title: `Welcome to ${storeName}!`,
            greeting: `Hi ${profileName},`,
            paragraphs: [
              `Your account has been verified and created using ${
                providerParam.charAt(0).toUpperCase() + providerParam.slice(1)
              }.`,
            ],
            rows: [
              { label: "Account Email", value: profileEmail },
              {
                label: "Sign-In Provider",
                value: providerParam.toUpperCase(),
                bold: true,
              },
            ],
          }),
        });
      }

      const token = signToken({
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      });

      const base = env.corsOrigin.replace(/\/+$/, "");
      res.redirect(
        `${base}/oauth-callback?token=${encodeURIComponent(token)}&from=${encodeURIComponent(from)}`
      );
    } catch (err) {
      redirectLoginError(
        res,
        err instanceof Error ? err.message : "Social login failed"
      );
    }
  })
);

export default router;
