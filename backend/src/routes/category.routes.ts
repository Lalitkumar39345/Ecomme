import { Router, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";

interface CategoryRow extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  productCount: number;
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
  asyncHandler(async (_req, res: Response) => {
    const [categories] = await pool.query<CategoryRow[]>(
      `SELECT
        c.id,
        c.name,
        c.slug,
        c.description,
        COUNT(p.id) AS productCount
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id
      ORDER BY c.name ASC`
    );

    res.json({ categories });
  })
);

router.post(
  "/",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const { name, description } = req.body as {
      name?: string;
      description?: string;
    };

    const trimmedName = name?.trim() ?? "";
    const trimmedDesc = description?.trim() || null;

    if (!trimmedName) {
      throw new HttpError(400, "Category name is required");
    }

    const baseSlug = slugify(trimmedName) || "category";
    const [existing] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM categories WHERE slug = ?",
      [baseSlug]
    );
    const slug =
      existing.length > 0 ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const [result] = await pool.query<ResultSetHeader>(
      "INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)",
      [trimmedName, slug, trimmedDesc]
    );

    const [rows] = await pool.query<CategoryRow[]>(
      `SELECT c.id, c.name, c.slug, c.description, COUNT(p.id) AS productCount
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
       WHERE c.id = ?
       GROUP BY c.id`,
      [result.insertId]
    );

    res.status(201).json({ category: rows[0] });
  })
);

router.put(
  "/:id",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid category id");
    }

    const { name, description } = req.body as {
      name?: string;
      description?: string | null;
    };

    const [existingRows] = await pool.query<CategoryRow[]>(
      "SELECT id, name, slug, description FROM categories WHERE id = ?",
      [id]
    );
    const existing = existingRows[0];
    if (!existing) {
      throw new HttpError(404, "Category not found");
    }

    const nextName = name !== undefined ? name.trim() : existing.name;
    const nextDesc =
      description !== undefined
        ? description?.trim() || null
        : existing.description;

    if (!nextName) {
      throw new HttpError(400, "Category name cannot be empty");
    }

    await pool.query(
      "UPDATE categories SET name = ?, description = ? WHERE id = ?",
      [nextName, nextDesc, id]
    );

    const [rows] = await pool.query<CategoryRow[]>(
      `SELECT c.id, c.name, c.slug, c.description, COUNT(p.id) AS productCount
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
       WHERE c.id = ?
       GROUP BY c.id`,
      [id]
    );

    res.json({ category: rows[0] });
  })
);

router.delete(
  "/:id",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, "Invalid category id");
    }

    const [result] = await pool.query<ResultSetHeader>(
      "DELETE FROM categories WHERE id = ?",
      [id]
    );
    if (result.affectedRows === 0) {
      throw new HttpError(404, "Category not found");
    }

    res.json({ deleted: true, id });
  })
);

export default router;
