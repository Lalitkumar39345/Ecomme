import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql, { type Pool, type RowDataPacket } from "mysql2/promise";
import bcrypt from "bcryptjs";
import { env } from "./env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const pool: Pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  ...(env.db.ssl ? { ssl: { rejectUnauthorized: false } } : {}),
});

interface CountRow extends RowDataPacket {
  total: number;
}

interface CategoryIdRow extends RowDataPacket {
  id: number;
  slug: string;
}

const SAMPLE_CATEGORIES = [
  {
    name: "Electronics",
    slug: "electronics",
    description: "Headphones, smartwatches, and everyday tech essentials",
  },
  {
    name: "Fashion",
    slug: "fashion",
    description: "Modern apparel, sneakers, and accessories",
  },
  {
    name: "Home & Living",
    slug: "home-living",
    description: "Minimal decor, lamps, and workspace upgrades",
  },
  {
    name: "Accessories",
    slug: "accessories",
    description: "Backpacks, bottles, and daily carry gear",
  },
];

const SAMPLE_PRODUCTS = [
  {
    categorySlug: "electronics",
    name: "AeroSound ANC Wireless Headphones",
    slug: "aerosound-anc-wireless-headphones",
    description:
      "Active noise-canceling over-ear headphones with 40-hour battery life, multipoint Bluetooth 5.3, and plush memory foam earcups.",
    price: 4999,
    stock: 24,
    imageUrl: "/images/headphones.jpg",
    featured: 1,
  },
  {
    categorySlug: "electronics",
    name: "PulseFit Pro Smartwatch",
    slug: "pulsefit-pro-smartwatch",
    description:
      "AMOLED fitness and health smartwatch with heart-rate tracking, GPS workout modes, and 7-day battery performance.",
    price: 6499,
    stock: 18,
    imageUrl: "/images/smartwatch.jpg",
    featured: 1,
  },
  {
    categorySlug: "electronics",
    name: "KeyCraft 75% Mechanical Keyboard",
    slug: "keycraft-75-mechanical-keyboard",
    description:
      "Hot-swappable compact mechanical keyboard with tactile switches, aluminum frame, and dual wired/wireless connectivity.",
    price: 5499,
    stock: 15,
    imageUrl: "/images/keyboard.jpg",
    featured: 0,
  },
  {
    categorySlug: "fashion",
    name: "UrbanStride Knit Sneakers",
    slug: "urbanstride-knit-sneakers",
    description:
      "Breathable engineered-knit everyday sneakers with responsive cushioning and slip-resistant outsole.",
    price: 3299,
    stock: 30,
    imageUrl: "/images/sneakers.jpg",
    featured: 1,
  },
  {
    categorySlug: "fashion",
    name: "Classic Merino Overshirt",
    slug: "classic-merino-overshirt",
    description:
      "Tailored midweight overshirt crafted from soft cotton-merino blend for effortless layering across seasons.",
    price: 2499,
    stock: 22,
    imageUrl: "/images/overshirt.jpg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "Lumina Minimal Desk Lamp",
    slug: "lumina-minimal-desk-lamp",
    description:
      "Stepless dimming LED desk lamp with warm-to-cool color temperature presets and USB-C charging port.",
    price: 2199,
    stock: 28,
    imageUrl: "/images/lamp.jpg",
    featured: 1,
  },
  {
    categorySlug: "home-living",
    name: "Nordic Ceramic Pour-Over Set",
    slug: "nordic-ceramic-pour-over-set",
    description:
      "Hand-glazed stoneware coffee dripper and matching carafe designed for clean, balanced morning brews.",
    price: 1799,
    stock: 16,
    imageUrl: "/images/coffee-set.jpg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "Nomad Tech Backpack 22L",
    slug: "nomad-tech-backpack-22l",
    description:
      "Water-resistant commuter backpack with padded 16-inch laptop sleeve, hidden passport pocket, and luggage pass-through.",
    price: 2999,
    stock: 20,
    imageUrl: "/images/backpack.jpg",
    featured: 1,
  },
];

/**
 * Ensures the MySQL database and schema exist, and seeds initial demo data
 * when the database is empty.
 */
async function readSchemaSql(): Promise<string> {
  const candidates = [
    path.resolve(__dirname, "../db/schema.sql"),
    path.resolve(__dirname, "../../src/db/schema.sql"),
    path.resolve(process.cwd(), "src/db/schema.sql"),
    path.resolve(process.cwd(), "backend/src/db/schema.sql"),
  ];
  for (const candidate of candidates) {
    try {
      return await fs.readFile(candidate, "utf8");
    } catch {
      // try next path
    }
  }
  throw new Error("Could not locate src/db/schema.sql");
}

export async function ensureSchemaAndSeed(): Promise<void> {
  const systemSchemas = new Set([
    "sys",
    "mysql",
    "information_schema",
    "performance_schema",
    "metrics_schema",
  ]);
  if (systemSchemas.has(env.db.database.trim().toLowerCase())) {
    throw new Error(
      `DB_NAME="${env.db.database}" is a protected system schema. Use DB_NAME=ecomme_db or DB_NAME=test instead.`
    );
  }

  const schemaSql = await readSchemaSql();
  const safeDbName =
    env.db.database.replace(/[^a-zA-Z0-9_$]/g, "") || "ecomme_db";
  const tableOnlySql = schemaSql
    .replace(/CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS[\s\S]*?;\s*/i, "")
    .replace(/USE\s+[`a-zA-Z0-9_$]+;\s*/i, "");

  const sslOpts = env.db.ssl ? { ssl: { rejectUnauthorized: false } } : {};

  try {
    const bootstrapConn = await mysql.createConnection({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      multipleStatements: true,
      ...sslOpts,
    });
    try {
      await bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${safeDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE \`${safeDbName}\`;\n${tableOnlySql}`
      );
    } finally {
      await bootstrapConn.end();
    }
  } catch {
    // Managed MySQL providers (e.g. Aiven/TiDB) may restrict CREATE DATABASE when pre-provisioned
    const dbConn = await mysql.createConnection({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      multipleStatements: true,
      ...sslOpts,
    });
    try {
      await dbConn.query(tableOnlySql);
    } finally {
      await dbConn.end();
    }
  }

  await pool.query(
    "ALTER TABLE users MODIFY COLUMN password_hash VARCHAR(255) NULL"
  );
  await pool.query(
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider ENUM('local', 'google', 'facebook', 'github') NOT NULL DEFAULT 'local' AFTER password_hash"
  );
  await pool.query(
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_id VARCHAR(191) NULL AFTER auth_provider"
  );
  await pool.query(
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER role"
  );
  await pool.query(
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active"
  );
  await pool.query(
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30) NULL AFTER email_verified"
  );
  await pool.query(
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS address VARCHAR(500) NULL AFTER phone"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS promo_banners TEXT NULL AFTER maintenance_mode"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS smtp_host VARCHAR(191) NULL AFTER promo_banners"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS smtp_port INT NOT NULL DEFAULT 587 AFTER smtp_host"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS smtp_user VARCHAR(191) NULL AFTER smtp_port"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS smtp_pass VARCHAR(255) NULL AFTER smtp_user"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS smtp_from VARCHAR(191) NULL AFTER smtp_pass"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS google_client_id VARCHAR(255) NULL AFTER smtp_from"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS google_client_secret VARCHAR(255) NULL AFTER google_client_id"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS facebook_app_id VARCHAR(255) NULL AFTER google_client_secret"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS facebook_app_secret VARCHAR(255) NULL AFTER facebook_app_id"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS github_client_id VARCHAR(255) NULL AFTER facebook_app_secret"
  );
  await pool.query(
    "ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS github_client_secret VARCHAR(255) NULL AFTER github_client_id"
  );
  await pool.query(
    "ALTER TABLE products ADD COLUMN IF NOT EXISTS gallery_urls TEXT NULL AFTER image_url"
  );
  await pool.query(
    "ALTER TABLE products ADD COLUMN IF NOT EXISTS variants TEXT NULL AFTER gallery_urls"
  );
  await pool.query(
    "ALTER TABLE products ADD COLUMN IF NOT EXISTS colors TEXT NULL AFTER variants"
  );
  await pool.query(
    "ALTER TABLE products ADD COLUMN IF NOT EXISTS sizes TEXT NULL AFTER colors"
  );
  await pool.query(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0 AFTER total_amount"
  );
  await pool.query(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_fee DECIMAL(10, 2) NOT NULL DEFAULT 0 AFTER discount_amount"
  );
  await pool.query(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(60) NULL AFTER shipping_fee"
  );
  await pool.query(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status ENUM('unpaid', 'paid', 'refunded') NOT NULL DEFAULT 'unpaid' AFTER payment_method"
  );
  await pool.query(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(191) NULL AFTER payment_status"
  );
  await pool.query(
    "ALTER TABLE order_items ADD COLUMN IF NOT EXISTS selected_variant VARCHAR(100) NULL AFTER product_name"
  );

  const defaultPromos = JSON.stringify([
    {
      badge: "FLASH SALE",
      text: "Flat 25% OFF on Electronics · Use code TECH25",
      category: "electronics",
    },
    {
      badge: "FREE SHIPPING",
      text: "Zero delivery fee on orders above ₹999",
    },
    {
      badge: "NEW DROP",
      text: "Fresh Fashion arrivals · Sneakers & Overshirts up to 20% OFF",
      category: "fashion",
    },
    {
      badge: "HOME DEALS",
      text: "Upgrade your desk setup · Lamps & Coffee Sets starting ₹1,799",
      category: "home-living",
    },
    {
      badge: "SPECIAL OFFER",
      text: "Extra 10% instant discount on UPI & Card checkout",
    },
  ]);

  const [settingsRows] = await pool.query<CountRow[]>(
    "SELECT COUNT(*) AS total FROM store_settings WHERE id = 1"
  );
  if ((settingsRows[0]?.total ?? 0) === 0) {
    await pool.query(
      `INSERT INTO store_settings
        (id, store_name, hero_title, hero_subtitle, shipping_fee, free_shipping_above, allow_registration, maintenance_mode, promo_banners)
       VALUES (1, ?, ?, ?, ?, ?, 1, 0, ?)`,
      [
        "Ecomme",
        "Curated everyday essentials, built for modern living.",
        "Browse electronics, fashion, workspace gear, and home upgrades with real-time MySQL inventory and instant checkout.",
        0,
        999,
        defaultPromos,
      ]
    );
  } else {
    await pool.query(
      "UPDATE store_settings SET promo_banners = ? WHERE id = 1 AND promo_banners IS NULL",
      [defaultPromos]
    );
  }

  const [catCountRows] = await pool.query<CountRow[]>(
    "SELECT COUNT(*) AS total FROM categories"
  );
  if ((catCountRows[0]?.total ?? 0) === 0) {
    for (const cat of SAMPLE_CATEGORIES) {
      await pool.query(
        "INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)",
        [cat.name, cat.slug, cat.description]
      );
    }
  }

  const [prodCountRows] = await pool.query<CountRow[]>(
    "SELECT COUNT(*) AS total FROM products"
  );
  if ((prodCountRows[0]?.total ?? 0) === 0) {
    const [categories] = await pool.query<CategoryIdRow[]>(
      "SELECT id, slug FROM categories"
    );
    const catMap = new Map(categories.map((c) => [c.slug, c.id]));

    for (const prod of SAMPLE_PRODUCTS) {
      const categoryId = catMap.get(prod.categorySlug) ?? null;
      await pool.query(
        `INSERT INTO products
          (category_id, name, slug, description, price, stock, image_url, featured)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          categoryId,
          prod.name,
          prod.slug,
          prod.description,
          prod.price,
          prod.stock,
          prod.imageUrl,
          prod.featured,
        ]
      );
    }
  }

  const [userCountRows] = await pool.query<CountRow[]>(
    "SELECT COUNT(*) AS total FROM users"
  );
  if ((userCountRows[0]?.total ?? 0) === 0) {
    const adminHash = await bcrypt.hash("admin123", 10);
    const customerHash = await bcrypt.hash("customer123", 10);

    await pool.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
      [
        "Store Admin",
        "admin@ecomme.local",
        adminHash,
        "admin",
        "Demo Customer",
        "customer@ecomme.local",
        customerHash,
        "customer",
      ]
    );
  }

  const [couponCountRows] = await pool.query<CountRow[]>(
    "SELECT COUNT(*) AS total FROM coupons"
  );
  if ((couponCountRows[0]?.total ?? 0) === 0) {
    await pool.query(
      `INSERT INTO coupons
        (code, discount_type, discount_value, min_order_amount, max_discount, is_active)
       VALUES
        ('TECH25', 'percent', 25, 999, 1500, 1),
        ('WELCOME100', 'flat', 100, 499, NULL, 1)`
    );
  }

  await pool.query(
    `UPDATE products SET variants = ? WHERE slug = 'aerosound-anc-wireless-headphones' AND variants IS NULL`,
    [JSON.stringify(["Matte Black", "Midnight Blue", "Silver"])]
  );
  await pool.query(
    `UPDATE products SET variants = ? WHERE slug = 'urbanstride-knit-sneakers' AND variants IS NULL`,
    [JSON.stringify(["UK 7", "UK 8", "UK 9", "UK 10"])]
  );
  await pool.query(
    `UPDATE products SET variants = ? WHERE slug = 'classic-merino-overshirt' AND variants IS NULL`,
    [JSON.stringify(["S", "M", "L", "XL"])]
  );
  await pool.query(
    `UPDATE products
     SET image_url = REPLACE(image_url, '.svg', '.jpg')
     WHERE image_url LIKE '/images/%.svg'`
  );
}
