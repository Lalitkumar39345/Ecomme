import type { Request } from "express";

export type UserRole = "customer" | "admin";

export interface AuthPayload {
  userId: number;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthRequest extends Request {
  user?: AuthPayload;
}

export type OrderStatus =
  | "pending"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export type PaymentMethod = "cod" | "card" | "upi";

export type PaymentStatus = "unpaid" | "paid" | "refunded";

export type DiscountType = "percent" | "flat";
