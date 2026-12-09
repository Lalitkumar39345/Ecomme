import { Router, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import {
  getStoreBrandName,
  renderEmailTemplate,
  sendNotificationEmail,
} from "../services/mailer.js";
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

interface DailySaleRow extends RowDataPacket {
  day: string;
  revenue: number;
  orders: number;
}

interface CategorySaleRow extends RowDataPacket {
  categoryName: string;
  revenue: number;
  units: number;
}

interface AdminReviewRow extends RowDataPacket {
  id: number;
  product_id: number;
  product_name: string;
  user_id: number;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface EmailLogRow extends RowDataPacket {
  id: number;
  recipient_email: string;
  subject: string;
  body: string;
  status: string;
  created_at: string;
}

function escapeCsv(val: unknown): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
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
  smtp_host: string | null;
  smtp_port: number;
  smtp_user: string | null;
  smtp_pass: string | null;
  smtp_from: string | null;
  google_client_id: string | null;
  google_client_secret: string | null;
  facebook_app_id: string | null;
  facebook_app_secret: string | null;
  github_client_id: string | null;
  github_client_secret: string | null;
  updated_at: string;
}

function toSafeAdminSettings(row: StoreSettingsRow | undefined) {
  if (!row) return null;
  const {
    smtp_pass,
    google_client_secret,
    facebook_app_secret,
    github_client_secret,
    ...rest
  } = row;
  return {
    ...rest,
    hasSmtpPass: Boolean(smtp_pass),
    hasGoogleSecret: Boolean(google_client_secret),
    hasFacebookSecret: Boolean(facebook_app_secret),
    hasGithubSecret: Boolean(github_client_secret),
  };
}

const router = Router();
router.use(authenticate, requireAdmin);

router.get(
  "/overview",
  asyncHandler(async (_req, res: Response) => {
    const [
      [orderStats],
      [productStats],
      [userStats],
      [lowStockProducts],
      [recentOrders],
      [dailySales],
      [categorySales],
    ] = await Promise.all([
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
      pool.query<DailySaleRow[]>(
        `SELECT
          DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
          COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS revenue,
          COUNT(*) AS orders
         FROM orders
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
         GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
         ORDER BY day ASC`
      ),
      pool.query<CategorySaleRow[]>(
        `SELECT
          COALESCE(c.name, 'Uncategorized') AS categoryName,
          COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS revenue,
          COALESCE(SUM(oi.quantity), 0) AS units
         FROM order_items oi
         JOIN orders o ON oi.order_id = o.id
         LEFT JOIN products p ON oi.product_id = p.id
         LEFT JOIN categories c ON p.category_id = c.id
         WHERE o.status != 'cancelled'
         GROUP BY c.id, c.name
         ORDER BY revenue DESC`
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
      dailySales,
      categorySales,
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
    res.json({ settings: toSafeAdminSettings(rows[0]) });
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
      smtp_host,
      smtp_port,
      smtp_user,
      smtp_pass,
      smtp_from,
      google_client_id,
      google_client_secret,
      facebook_app_id,
      facebook_app_secret,
      github_client_id,
      github_client_secret,
    } = req.body as {
      store_name?: string;
      hero_title?: string;
      hero_subtitle?: string;
      shipping_fee?: number;
      free_shipping_above?: number;
      allow_registration?: boolean;
      maintenance_mode?: boolean;
      promo_banners?: string | null;
      smtp_host?: string;
      smtp_port?: number;
      smtp_user?: string;
      smtp_pass?: string;
      smtp_from?: string;
      google_client_id?: string;
      google_client_secret?: string;
      facebook_app_id?: string;
      facebook_app_secret?: string;
      github_client_id?: string;
      github_client_secret?: string;
    };

    const name = store_name?.trim() ?? "";
    const title = hero_title?.trim() ?? "";
    const subtitle = hero_subtitle?.trim() ?? "";
    const fee = Number(shipping_fee ?? 0);
    const freeAbove = Number(free_shipping_above ?? 0);
    const promosJson =
      typeof promo_banners === "string" ? promo_banners : null;
    const smtpHost = smtp_host !== undefined ? smtp_host.trim() || null : undefined;
    const smtpPort = smtp_port !== undefined ? Number(smtp_port || 587) : undefined;
    const smtpUser = smtp_user !== undefined ? smtp_user.trim() || null : undefined;
    const smtpPass = smtp_pass?.trim() || undefined;
    const smtpFrom = smtp_from !== undefined ? smtp_from.trim() || null : undefined;
    const googleId =
      google_client_id !== undefined ? google_client_id.trim() || null : undefined;
    const googleSecret = google_client_secret?.trim() || undefined;
    const fbId =
      facebook_app_id !== undefined ? facebook_app_id.trim() || null : undefined;
    const fbSecret = facebook_app_secret?.trim() || undefined;
    const ghId =
      github_client_id !== undefined ? github_client_id.trim() || null : undefined;
    const ghSecret = github_client_secret?.trim() || undefined;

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
           promo_banners = COALESCE(?, promo_banners),
           smtp_host = COALESCE(?, smtp_host),
           smtp_port = COALESCE(?, smtp_port),
           smtp_user = COALESCE(?, smtp_user),
           smtp_pass = COALESCE(?, smtp_pass),
           smtp_from = COALESCE(?, smtp_from),
           google_client_id = COALESCE(?, google_client_id),
           google_client_secret = COALESCE(?, google_client_secret),
           facebook_app_id = COALESCE(?, facebook_app_id),
           facebook_app_secret = COALESCE(?, facebook_app_secret),
           github_client_id = COALESCE(?, github_client_id),
           github_client_secret = COALESCE(?, github_client_secret)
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
        smtpHost ?? null,
        smtpPort ?? null,
        smtpUser ?? null,
        smtpPass ?? null,
        smtpFrom ?? null,
        googleId ?? null,
        googleSecret ?? null,
        fbId ?? null,
        fbSecret ?? null,
        ghId ?? null,
        ghSecret ?? null,
      ]
    );

    const [rows] = await pool.query<StoreSettingsRow[]>(
      "SELECT * FROM store_settings WHERE id = 1"
    );
    res.json({ settings: toSafeAdminSettings(rows[0]) });
  })
);

router.post(
  "/settings/test-email",
  asyncHandler(async (req, res: Response) => {
    const { toEmail } = req.body as { toEmail?: string };
    const recipient = toEmail?.trim().toLowerCase() ?? "";
    if (!recipient || !recipient.includes("@")) {
      throw new HttpError(400, "Valid recipient email is required");
    }

    const storeName = await getStoreBrandName();
    const result = await sendNotificationEmail({
      to: recipient,
      subject: `${storeName} — SMTP Test Email`,
      text: "Your SMTP email delivery is working! Real OTP verification emails and order notifications can now be sent to customers.",
      html: renderEmailTemplate({
        storeName,
        badge: "SMTP Connected",
        badgeColor: "#16a34a",
        title: "Email Delivery Is Working",
        greeting: "Hello Admin,",
        paragraphs: [
          "Your SMTP email configuration is active and verified.",
          "Customers will now receive formatted verification OTPs, welcome messages, and order confirmation emails in their inbox.",
        ],
        rows: [
          { label: "Store", value: storeName },
          { label: "Test Recipient", value: recipient },
          { label: "Status", value: "Connected", bold: true },
        ],
      }),
    });

    if (!result.delivered) {
      throw new HttpError(
        502,
        result.error
          ? `SMTP test failed: ${result.error}`
          : "SMTP credentials are not saved yet. Save SMTP Host, User, and App Password first."
      );
    }

    res.json({ sent: true, to: recipient });
  })
);

router.get(
  "/reviews",
  asyncHandler(async (_req, res: Response) => {
    const [reviews] = await pool.query<AdminReviewRow[]>(
      `SELECT r.id, r.product_id, p.name AS product_name, r.user_id, u.name AS user_name,
              r.rating, r.comment, r.created_at
       FROM product_reviews r
       JOIN products p ON r.product_id = p.id
       JOIN users u ON r.user_id = u.id
       ORDER BY r.created_at DESC`
    );
    res.json({ reviews });
  })
);

router.get(
  "/email-logs",
  asyncHandler(async (_req, res: Response) => {
    const [logs] = await pool.query<EmailLogRow[]>(
      "SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 40"
    );
    res.json({ logs });
  })
);

router.get(
  "/export/orders.csv",
  asyncHandler(async (_req, res: Response) => {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT o.id, u.name AS customer_name, u.email AS customer_email,
              o.status, o.payment_method, o.payment_status, o.coupon_code,
              o.discount_amount, o.shipping_fee, o.total_amount,
              o.shipping_name, o.shipping_phone, o.shipping_address, o.created_at
       FROM orders o
       JOIN users u ON o.user_id = u.id
       ORDER BY o.created_at DESC`
    );

    const headers = [
      "Order ID",
      "Customer",
      "Email",
      "Status",
      "Payment Method",
      "Payment Status",
      "Coupon",
      "Discount",
      "Shipping",
      "Total Amount",
      "Recipient",
      "Phone",
      "Address",
      "Created At",
    ];

    const lines = [headers.join(",")];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.customer_name,
          r.customer_email,
          r.status,
          r.payment_method,
          r.payment_status,
          r.coupon_code ?? "",
          r.discount_amount,
          r.shipping_fee,
          r.total_amount,
          r.shipping_name,
          r.shipping_phone,
          r.shipping_address,
          r.created_at,
        ]
          .map(escapeCsv)
          .join(",")
      );
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="orders-export.csv"'
    );
    res.send(lines.join("\n"));
  })
);

router.get(
  "/export/products.csv",
  asyncHandler(async (_req, res: Response) => {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.name, c.name AS category_name, p.price, p.stock, p.featured, p.created_at
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       ORDER BY p.id ASC`
    );

    const headers = [
      "Product ID",
      "Name",
      "Category",
      "Price",
      "Stock",
      "Featured",
      "Created At",
    ];
    const lines = [headers.join(",")];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.name,
          r.category_name ?? "Uncategorized",
          r.price,
          r.stock,
          r.featured ? "Yes" : "No",
          r.created_at,
        ]
          .map(escapeCsv)
          .join(",")
      );
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="inventory-export.csv"'
    );
    res.send(lines.join("\n"));
  })
);

export default router;
