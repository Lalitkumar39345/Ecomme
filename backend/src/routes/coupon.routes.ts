import { Router, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import {
  validateCouponForSubtotal,
  type CouponRow,
} from "../services/pricing.js";
import type { DiscountType } from "../types/index.js";

const router = Router();

router.post(
  "/validate",
  asyncHandler(async (req, res: Response) => {
    const { code, subtotal } = req.body as {
      code?: string;
      subtotal?: number;
    };

    const parsedSubtotal = Number(subtotal ?? 0);
    if (!Number.isFinite(parsedSubtotal) || parsedSubtotal <= 0) {
      throw new HttpError(400, "Valid cart subtotal is required");
    }

    const { coupon, discountAmount } = await validateCouponForSubtotal(
      code ?? "",
      parsedSubtotal
    );

    res.json({
      valid: true,
      discountAmount,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
      },
    });
  })
);

router.get(
  "/",
  authenticate,
  requireAdmin,
  asyncHandler(async (_req, res: Response) => {
    const [coupons] = await pool.query<CouponRow[]>(
      "SELECT * FROM coupons ORDER BY created_at DESC"
    );
    res.json({ coupons });
  })
);

router.post(
  "/",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const {
      code,
      discount_type,
      discount_value,
      min_order_amount,
      max_discount,
      usage_limit,
      expires_at,
    } = req.body as {
      code?: string;
      discount_type?: DiscountType;
      discount_value?: number;
      min_order_amount?: number;
      max_discount?: number | null;
      usage_limit?: number | null;
      expires_at?: string | null;
    };

    const normalizedCode = code?.trim().toUpperCase() ?? "";
    const type: DiscountType = discount_type === "flat" ? "flat" : "percent";
    const value = Number(discount_value);
    const minOrder = Number(min_order_amount ?? 0);
    const maxDisc =
      max_discount !== undefined && max_discount !== null
        ? Number(max_discount)
        : null;
    const limit =
      usage_limit !== undefined && usage_limit !== null
        ? Number(usage_limit)
        : null;

    if (
      !normalizedCode ||
      !Number.isFinite(value) ||
      value <= 0 ||
      (type === "percent" && value > 100) ||
      !Number.isFinite(minOrder) ||
      minOrder < 0
    ) {
      throw new HttpError(400, "Valid coupon code and discount value required");
    }

    const [existing] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM coupons WHERE code = ?",
      [normalizedCode]
    );
    if (existing.length > 0) {
      throw new HttpError(409, "Coupon code already exists");
    }

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO coupons
        (code, discount_type, discount_value, min_order_amount, max_discount, usage_limit, is_active, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        normalizedCode,
        type,
        value,
        minOrder,
        maxDisc,
        limit,
        expires_at?.trim() || null,
      ]
    );

    const [rows] = await pool.query<CouponRow[]>(
      "SELECT * FROM coupons WHERE id = ?",
      [result.insertId]
    );
    res.status(201).json({ coupon: rows[0] });
  })
);

router.patch(
  "/:id",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid coupon id");
    }

    const { is_active } = req.body as { is_active?: boolean };
    if (typeof is_active !== "boolean") {
      throw new HttpError(400, "is_active boolean is required");
    }

    const [result] = await pool.query<ResultSetHeader>(
      "UPDATE coupons SET is_active = ? WHERE id = ?",
      [is_active ? 1 : 0, id]
    );
    if (result.affectedRows === 0) {
      throw new HttpError(404, "Coupon not found");
    }

    const [rows] = await pool.query<CouponRow[]>(
      "SELECT * FROM coupons WHERE id = ?",
      [id]
    );
    res.json({ coupon: rows[0] });
  })
);

router.delete(
  "/:id",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid coupon id");
    }

    const [result] = await pool.query<ResultSetHeader>(
      "DELETE FROM coupons WHERE id = ?",
      [id]
    );
    if (result.affectedRows === 0) {
      throw new HttpError(404, "Coupon not found");
    }

    res.json({ deleted: true, id });
  })
);

export default router;
