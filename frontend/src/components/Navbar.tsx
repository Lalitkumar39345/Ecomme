import {
  LogIn,
  LogOut,
  Mail,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  User as UserIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { formatDate } from "../utils/format";

interface NavbarProps {
  storeName: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenCart: () => void;
  onToggleSidebar: () => void;
}

export function Navbar({
  storeName,
  searchQuery,
  onSearchChange,
  onOpenCart,
  onToggleSidebar,
}: NavbarProps) {
  const { user, logout } = useAuth();
  const { totalItems } = useCart();
  const location = useLocation();
  const navigate = useNavigate();

  const [profileOpen, setProfileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isStore = location.pathname === "/";
  const isOrders = location.pathname === "/orders";
  const isAdmin = location.pathname.startsWith("/admin");

  useEffect(() => {
    setProfileOpen(false);
  }, [location.pathname, user?.id]);

  useEffect(() => {
    if (!profileOpen) return;

    function handleClickOutside(e: MouseEvent): void {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key === "Escape") setProfileOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileOpen]);

  function handleLogout(): void {
    if (!user) return;
    const wasAdmin = user.role === "admin";
    setProfileOpen(false);
    logout();
    navigate(wasAdmin ? "/admin/login" : "/");
  }

  return (
    <header className="navbar">
      <div className="navbar-inner navbar-fluid">
        <div className="navbar-left">
          <button
            type="button"
            className="icon-btn sidebar-toggle-btn"
            onClick={onToggleSidebar}
            title="Toggle sidebar"
            aria-label="Toggle sidebar"
          >
            <Menu size={20} />
          </button>

          <Link to="/" className="brand">
          <span className="brand-mark">
            <Store size={20} />
          </span>
          <span className="brand-text">
            {storeName}
            <span className="brand-dot">.</span>
          </span>
        </Link>
        </div>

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
          <Link
            to="/"
            className={`nav-link nav-icon-btn ${isStore ? "active" : ""}`}
            title="Store"
            aria-label="Store"
          >
            <Store size={18} />
          </Link>

          {user && (
            <Link
              to="/orders"
              className={`nav-link nav-icon-btn ${isOrders ? "active" : ""}`}
              title="Orders"
              aria-label="Orders"
            >
              <Package size={18} />
            </Link>
          )}

          {user?.role === "admin" && (
            <Link
              to="/admin"
              className={`nav-link nav-icon-btn ${isAdmin ? "active" : ""}`}
              title="Admin Panel"
              aria-label="Admin Panel"
            >
              <ShieldCheck size={18} />
            </Link>
          )}

          <button
            type="button"
            className="cart-btn cart-icon-btn"
            onClick={onOpenCart}
            title="Cart"
            aria-label="Open shopping cart"
          >
            <ShoppingBag size={18} />
            {totalItems > 0 && (
              <span className="cart-badge cart-badge-corner">{totalItems}</span>
            )}
          </button>

          {user ? (
            <div className="user-menu-wrap" ref={menuRef}>
              <div className="user-pill user-pill-icons">
                <button
                  type="button"
                  className={`user-avatar-icon user-avatar-btn ${
                    profileOpen ? "active" : ""
                  }`}
                  onClick={() => setProfileOpen((prev) => !prev)}
                  title="Account details"
                  aria-label="Account details"
                  aria-expanded={profileOpen}
                >
                  <UserIcon size={17} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={handleLogout}
                  title="Logout"
                  aria-label="Logout"
                >
                  <LogOut size={17} />
                </button>
              </div>

              {profileOpen && (
                <div className="profile-popover" role="dialog" aria-label="Login ID details">
                  <div className="profile-popover-head">
                    <div className="profile-avatar-lg">
                      <UserIcon size={20} />
                    </div>
                    <div className="profile-identity">
                      <strong>{user.name}</strong>
                      <span className="profile-email">
                        <Mail size={12} />
                        {user.email}
                      </span>
                    </div>
                  </div>

                  <dl className="profile-details-list">
                    <div>
                      <dt>Login ID</dt>
                      <dd>#{user.id}</dd>
                    </div>
                    <div>
                      <dt>Role</dt>
                      <dd>
                        <span
                          className={`status-pill ${
                            user.role === "admin"
                              ? "status-shipped"
                              : "status-delivered"
                          }`}
                        >
                          {user.role}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt>Status</dt>
                      <dd className="text-success">
                        {user.is_active === 0 ? "Blocked" : "Active"}
                      </dd>
                    </div>
                    {user.created_at && (
                      <div>
                        <dt>Joined</dt>
                        <dd>{formatDate(user.created_at)}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="profile-popover-actions">
                    <Link
                      to="/profile"
                      className="btn btn-outline btn-sm btn-block nav-cta"
                      onClick={() => setProfileOpen(false)}
                    >
                      Edit Profile
                    </Link>
                    <Link
                      to={user.role === "admin" ? "/admin" : "/orders"}
                      className="btn btn-outline btn-sm btn-block nav-cta"
                      onClick={() => setProfileOpen(false)}
                    >
                      {user.role === "admin" ? "Open Admin Panel" : "My Orders"}
                    </Link>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm btn-block"
                      onClick={handleLogout}
                    >
                      <LogOut size={15} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="btn btn-primary nav-icon-btn nav-cta"
              title="Sign In"
              aria-label="Sign In"
            >
              <LogIn size={18} />
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
