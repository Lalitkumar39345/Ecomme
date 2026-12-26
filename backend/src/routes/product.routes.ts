import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router, type Response } from "express";
import multer from "multer";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import type { AuthRequest } from "../types/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const uploadsDir = path.resolve(__dirname, "../../uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".png";
    const safeExt = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(
      ext
    )
      ? ext
      : ".png";
    cb(null, `prod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new HttpError(400, "Only image files are allowed"));
      return;
    }
    cb(null, true);
  },
});

interface ProductRow extends RowDataPacket {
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
  colors: string | null;
  sizes: string | null;
  featured: number;
  avgRating: number;
  reviewCount: number;
  created_at: string;
}

interface ReviewRow extends RowDataPacket {
  id: number;
  product_id: number;
  user_id: number;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeJsonArray(input: unknown): string | null {
  if (!Array.isArray(input)) return null;
  const cleaned = input
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
  return cleaned.length > 0 ? JSON.stringify(cleaned) : null;
}

const PRODUCT_SELECT = `
  SELECT
    p.id,
    p.category_id,
    c.name AS category_name,
    c.slug AS category_slug,
    p.name,
    p.slug,
    p.description,
    p.price,
    p.stock,
    p.image_url,
    p.gallery_urls,
    p.variants,
    p.colors,
    p.sizes,
    p.featured,
    p.created_at,
    COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM product_reviews r WHERE r.product_id = p.id), 0) AS avgRating,
    (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = p.id) AS reviewCount
  FROM products p
  LEFT JOIN categories c ON p.category_id = c.id
`;

const router = Router();

router.post(
  "/upload",
  authenticate,
  requireAdmin,
  upload.single("image"),
  asyncHandler(async (req, res: Response) => {
    if (!req.file) {
      throw new HttpError(400, "No image file provided");
    }
    res.status(201).json({
      imageUrl: `/uploads/${req.file.filename}`,
    });
  })
);

router.delete(
  "/reviews/:reviewId",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const reviewId = Number(req.params.reviewId);
    if (!Number.isInteger(reviewId) || reviewId <= 0) {
      throw new HttpError(400, "Invalid review id");
    }

    const [rows] = await pool.query<ReviewRow[]>(
      "SELECT id, user_id FROM product_reviews WHERE id = ?",
      [reviewId]
    );
    const review = rows[0];
    if (!review) {
      throw new HttpError(404, "Review not found");
    }

    if (req.user?.role !== "admin" && review.user_id !== req.user?.userId) {
      throw new HttpError(403, "Not allowed to delete this review");
    }

    await pool.query("DELETE FROM product_reviews WHERE id = ?", [reviewId]);
    res.json({ deleted: true, id: reviewId });
  })
);

router.get(
  "/",
  asyncHandler(async (req, res: Response) => {
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const category =
      typeof req.query.category === "string" ? req.query.category.trim() : "";
    const sort = typeof req.query.sort === "string" ? req.query.sort : "featured";

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (search) {
      conditions.push("(p.name LIKE ? OR p.description LIKE ?)");
      params.push(`%${search}%`, `%${search}%`);
    }

    if (category && category !== "all") {
      conditions.push("c.slug = ?");
      params.push(category);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    let orderBy = "p.featured DESC, p.created_at DESC";
    if (sort === "price_asc") {
      orderBy = "p.price ASC";
    } else if (sort === "price_desc") {
      orderBy = "p.price DESC";
    } else if (sort === "newest") {
      orderBy = "p.created_at DESC";
    }

    const [products] = await pool.query<ProductRow[]>(
      `${PRODUCT_SELECT}
       ${whereClause}
       ORDER BY ${orderBy}`,
      params
    );

    res.json({ products });
  })
);

router.get(
  "/:id/reviews",
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid product id");
    }

    const [reviews] = await pool.query<ReviewRow[]>(
      `SELECT r.id, r.product_id, r.user_id, u.name AS user_name, r.rating, r.comment, r.created_at
       FROM product_reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.product_id = ?
       ORDER BY r.created_at DESC`,
      [id]
    );

    res.json({ reviews });
  })
);

router.post(
  "/:id/reviews",
  authenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) throw new HttpError(401, "Authentication required");

    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new HttpError(400, "Invalid product id");
    }

    const { rating, comment } = req.body as {
      rating?: number;
      comment?: string;
    };

    const parsedRating = Number(rating);
    const trimmedComment = comment?.trim() ?? "";

    if (
      !Number.isInteger(parsedRating) ||
      parsedRating < 1 ||
      parsedRating > 5 ||
      !trimmedComment
    ) {
      throw new HttpError(
        400,
        "Rating (1 to 5) and review comment are required"
      );
    }

    const [prodRows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM products WHERE id = ?",
      [productId]
    );
    if (prodRows.length === 0) {
      throw new HttpError(404, "Product not found");
    }

    await pool.query(
      `INSERT INTO product_reviews (product_id, user_id, rating, comment)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment), created_at = CURRENT_TIMESTAMP`,
      [productId, userId, parsedRating, trimmedComment]
    );

    const [reviews] = await pool.query<ReviewRow[]>(
      `SELECT r.id, r.product_id, r.user_id, u.name AS user_name, r.rating, r.comment, r.created_at
       FROM product_reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.product_id = ?
       ORDER BY r.created_at DESC`,
      [productId]
    );

    res.status(201).json({ reviews });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid product id");
    }

    const [rows] = await pool.query<ProductRow[]>(
      `${PRODUCT_SELECT} WHERE p.id = ?`,
      [id]
    );

    const product = rows[0];
    if (!product) {
      throw new HttpError(404, "Product not found");
    }

    res.json({ product });
  })
);

router.post(
  "/",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const {
      name,
      description,
      price,
      stock,
      category_id,
      image_url,
      gallery_urls,
      variants,
      colors,
      sizes,
      featured,
    } = req.body as {
      name?: string;
      description?: string;
      price?: number;
      stock?: number;
      category_id?: number | null;
      image_url?: string;
      gallery_urls?: string[];
      variants?: string[];
      colors?: string[];
      sizes?: string[];
      featured?: boolean;
    };

    const trimmedName = name?.trim() ?? "";
    const trimmedDesc = description?.trim() ?? "";
    const parsedPrice = Number(price);
    const parsedStock = Number(stock ?? 0);

    if (
      !trimmedName ||
      !trimmedDesc ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice <= 0 ||
      !Number.isInteger(parsedStock) ||
      parsedStock < 0
    ) {
      throw new HttpError(
        400,
        "Valid name, description, positive price, and non-negative stock are required"
      );
    }

    const baseSlug = slugify(trimmedName) || "product";
    const slug = `${baseSlug}-${Date.now().toString(36)}`;
    const imageUrl = image_url?.trim() || "/images/headphones.jpg";
    const galleryJson = normalizeJsonArray(gallery_urls);
    const variantsJson = normalizeJsonArray(variants);
    const colorsJson = normalizeJsonArray(colors);
    const sizesJson = normalizeJsonArray(sizes);

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO products
        (category_id, name, slug, description, price, stock, image_url, gallery_urls, variants, colors, sizes, featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        category_id ?? null,
        trimmedName,
        slug,
        trimmedDesc,
        parsedPrice,
        parsedStock,
        imageUrl,
        galleryJson,
        variantsJson,
        colorsJson,
        sizesJson,
        featured ? 1 : 0,
      ]
    );

    const [rows] = await pool.query<ProductRow[]>(
      `${PRODUCT_SELECT} WHERE p.id = ?`,
      [result.insertId]
    );

    res.status(201).json({ product: rows[0] });
  })
);

router.put(
  "/:id",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid product id");
    }

    const {
      name,
      description,
      price,
      stock,
      category_id,
      image_url,
      gallery_urls,
      variants,
      colors,
      sizes,
      featured,
    } = req.body as {
      name?: string;
      description?: string;
      price?: number;
      stock?: number;
      category_id?: number | null;
      image_url?: string;
      gallery_urls?: string[];
      variants?: string[];
      colors?: string[];
      sizes?: string[];
      featured?: boolean;
    };

    const [existingRows] = await pool.query<ProductRow[]>(
      "SELECT * FROM products WHERE id = ?",
      [id]
    );
    const existing = existingRows[0];
    if (!existing) {
      throw new HttpError(404, "Product not found");
    }

    const nextName = name !== undefined ? name.trim() : existing.name;
    const nextDesc =
      description !== undefined ? description.trim() : existing.description;
    const nextPrice = price !== undefined ? Number(price) : existing.price;
    const nextStock = stock !== undefined ? Number(stock) : existing.stock;
    const nextCategoryId =
      category_id !== undefined ? category_id : existing.category_id;
    const nextImage =
      image_url !== undefined
        ? image_url.trim() || existing.image_url
        : existing.image_url;
    const nextGallery =
      gallery_urls !== undefined
        ? normalizeJsonArray(gallery_urls)
        : existing.gallery_urls;
    const nextVariants =
      variants !== undefined
        ? normalizeJsonArray(variants)
        : existing.variants;
    const nextColors =
      colors !== undefined
        ? normalizeJsonArray(colors)
        : existing.colors;
    const nextSizes =
      sizes !== undefined
        ? normalizeJsonArray(sizes)
        : existing.sizes;
    const nextFeatured =
      featured !== undefined ? (featured ? 1 : 0) : existing.featured;

    if (
      !nextName ||
      !nextDesc ||
      !Number.isFinite(nextPrice) ||
      nextPrice <= 0 ||
      !Number.isInteger(nextStock) ||
      nextStock < 0
    ) {
      throw new HttpError(400, "Invalid product fields");
    }

    await pool.query(
      `UPDATE products
       SET category_id = ?, name = ?, description = ?, price = ?, stock = ?, image_url = ?, gallery_urls = ?, variants = ?, colors = ?, sizes = ?, featured = ?
       WHERE id = ?`,
      [
        nextCategoryId,
        nextName,
        nextDesc,
        nextPrice,
        nextStock,
        nextImage,
        nextGallery,
        nextVariants,
        nextColors,
        nextSizes,
        nextFeatured,
        id,
      ]
    );

    const [updatedRows] = await pool.query<ProductRow[]>(
      `${PRODUCT_SELECT} WHERE p.id = ?`,
      [id]
    );

    res.json({ product: updatedRows[0] });
  })
);

router.delete(
  "/:id",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid product id");
    }

    const [result] = await pool.query<ResultSetHeader>(
      "DELETE FROM products WHERE id = ?",
      [id]
    );
    if (result.affectedRows === 0) {
      throw new HttpError(404, "Product not found");
    }

    res.json({ deleted: true, id });
  })
);

export default router;
