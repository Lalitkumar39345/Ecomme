import { Router, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { generateInvoicePdfBuffer } from "../services/invoicePdf.js";
import {
  getStoreBrandName,
  renderEmailTemplate,
  sendNotificationEmail,
} from "../services/mailer.js";
import {
  calculateShippingFee,
  computeVariantUnitPrice,
  validateCouponForSubtotal,
  type SettingShippingRow,
} from "../services/pricing.js";
import type {
  AuthRequest,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "../types/index.js";

interface ProductStockRow extends RowDataPacket {
  id: number;
  name: string;
  price: number;
  stock: number;
  sizes: string | null;
}

interface OrderRow extends RowDataPacket {
  id: number;
  user_id: number;
  customer_name?: string;
  customer_email?: string;
  total_amount: number;
  discount_amount: number;
  shipping_fee: number;
  coupon_code: string | null;
  status: OrderStatus;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_reference: string | null;
  created_at: string;
}

interface OrderItemRow extends RowDataPacket {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  product_image_url: string | null;
  selected_variant: string | null;
  unit_price: number;
  quantity: number;
}

const VALID_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "pending",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
]);

const VALID_PAYMENTS: ReadonlySet<PaymentMethod> = new Set([
  "cod",
  "card",
  "upi",
]);

async function attachItems(orders: OrderRow[]) {
  if (orders.length === 0) {
    return [];
  }
  const orderIds = orders.map((o) => o.id);
  const placeholders = orderIds.map(() => "?").join(",");

  const [items] = await pool.query<OrderItemRow[]>(
    `SELECT oi.id, oi.order_id, oi.product_id, oi.product_name, oi.selected_variant, oi.unit_price, oi.quantity,
            p.image_url AS product_image_url
     FROM order_items oi
     LEFT JOIN products p ON oi.product_id = p.id
     WHERE oi.order_id IN (${placeholders})`,
    orderIds
  );

  const itemsByOrder = new Map<number, OrderItemRow[]>();
  for (const item of items) {
    const existing = itemsByOrder.get(item.order_id);
    if (existing) {
      existing.push(item);
    } else {
      itemsByOrder.set(item.order_id, [item]);
    }
  }

  return orders.map((order) => ({
    ...order,
    items: itemsByOrder.get(order.id) ?? [],
  }));
}

const router = Router();

router.post(
  "/",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) {
      throw new HttpError(401, "Authentication required");
    }

    const [settingRows] = await pool.query<SettingShippingRow[]>(
      "SELECT shipping_fee, free_shipping_above, maintenance_mode FROM store_settings WHERE id = 1"
    );
    const settings = settingRows[0];
    if (settings?.maintenance_mode === 1 && req.user?.role !== "admin") {
      throw new HttpError(
        503,
        "Store checkout is temporarily paused for maintenance"
      );
    }

    const {
      items,
      shipping_name,
      shipping_phone,
      shipping_address,
      payment_method,
      couponCode,
      paymentReference,
    } = req.body as {
      items?: Array<{
        productId: number;
        quantity: number;
        selectedVariant?: string | null;
      }>;
      shipping_name?: string;
      shipping_phone?: string;
      shipping_address?: string;
      payment_method?: PaymentMethod;
      couponCode?: string;
      paymentReference?: string;
    };

    const shipName = shipping_name?.trim() ?? "";
    const shipPhone = shipping_phone?.trim() ?? "";
    const shipAddress = shipping_address?.trim() ?? "";
    const payment: PaymentMethod =
      payment_method && VALID_PAYMENTS.has(payment_method)
        ? payment_method
        : "cod";

    if (!Array.isArray(items) || items.length === 0) {
      throw new HttpError(400, "Order must contain at least one item");
    }

    if (!shipName || !shipPhone || !shipAddress) {
      throw new HttpError(400, "Shipping name, phone, and address are required");
    }

    const normalizedEntries: Array<{
      productId: number;
      quantity: number;
      selectedVariant: string | null;
    }> = [];
    const totalQtyByProduct = new Map<number, number>();

    for (const entry of items) {
      const productId = Number(entry.productId);
      const qty = Number(entry.quantity);
      const variant = entry.selectedVariant?.trim() || null;

      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !Number.isInteger(qty) ||
        qty <= 0
      ) {
        throw new HttpError(400, "Invalid cart item productId or quantity");
      }

      normalizedEntries.push({
        productId,
        quantity: qty,
        selectedVariant: variant,
      });
      totalQtyByProduct.set(
        productId,
        (totalQtyByProduct.get(productId) ?? 0) + qty
      );
    }

    const conn = await pool.getConnection();
    let createdOrderId = 0;
    let finalTotal = 0;

    try {
      await conn.beginTransaction();

      const productIds = Array.from(totalQtyByProduct.keys());
      const placeholders = productIds.map(() => "?").join(",");
      const [products] = await conn.query<ProductStockRow[]>(
        `SELECT id, name, price, stock, sizes
         FROM products
         WHERE id IN (${placeholders})
         FOR UPDATE`,
        productIds
      );

      const productMap = new Map(products.map((p) => [p.id, p]));

      for (const [productId, requiredQty] of totalQtyByProduct.entries()) {
        const product = productMap.get(productId);
        if (!product) {
          throw new HttpError(404, `Product #${productId} no longer exists`);
        }
        if (product.stock < requiredQty) {
          throw new HttpError(
            400,
            `Insufficient stock for "${product.name}" (available: ${product.stock})`
          );
        }
      }

      let subtotal = 0;
      const lineItems: Array<{
        productId: number;
        name: string;
        variant: string | null;
        price: number;
        quantity: number;
      }> = [];

      for (const entry of normalizedEntries) {
        const product = productMap.get(entry.productId);
        if (!product) continue;
        const unitPrice = computeVariantUnitPrice(
          Number(product.price),
          product.sizes,
          entry.selectedVariant
        );
        subtotal += unitPrice * entry.quantity;
        lineItems.push({
          productId: product.id,
          name: product.name,
          variant: entry.selectedVariant,
          price: unitPrice,
          quantity: entry.quantity,
        });
      }

      let discountAmount = 0;
      let appliedCouponCode: string | null = null;
      if (couponCode?.trim()) {
        const validated = await validateCouponForSubtotal(
          couponCode,
          subtotal,
          conn
        );
        discountAmount = validated.discountAmount;
        appliedCouponCode = validated.coupon.code;
        await conn.query(
          "UPDATE coupons SET used_count = used_count + 1 WHERE id = ?",
          [validated.coupon.id]
        );
      }

      const discountedSubtotal = Math.max(0, subtotal - discountAmount);
      const shippingFee = calculateShippingFee(discountedSubtotal, settings);
      finalTotal = Number((discountedSubtotal + shippingFee).toFixed(2));

      const paymentStatus: PaymentStatus =
        payment !== "cod" && paymentReference?.trim() ? "paid" : "unpaid";

      const [orderResult] = await conn.query<ResultSetHeader>(
        `INSERT INTO orders
          (user_id, total_amount, discount_amount, shipping_fee, coupon_code, status, shipping_name, shipping_phone, shipping_address, payment_method, payment_status, payment_reference)
         VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          finalTotal,
          discountAmount,
          shippingFee,
          appliedCouponCode,
          shipName,
          shipPhone,
          shipAddress,
          payment,
          paymentStatus,
          paymentReference?.trim() || null,
        ]
      );

      createdOrderId = orderResult.insertId;

      for (const line of lineItems) {
        await conn.query(
          `INSERT INTO order_items (order_id, product_id, product_name, selected_variant, unit_price, quantity)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            createdOrderId,
            line.productId,
            line.name,
            line.variant,
            line.price,
            line.quantity,
          ]
        );

        await conn.query(
          "UPDATE products SET stock = stock - ? WHERE id = ?",
          [line.quantity, line.productId]
        );
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const [createdRows] = await pool.query<OrderRow[]>(
      "SELECT * FROM orders WHERE id = ?",
      [createdOrderId]
    );
    const [createdOrder] = await attachItems(createdRows);

    if (req.user?.email && createdOrder) {
      const recipientEmail = req.user.email;
      void (async () => {
        try {
          const storeName = await getStoreBrandName();
          const itemRows: Array<{
            label: string;
            value: string;
            bold?: boolean;
          }> = createdOrder.items.map((item) => ({
            label: `${item.product_name}${
              item.selected_variant ? ` (${item.selected_variant})` : ""
            } × ${item.quantity}`,
            value: `₹${(Number(item.unit_price) * item.quantity).toFixed(2)}`,
          }));
          if (Number(createdOrder.discount_amount) > 0) {
            itemRows.push({
              label: `Discount (${createdOrder.coupon_code ?? "COUPON"})`,
              value: `-₹${Number(createdOrder.discount_amount).toFixed(2)}`,
            });
          }
          itemRows.push({
            label: "Shipping",
            value:
              Number(createdOrder.shipping_fee) === 0
                ? "Free"
                : `₹${Number(createdOrder.shipping_fee).toFixed(2)}`,
          });
          itemRows.push({
            label: `Total (${payment.toUpperCase()})`,
            value: `₹${finalTotal.toFixed(2)}`,
            bold: true,
          });

          const invoiceBuffer = await generateInvoicePdfBuffer(
            { ...createdOrder, customer_email: recipientEmail },
            storeName
          );

          await sendNotificationEmail({
            to: recipientEmail,
            subject: `${storeName} — Order Confirmed #${createdOrderId}`,
            text: `Hi ${shipName},\n\nThank you for your order #${createdOrderId}!\nTotal Amount: INR ${finalTotal}\nPayment Method: ${payment.toUpperCase()}\nShipping Address: ${shipAddress}\n\nYour official tax invoice PDF is attached to this email.\n`,
            html: renderEmailTemplate({
              storeName,
              badge: "Order Confirmed",
              badgeColor: "#16a34a",
              title: `Order #${createdOrderId} Confirmed`,
              greeting: `Hi ${shipName},`,
              paragraphs: [
                "Thank you for shopping with us! Your order has been received and is being prepared.",
                `Delivery Address: ${shipAddress} (${shipPhone})`,
                "Your official tax invoice (PDF) is attached to this email for your records.",
              ],
              rows: itemRows,
            }),
            attachments: [
              {
                filename: `invoice-order-${createdOrderId}.pdf`,
                content: invoiceBuffer,
                contentType: "application/pdf",
              },
            ],
          });
        } catch (err) {
          console.error("Failed to send order confirmation email with invoice:", err);
        }
      })();
    }

    res.status(201).json({ order: createdOrder });
  })
);

router.get(
  "/my",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) {
      throw new HttpError(401, "Authentication required");
    }

    const [orders] = await pool.query<OrderRow[]>(
      "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC",
      [userId]
    );

    const enriched = await attachItems(orders);
    res.json({ orders: enriched });
  })
);

router.post(
  "/:id/cancel",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) throw new HttpError(401, "Authentication required");

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid order id");
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.query<OrderRow[]>(
        "SELECT * FROM orders WHERE id = ? FOR UPDATE",
        [id]
      );
      const order = rows[0];
      if (!order) {
        throw new HttpError(404, "Order not found");
      }

      if (order.user_id !== userId && req.user?.role !== "admin") {
        throw new HttpError(403, "You can only cancel your own orders");
      }

      if (order.status !== "pending") {
        throw new HttpError(
          400,
          "Only pending orders can be cancelled before processing"
        );
      }

      const [items] = await conn.query<OrderItemRow[]>(
        "SELECT product_id, quantity FROM order_items WHERE order_id = ?",
        [id]
      );
      for (const item of items) {
        if (item.product_id) {
          await conn.query(
            "UPDATE products SET stock = stock + ? WHERE id = ?",
            [item.quantity, item.product_id]
          );
        }
      }

      const nextPayStatus: PaymentStatus =
        order.payment_status === "paid" ? "refunded" : order.payment_status;

      await conn.query(
        "UPDATE orders SET status = 'cancelled', payment_status = ? WHERE id = ?",
        [nextPayStatus, id]
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const [updatedRows] = await pool.query<OrderRow[]>(
      "SELECT * FROM orders WHERE id = ?",
      [id]
    );
    const [updatedOrder] = await attachItems(updatedRows);

    if (req.user?.email) {
      const storeName = await getStoreBrandName();
      void sendNotificationEmail({
        to: req.user.email,
        subject: `${storeName} — Order #${id} Cancelled`,
        text: `Hi ${req.user.name},\n\nYour order #${id} has been cancelled as requested.\n`,
        html: renderEmailTemplate({
          storeName,
          badge: "Order Cancelled",
          badgeColor: "#dc2626",
          title: `Order #${id} Cancelled`,
          greeting: `Hi ${req.user.name},`,
          paragraphs: [
            `Your order #${id} has been cancelled as requested and product stock has been released.`,
          ],
        }),
      });
    }

    res.json({ order: updatedOrder });
  })
);

router.get(
  "/:id/invoice",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid order id");
    }

    const [rows] = await pool.query<OrderRow[]>(
      `SELECT o.*, u.name AS customer_name, u.email AS customer_email
       FROM orders o
       JOIN users u ON o.user_id = u.id
       WHERE o.id = ?`,
      [id]
    );
    const orderRow = rows[0];
    if (!orderRow) {
      throw new HttpError(404, "Order not found");
    }

    if (
      orderRow.user_id !== req.user?.userId &&
      req.user?.role !== "admin"
    ) {
      throw new HttpError(403, "Not authorized to access this invoice");
    }

    const [order] = await attachItems([orderRow]);
    if (!order) {
      throw new HttpError(404, "Order not found");
    }

    const [settingRows] = await pool.query<RowDataPacket[]>(
      "SELECT store_name FROM store_settings WHERE id = 1"
    );
    const storeName =
      typeof settingRows[0]?.store_name === "string"
        ? settingRows[0].store_name
        : "Ecomme";

    const pdfBuffer = await generateInvoicePdfBuffer(order, storeName);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="invoice-order-${order.id}.pdf"`
    );
    res.send(pdfBuffer);
  })
);

router.get(
  "/",
  authenticate,
  requireAdmin,
  asyncHandler(async (_req, res: Response) => {
    const [orders] = await pool.query<OrderRow[]>(
      `SELECT o.*, u.name AS customer_name, u.email AS customer_email
       FROM orders o
       JOIN users u ON o.user_id = u.id
       ORDER BY o.created_at DESC`
    );

    const enriched = await attachItems(orders);
    res.json({ orders: enriched });
  })
);

router.patch(
  "/:id/status",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid order id");
    }

    const { status } = req.body as { status?: OrderStatus };
    if (!status || !VALID_STATUSES.has(status)) {
      throw new HttpError(400, "Invalid order status");
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [existingRows] = await conn.query<OrderRow[]>(
        "SELECT id, status, payment_status FROM orders WHERE id = ? FOR UPDATE",
        [id]
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new HttpError(404, "Order not found");
      }

      if (existing.status !== status) {
        const [orderItems] = await conn.query<OrderItemRow[]>(
          "SELECT product_id, quantity FROM order_items WHERE order_id = ?",
          [id]
        );

        if (status === "cancelled" && existing.status !== "cancelled") {
          for (const item of orderItems) {
            if (item.product_id) {
              await conn.query(
                "UPDATE products SET stock = stock + ? WHERE id = ?",
                [item.quantity, item.product_id]
              );
            }
          }
        } else if (existing.status === "cancelled" && status !== "cancelled") {
          for (const item of orderItems) {
            if (item.product_id) {
              const [prodRows] = await conn.query<ProductStockRow[]>(
                "SELECT id, name, stock FROM products WHERE id = ? FOR UPDATE",
                [item.product_id]
              );
              const prod = prodRows[0];
              if (prod && prod.stock < item.quantity) {
                throw new HttpError(
                  400,
                  `Insufficient stock to reactivate order for "${prod.name}"`
                );
              }
              await conn.query(
                "UPDATE products SET stock = stock - ? WHERE id = ?",
                [item.quantity, item.product_id]
              );
            }
          }
        }

        const nextPayStatus: PaymentStatus =
          status === "delivered" && existing.payment_status === "unpaid"
            ? "paid"
            : existing.payment_status;

        await conn.query(
          "UPDATE orders SET status = ?, payment_status = ? WHERE id = ?",
          [status, nextPayStatus, id]
        );
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const [rows] = await pool.query<OrderRow[]>(
      `SELECT o.*, u.name AS customer_name, u.email AS customer_email
       FROM orders o
       JOIN users u ON o.user_id = u.id
       WHERE o.id = ?`,
      [id]
    );
    const [order] = await attachItems(rows);

    if (order?.customer_email) {
      const recipientEmail = order.customer_email;
      void (async () => {
        try {
          const storeName = await getStoreBrandName();
          const badgeColor =
            status === "delivered"
              ? "#16a34a"
              : status === "cancelled"
                ? "#dc2626"
                : "#4f46e5";
          const attachments =
            status !== "cancelled"
              ? [
                  {
                    filename: `invoice-order-${order.id}.pdf`,
                    content: await generateInvoicePdfBuffer(order, storeName),
                    contentType: "application/pdf",
                  },
                ]
              : undefined;

          await sendNotificationEmail({
            to: recipientEmail,
            subject: `${storeName} — Order #${order.id} ${status.toUpperCase()}`,
            text: `Hi ${order.customer_name ?? order.shipping_name},\n\nYour order #${order.id} status is now "${status}".${
              attachments ? "\nYour updated tax invoice PDF is attached." : ""
            }\n`,
            html: renderEmailTemplate({
              storeName,
              badge: status,
              badgeColor,
              title: `Order #${order.id} Status Update`,
              greeting: `Hi ${order.customer_name ?? order.shipping_name},`,
              paragraphs: [
                `Your order #${order.id} status has been updated to "${status.toUpperCase()}".`,
                ...(attachments
                  ? [
                      "Your updated official tax invoice (PDF) is attached to this email.",
                    ]
                  : []),
              ],
              rows: [
                { label: "Order ID", value: `#${order.id}` },
                {
                  label: "Current Status",
                  value: status.toUpperCase(),
                  bold: true,
                },
                {
                  label: "Order Total",
                  value: `₹${Number(order.total_amount).toFixed(2)}`,
                },
              ],
            }),
            ...(attachments ? { attachments } : {}),
          });
        } catch (err) {
          console.error("Failed to send status update email:", err);
        }
      })();
    }

    res.json({ order });
  })
);

router.delete(
  "/:id",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid order id");
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [existingRows] = await conn.query<OrderRow[]>(
        "SELECT id, status FROM orders WHERE id = ? FOR UPDATE",
        [id]
      );
      const existing = existingRows[0];
      if (!existing) {
        throw new HttpError(404, "Order not found");
      }

      if (existing.status !== "cancelled") {
        const [items] = await conn.query<OrderItemRow[]>(
          "SELECT product_id, quantity FROM order_items WHERE order_id = ?",
          [id]
        );
        for (const item of items) {
          if (item.product_id) {
            await conn.query(
              "UPDATE products SET stock = stock + ? WHERE id = ?",
              [item.quantity, item.product_id]
            );
          }
        }
      }

      await conn.query("DELETE FROM orders WHERE id = ?", [id]);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    res.json({ deleted: true, id });
  })
);

export default router;
