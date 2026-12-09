import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { HttpError } from "../middleware/errorHandler.js";
import type { DiscountType } from "../types/index.js";

export interface CouponRow extends RowDataPacket {
  id: number;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  min_order_amount: number;
  max_discount: number | null;
  usage_limit: number | null;
  used_count: number;
  is_active: number;
  expires_at: string | null;
}

export interface SettingShippingRow extends RowDataPacket {
  shipping_fee: number;
  free_shipping_above: number;
  maintenance_mode: number;
}

export async function validateCouponForSubtotal(
  code: string,
  subtotal: number,
  conn?: PoolConnection
): Promise<{ coupon: CouponRow; discountAmount: number }> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    throw new HttpError(400, "Coupon code is required");
  }

  const executor = conn ?? pool;
  const [rows] = await executor.query<CouponRow[]>(
    `SELECT * FROM coupons WHERE code = ? ${conn ? "FOR UPDATE" : ""}`,
    [normalized]
  );

  const coupon = rows[0];
  if (!coupon || coupon.is_active === 0) {
    throw new HttpError(400, "Invalid or inactive coupon code");
  }

  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    throw new HttpError(400, "This coupon has expired");
  }

  if (
    coupon.usage_limit !== null &&
    coupon.used_count >= Number(coupon.usage_limit)
  ) {
    throw new HttpError(400, "Coupon usage limit has been reached");
  }

  if (subtotal < Number(coupon.min_order_amount)) {
    throw new HttpError(
      400,
      `Minimum order amount ₹${coupon.min_order_amount} required for ${coupon.code}`
    );
  }

  let discount =
    coupon.discount_type === "percent"
      ? (subtotal * Number(coupon.discount_value)) / 100
      : Number(coupon.discount_value);

  if (coupon.max_discount !== null) {
    discount = Math.min(discount, Number(coupon.max_discount));
  }
  discount = Math.min(subtotal, Number(discount.toFixed(2)));

  return { coupon, discountAmount: discount };
}

export function calculateShippingFee(
  subtotalAfterDiscount: number,
  settings?: SettingShippingRow
): number {
  if (!settings) return 0;
  return subtotalAfterDiscount < Number(settings.free_shipping_above)
    ? Number(settings.shipping_fee)
    : 0;
}
