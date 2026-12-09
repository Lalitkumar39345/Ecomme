import { Router, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import type { AuthRequest } from "../types/index.js";

interface WishlistProductRow extends RowDataPacket {
  id: number;
  category_id: number | null;
  category_name: string | null;
  category_slug: string | null;
  name: string;
  slug: string;
  description: string;
  price: number;
  stock: number;
  image_url: string;
  gallery_urls: string | null;
  variants: string | null;
  featured: number;
  created_at: string;
}

const router = Router();
router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) throw new HttpError(401, "Authentication required");

    const [products] = await pool.query<WishlistProductRow[]>(
      `SELECT
        p.id, p.category_id, c.name AS category_name, c.slug AS category_slug,
        p.name, p.slug, p.description, p.price, p.stock, p.image_url,
        p.gallery_urls, p.variants, p.featured, p.created_at
      FROM wishlists w
      JOIN products p ON w.product_id = p.id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE w.user_id = ?
      ORDER BY w.created_at DESC`,
      [userId]
    );

    res.json({
      productIds: products.map((p) => p.id),
      products,
    });
  })
);

router.post(
  "/:productId/toggle",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) throw new HttpError(401, "Authentication required");

    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new HttpError(400, "Invalid product id");
    }

    const [existing] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM wishlists WHERE user_id = ? AND product_id = ?",
      [userId, productId]
    );

    let saved = false;
    if (existing.length > 0) {
      await pool.query(
        "DELETE FROM wishlists WHERE user_id = ? AND product_id = ?",
        [userId, productId]
      );
      saved = false;
    } else {
      const [prodRows] = await pool.query<RowDataPacket[]>(
        "SELECT id FROM products WHERE id = ?",
        [productId]
      );
      if (prodRows.length === 0) {
        throw new HttpError(404, "Product not found");
      }
      await pool.query(
        "INSERT INTO wishlists (user_id, product_id) VALUES (?, ?)",
        [userId, productId]
      );
      saved = true;
    }

    res.json({ productId, saved });
  })
);

router.delete(
  "/:productId",
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) throw new HttpError(401, "Authentication required");

    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new HttpError(400, "Invalid product id");
    }

    await pool.query(
      "DELETE FROM wishlists WHERE user_id = ? AND product_id = ?",
      [userId, productId]
    );

    res.json({ deleted: true, productId });
  })
);

export default router;
