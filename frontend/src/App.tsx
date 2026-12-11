import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { api } from "./api/client";
import { AdminPanel } from "./components/AdminPanel";
import { CartDrawer } from "./components/CartDrawer";
import { CheckoutModal } from "./components/CheckoutModal";
import { Navbar } from "./components/Navbar";
import { OrdersView } from "./components/OrdersView";
import { ProductCard } from "./components/ProductCard";
import { ProductModal } from "./components/ProductModal";
import { PromoScroller } from "./components/PromoScroller";
import { Sidebar } from "./components/Sidebar";
import { SupportChatWidget } from "./components/SupportChatWidget";
import { useAuth } from "./context/AuthContext";
import { useCart } from "./context/CartContext";
import { useWishlist } from "./context/WishlistContext";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { getDefaultVariantLabel } from "./utils/variants";
import { OAuthCallbackPage } from "./pages/OAuthCallbackPage";
import { ProfilePage } from "./pages/ProfilePage";
import { UserLoginPage } from "./pages/UserLoginPage";
import { WishlistPage } from "./pages/WishlistPage";
import type { AdminSection, Category, Product, StoreSettings } from "./types";

export default function App() {
  const { user, loading: authLoading } = useAuth();
  const { addToCart } = useCart();
  const { savedIds, toggleWishlist } = useWishlist();
  const navigate = useNavigate();
  const location = useLocation();

  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("featured");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const catalogTopRef = useRef<HTMLElement | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState<boolean>(false);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [adminSection, setAdminSection] = useState<AdminSection>("overview");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadSettings = useCallback(async () => {
    try {
      const res = await api.settings.getPublic();
      setSettings(res.settings);
    } catch {
      // ignore if backend is starting
    }
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.categories.list();
      setCategories(res.categories);
    } catch {
      // handled in product load if API is offline
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.products.list({
        search: searchQuery.trim() || undefined,
        category: selectedCategory,
        sort: sortBy,
      });
      setProducts(res.products);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to Node.js backend API"
      );
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedCategory, sortBy]);

  useEffect(() => {
    void loadSettings();
    void loadCategories();
  }, [loadSettings, loadCategories]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProducts();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadProducts]);

  function handleAddToCart(
    product: Product,
    quantity = 1,
    selectedVariant?: string | null
  ): void {
    const resolvedVariant =
      selectedVariant !== undefined && selectedVariant !== null
        ? selectedVariant
        : getDefaultVariantLabel(product);
    addToCart(product, quantity, resolvedVariant);
    showToast(`${product.name} added to cart.`);
  }

  async function handleToggleWishlist(product: Product): Promise<void> {
    if (!user) {
      showToast("Please sign in to save items to your wishlist.");
      navigate("/login", { state: { from: location.pathname } });
      return;
    }
    try {
      const saved = await toggleWishlist(product.id);
      showToast(
        saved
          ? `${product.name} added to wishlist.`
          : `${product.name} removed from wishlist.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update wishlist");
    }
  }

  function handleProceedToCheckout(): void {
    setCartOpen(false);
    if (!user) {
      showToast("Please sign in to place an order.");
      navigate("/login", { state: { from: "/" } });
      return;
    }
    setCheckoutOpen(true);
  }

  function handleToggleSidebar(): void {
    if (window.innerWidth <= 960) {
      setSidebarOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  }

  const PRODUCTS_PER_PAGE = 20;
  const totalPages = Math.max(1, Math.ceil(products.length / PRODUCTS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, sortBy]);

  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PRODUCTS_PER_PAGE;
    return products.slice(start, start + PRODUCTS_PER_PAGE);
  }, [products, safePage]);

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
    catalogTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const storeName = settings?.store_name ?? "Ecomme";
  const isMaintenanceBlocked =
    settings?.maintenance_mode === 1 && user?.role !== "admin";

  const storefrontElement = isMaintenanceBlocked ? (
    <div className="empty-card">
      <AlertTriangle size={40} className="text-danger" />
      <h2>Store Under Maintenance</h2>
      <p className="muted">
        The store is temporarily paused by the administrator. Please check back
        shortly or sign in via the Admin Portal.
      </p>
      <Link to="/admin/login" className="btn btn-primary nav-cta">
        Admin Sign In
      </Link>
    </div>
  ) : (
    <>
      <section className="hero">
        <div>
          <h1>
            {settings?.hero_title ??
              "Curated everyday essentials, built for modern living."}
          </h1>
          <p>
            {settings?.hero_subtitle ??
              "Browse electronics, fashion, workspace gear, and home upgrades with real-time MySQL inventory and instant checkout."}
          </p>
        </div>
      </section>

      <PromoScroller
        rawPromos={settings?.promo_banners}
        onSelectCategory={setSelectedCategory}
      />

      <section ref={catalogTopRef} className="toolbar">
        <div className="category-pills">
          <button
            type="button"
            className={`pill ${selectedCategory === "all" ? "active" : ""}`}
            onClick={() => setSelectedCategory("all")}
          >
            All Products
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`pill ${selectedCategory === cat.slug ? "active" : ""
                }`}
              onClick={() => setSelectedCategory(cat.slug)}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <label className="sort-select">
          <span>Sort:</span>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="featured">Featured</option>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </label>
      </section>

      {loading ? (
        <div className="panel-message">Loading products...</div>
      ) : error ? (
        <div className="alert-error">{error}</div>
      ) : products.length === 0 ? (
        <div className="empty-card">
          <h3>No matching products</h3>
          <p>Try clearing your search filter or choosing another category.</p>
        </div>
      ) : (
        <>
          <div className="catalog-meta-bar">
            <span className="muted small">
              Showing{" "}
              <strong>
                {(safePage - 1) * PRODUCTS_PER_PAGE + 1}–
                {Math.min(safePage * PRODUCTS_PER_PAGE, products.length)}
              </strong>{" "}
              of <strong>{products.length}</strong> products
            </span>
            {totalPages > 1 && (
              <span className="muted small">
                Page {safePage} of {totalPages}
              </span>
            )}
          </div>

          <section className="product-grid">
            {paginatedProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={savedIds.has(product.id)}
                onToggleWishlist={(p) => void handleToggleWishlist(p)}
                onSelect={setSelectedProduct}
                onAddToCart={(p, variant) => handleAddToCart(p, 1, variant)}
              />
            ))}
          </section>

          {totalPages > 1 && (
            <nav className="pagination-bar" aria-label="Product pagination">
              <button
                type="button"
                className="pagination-btn"
                disabled={safePage <= 1}
                onClick={() => handlePageChange(safePage - 1)}
              >
                <ChevronLeft size={16} />
                <span>Prev</span>
              </button>

              <div className="pagination-pages">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (page) => (
                    <button
                      key={page}
                      type="button"
                      className={`pagination-num ${
                        page === safePage ? "active" : ""
                      }`}
                      onClick={() => handlePageChange(page)}
                    >
                      {page}
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                className="pagination-btn"
                disabled={safePage >= totalPages}
                onClick={() => handlePageChange(safePage + 1)}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </>
      )}
    </>
  );

  return (
    <div className="app-shell">
      <Navbar
        storeName={storeName}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenCart={() => setCartOpen(true)}
        onToggleSidebar={handleToggleSidebar}
      />

      <div className="workspace-layout">
        <Sidebar
          open={sidebarOpen}
          collapsed={sidebarCollapsed}
          categories={categories}
          selectedCategory={selectedCategory}
          adminSection={adminSection}
          onCloseMobile={() => setSidebarOpen(false)}
          onSelectCategory={setSelectedCategory}
          onSelectAdminSection={setAdminSection}
        />

        <div className="workspace-main">
          <main className="container main-content">
            <Routes>
              <Route path="/" element={storefrontElement} />

              <Route
                path="/login"
                element={
                  <UserLoginPage
                    initialMode="login"
                    allowRegistration={(settings?.allow_registration ?? 1) === 1}
                    storeName={storeName}
                    onSuccess={showToast}
                  />
                }
              />

              <Route
                path="/register"
                element={
                  <UserLoginPage
                    initialMode="register"
                    allowRegistration={(settings?.allow_registration ?? 1) === 1}
                    storeName={storeName}
                    onSuccess={showToast}
                  />
                }
              />

              <Route
                path="/admin/login"
                element={
                  <AdminLoginPage storeName={storeName} onSuccess={showToast} />
                }
              />

              <Route
                path="/oauth-callback"
                element={<OAuthCallbackPage onSuccess={showToast} />}
              />

              <Route
                path="/orders"
                element={
                  authLoading ? (
                    <div className="panel-message">Checking session...</div>
                  ) : user ? (
                    <OrdersView />
                  ) : (
                    <Navigate
                      to="/login"
                      state={{ from: "/orders" }}
                      replace
                    />
                  )
                }
              />

              <Route
                path="/wishlist"
                element={
                  authLoading ? (
                    <div className="panel-message">Checking session...</div>
                  ) : user ? (
                    <WishlistPage
                      onSelectProduct={setSelectedProduct}
                      onAddToCart={(p, variant) => handleAddToCart(p, 1, variant)}
                      onToggleWishlist={(p) => void handleToggleWishlist(p)}
                    />
                  ) : (
                    <Navigate
                      to="/login"
                      state={{ from: "/wishlist" }}
                      replace
                    />
                  )
                }
              />

              <Route
                path="/profile"
                element={
                  authLoading ? (
                    <div className="panel-message">Checking session...</div>
                  ) : user ? (
                    <ProfilePage onNotify={showToast} />
                  ) : (
                    <Navigate
                      to="/login"
                      state={{ from: "/profile" }}
                      replace
                    />
                  )
                }
              />

              <Route
                path="/admin"
                element={
                  authLoading ? (
                    <div className="panel-message">Checking admin session...</div>
                  ) : user?.role === "admin" ? (
                    <AdminPanel
                      categories={categories}
                      activeSection={adminSection}
                      onSectionChange={setAdminSection}
                      onDataChanged={() => {
                        void loadProducts();
                        void loadCategories();
                      }}
                      onSettingsUpdated={setSettings}
                      onNotify={showToast}
                    />
                  ) : (
                    <Navigate to="/admin/login" replace />
                  )
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>

          <footer className="site-footer">
            <div className="container footer-inner">
              <span className="muted small">
                {storeName} all rights reserved 2027
              </span>
            </div>
          </footer>
        </div>
      </div>

      {selectedProduct && (
        <ProductModal
          product={selectedProduct}
          isWishlisted={savedIds.has(selectedProduct.id)}
          onToggleWishlist={(p) => void handleToggleWishlist(p)}
          onClose={() => setSelectedProduct(null)}
          onAddToCart={handleAddToCart}
          onReviewChanged={() => void loadProducts()}
        />
      )}

      <CartDrawer
        open={cartOpen}
        settings={settings}
        onClose={() => setCartOpen(false)}
        onCheckout={handleProceedToCheckout}
      />

      <CheckoutModal
        open={checkoutOpen}
        settings={settings}
        onClose={() => setCheckoutOpen(false)}
        onOrderPlaced={(orderId) => {
          showToast(`Order #${orderId} placed successfully!`);
          void loadProducts();
          navigate("/orders");
        }}
      />

      {!location.pathname.startsWith("/admin") && user?.role !== "admin" && (
        <SupportChatWidget />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
