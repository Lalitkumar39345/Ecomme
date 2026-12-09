import express from "express";
import cors from "cors";
import type { RowDataPacket } from "mysql2/promise";
import { env } from "./config/env.js";
import { pool } from "./config/db.js";
import authRoutes from "./routes/auth.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import productRoutes from "./routes/product.routes.js";
import orderRoutes from "./routes/order.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import supportRoutes from "./routes/support.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json());

  app.get("/api/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok", database: "connected" });
    } catch {
      res.status(503).json({ status: "error", database: "disconnected" });
    }
  });

  app.get("/api/settings", async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT store_name, hero_title, hero_subtitle,
                shipping_fee, free_shipping_above,
                allow_registration, maintenance_mode, promo_banners
         FROM store_settings WHERE id = 1`
      );
      res.json({ settings: rows[0] ?? null });
    } catch (err) {
      next(err);
    }
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/categories", categoryRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/support", supportRoutes);

  app.use(errorHandler);

  return app;
}
