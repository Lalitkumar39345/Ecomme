import {
  LogOut,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  User as UserIcon,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

interface NavbarProps {
  storeName: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenCart: () => void;
}

export function Navbar({
  storeName,
  searchQuery,
  onSearchChange,
  onOpenCart,
}: NavbarProps) {
  const { user, logout } = useAuth();
  const { totalItems } = useCart();
  const location = useLocation();
  const navigate = useNavigate();

  const isStore = location.pathname === "/";
  const isOrders = location.pathname === "/orders";
  const isAdmin = location.pathname.startsWith("/admin");

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Store size={20} />
          </span>
          <span className="brand-text">
            {storeName}
            <span className="brand-dot">.</span>
          </span>
        </Link>

        {isStore && (
          <div className="search-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="search"
              className="search-input"
              placeholder="Search headphones, sneakers, lamps..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
        )}

        <nav className="nav-actions">
          <Link to="/" className={`nav-link ${isStore ? "active" : ""}`}>
            Store
          </Link>

          {user && (
            <Link
              to="/orders"
              className={`nav-link ${isOrders ? "active" : ""}`}
            >
              <Package size={16} />
              <span>Orders</span>
            </Link>
          )}

          {user?.role === "admin" && (
            <Link
              to="/admin"
              className={`nav-link ${isAdmin ? "active" : ""}`}
            >
              <ShieldCheck size={16} />
              <span>Admin</span>
            </Link>
          )}

          <button
            type="button"
            className="cart-btn"
            onClick={onOpenCart}
            aria-label="Open shopping cart"
          >
            <ShoppingBag size={18} />
            <span>Cart</span>
            {totalItems > 0 && <span className="cart-badge">{totalItems}</span>}
          </button>

          {user ? (
            <div className="user-pill">
              <span className="user-name" title={user.email}>
                <UserIcon size={15} />
                {user.name.split(" ")[0]}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  const wasAdmin = user.role === "admin";
                  logout();
                  navigate(wasAdmin ? "/admin/login" : "/");
                }}
                title="Logout"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="btn btn-primary btn-sm nav-cta"
            >
              Sign In
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
