import crypto from "node:crypto";
import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";
import { authenticate, signToken } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import {
  createCaptchaChallenge,
  verifyCaptchaChallenge,
} from "../services/captcha.js";
import { sendNotificationEmail } from "../services/mailer.js";
import type { AuthRequest, UserRole } from "../types/index.js";

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  is_active: number;
  phone: string | null;
  address: string | null;
  created_at: string;
}

interface SettingRegRow extends RowDataPacket {
  allow_registration: number;
}

interface EmailOtpRow extends RowDataPacket {
  id: number;
  email: string;
  otp_hash: string;
  attempts: number;
  isExpired: number;
}

function toSafeUser(user: UserRow) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    is_active: user.is_active,
    phone: user.phone,
    address: user.address,
    created_at: user.created_at,
  };
}

const router = Router();

router.get(
  "/captcha",
  asyncHandler(async (_req, res: Response) => {
    const challenge = createCaptchaChallenge();
    res.json(challenge);
  })
);

router.post(
  "/register/send-otp",
  asyncHandler(async (req, res: Response) => {
    const [settingRows] = await pool.query<SettingRegRow[]>(
      "SELECT allow_registration FROM store_settings WHERE id = 1"
    );
    if ((settingRows[0]?.allow_registration ?? 1) === 0) {
      throw new HttpError(
        403,
        "New customer registrations are currently disabled by admin"
      );
    }

    const { name, email, password, captchaToken, captchaAnswer } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      captchaToken?: string;
      captchaAnswer?: string;
    };

    verifyCaptchaChallenge(captchaToken, captchaAnswer);

    const trimmedName = name?.trim() ?? "";
    const normalizedEmail = email?.trim().toLowerCase() ?? "";
    const rawPassword = password ?? "";

    if (!trimmedName || !normalizedEmail || !normalizedEmail.includes("@") || rawPassword.length < 6) {
      throw new HttpError(
        400,
        "Name, valid email, and password (min 6 chars) are required"
      );
    }

    const [existing] = await pool.query<UserRow[]>(
      "SELECT id FROM users WHERE email = ?",
      [normalizedEmail]
    );
    if (existing.length > 0) {
      throw new HttpError(409, "An account with this email already exists");
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = await bcrypt.hash(otp, 8);

    await pool.query(
      `INSERT INTO email_verifications (email, otp_hash, attempts, expires_at)
       VALUES (?, ?, 0, DATE_ADD(NOW(), INTERVAL 10 MINUTE))
       ON DUPLICATE KEY UPDATE
         otp_hash = VALUES(otp_hash),
         attempts = 0,
         expires_at = VALUES(expires_at)`,
      [normalizedEmail, otpHash]
    );

    await sendNotificationEmail({
      to: normalizedEmail,
      subject: "Your Ecomme Email Verification OTP",
      text: `Hi ${trimmedName},\n\nYour 6-digit verification OTP is: ${otp}\n\nThis OTP is valid for 10 minutes. Do not share it with anyone.\n`,
    });

    res.json({
      sent: true,
      email: normalizedEmail,
      expiresInSeconds: 600,
      deliveryMode: env.smtp.host ? "smtp" : "console",
    });
  })
);

router.post(
  "/register",
  asyncHandler(async (req, res: Response) => {
    const [settingRows] = await pool.query<SettingRegRow[]>(
      "SELECT allow_registration FROM store_settings WHERE id = 1"
    );
    if ((settingRows[0]?.allow_registration ?? 1) === 0) {
      throw new HttpError(
        403,
        "New customer registrations are currently disabled by admin"
      );
    }

    const { name, email, password, otp } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      otp?: string;
    };

    const trimmedName = name?.trim() ?? "";
    const normalizedEmail = email?.trim().toLowerCase() ?? "";
    const rawPassword = password ?? "";
    const cleanOtp = otp?.trim() ?? "";

    if (!trimmedName || !normalizedEmail || rawPassword.length < 6) {
      throw new HttpError(
        400,
        "Name, valid email, and password (min 6 chars) are required"
      );
    }

    if (!/^\d{6}$/.test(cleanOtp)) {
      throw new HttpError(400, "Please enter a valid 6-digit email OTP");
    }

    const [otpRows] = await pool.query<EmailOtpRow[]>(
      `SELECT id, email, otp_hash, attempts, (expires_at < NOW()) AS isExpired
       FROM email_verifications
       WHERE email = ?`,
      [normalizedEmail]
    );
    const otpRecord = otpRows[0];
    if (!otpRecord) {
      throw new HttpError(400, "Please request an email verification OTP first");
    }

    if (otpRecord.isExpired === 1) {
      throw new HttpError(400, "OTP has expired. Please request a new OTP.");
    }

    if (otpRecord.attempts >= 5) {
      throw new HttpError(
        429,
        "Too many incorrect OTP attempts. Please request a new OTP."
      );
    }

    const otpMatches = await bcrypt.compare(cleanOtp, otpRecord.otp_hash);
    if (!otpMatches) {
      await pool.query(
        "UPDATE email_verifications SET attempts = attempts + 1 WHERE id = ?",
        [otpRecord.id]
      );
      throw new HttpError(400, "Incorrect verification OTP");
    }

    const [existing] = await pool.query<UserRow[]>(
      "SELECT id FROM users WHERE email = ?",
      [normalizedEmail]
    );
    if (existing.length > 0) {
      throw new HttpError(409, "An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const [result] = await pool.query<ResultSetHeader>(
      "INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, 'customer', 1)",
      [trimmedName, normalizedEmail, passwordHash]
    );

    await pool.query("DELETE FROM email_verifications WHERE id = ?", [
      otpRecord.id,
    ]);

    const [createdRows] = await pool.query<UserRow[]>(
      "SELECT id, name, email, role, is_active, phone, address, created_at FROM users WHERE id = ?",
      [result.insertId]
    );
    const created = createdRows[0];
    if (!created) {
      throw new HttpError(500, "Could not load created user");
    }

    const token = signToken({
      userId: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
    });

    void sendNotificationEmail({
      to: created.email,
      subject: "Welcome to Ecomme!",
      text: `Hi ${created.name},\n\nYour customer account has been verified and created successfully. Enjoy shopping!\n`,
    });

    res.status(201).json({ token, user: toSafeUser(created) });
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res: Response) => {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };

    const normalizedEmail = email?.trim().toLowerCase() ?? "";
    const rawPassword = password ?? "";

    if (!normalizedEmail || !rawPassword) {
      throw new HttpError(400, "Email and password are required");
    }

    const [rows] = await pool.query<UserRow[]>(
      "SELECT id, name, email, password_hash, role, is_active, phone, address, created_at FROM users WHERE email = ?",
      [normalizedEmail]
    );

    const user = rows[0];
    if (!user) {
      throw new HttpError(401, "Invalid email or password");
    }

    if (user.is_active === 0) {
      throw new HttpError(403, "Your account has been suspended by admin");
    }

    const isMatch = await bcrypt.compare(rawPassword, user.password_hash);
    if (!isMatch) {
      throw new HttpError(401, "Invalid email or password");
    }

    if (user.role === "admin") {
      throw new HttpError(
        403,
        "Admin accounts must sign in using the Admin Login page (/admin/login)"
      );
    }

    const token = signToken({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    res.json({ token, user: toSafeUser(user) });
  })
);

router.post(
  "/admin/login",
  asyncHandler(async (req, res: Response) => {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };

    const normalizedEmail = email?.trim().toLowerCase() ?? "";
    const rawPassword = password ?? "";

    if (!normalizedEmail || !rawPassword) {
      throw new HttpError(400, "Email and password are required");
    }

    const [rows] = await pool.query<UserRow[]>(
      "SELECT id, name, email, password_hash, role, is_active, phone, address, created_at FROM users WHERE email = ?",
      [normalizedEmail]
    );

    const user = rows[0];
    if (!user) {
      throw new HttpError(401, "Invalid email or password");
    }

    if (user.is_active === 0) {
      throw new HttpError(403, "Your account has been suspended");
    }

    const isMatch = await bcrypt.compare(rawPassword, user.password_hash);
    if (!isMatch) {
      throw new HttpError(401, "Invalid email or password");
    }

    if (user.role !== "admin") {
      throw new HttpError(403, "Access denied: Admin account required");
    }

    const token = signToken({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    res.json({ token, user: toSafeUser(user) });
  })
);

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) {
      throw new HttpError(401, "Authentication required");
    }

    const [rows] = await pool.query<UserRow[]>(
      "SELECT id, name, email, role, is_active, phone, address, created_at FROM users WHERE id = ?",
      [userId]
    );

    const user = rows[0];
    if (!user) {
      throw new HttpError(404, "User not found");
    }

    res.json({ user: toSafeUser(user) });
  })
);

router.put(
  "/profile",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) {
      throw new HttpError(401, "Authentication required");
    }

    const { name, email, phone, address, currentPassword, newPassword } =
      req.body as {
        name?: string;
        email?: string;
        phone?: string | null;
        address?: string | null;
        currentPassword?: string;
        newPassword?: string;
      };

    const [existingRows] = await pool.query<UserRow[]>(
      "SELECT id, name, email, password_hash, role, is_active, phone, address, created_at FROM users WHERE id = ?",
      [userId]
    );
    const existing = existingRows[0];
    if (!existing) {
      throw new HttpError(404, "User not found");
    }

    const nextName = name !== undefined ? name.trim() : existing.name;
    const nextEmail =
      email !== undefined ? email.trim().toLowerCase() : existing.email;
    const nextPhone =
      phone !== undefined ? phone?.trim() || null : existing.phone;
    const nextAddress =
      address !== undefined ? address?.trim() || null : existing.address;

    if (!nextName || !nextEmail || !nextEmail.includes("@")) {
      throw new HttpError(400, "Valid name and email are required");
    }

    if (nextEmail !== existing.email) {
      const [conflictRows] = await pool.query<UserRow[]>(
        "SELECT id FROM users WHERE email = ? AND id != ?",
        [nextEmail, userId]
      );
      if (conflictRows.length > 0) {
        throw new HttpError(409, "Another account is already using this email");
      }
    }

    let nextPasswordHash = existing.password_hash;
    if (newPassword !== undefined && newPassword !== "") {
      if (newPassword.length < 6) {
        throw new HttpError(400, "New password must be at least 6 characters");
      }
      if (!currentPassword) {
        throw new HttpError(
          400,
          "Current password is required to set a new password"
        );
      }
      const ok = await bcrypt.compare(currentPassword, existing.password_hash);
      if (!ok) {
        throw new HttpError(401, "Current password is incorrect");
      }
      nextPasswordHash = await bcrypt.hash(newPassword, 10);
    }

    await pool.query(
      `UPDATE users
       SET name = ?, email = ?, phone = ?, address = ?, password_hash = ?
       WHERE id = ?`,
      [nextName, nextEmail, nextPhone, nextAddress, nextPasswordHash, userId]
    );

    const [updatedRows] = await pool.query<UserRow[]>(
      "SELECT id, name, email, role, is_active, phone, address, created_at FROM users WHERE id = ?",
      [userId]
    );
    const updated = updatedRows[0];
    if (!updated) {
      throw new HttpError(404, "User not found");
    }

    const token = signToken({
      userId: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
    });

    res.json({ token, user: toSafeUser(updated) });
  })
);

export default router;
