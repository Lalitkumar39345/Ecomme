import type { NextFunction, Response } from "express";
import jwt from "jsonwebtoken";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";
import type { AuthPayload, AuthRequest, UserRole } from "../types/index.js";
import { HttpError } from "./errorHandler.js";

interface LiveUserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: number;
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: "7d" });
}

export async function resolveUserFromToken(
  token: string
): Promise<AuthPayload> {
  let decoded: AuthPayload;
  try {
    decoded = jwt.verify(token, env.jwtSecret) as AuthPayload;
  } catch {
    throw new HttpError(401, "Invalid or expired token");
  }

  const [rows] = await pool.query<LiveUserRow[]>(
    "SELECT id, name, email, role, is_active FROM users WHERE id = ?",
    [decoded.userId]
  );

  const liveUser = rows[0];
  if (!liveUser) {
    throw new HttpError(401, "Account no longer exists");
  }

  if (liveUser.is_active === 0) {
    throw new HttpError(403, "Account has been suspended by admin");
  }

  return {
    userId: liveUser.id,
    name: liveUser.name,
    email: liveUser.email,
    role: liveUser.role,
  };
}

export async function authenticate(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next(new HttpError(401, "Authentication required"));
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    next(new HttpError(401, "Invalid authentication token"));
    return;
  }

  try {
    req.user = await resolveUserFromToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next();
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    next();
    return;
  }

  try {
    req.user = await resolveUserFromToken(token);
  } catch {
    // Allow guest fallback if token is stale on public support endpoint
  }
  next();
}

export function requireAdmin(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    next(new HttpError(401, "Authentication required"));
    return;
  }

  if (req.user.role !== "admin") {
    next(new HttpError(403, "Admin access required"));
    return;
  }

  next();
}
