import { Router, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import type { AuthRequest, UserRole } from "../types/index.js";

interface OverviewRow extends RowDataPacket {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
}

interface ProductStatsRow extends RowDataPacket {
  totalProducts: number;
  lowStockCount: number;
  outOfStockCount: number;
}

interface UserStatsRow extends RowDataPacket {
  totalUsers: number;
  activeUsers: number;
  adminCount: number;
}

interface LowStockProductRow extends RowDataPacket {
  id: number;
  name: string;
  stock: number;
  price: number;
}

interface RecentOrderRow extends RowDataPacket {
  id: number;
  customer_name: string;
  total_amount: number;
  status: string;
  created_at: string;
}

interface AdminUserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: number;
  created_at: string;
  orderCount: number;
  totalSpent: number;
}

interface StoreSettingsRow extends RowDataPacket {
  id: number;
  store_name: string;
  hero_title: string;
  hero_subtitle: string;
  shipping_fee: number;
  free_shipping_above: number;
  allow_registration: number;
  maintenance_mode: number;
  promo_banners: string | null;
  updated_at: string;
}

const router = Router();
router.use(authenticate, requireAdmin);

router.get(
  "/overview",
  asyncHandler(async (_req, res: Response) => {
    const [[orderStats], [productStats], [userStats], [lowStockProducts], [recentOrders]] =
      await Promise.all([
        pool.query<OverviewRow[]>(
          `SELECT
            COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS totalRevenue,
            COUNT(*) AS totalOrders,
            COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingOrders,
            COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0) AS deliveredOrders,
            COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelledOrders
          FROM orders`
        ),
        pool.query<ProductStatsRow[]>(
          `SELECT
            COUNT(*) AS totalProducts,
            COALESCE(SUM(CASE WHEN stock > 0 AND stock <= 5 THEN 1 ELSE 0 END), 0) AS lowStockCount,
            COALESCE(SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END), 0) AS outOfStockCount
          FROM products`
        ),
        pool.query<UserStatsRow[]>(
          `SELECT
            COUNT(*) AS totalUsers,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS activeUsers,
            COALESCE(SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END), 0) AS adminCount
          FROM users`
        ),
        pool.query<LowStockProductRow[]>(
          `SELECT id, name, stock, price
           FROM products
           WHERE stock <= 5
           ORDER BY stock ASC, id ASC
           LIMIT 8`
        ),
        pool.query<RecentOrderRow[]>(
          `SELECT o.id, u.name AS customer_name, o.total_amount, o.status, o.created_at
           FROM orders o
           JOIN users u ON o.user_id = u.id
           ORDER BY o.created_at DESC
           LIMIT 6`
        ),
      ]);

    res.json({
      stats: {
        ...(orderStats[0] ?? {
          totalRevenue: 0,
          totalOrders: 0,
          pendingOrders: 0,
          deliveredOrders: 0,
          cancelledOrders: 0,
        }),
        ...(productStats[0] ?? {
          totalProducts: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
        }),
        ...(userStats[0] ?? {
          totalUsers: 0,
          activeUsers: 0,
          adminCount: 0,
        }),
      },
      lowStockProducts,
      recentOrders,
    });
  })
);

router.get(
  "/users",
  asyncHandler(async (_req, res: Response) => {
    const [users] = await pool.query<AdminUserRow[]>(
      `SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        u.is_active,
        u.created_at,
        COUNT(o.id) AS orderCount,
        COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_amount ELSE 0 END), 0) AS totalSpent
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC`
    );

    res.json({ users });
  })
);

router.patch(
  "/users/:id",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid user id");
    }

    const { role, is_active } = req.body as {
      role?: UserRole;
      is_active?: boolean;
    };

    if (req.user?.userId === id) {
      if (role && role !== "admin") {
        throw new HttpError(400, "You cannot remove your own admin role");
      }
      if (is_active === false) {
        throw new HttpError(400, "You cannot suspend your own account");
      }
    }

    const [existingRows] = await pool.query<AdminUserRow[]>(
      "SELECT id, role, is_active FROM users WHERE id = ?",
      [id]
    );
    const existing = existingRows[0];
    if (!existing) {
      throw new HttpError(404, "User not found");
    }

    const nextRole: UserRole =
      role === "admin" || role === "customer" ? role : existing.role;
    const nextActive =
      typeof is_active === "boolean" ? (is_active ? 1 : 0) : existing.is_active;

    await pool.query(
      "UPDATE users SET role = ?, is_active = ? WHERE id = ?",
      [nextRole, nextActive, id]
    );

    const [updatedRows] = await pool.query<AdminUserRow[]>(
      `SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        u.is_active,
        u.created_at,
        COUNT(o.id) AS orderCount,
        COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_amount ELSE 0 END), 0) AS totalSpent
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE u.id = ?
      GROUP BY u.id`,
      [id]
    );

    res.json({ user: updatedRows[0] });
  })
);

router.delete(
  "/users/:id",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid user id");
    }

    if (req.user?.userId === id) {
      throw new HttpError(400, "You cannot delete your own account");
    }

    const [result] = await pool.query<ResultSetHeader>(
      "DELETE FROM users WHERE id = ?",
      [id]
    );
    if (result.affectedRows === 0) {
      throw new HttpError(404, "User not found");
    }

    res.json({ deleted: true, id });
  })
);

router.get(
  "/settings",
  asyncHandler(async (_req, res: Response) => {
    const [rows] = await pool.query<StoreSettingsRow[]>(
      "SELECT * FROM store_settings WHERE id = 1"
    );
    res.json({ settings: rows[0] });
  })
);

router.put(
  "/settings",
  asyncHandler(async (req, res: Response) => {
    const {
      store_name,
      hero_title,
      hero_subtitle,
      shipping_fee,
      free_shipping_above,
      allow_registration,
      maintenance_mode,
      promo_banners,
    } = req.body as {
      store_name?: string;
      hero_title?: string;
      hero_subtitle?: string;
      shipping_fee?: number;
      free_shipping_above?: number;
      allow_registration?: boolean;
      maintenance_mode?: boolean;
      promo_banners?: string | null;
    };

    const name = store_name?.trim() ?? "";
    const title = hero_title?.trim() ?? "";
    const subtitle = hero_subtitle?.trim() ?? "";
    const fee = Number(shipping_fee ?? 0);
    const freeAbove = Number(free_shipping_above ?? 0);
    const promosJson =
      typeof promo_banners === "string" ? promo_banners : null;

    if (
      !name ||
      !title ||
      !subtitle ||
      !Number.isFinite(fee) ||
      fee < 0 ||
      !Number.isFinite(freeAbove) ||
      freeAbove < 0
    ) {
      throw new HttpError(400, "Valid store settings values are required");
    }

    await pool.query(
      `UPDATE store_settings
       SET store_name = ?, hero_title = ?, hero_subtitle = ?,
           shipping_fee = ?, free_shipping_above = ?,
           allow_registration = ?, maintenance_mode = ?,
           promo_banners = COALESCE(?, promo_banners)
       WHERE id = 1`,
      [
        name,
        title,
        subtitle,
        fee,
        freeAbove,
        allow_registration ? 1 : 0,
        maintenance_mode ? 1 : 0,
        promosJson,
      ]
    );

    const [rows] = await pool.query<StoreSettingsRow[]>(
      "SELECT * FROM store_settings WHERE id = 1"
    );
    res.json({ settings: rows[0] });
  })
);

export default router;
