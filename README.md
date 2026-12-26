# Ecomme — Full-Stack E-Commerce Web Application

A full-stack e-commerce web application built with **React + TypeScript + Vite** on the frontend, **Node.js + Express + TypeScript** on the backend, and **MySQL** for persistence.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, React Router DOM, Lucide React, Vite
- **Backend:** Node.js, Express 5, TypeScript (`tsx` / `tsc`), `mysql2`, JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `nodemailer`, `pdfkit`
- **Database:** MySQL (compatible with XAMPP MySQL on port `3306`)

---

## Project Structure

```text
Ecomme/
├── backend/
│   ├── src/
│   │   ├── config/        # Environment & MySQL schema/seed bootstrap
│   │   ├── db/            # schema.sql and standalone db:init script
│   │   ├── middleware/    # JWT auth & centralized error handling
│   │   ├── routes/        # auth, oauth, categories, products, orders,
│   │   │                  # coupons, wishlist, payments, support, admin
│   │   ├── services/      # mailer (SMTP + logs), captcha, emailValidator,
│   │   │                  # pricing, supportHub (SSE live chat)
│   │   ├── app.ts         # Express app & API route mounting
│   │   └── index.ts       # Server entrypoint (http://localhost:5000)
│   ├── .env               # Backend environment variables
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/           # Typed API client (/api/*)
│   │   ├── components/    # Navbar, Sidebar, PromoScroller, ProductCard/Modal,
│   │   │                  # CartDrawer, CheckoutModal, OrdersView,
│   │   │                  # SupportChatWidget, AdminPanel & admin tabs
│   │   ├── context/       # AuthContext, CartContext, WishlistContext
│   │   ├── pages/         # UserLoginPage, AdminLoginPage, OAuthCallbackPage,
│   │   │                  # ProfilePage, WishlistPage
│   │   └── App.tsx        # App shell, navigation & routes
│   ├── vite.config.ts     # Vite dev server (:5173) + /api & /uploads proxy
│   └── package.json
└── package.json           # Workspace scripts for backend & frontend
```

---

## Key Features

- **Separate Customer & Admin Portals**
  - Customer Sign In / Create Account at `/login` and `/register`
  - Dedicated Administrator Sign In at `/admin/login` and management dashboard at `/admin`
- **Verified Customer Registration & Security**
  - Server-signed SVG math CAPTCHA challenge + 6-digit email OTP verification
  - Disposable/temporary email domain blocking & MX verification checks
  - Optional **Social Sign-In / Sign-Up** via **Google**, **Facebook**, and **GitHub** OAuth
- **Customer Storefront Experience**
  - Dark-themed Navbar & collapsible Sidebar with centered product search and category filters
  - Horizontal promotional/discount banner scroller (`PromoScroller`)
  - Product quick-view modal with ratings & reviews, Wishlist (`/wishlist`), Cart drawer, Coupon code discounts, Checkout, Order tracking (`/orders`), PDF invoice download, and Profile editing (`/profile`)
- **Live Customer Support Chat**
  - Floating customer live chat widget connected to the Admin Support Inbox via Server-Sent Events (SSE)
- **Full Admin Control Panel (`/admin`)**
  - Dashboard analytics & revenue overview
  - Product CRUD (with image upload via `multer` to `/uploads`), Category management, Order status & payment updates
  - Customer management, Coupon codes, Review moderation, Live Support replies, Email delivery logs, Promo banner editor, and Store/SMTP/OAuth settings

---

## Prerequisites

- **Node.js** (v18+ recommended) and **npm**
- **MySQL** running locally (e.g., via XAMPP Control Panel on `127.0.0.1:3306`)

---

## Setup & Running Locally

### 1. Install dependencies
Install dependencies in root/workspace packages:

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure `backend/.env`
Make sure MySQL is started in XAMPP, then verify `backend/.env`:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=ecomme_db
JWT_SECRET=fdhgfghdrtghrthgrbthybjhrtdcv567yrth456fgbdtg
CORS_ORIGIN=http://localhost:5173

# Optional SMTP (can also be configured in Admin Panel -> Settings)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=Ecomme Store <no-reply@ecomme.local>
```

### 3. Initialize the MySQL database (optional)
`npm run dev:backend` automatically calls `ensureSchemaAndSeed()` on startup, or you can run it manually:

```bash
npm run db:init
```

### 4. Start Backend & Frontend (2 terminals)
Terminal 1 — Backend API (`http://localhost:5000`):

```bash
npm run dev:backend
```

Terminal 2 — Frontend Vite App (`http://localhost:5173`):

```bash
npm run dev:frontend
```

Open **http://localhost:5173** in your browser. Vite proxies `/api` and `/uploads` requests directly to `http://localhost:5000`.

> If you see **`Request failed (502)`** in the browser, verify that the backend server (`npm run dev:backend`) is running on port `5000`.

---

## Default Demo Accounts

Created automatically during initial database seeding (`backend/src/config/db.ts`):

| Role | Login URL | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `/admin/login` | `admin@ecomme.local` | `admin123` |
| **Customer** | `/login` | `customer@ecomme.local` | `customer123` |

---

## Email (SMTP) & Social OAuth Configuration

Both **SMTP** (for sending real OTP & order notification emails) and **OAuth** (Google, Facebook, GitHub) can be configured directly from **Admin Panel → Settings** (`/admin`), or via `backend/.env`:

- **Gmail SMTP:** Use your Gmail address as `SMTP_USER` and a **16-character Google App Password** (with 2-Step Verification enabled) as `SMTP_PASS`.
- **OAuth Redirect URIs:**
  - Google: `http://localhost:5173/api/auth/oauth/google/callback`
  - Facebook: `http://localhost:5173/api/auth/oauth/facebook/callback`
  - GitHub: `http://localhost:5173/api/auth/oauth/github/callback`

---

## Root Workspace Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev:backend` | Start Express + TypeScript backend (`tsx watch`) on port `5000` |
| `npm run dev:frontend` | Start Vite React + TypeScript dev server on port `5173` |
| `npm run db:init` | Initialize MySQL database/tables and seed demo records |
| `npm run db:seed` | Seed 100+ multi-color & multi-size products into MySQL |
| `npm run typecheck` | Run TypeScript typechecking for both `backend` and `frontend` |
| `npm run build` | Compile backend (`tsc`) and build production frontend bundle (`vite build`) |

---

## Live Deployment (Free: Netlify + Render + Aiven/TiDB)

Pre-configured deployment files are included at the repo root:
- [`netlify.toml`](netlify.toml) for the React + Vite frontend (`base = "frontend"`, `publish = "dist"`, SPA redirects)
- [`render.yaml`](render.yaml) Blueprint for the Node.js + Express backend (`rootDir = backend`)

### Step 1: Free Managed MySQL (Aiven or TiDB Cloud)
1. Create a free MySQL database on **Aiven** (`aiven.io`) or **TiDB Cloud** (`tidbcloud.com`).
2. Copy the connection credentials: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` (e.g. `defaultdb` on Aiven or `test`/`ecomme_db` on TiDB).

### Step 2: Deploy Backend on Render (`render.com`)
1. Connect your GitHub repo (`https://github.com/Lalitkumar39345/Ecomme`) via **New → Blueprint** (or **New → Web Service** with `Root Directory: backend`, `Build: npm install && npm run build`, `Start: npm start`).
2. Set Environment Variables on Render:
   - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
   - `DB_SSL=true`
   - `JWT_SECRET` (random secret string)
   - `CORS_ORIGIN` (set this after Step 3 to your Netlify URL, e.g. `https://your-store.netlify.app`)
3. Wait for deploy to finish and copy your Render URL (e.g. `https://ecomme-backend.onrender.com`). Check `https://ecomme-backend.onrender.com/api/health`.
4. *(Optional)* Seed 100+ products into your cloud DB once from Render Shell (or locally with cloud DB env vars): `npm run db:seed`.

### Step 3: Deploy Frontend on Netlify (`netlify.com`)
1. Import the GitHub repo in Netlify (`netlify.toml` auto-configures `frontend/` build & SPA redirects).
2. Add Environment Variable in **Netlify Site Configuration → Environment variables**:
   - `VITE_API_URL` = `https://ecomme-backend.onrender.com` *(no trailing slash)*
3. Deploy the site and copy your live Netlify URL (`https://your-store.netlify.app`), then update `CORS_ORIGIN` on Render to match it.
4. *(If using Social OAuth)* Add your Render callback URLs (`https://ecomme-backend.onrender.com/api/auth/oauth/google/callback`, etc.) in Google/Facebook/GitHub developer console.

