import crypto from "node:crypto";
import { Router, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";
import { authenticate } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import {
  calculateShippingFee,
  computeVariantUnitPrice,
  validateCouponForSubtotal,
  type SettingShippingRow,
} from "../services/pricing.js";
import type { AuthRequest } from "../types/index.js";

interface ProductPriceRow extends RowDataPacket {
  id: number;
  name: string;
  price: number;
  stock: number;
  sizes: string | null;
}

const router = Router();
router.use(authenticate);

function signSandboxPayment(gatewayOrderId: string, amountPaise: number): string {
  return crypto
    .createHmac("sha256", env.jwtSecret)
    .update(`${gatewayOrderId}|${amountPaise}`)
    .digest("hex");
}

router.post(
  "/create-intent",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { items, couponCode } = req.body as {
      items?: Array<{
        productId: number;
        quantity: number;
        selectedVariant?: string | null;
      }>;
      couponCode?: string;
    };

    if (!Array.isArray(items) || items.length === 0) {
      throw new HttpError(400, "Cart items are required");
    }

    const normalizedEntries: Array<{
      productId: number;
      quantity: number;
      selectedVariant: string | null;
    }> = [];
    const qtyByProduct = new Map<number, number>();
    for (const item of items) {
      const pid = Number(item.productId);
      const qty = Number(item.quantity);
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0) {
        throw new HttpError(400, "Invalid cart item");
      }
      normalizedEntries.push({
        productId: pid,
        quantity: qty,
        selectedVariant: item.selectedVariant?.trim() || null,
      });
      qtyByProduct.set(pid, (qtyByProduct.get(pid) ?? 0) + qty);
    }

    const productIds = Array.from(qtyByProduct.keys());
    const placeholders = productIds.map(() => "?").join(",");
    const [products] = await pool.query<ProductPriceRow[]>(
      `SELECT id, name, price, stock, sizes FROM products WHERE id IN (${placeholders})`,
      productIds
    );

    const productMap = new Map(products.map((p) => [p.id, p]));
    for (const [pid, qty] of qtyByProduct.entries()) {
      const p = productMap.get(pid);
      if (!p) throw new HttpError(404, `Product #${pid} not found`);
      if (p.stock < qty) {
        throw new HttpError(400, `Insufficient stock for ${p.name}`);
      }
    }

    let subtotal = 0;
    for (const entry of normalizedEntries) {
      const p = productMap.get(entry.productId);
      if (!p) continue;
      subtotal +=
        computeVariantUnitPrice(Number(p.price), p.sizes, entry.selectedVariant) *
        entry.quantity;
    }

    let discountAmount = 0;
    if (couponCode?.trim()) {
      const validated = await validateCouponForSubtotal(couponCode, subtotal);
      discountAmount = validated.discountAmount;
    }

    const [settingRows] = await pool.query<SettingShippingRow[]>(
      "SELECT shipping_fee, free_shipping_above, maintenance_mode FROM store_settings WHERE id = 1"
    );
    const shippingFee = calculateShippingFee(
      Math.max(0, subtotal - discountAmount),
      settingRows[0]
    );

    const grandTotal = Number(
      Math.max(1, subtotal - discountAmount + shippingFee).toFixed(2)
    );
    const amountPaise = Math.round(grandTotal * 100);

    if (env.razorpay.keyId && env.razorpay.keySecret) {
      const basicAuth = Buffer.from(
        `${env.razorpay.keyId}:${env.razorpay.keySecret}`
      ).toString("base64");

      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${basicAuth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: "INR",
          receipt: `rcpt_${Date.now()}`,
        }),
      });

      if (!rzpRes.ok) {
        throw new HttpError(502, "Failed to initialize Razorpay order");
      }

      const rzpOrder = (await rzpRes.json()) as { id: string };
      res.json({
        mode: "razorpay",
        keyId: env.razorpay.keyId,
        gatewayOrderId: rzpOrder.id,
        amount: grandTotal,
        amountPaise,
        currency: "INR",
      });
      return;
    }

    const gatewayOrderId = `pay_ord_${crypto.randomBytes(6).toString("hex")}`;
    const sandboxToken = signSandboxPayment(gatewayOrderId, amountPaise);

    res.json({
      mode: "sandbox",
      gatewayOrderId,
      amount: grandTotal,
      amountPaise,
      currency: "INR",
      sandboxToken,
    });
  })
);

router.post(
  "/verify",
  asyncHandler(async (req, res: Response) => {
    const {
      mode,
      gatewayOrderId,
      paymentId,
      signature,
      amountPaise,
    } = req.body as {
      mode?: "razorpay" | "sandbox";
      gatewayOrderId?: string;
      paymentId?: string;
      signature?: string;
      amountPaise?: number;
    };

    if (!gatewayOrderId || !paymentId || !signature) {
      throw new HttpError(400, "Missing payment verification fields");
    }

    if (mode === "razorpay") {
      if (!env.razorpay.keySecret) {
        throw new HttpError(500, "Razorpay secret not configured");
      }
      const expected = crypto
        .createHmac("sha256", env.razorpay.keySecret)
        .update(`${gatewayOrderId}|${paymentId}`)
        .digest("hex");
      if (expected !== signature) {
        throw new HttpError(400, "Payment signature verification failed");
      }
      res.json({ verified: true, paymentReference: paymentId });
      return;
    }

    const expectedSandbox = signSandboxPayment(
      gatewayOrderId,
      Number(amountPaise ?? 0)
    );
    if (expectedSandbox !== signature) {
      throw new HttpError(400, "Sandbox payment verification failed");
    }

    res.json({ verified: true, paymentReference: paymentId });
  })
);

export default router;
