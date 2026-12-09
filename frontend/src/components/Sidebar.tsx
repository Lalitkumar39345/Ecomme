import {
  BarChart3,
  FolderTree,
  Heart,
  LayoutGrid,
  LogIn,
  Mail,
  MessageSquare,
  Package,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Tag,
  TicketPercent,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useWishlist } from "../context/WishlistContext";
import type { AdminSection, Category } from "../types";

interface SidebarProps {
  open: boolean;
  collapsed: boolean;
  categories: Category[];
  selectedCategory: string;
  adminSection: AdminSection;
  onCloseMobile: () => void;
  onSelectCategory: (slug: string) => void;
  onSelectAdminSection: (section: AdminSection) => void;
}

const ADMIN_LINKS: Array<{
  id: AdminSection;
  label: string;
  icon: typeof BarChart3;
}> = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "products", label: "Products", icon: Package },
  { id: "categories", label: "Categories", icon: FolderTree },
  { id: "orders", label: "Orders", icon: ShoppingCart },
  { id: "coupons", label: "Coupons", icon: TicketPercent },
  { id: "reviews", label: "Reviews", icon: Star },
  { id: "users", label: "Users", icon: Users },
  { id: "support", label: "Live Chat", icon: MessageSquare },
  { id: "emails", label: "Email Logs", icon: Mail },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  open,
  collapsed,
  categories,
  selectedCategory,
  adminSection,
  onCloseMobile,
  onSelectCategory,
  onSelectAdminSection,
}: SidebarProps) {
  const { user } = useAuth();
  const { count: wishlistCount } = useWishlist();
  const location = useLocation();
  const navigate = useNavigate();

  const isStore = location.pathname === "/";
  const isOrders = location.pathname === "/orders";
  const isWishlist = location.pathname === "/wishlist";
  const isProfile = location.pathname === "/profile";
  const isAdmin = location.pathname === "/admin";

  function handleCategoryClick(slug: string): void {
    onSelectCategory(slug);
    if (!isStore) {
      navigate("/");
    }
    onCloseMobile();
  }

  function handleAdminClick(section: AdminSection): void {
    onSelectAdminSection(section);
    if (!isAdmin) {
      navigate("/admin");
    }
    onCloseMobile();
  }

  return (
    <>
      {open && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`sidebar ${open ? "sidebar-open" : ""} ${
          collapsed ? "sidebar-collapsed" : ""
        }`}
        aria-label="Sidebar navigation"
      >
        <div className="sidebar-mobile-head">
          <strong>Menu</strong>
          <button
            type="button"
            className="icon-btn"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-scroll">
          <div className="sidebar-group">
            <span className="sidebar-title">Navigation</span>
            <Link
              to="/"
              className={`sidebar-link ${isStore ? "active" : ""}`}
              onClick={onCloseMobile}
            >
              <Store size={17} />
              <span>Storefront</span>
            </Link>

            {user && (
              <>
                <Link
                  to="/orders"
                  className={`sidebar-link ${isOrders ? "active" : ""}`}
                  onClick={onCloseMobile}
                >
                  <Package size={17} />
                  <span>My Orders</span>
                </Link>

                <Link
                  to="/wishlist"
                  className={`sidebar-link ${isWishlist ? "active" : ""}`}
                  onClick={onCloseMobile}
                >
                  <Heart size={17} />
                  <span className="sidebar-link-label">Wishlist</span>
                  {wishlistCount > 0 && (
                    <span className="sidebar-count">{wishlistCount}</span>
                  )}
                </Link>

                <Link
                  to="/profile"
                  className={`sidebar-link ${isProfile ? "active" : ""}`}
                  onClick={onCloseMobile}
                >
                  <UserCog size={17} />
                  <span>Edit Profile</span>
                </Link>
              </>
            )}

            {user?.role === "admin" && (
              <Link
                to="/admin"
                className={`sidebar-link ${isAdmin ? "active" : ""}`}
                onClick={onCloseMobile}
              >
                <ShieldCheck size={17} />
                <span>Admin Panel</span>
              </Link>
            )}
          </div>

          <div className="sidebar-group">
            <span className="sidebar-title">Categories</span>
            <button
              type="button"
              className={`sidebar-link ${
                isStore && selectedCategory === "all" ? "active" : ""
              }`}
              onClick={() => handleCategoryClick("all")}
            >
              <LayoutGrid size={17} />
              <span>All Products</span>
            </button>

            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`sidebar-link ${
                  isStore && selectedCategory === cat.slug ? "active" : ""
                }`}
                onClick={() => handleCategoryClick(cat.slug)}
              >
                <Tag size={16} />
                <span className="sidebar-link-label">{cat.name}</span>
                <span className="sidebar-count">{cat.productCount}</span>
              </button>
            ))}
          </div>

          {user?.role === "admin" && (
            <div className="sidebar-group">
              <span className="sidebar-title">Admin Controls</span>
              {ADMIN_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`sidebar-link ${
                      isAdmin && adminSection === item.id ? "active" : ""
                    }`}
                    onClick={() => handleAdminClick(item.id)}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!user && (
            <div className="sidebar-group">
              <span className="sidebar-title">Portals</span>
              <Link
                to="/login"
                className={`sidebar-link ${
                  location.pathname === "/login" ? "active" : ""
                }`}
                onClick={onCloseMobile}
              >
                <LogIn size={16} />
                <span>Customer Login</span>
              </Link>
              <Link
                to="/admin/login"
                className={`sidebar-link ${
                  location.pathname === "/admin/login" ? "active" : ""
                }`}
                onClick={onCloseMobile}
              >
                <ShieldCheck size={16} />
                <span>Admin Login</span>
              </Link>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
