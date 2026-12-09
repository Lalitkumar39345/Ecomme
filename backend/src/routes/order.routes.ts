import { Router, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import type { AuthRequest, OrderStatus, PaymentMethod } from "../types/index.js";

interface ProductStockRow extends RowDataPacket {
  id: number;
  name: string;
  price: number;
  stock: number;
}

interface StoreCheckoutSettingRow extends RowDataPacket {
  shipping_fee: number;
  free_shipping_above: number;
  maintenance_mode: number;
}

interface OrderRow extends RowDataPacket {
  id: number;
  user_id: number;
  customer_name?: string;
  customer_email?: string;
  total_amount: number;
  status: OrderStatus;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  payment_method: PaymentMethod;
  created_at: string;
}

interface OrderItemRow extends RowDataPacket {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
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
    `SELECT id, order_id, product_id, product_name, unit_price, quantity
     FROM order_items
     WHERE order_id IN (${placeholders})`,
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

    const [settingRows] = await pool.query<StoreCheckoutSettingRow[]>(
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
    } = req.body as {
      items?: Array<{ productId: number; quantity: number }>;
      shipping_name?: string;
      shipping_phone?: string;
      shipping_address?: string;
      payment_method?: PaymentMethod;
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

    const normalizedItems = new Map<number, number>();
    for (const entry of items) {
      const productId = Number(entry.productId);
      const qty = Number(entry.quantity);
      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !Number.isInteger(qty) ||
        qty <= 0
      ) {
        throw new HttpError(400, "Invalid cart item productId or quantity");
      }
      normalizedItems.set(
        productId,
        (normalizedItems.get(productId) ?? 0) + qty
      );
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const productIds = Array.from(normalizedItems.keys());
      const placeholders = productIds.map(() => "?").join(",");
      const [products] = await conn.query<ProductStockRow[]>(
        `SELECT id, name, price, stock
         FROM products
         WHERE id IN (${placeholders})
         FOR UPDATE`,
        productIds
      );

      const productMap = new Map(products.map((p) => [p.id, p]));
      let subtotal = 0;
      const lineItems: Array<{
        productId: number;
        name: string;
        price: number;
        quantity: number;
      }> = [];

      for (const [productId, quantity] of normalizedItems.entries()) {
        const product = productMap.get(productId);
        if (!product) {
          throw new HttpError(404, `Product #${productId} no longer exists`);
        }
        if (product.stock < quantity) {
          throw new HttpError(
            400,
            `Insufficient stock for "${product.name}" (available: ${product.stock})`
          );
        }

        subtotal += Number(product.price) * quantity;
        lineItems.push({
          productId: product.id,
          name: product.name,
          price: Number(product.price),
          quantity,
        });
      }

      const shippingFee =
        settings && subtotal < Number(settings.free_shipping_above)
          ? Number(settings.shipping_fee)
          : 0;
      const totalAmount = subtotal + shippingFee;

      const [orderResult] = await conn.query<ResultSetHeader>(
        `INSERT INTO orders
          (user_id, total_amount, status, shipping_name, shipping_phone, shipping_address, payment_method)
         VALUES (?, ?, 'pending', ?, ?, ?, ?)`,
        [
          userId,
          Number(totalAmount.toFixed(2)),
          shipName,
          shipPhone,
          shipAddress,
          payment,
        ]
      );

      const orderId = orderResult.insertId;

      for (const line of lineItems) {
        await conn.query(
          `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity)
           VALUES (?, ?, ?, ?, ?)`,
          [orderId, line.productId, line.name, line.price, line.quantity]
        );

        await conn.query(
          "UPDATE products SET stock = stock - ? WHERE id = ?",
          [line.quantity, line.productId]
        );
      }

      await conn.commit();

      const [createdRows] = await pool.query<OrderRow[]>(
        "SELECT * FROM orders WHERE id = ?",
        [orderId]
      );
      const [createdOrder] = await attachItems(createdRows);
      res.status(201).json({ order: createdOrder });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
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
        "SELECT id, status FROM orders WHERE id = ? FOR UPDATE",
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

        await conn.query("UPDATE orders SET status = ? WHERE id = ?", [
          status,
          id,
        ]);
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
