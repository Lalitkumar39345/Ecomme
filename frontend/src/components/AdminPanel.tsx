import {
  AlertTriangle,
  BarChart3,
  Download,
  FolderTree,
  Mail,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  Settings,
  ShoppingCart,
  Star,
  TicketPercent,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { AdminCouponsTab } from "./AdminCouponsTab";
import { AdminEmailsTab } from "./AdminEmailsTab";
import { AdminReviewsTab } from "./AdminReviewsTab";
import { AdminSupportTab } from "./AdminSupportTab";
import type {
  AdminOverview,
  AdminSection,
  AdminUser,
  Category,
  Order,
  OrderStatus,
  Product,
  PromoBanner,
  PromoTheme,
  StoreSettings,
  UserRole,
} from "../types";
import { formatDate, formatPrice } from "../utils/format";
import { DEFAULT_PROMOS, parsePromoBanners } from "../utils/promos";
import { parseJsonStringArray } from "../utils/variants";

interface AdminPanelProps {
  categories: Category[];
  activeSection?: AdminSection;
  onSectionChange?: (section: AdminSection) => void;
  onDataChanged: () => void;
  onSettingsUpdated: (settings: StoreSettings) => void;
  onNotify: (message: string) => void;
}

const IMAGE_PRESETS = [
  "/images/headphones.jpg",
  "/images/earbuds.jpg",
  "/images/speaker.jpg",
  "/images/smartwatch.jpg",
  "/images/keyboard.jpg",
  "/images/mouse.jpg",
  "/images/powerbank.jpg",
  "/images/tablet.jpg",
  "/images/webcam.jpg",
  "/images/monitor.jpg",
  "/images/sneakers.jpg",
  "/images/overshirt.jpg",
  "/images/hoodie.jpg",
  "/images/jacket.jpg",
  "/images/tshirt.jpg",
  "/images/sunglasses.jpg",
  "/images/lamp.jpg",
  "/images/coffee-set.jpg",
  "/images/kettle.jpg",
  "/images/chair.jpg",
  "/images/backpack.jpg",
  "/images/bottle.jpg",
  "/images/wallet.jpg",
  "/images/notebook.jpg",
];

const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

export function AdminPanel({
  categories,
  activeSection,
  onSectionChange,
  onDataChanged,
  onSettingsUpdated,
  onNotify,
}: AdminPanelProps) {
  const { user: currentUser } = useAuth();
  const [internalTab, setInternalTab] = useState<AdminSection>("overview");
  const subTab = activeSection ?? internalTab;
  const setSubTab = (section: AdminSection): void => {
    setInternalTab(section);
    onSectionChange?.(section);
  };
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);

  // Product form
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("1999");
  const [stock, setStock] = useState("10");
  const [categoryId, setCategoryId] = useState<string>(
    categories[0] ? String(categories[0].id) : ""
  );
  const [imageUrl, setImageUrl] = useState(
    IMAGE_PRESETS[0] ?? "/images/headphones.jpg"
  );
  const [galleryInput, setGalleryInput] = useState("");
  const [colorsInput, setColorsInput] = useState("");
  const [sizesInput, setSizesInput] = useState("");
  const [variantsInput, setVariantsInput] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [featured, setFeatured] = useState(false);

  // Category form
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(
    null
  );
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");

  // Order filter
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("all");

  // Settings form
  const [storeName, setStoreName] = useState("Ecomme");
  const [heroTitle, setHeroTitle] = useState("");
  const [heroSubtitle, setHeroSubtitle] = useState("");
  const [shippingFee, setShippingFee] = useState("0");
  const [freeShippingAbove, setFreeShippingAbove] = useState("999");
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [promoList, setPromoList] = useState<PromoBanner[]>(DEFAULT_PROMOS);
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpFrom, setSmtpFrom] = useState("");
  const [hasSmtpPass, setHasSmtpPass] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [googleClientSecret, setGoogleClientSecret] = useState("");
  const [hasGoogleSecret, setHasGoogleSecret] = useState(false);
  const [facebookAppId, setFacebookAppId] = useState("");
  const [facebookAppSecret, setFacebookAppSecret] = useState("");
  const [hasFacebookSecret, setHasFacebookSecret] = useState(false);
  const [githubClientId, setGithubClientId] = useState("");
  const [githubClientSecret, setGithubClientSecret] = useState("");
  const [hasGithubSecret, setHasGithubSecret] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [testingEmail, setTestingEmail] = useState(false);
  const [supportUnread, setSupportUnread] = useState(0);

  async function loadAllAdminData(): Promise<void> {
    setLoading(true);
    try {
      const [ovRes, prodRes, orderRes, usersRes, settingsRes, chatsRes] =
        await Promise.all([
          api.admin.overview(),
          api.products.list({ sort: "newest" }),
          api.orders.allOrders(),
          api.admin.users(),
          api.admin.getSettings(),
          api.support.adminChats(),
        ]);

      setOverview(ovRes);
      setProducts(prodRes.products);
      setOrders(orderRes.orders);
      setUsers(usersRes.users);
      setSupportUnread(
        chatsRes.chats.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0)
      );

      const s = settingsRes.settings;
      setSettings(s);
      setStoreName(s.store_name);
      setHeroTitle(s.hero_title);
      setHeroSubtitle(s.hero_subtitle);
      setShippingFee(String(s.shipping_fee));
      setFreeShippingAbove(String(s.free_shipping_above));
      setAllowRegistration(s.allow_registration === 1);
      setMaintenanceMode(s.maintenance_mode === 1);
      setPromoList(parsePromoBanners(s.promo_banners));
      setSmtpHost(s.smtp_host ?? "smtp.gmail.com");
      setSmtpPort(String(s.smtp_port ?? 587));
      setSmtpUser(s.smtp_user ?? "");
      setSmtpFrom(s.smtp_from ?? "");
      setHasSmtpPass(Boolean(s.hasSmtpPass));
      setSmtpPass("");
      setGoogleClientId(s.google_client_id ?? "");
      setHasGoogleSecret(Boolean(s.hasGoogleSecret));
      setGoogleClientSecret("");
      setFacebookAppId(s.facebook_app_id ?? "");
      setHasFacebookSecret(Boolean(s.hasFacebookSecret));
      setFacebookAppSecret("");
      setGithubClientId(s.github_client_id ?? "");
      setHasGithubSecret(Boolean(s.hasGithubSecret));
      setGithubClientSecret("");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to load admin data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAllAdminData();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category_name ?? "").toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === "all") return orders;
    return orders.filter((o) => o.status === orderStatusFilter);
  }, [orders, orderStatusFilter]);

  function resetProductForm(): void {
    setEditingProductId(null);
    setName("");
    setDescription("");
    setPrice("1999");
    setStock("10");
    setCategoryId(categories[0] ? String(categories[0].id) : "");
    setImageUrl(IMAGE_PRESETS[0] ?? "/images/headphones.jpg");
    setGalleryInput("");
    setColorsInput("");
    setSizesInput("");
    setVariantsInput("");
    setFeatured(false);
  }

  function startEditProduct(product: Product): void {
    setEditingProductId(product.id);
    setName(product.name);
    setDescription(product.description);
    setPrice(String(product.price));
    setStock(String(product.stock));
    setCategoryId(product.category_id ? String(product.category_id) : "");
    setImageUrl(product.image_url);
    setGalleryInput(parseJsonStringArray(product.gallery_urls).join(", "));
    setColorsInput(parseJsonStringArray(product.colors).join(", "));
    setSizesInput(parseJsonStringArray(product.sizes).join(", "));
    setVariantsInput(parseJsonStringArray(product.variants).join(", "));
    setFeatured(product.featured === 1);
    setSubTab("products");
  }

  async function handleImageUpload(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await api.products.uploadImage(file);
      setImageUrl(res.imageUrl);
      onNotify("Image uploaded to server.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  }

  async function handleSaveProduct(e: FormEvent): Promise<void> {
    e.preventDefault();
    const gallery_urls = galleryInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const colors = colorsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const sizes = sizesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const variants = variantsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name,
      description,
      price: Number(price),
      stock: Number(stock),
      category_id: categoryId ? Number(categoryId) : null,
      image_url: imageUrl,
      gallery_urls,
      colors,
      sizes,
      variants,
      featured,
    };

    try {
      if (editingProductId !== null) {
        await api.products.update(editingProductId, payload);
        onNotify("Product updated.");
      } else {
        await api.products.create(payload);
        onNotify("New product added.");
      }
      resetProductForm();
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save product");
    }
  }

  async function handleQuickStock(product: Product, delta: number): Promise<void> {
    const nextStock = Math.max(0, product.stock + delta);
    try {
      await api.products.update(product.id, { stock: nextStock });
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to update stock");
    }
  }

  async function handleDeleteProduct(id: number): Promise<void> {
    try {
      await api.products.remove(id);
      onNotify("Product deleted.");
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete product");
    }
  }

  function resetCategoryForm(): void {
    setEditingCategoryId(null);
    setCatName("");
    setCatDesc("");
  }

  function startEditCategory(cat: Category): void {
    setEditingCategoryId(cat.id);
    setCatName(cat.name);
    setCatDesc(cat.description ?? "");
  }

  async function handleSaveCategory(e: FormEvent): Promise<void> {
    e.preventDefault();
    try {
      if (editingCategoryId !== null) {
        await api.categories.update(editingCategoryId, {
          name: catName,
          description: catDesc || null,
        });
        onNotify("Category updated.");
      } else {
        await api.categories.create({
          name: catName,
          description: catDesc,
        });
        onNotify("Category created.");
      }
      resetCategoryForm();
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save category");
    }
  }

  async function handleDeleteCategory(id: number): Promise<void> {
    try {
      await api.categories.remove(id);
      onNotify("Category deleted.");
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete category");
    }
  }

  async function handleOrderStatusChange(
    orderId: number,
    status: OrderStatus
  ): Promise<void> {
    try {
      await api.orders.updateStatus(orderId, status);
      onNotify(`Order #${orderId} updated to ${status}.`);
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  async function handleDeleteOrder(orderId: number): Promise<void> {
    try {
      await api.orders.remove(orderId);
      onNotify(`Order #${orderId} deleted.`);
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete order");
    }
  }

  async function handleUserUpdate(
    userId: number,
    payload: { role?: UserRole; is_active?: boolean }
  ): Promise<void> {
    try {
      await api.admin.updateUser(userId, payload);
      onNotify("User permissions updated.");
      await loadAllAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to update user");
    }
  }

  async function handleDeleteUser(userId: number): Promise<void> {
    try {
      await api.admin.deleteUser(userId);
      onNotify("User deleted.");
      await loadAllAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete user");
    }
  }

  async function handleSaveSettings(e: FormEvent): Promise<void> {
    e.preventDefault();
    const cleanedPromos = promoList
      .map((p) => {
        const next: PromoBanner = {
          badge: p.badge.trim(),
          text: p.text.trim(),
        };
        if (p.subtitle?.trim()) next.subtitle = p.subtitle.trim();
        if (p.offerStrip?.trim()) next.offerStrip = p.offerStrip.trim();
        if (p.imageUrl?.trim()) next.imageUrl = p.imageUrl.trim();
        if (p.theme) next.theme = p.theme;
        if (p.category?.trim()) next.category = p.category.trim();
        return next;
      })
      .filter((p) => p.badge && p.text);

    try {
      const res = await api.admin.updateSettings({
        store_name: storeName,
        hero_title: heroTitle,
        hero_subtitle: heroSubtitle,
        shipping_fee: Number(shippingFee),
        free_shipping_above: Number(freeShippingAbove),
        allow_registration: allowRegistration,
        maintenance_mode: maintenanceMode,
        promo_banners: JSON.stringify(cleanedPromos),
        smtp_host: smtpHost,
        smtp_port: Number(smtpPort || 587),
        smtp_user: smtpUser,
        smtp_pass: smtpPass || undefined,
        smtp_from: smtpFrom,
        google_client_id: googleClientId,
        google_client_secret: googleClientSecret || undefined,
        facebook_app_id: facebookAppId,
        facebook_app_secret: facebookAppSecret || undefined,
        github_client_id: githubClientId,
        github_client_secret: githubClientSecret || undefined,
      });
      setSettings(res.settings);
      setPromoList(parsePromoBanners(res.settings.promo_banners));
      setHasSmtpPass(Boolean(res.settings.hasSmtpPass));
      setSmtpPass("");
      setHasGoogleSecret(Boolean(res.settings.hasGoogleSecret));
      setGoogleClientSecret("");
      setHasFacebookSecret(Boolean(res.settings.hasFacebookSecret));
      setFacebookAppSecret("");
      setHasGithubSecret(Boolean(res.settings.hasGithubSecret));
      setGithubClientSecret("");
      onSettingsUpdated(res.settings);
      onNotify("Store settings saved to MySQL.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save settings");
    }
  }

  async function handleSendTestEmail(): Promise<void> {
    if (!testEmailTo.trim()) return;
    setTestingEmail(true);
    try {
      await api.admin.sendTestEmail(testEmailTo.trim());
      onNotify(`Test email sent to ${testEmailTo.trim()}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Test email failed");
    } finally {
      setTestingEmail(false);
    }
  }

  return (
    <section className="admin-section">
      <div className="section-head">
        <div>
          <h2>Admin Control Center</h2>
          <p className="muted small">
            Manage catalog, categories, orders, users, and store-wide settings.
          </p>
        </div>

        <div className="pill-tabs admin-tabs">
          <button
            type="button"
            className={subTab === "overview" ? "active" : ""}
            onClick={() => setSubTab("overview")}
          >
            <BarChart3 size={15} />
            <span>Overview</span>
          </button>
          <button
            type="button"
            className={subTab === "products" ? "active" : ""}
            onClick={() => setSubTab("products")}
          >
            <Package size={15} />
            <span>Products ({products.length})</span>
          </button>
          <button
            type="button"
            className={subTab === "categories" ? "active" : ""}
            onClick={() => setSubTab("categories")}
          >
            <FolderTree size={15} />
            <span>Categories ({categories.length})</span>
          </button>
          <button
            type="button"
            className={subTab === "orders" ? "active" : ""}
            onClick={() => setSubTab("orders")}
          >
            <ShoppingCart size={15} />
            <span>Orders ({orders.length})</span>
          </button>
          <button
            type="button"
            className={subTab === "users" ? "active" : ""}
            onClick={() => setSubTab("users")}
          >
            <Users size={15} />
            <span>Users ({users.length})</span>
          </button>
          <button
            type="button"
            className={subTab === "coupons" ? "active" : ""}
            onClick={() => setSubTab("coupons")}
          >
            <TicketPercent size={15} />
            <span>Coupons</span>
          </button>
          <button
            type="button"
            className={subTab === "reviews" ? "active" : ""}
            onClick={() => setSubTab("reviews")}
          >
            <Star size={15} />
            <span>Reviews</span>
          </button>
          <button
            type="button"
            className={subTab === "support" ? "active" : ""}
            onClick={() => setSubTab("support")}
          >
            <MessageSquare size={15} />
            <span>Live Chat</span>
            {supportUnread > 0 && (
              <span className="cart-badge">{supportUnread}</span>
            )}
          </button>
          <button
            type="button"
            className={subTab === "emails" ? "active" : ""}
            onClick={() => setSubTab("emails")}
          >
            <Mail size={15} />
            <span>Email Logs</span>
          </button>
          <button
            type="button"
            className={subTab === "settings" ? "active" : ""}
            onClick={() => setSubTab("settings")}
          >
            <Settings size={15} />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {settings?.maintenance_mode === 1 && (
        <div className="maintenance-alert">
          <AlertTriangle size={18} />
          <span>
            Maintenance Mode is currently ON. Customers cannot browse or place
            orders until you turn it off in Settings.
          </span>
        </div>
      )}

      {loading ? (
        <div className="panel-message">Loading Admin Control Center...</div>
      ) : subTab === "overview" && overview ? (
        <div className="overview-stack">
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Total Revenue</span>
              <strong className="kpi-value">
                {formatPrice(overview.stats.totalRevenue)}
              </strong>
              <span className="muted small">Excludes cancelled orders</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Orders</span>
              <strong className="kpi-value">{overview.stats.totalOrders}</strong>
              <span className="muted small">
                {overview.stats.pendingOrders} pending ·{" "}
                {overview.stats.deliveredOrders} delivered
              </span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Catalog Products</span>
              <strong className="kpi-value">
                {overview.stats.totalProducts}
              </strong>
              <span className="muted small">
                {overview.stats.lowStockCount} low stock ·{" "}
                {overview.stats.outOfStockCount} out
              </span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Registered Users</span>
              <strong className="kpi-value">{overview.stats.totalUsers}</strong>
              <span className="muted small">
                {overview.stats.activeUsers} active ·{" "}
                {overview.stats.adminCount} admin
              </span>
            </div>
          </div>

          <div className="overview-panels">
            <div className="card">
              <div className="table-head-row">
                <h3>7-Day Sales Revenue</h3>
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={() => void api.admin.exportOrdersCsv()}
                >
                  <Download size={14} />
                  <span>Orders CSV</span>
                </button>
              </div>
              {overview.dailySales.length === 0 ? (
                <p className="muted small">
                  Sales chart will appear once orders are placed.
                </p>
              ) : (
                <div className="bar-chart">
                  {overview.dailySales.map((d) => {
                    const maxRev = Math.max(
                      1,
                      ...overview.dailySales.map((x) => Number(x.revenue))
                    );
                    const pct = Math.max(
                      8,
                      Math.round((Number(d.revenue) / maxRev) * 100)
                    );
                    return (
                      <div key={d.day} className="bar-col">
                        <span className="bar-val">
                          {formatPrice(d.revenue)}
                        </span>
                        <div className="bar-track">
                          <div
                            className="bar-fill"
                            style={{ height: `${pct}%` }}
                            title={`${d.day}: ${formatPrice(d.revenue)} (${d.orders} orders)`}
                          />
                        </div>
                        <span className="bar-label">{d.day.slice(5)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card">
              <div className="table-head-row">
                <h3>Revenue by Category</h3>
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={() => void api.admin.exportProductsCsv()}
                >
                  <Download size={14} />
                  <span>Inventory CSV</span>
                </button>
              </div>
              {overview.categorySales.length === 0 ? (
                <p className="muted small">No category sales yet.</p>
              ) : (
                <div className="category-bars">
                  {overview.categorySales.map((c) => {
                    const maxCat = Math.max(
                      1,
                      ...overview.categorySales.map((x) => Number(x.revenue))
                    );
                    const pct = Math.max(
                      6,
                      Math.round((Number(c.revenue) / maxCat) * 100)
                    );
                    return (
                      <div key={c.categoryName} className="cat-bar-row">
                        <div className="cat-bar-head">
                          <span>
                            {c.categoryName} ({c.units} sold)
                          </span>
                          <strong>{formatPrice(c.revenue)}</strong>
                        </div>
                        <div className="cat-bar-track">
                          <div
                            className="cat-bar-fill"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="overview-panels">
            <div className="card">
              <h3>Recent Orders</h3>
              {overview.recentOrders.length === 0 ? (
                <p className="muted small">No orders placed yet.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Customer</th>
                        <th>Status</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.recentOrders.map((ord) => (
                        <tr key={ord.id}>
                          <td>#{ord.id}</td>
                          <td>{ord.customer_name}</td>
                          <td>
                            <span className={`status-pill status-${ord.status}`}>
                              {ord.status}
                            </span>
                          </td>
                          <td>{formatPrice(ord.total_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <h3>Low Stock Alerts (≤ 5)</h3>
              {overview.lowStockProducts.length === 0 ? (
                <p className="muted small">All products have healthy stock.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Stock</th>
                        <th>Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.lowStockProducts.map((p) => (
                        <tr key={p.id}>
                          <td>{p.name}</td>
                          <td className="text-danger">{p.stock}</td>
                          <td>{formatPrice(p.price)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : subTab === "products" ? (
        <div className="admin-grid">
          <form
            className="card form-stack"
            onSubmit={(e) => void handleSaveProduct(e)}
          >
            <h3>
              {editingProductId !== null
                ? `Edit Product #${editingProductId}`
                : "Add New Product"}
            </h3>

            <label className="field">
              <span>Product Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Wireless Mouse Pro"
              />
            </label>

            <label className="field">
              <span>Category</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="two-col">
              <label className="field">
                <span>Price (INR)</span>
                <input
                  type="number"
                  min={1}
                  step="1"
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Stock</span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span>Main Image URL or Upload File</span>
              <div className="upload-row">
                <input
                  type="text"
                  required
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="/images/headphones.jpg or /uploads/..."
                />
                <label className="btn btn-outline btn-sm upload-btn">
                  <Upload size={14} />
                  <span>{uploadingImage ? "..." : "Upload"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => void handleImageUpload(e)}
                  />
                </label>
              </div>
            </label>

            <label className="field">
              <span>Preset Artwork</span>
              <select
                value={IMAGE_PRESETS.includes(imageUrl) ? imageUrl : ""}
                onChange={(e) => {
                  if (e.target.value) setImageUrl(e.target.value);
                }}
              >
                <option value="">Custom / Uploaded URL</option>
                {IMAGE_PRESETS.map((img) => (
                  <option key={img} value={img}>
                    {img.replace("/images/", "")}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Extra Gallery Image URLs (comma-separated)</span>
              <input
                type="text"
                value={galleryInput}
                onChange={(e) => setGalleryInput(e.target.value)}
                placeholder="/images/smartwatch.jpg, /uploads/side.jpg"
              />
            </label>

            <div className="two-col">
              <label className="field">
                <span>Colors (comma-separated)</span>
                <input
                  type="text"
                  value={colorsInput}
                  onChange={(e) => setColorsInput(e.target.value)}
                  placeholder="Jet Black, Midnight Blue, Silver"
                />
              </label>

              <label className="field">
                <span>Sizes (comma-separated)</span>
                <input
                  type="text"
                  value={sizesInput}
                  onChange={(e) => setSizesInput(e.target.value)}
                  placeholder="S, M, L, XL or UK 6, UK 7, UK 8, UK 9, UK 10"
                />
              </label>
            </div>

            <div className="option-presets-row">
              <span className="muted small">Quick Presets:</span>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() =>
                  setSizesInput("UK 6, UK 7, UK 8, UK 9, UK 10")
                }
              >
                Sneakers (UK 6–10)
              </button>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => setSizesInput("S, M, L, XL, XXL")}
              >
                Apparel (S–XXL)
              </button>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => setSizesInput("40mm, 44mm, 46mm")}
              >
                Watch (40–46mm)
              </button>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => setSizesInput("64GB, 128GB, 256GB")}
              >
                Storage (64–256GB)
              </button>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() =>
                  setColorsInput("Obsidian Black, Arctic White, Cobalt Blue, Coral")
                }
              >
                Standard Colors
              </button>
            </div>

            <label className="field">
              <span>Extra Variants (optional, comma-separated)</span>
              <input
                type="text"
                value={variantsInput}
                onChange={(e) => setVariantsInput(e.target.value)}
                placeholder="Standard, Gift Box"
              />
            </label>

            <label className="field">
              <span>Description</span>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe key specs and materials..."
              />
            </label>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
              />
              <span>Mark as featured product</span>
            </label>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary">
                <Plus size={16} />
                <span>
                  {editingProductId !== null
                    ? "Update Product"
                    : "Create Product"}
                </span>
              </button>
              {editingProductId !== null && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={resetProductForm}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="card table-card">
            <div className="table-head-row">
              <h3>Inventory ({filteredProducts.length})</h3>
              <div className="row-actions">
                <input
                  type="search"
                  className="compact-search"
                  placeholder="Filter products..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={() => void api.admin.exportProductsCsv()}
                >
                  <Download size={14} />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div className="table-product">
                          <img src={product.image_url} alt={product.name} />
                          <span>{product.name}</span>
                        </div>
                      </td>
                      <td>{product.category_name ?? "—"}</td>
                      <td>{formatPrice(product.price)}</td>
                      <td>
                        <div className="stock-stepper">
                          <button
                            type="button"
                            onClick={() => void handleQuickStock(product, -1)}
                          >
                            −
                          </button>
                          <span>{product.stock}</span>
                          <button
                            type="button"
                            onClick={() => void handleQuickStock(product, 1)}
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => startEditProduct(product)}
                            title="Edit product"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn text-danger"
                            onClick={() => void handleDeleteProduct(product.id)}
                            title="Delete product"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : subTab === "categories" ? (
        <div className="admin-grid">
          <form
            className="card form-stack"
            onSubmit={(e) => void handleSaveCategory(e)}
          >
            <h3>
              {editingCategoryId !== null
                ? `Edit Category #${editingCategoryId}`
                : "Add Category"}
            </h3>

            <label className="field">
              <span>Category Name</span>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Smart Home"
              />
            </label>

            <label className="field">
              <span>Description</span>
              <textarea
                rows={3}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Optional short description"
              />
            </label>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary">
                <Plus size={16} />
                <span>
                  {editingCategoryId !== null
                    ? "Update Category"
                    : "Create Category"}
                </span>
              </button>
              {editingCategoryId !== null && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={resetCategoryForm}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="card table-card">
            <h3>All Categories</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Slug</th>
                    <th>Products</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((cat) => (
                    <tr key={cat.id}>
                      <td>
                        <strong>{cat.name}</strong>
                        {cat.description && (
                          <div className="muted small">{cat.description}</div>
                        )}
                      </td>
                      <td>
                        <code>{cat.slug}</code>
                      </td>
                      <td>{cat.productCount}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => startEditCategory(cat)}
                            title="Edit category"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn text-danger"
                            onClick={() => void handleDeleteCategory(cat.id)}
                            title="Delete category"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : subTab === "orders" ? (
        <div className="orders-grid">
          <div className="table-head-row">
            <div className="category-pills">
              {["all", ...ORDER_STATUSES].map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`pill ${orderStatusFilter === status ? "active" : ""}`}
                  onClick={() => setOrderStatusFilter(status)}
                >
                  {status === "all" ? `All (${orders.length})` : status}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => void api.admin.exportOrdersCsv()}
            >
              <Download size={14} />
              <span>Export Orders CSV</span>
            </button>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="empty-card">No orders match this filter.</div>
          ) : (
            filteredOrders.map((order) => (
              <article key={order.id} className="order-card">
                <div className="order-header">
                  <div>
                    <strong>
                      Order #{order.id} —{" "}
                      {order.customer_name ?? order.shipping_name}
                    </strong>
                    <span className="muted">
                      {order.customer_email} · {formatDate(order.created_at)}
                    </span>
                  </div>

                  <div className="row-actions">
                    <select
                      className="status-select"
                      value={order.status}
                      onChange={(e) =>
                        void handleOrderStatusChange(
                          order.id,
                          e.target.value as OrderStatus
                        )
                      }
                    >
                      {ORDER_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="icon-btn text-danger"
                      onClick={() => void handleDeleteOrder(order.id)}
                      title="Delete order"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <ul className="order-items">
                  {order.items.map((item) => (
                    <li key={item.id}>
                      <span>
                        {item.product_name} × {item.quantity}
                      </span>
                      <span>
                        {formatPrice(item.unit_price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="order-footer">
                  <div className="muted small">
                    {order.shipping_phone} · {order.shipping_address} (
                    {order.payment_method.toUpperCase()})
                  </div>
                  <strong>{formatPrice(order.total_amount)}</strong>
                </div>
              </article>
            ))
          )}
        </div>
      ) : subTab === "users" ? (
        <div className="card table-card">
          <h3>User & Role Control</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Orders</th>
                  <th>Total Spent</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong>
                        <div className="muted small">{u.email}</div>
                      </td>
                      <td>
                        <select
                          className="status-select"
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) =>
                            void handleUserUpdate(u.id, {
                              role: e.target.value as UserRole,
                            })
                          }
                        >
                          <option value="customer">customer</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td>
                        <span
                          className={`status-pill ${
                            u.is_active === 1
                              ? "status-delivered"
                              : "status-cancelled"
                          }`}
                        >
                          {u.is_active === 1 ? "active" : "blocked"}
                        </span>
                      </td>
                      <td>{u.orderCount}</td>
                      <td>{formatPrice(u.totalSpent)}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-outline btn-xs"
                            disabled={isSelf}
                            onClick={() =>
                              void handleUserUpdate(u.id, {
                                is_active: u.is_active !== 1,
                              })
                            }
                          >
                            {u.is_active === 1 ? "Block" : "Unblock"}
                          </button>
                          <button
                            type="button"
                            className="icon-btn text-danger"
                            disabled={isSelf}
                            onClick={() => void handleDeleteUser(u.id)}
                            title={
                              isSelf
                                ? "Cannot delete active admin"
                                : "Delete user"
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === "support" ||
        subTab === "coupons" ||
        subTab === "reviews" ||
        subTab === "emails" ? null : (
        <form
          className="card form-stack settings-form"
          onSubmit={(e) => void handleSaveSettings(e)}
        >
          <h3>Store-Wide Control & Settings</h3>

          <label className="field">
            <span>Store Name</span>
            <input
              type="text"
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Homepage Hero Title</span>
            <input
              type="text"
              required
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Homepage Hero Subtitle</span>
            <textarea
              rows={2}
              required
              value={heroSubtitle}
              onChange={(e) => setHeroSubtitle(e.target.value)}
            />
          </label>

          <div className="two-col">
            <label className="field">
              <span>Standard Shipping Fee (INR)</span>
              <input
                type="number"
                min={0}
                step="1"
                required
                value={shippingFee}
                onChange={(e) => setShippingFee(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Free Shipping Above (INR)</span>
              <input
                type="number"
                min={0}
                step="1"
                required
                value={freeShippingAbove}
                onChange={(e) => setFreeShippingAbove(e.target.value)}
              />
            </label>
          </div>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={allowRegistration}
              onChange={(e) => setAllowRegistration(e.target.checked)}
            />
            <span>Allow new customer account registration</span>
          </label>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={maintenanceMode}
              onChange={(e) => setMaintenanceMode(e.target.checked)}
            />
            <span>Enable Maintenance Mode (pauses customer storefront & checkout)</span>
          </label>

          <div className="promo-editor">
            <div className="table-head-row">
              <strong>Ads & Discount Scroller Items</strong>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() =>
                  setPromoList((prev) => [
                    ...prev,
                    {
                      badge: "OFFER",
                      text: "New limited-time deal!",
                      subtitle: "Special discounts available now",
                      offerStrip: "BANK OFFER · 10% Instant Discount*",
                      imageUrl: "/images/headphones.jpg",
                      theme: "orange",
                    },
                  ])
                }
              >
                <Plus size={14} />
                <span>Add Deal</span>
              </button>
            </div>

            <div className="promo-editor-list">
              {promoList.map((promo, idx) => (
                <div key={idx} className="promo-editor-card">
                  <div className="promo-editor-row">
                    <input
                      type="text"
                      placeholder="Badge (e.g. UP TO 40% OFF)"
                      value={promo.badge}
                      onChange={(e) =>
                        setPromoList((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, badge: e.target.value } : item
                          )
                        )
                      }
                    />
                    <input
                      type="text"
                      placeholder="Headline (e.g. Electronics Mega Sale)"
                      value={promo.text}
                      onChange={(e) =>
                        setPromoList((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, text: e.target.value } : item
                          )
                        )
                      }
                    />
                    <select
                      value={promo.category ?? ""}
                      onChange={(e) =>
                        setPromoList((prev) =>
                          prev.map((item, i) => {
                            if (i !== idx) return item;
                            const val = e.target.value;
                            if (!val) {
                              const { category: _removed, ...rest } = item;
                              return rest;
                            }
                            return { ...item, category: val };
                          })
                        )
                      }
                    >
                      <option value="">No category link</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="icon-btn text-danger"
                      onClick={() =>
                        setPromoList((prev) => prev.filter((_, i) => i !== idx))
                      }
                      title="Remove deal"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div className="promo-editor-row">
                    <select
                      value={promo.theme ?? "orange"}
                      onChange={(e) =>
                        setPromoList((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, theme: e.target.value as PromoTheme }
                              : item
                          )
                        )
                      }
                    >
                      <option value="orange">Orange Theme</option>
                      <option value="blue">Blue Theme</option>
                      <option value="dark">Dark Theme</option>
                      <option value="teal">Teal Theme</option>
                      <option value="purple">Purple Theme</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Subtitle / Price (e.g. From ₹2,499*)"
                      value={promo.subtitle ?? ""}
                      onChange={(e) =>
                        setPromoList((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, subtitle: e.target.value }
                              : item
                          )
                        )
                      }
                    />
                    <input
                      type="text"
                      placeholder="Bottom offer strip"
                      value={promo.offerStrip ?? ""}
                      onChange={(e) =>
                        setPromoList((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, offerStrip: e.target.value }
                              : item
                          )
                        )
                      }
                    />
                    <select
                      value={promo.imageUrl ?? IMAGE_PRESETS[0]}
                      onChange={(e) =>
                        setPromoList((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, imageUrl: e.target.value }
                              : item
                          )
                        )
                      }
                    >
                      {IMAGE_PRESETS.map((img) => (
                        <option key={img} value={img}>
                          {img.replace("/images/", "")}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="promo-editor">
            <strong>SMTP Email OTP Configuration (for Verified Registration)</strong>
            <span className="muted small">
              For Gmail: use Host <code>smtp.gmail.com</code>, Port{" "}
              <code>587</code>, your Gmail address, and a 16-character Google App
              Password.
            </span>

            <div className="two-col">
              <label className="field">
                <span>SMTP Host</span>
                <input
                  type="text"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.gmail.com"
                />
              </label>
              <label className="field">
                <span>SMTP Port</span>
                <input
                  type="number"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  placeholder="587"
                />
              </label>
            </div>

            <div className="two-col">
              <label className="field">
                <span>SMTP Email / User</span>
                <input
                  type="email"
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder="yourstore@gmail.com"
                />
              </label>
              <label className="field">
                <span>
                  SMTP App Password{" "}
                  {hasSmtpPass ? "(saved — leave blank to keep)" : ""}
                </span>
                <input
                  type="password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={hasSmtpPass ? "••••••••••••" : "16-char App Password"}
                />
              </label>
            </div>

            <label className="field">
              <span>From Address (optional)</span>
              <input
                type="text"
                value={smtpFrom}
                onChange={(e) => setSmtpFrom(e.target.value)}
                placeholder="Ecomme Store <yourstore@gmail.com>"
              />
            </label>

            <div className="coupon-input-row">
              <input
                type="email"
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                placeholder="Test recipient email (save settings first)"
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={testingEmail || !testEmailTo.trim()}
                onClick={() => void handleSendTestEmail()}
              >
                {testingEmail ? "Sending..." : "Send Test Email"}
              </button>
            </div>
          </div>

          <div className="promo-editor">
            <strong>Social Sign-In / Sign-Up (Google, Facebook, GitHub OAuth)</strong>
            <span className="muted small">
              Callback URLs:{" "}
              <code>http://localhost:5173/api/auth/oauth/google/callback</code>,{" "}
              <code>.../facebook/callback</code>, <code>.../github/callback</code>
            </span>

            <div className="two-col">
              <label className="field">
                <span>Google Client ID</span>
                <input
                  type="text"
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="...apps.googleusercontent.com"
                />
              </label>
              <label className="field">
                <span>
                  Google Client Secret{" "}
                  {hasGoogleSecret ? "(saved)" : ""}
                </span>
                <input
                  type="password"
                  value={googleClientSecret}
                  onChange={(e) => setGoogleClientSecret(e.target.value)}
                  placeholder={hasGoogleSecret ? "••••••••" : "Client secret"}
                />
              </label>
            </div>

            <div className="two-col">
              <label className="field">
                <span>Facebook App ID</span>
                <input
                  type="text"
                  value={facebookAppId}
                  onChange={(e) => setFacebookAppId(e.target.value)}
                  placeholder="Facebook App ID"
                />
              </label>
              <label className="field">
                <span>
                  Facebook App Secret{" "}
                  {hasFacebookSecret ? "(saved)" : ""}
                </span>
                <input
                  type="password"
                  value={facebookAppSecret}
                  onChange={(e) => setFacebookAppSecret(e.target.value)}
                  placeholder={hasFacebookSecret ? "••••••••" : "App secret"}
                />
              </label>
            </div>

            <div className="two-col">
              <label className="field">
                <span>GitHub Client ID</span>
                <input
                  type="text"
                  value={githubClientId}
                  onChange={(e) => setGithubClientId(e.target.value)}
                  placeholder="GitHub Client ID"
                />
              </label>
              <label className="field">
                <span>
                  GitHub Client Secret{" "}
                  {hasGithubSecret ? "(saved)" : ""}
                </span>
                <input
                  type="password"
                  value={githubClientSecret}
                  onChange={(e) => setGithubClientSecret(e.target.value)}
                  placeholder={hasGithubSecret ? "••••••••" : "Client secret"}
                />
              </label>
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              Save Store Settings
            </button>
          </div>
        </form>
      )}

      {!loading && subTab === "coupons" && (
        <AdminCouponsTab onNotify={onNotify} />
      )}

      {!loading && subTab === "reviews" && (
        <AdminReviewsTab
          onNotify={onNotify}
          onReviewsChanged={onDataChanged}
        />
      )}

      {!loading && subTab === "emails" && (
        <AdminEmailsTab onNotify={onNotify} />
      )}

      {!loading && subTab === "support" && (
        <AdminSupportTab
          onUnreadCountChange={setSupportUnread}
          onNotify={onNotify}
        />
      )}
    </section>
  );
}
