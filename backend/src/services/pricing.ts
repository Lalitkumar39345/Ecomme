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

export function parseSizesJson(sizesInput?: string | string[] | null): string[] {
  if (!sizesInput) return [];
  if (Array.isArray(sizesInput)) {
    return sizesInput.map((s) => String(s).trim()).filter(Boolean);
  }
  try {
    const parsed = JSON.parse(sizesInput) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim() !== "")
      : [];
  } catch {
    return [];
  }
}

export function computeVariantUnitPrice(
  basePrice: number,
  sizesInput?: string | string[] | null,
  selectedVariantOrSize?: string | null
): number {
  const cleanBase = Number(basePrice);
  if (!Number.isFinite(cleanBase) || cleanBase <= 0 || !selectedVariantOrSize) {
    return cleanBase;
  }

  const sizes = parseSizesJson(sizesInput);
  if (sizes.length <= 1) return cleanBase;

  const tokens = selectedVariantOrSize
    .split(/·|\||\/|,/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  let matchedIndex = -1;
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const idx = sizes.findIndex((s) => s.toLowerCase() === tokens[i]);
    if (idx !== -1) {
      matchedIndex = idx;
      break;
    }
  }

  if (matchedIndex <= 0) return cleanBase;

  const joined = sizes.join(" ").toLowerCase();
  let stepRate = 0.12;
  if (/(gb|tb|inch|mah)/.test(joined)) {
    stepRate = 0.18;
  } else if (/(^|\s)(xs|s|m|l|xl|xxl|uk\s*\d+)(\s|$)/.test(joined)) {
    stepRate = 0.04;
  }

  const rawPrice = cleanBase * (1 + matchedIndex * stepRate);
  if (cleanBase % 100 === 99 && rawPrice >= 199) {
    return Math.round((rawPrice + 1) / 100) * 100 - 1;
  }
  if (cleanBase % 10 === 9 && rawPrice >= 49) {
    return Math.round((rawPrice + 1) / 50) * 50 - 1;
  }
  return Math.round(rawPrice);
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
