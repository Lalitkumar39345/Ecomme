import { Router, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";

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
  featured: number;
  created_at: string;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const router = Router();

router.get(
  "/",
  asyncHandler(async (req, res: Response) => {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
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
      `SELECT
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
        p.featured,
        p.created_at
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      ${whereClause}
      ORDER BY ${orderBy}`,
      params
    );

    res.json({ products });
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
      `SELECT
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
        p.featured,
        p.created_at
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.id = ?`,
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
      featured,
    } = req.body as {
      name?: string;
      description?: string;
      price?: number;
      stock?: number;
      category_id?: number | null;
      image_url?: string;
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
    const imageUrl = image_url?.trim() || "/images/headphones.svg";

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO products
        (category_id, name, slug, description, price, stock, image_url, featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        category_id ?? null,
        trimmedName,
        slug,
        trimmedDesc,
        parsedPrice,
        parsedStock,
        imageUrl,
        featured ? 1 : 0,
      ]
    );

    const [rows] = await pool.query<ProductRow[]>(
      `SELECT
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
        p.featured,
        p.created_at
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.id = ?`,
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
      featured,
    } = req.body as {
      name?: string;
      description?: string;
      price?: number;
      stock?: number;
      category_id?: number | null;
      image_url?: string;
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
      image_url !== undefined ? image_url.trim() || existing.image_url : existing.image_url;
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
       SET category_id = ?, name = ?, description = ?, price = ?, stock = ?, image_url = ?, featured = ?
       WHERE id = ?`,
      [
        nextCategoryId,
        nextName,
        nextDesc,
        nextPrice,
        nextStock,
        nextImage,
        nextFeatured,
        id,
      ]
    );

    const [updatedRows] = await pool.query<ProductRow[]>(
      `SELECT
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
        p.featured,
        p.created_at
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.id = ?`,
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
