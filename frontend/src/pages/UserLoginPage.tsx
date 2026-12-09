import { ArrowLeft, UserCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface UserLoginPageProps {
  initialMode?: "login" | "register";
  allowRegistration: boolean;
  storeName: string;
  onSuccess: (message: string) => void;
}

export function UserLoginPage({
  initialMode = "login",
  allowRegistration,
  storeName,
  onSuccess,
}: UserLoginPageProps) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath =
    (location.state as { from?: string } | null)?.from ?? "/";

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={user.role === "admin" ? "/admin" : fromPath} replace />;
  }

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === "login") {
        const loggedIn = await login(email, password);
        onSuccess(`Welcome back, ${loggedIn.name}!`);
      } else {
        const registered = await register(name, email, password);
        onSuccess(`Account created! Welcome, ${registered.name}.`);
      }
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoCustomer(): void {
    setMode("login");
    setError(null);
    setEmail("customer@ecomme.local");
    setPassword("customer123");
  }

  return (
    <section className="auth-page-wrap">
      <div className="auth-page-card">
        <Link to="/" className="back-link">
          <ArrowLeft size={15} />
          <span>Back to {storeName}</span>
        </Link>

        <div className="auth-page-head">
          <span className="portal-badge portal-user">
            <UserCheck size={16} />
            <span>Customer Account</span>
          </span>
          <h1>{mode === "login" ? "Customer Sign In" : "Create Account"}</h1>
          <p className="muted small">
            Sign in to track orders, save your cart, and complete checkout.
          </p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={mode === "register" ? "active" : ""}
            onClick={() => {
              setMode("register");
              setError(null);
            }}
          >
            Create Account
          </button>
        </div>

        {mode === "register" && !allowRegistration ? (
          <div className="alert-error">
            New customer registrations are currently disabled by the Admin.
          </div>
        ) : (
          <form className="form-stack" onSubmit={(e) => void handleSubmit(e)}>
            {mode === "register" && (
              <label className="field">
                <span>Full Name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                />
              </label>
            )}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
              />
            </label>

            {error && <div className="alert-error">{error}</div>}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting}
            >
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? "Sign In"
                  : "Create Account"}
            </button>
          </form>
        )}

        <div className="demo-box">
          <span>Demo customer credentials:</span>
          <div className="demo-actions">
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={fillDemoCustomer}
            >
              Fill Demo Customer
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
