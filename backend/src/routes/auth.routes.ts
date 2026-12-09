import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, signToken } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import type { AuthRequest, UserRole } from "../types/index.js";

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

interface SettingRegRow extends RowDataPacket {
  allow_registration: number;
}

const router = Router();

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

    const { name, email, password } = req.body as {
      name?: string;
      email?: string;
      password?: string;
    };

    const trimmedName = name?.trim() ?? "";
    const normalizedEmail = email?.trim().toLowerCase() ?? "";
    const rawPassword = password ?? "";

    if (!trimmedName || !normalizedEmail || rawPassword.length < 6) {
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

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const [result] = await pool.query<ResultSetHeader>(
      "INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, 'customer', 1)",
      [trimmedName, normalizedEmail, passwordHash]
    );

    const user = {
      id: result.insertId,
      name: trimmedName,
      email: normalizedEmail,
      role: "customer" as const,
      is_active: 1,
    };

    const token = signToken({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    res.status(201).json({ token, user });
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
      "SELECT id, name, email, password_hash, role, is_active FROM users WHERE email = ?",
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

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        is_active: user.is_active,
      },
    });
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
      "SELECT id, name, email, password_hash, role, is_active FROM users WHERE email = ?",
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

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        is_active: user.is_active,
      },
    });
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
      "SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?",
      [userId]
    );

    const user = rows[0];
    if (!user) {
      throw new HttpError(404, "User not found");
    }

    res.json({ user });
  })
);

export default router;
