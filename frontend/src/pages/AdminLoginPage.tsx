import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface AdminLoginPageProps {
  storeName: string;
  onSuccess: (message: string) => void;
}

export function AdminLoginPage({
  storeName,
  onSuccess,
}: AdminLoginPageProps) {
  const { user, adminLogin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user?.role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const adminUser = await adminLogin(email, password);
      onSuccess(`Admin signed in: ${adminUser.name}`);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin login failed");
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoAdmin(): void {
    setError(null);
    setEmail("admin@ecomme.local");
    setPassword("admin123");
  }

  return (
    <section className="auth-page-wrap">
      <div className="auth-page-card auth-admin-card">
        <Link to="/" className="back-link back-link-light">
          <ArrowLeft size={15} />
          <span>Back to {storeName}</span>
        </Link>

        <div className="auth-page-head">
          <span className="portal-badge portal-admin">
            <ShieldCheck size={16} />
            <span>Admin Portal</span>
          </span>
          <h1>Administrator Sign In</h1>
          <p className="admin-login-sub">
            Restricted access for {storeName} inventory, orders, users, and
            store settings.
          </p>
        </div>

        <form className="form-stack" onSubmit={(e) => void handleSubmit(e)}>
          <label className="field field-dark">
            <span>Admin Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@ecomme.local"
            />
          </label>

          <label className="field field-dark">
            <span>Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
            />
          </label>

          {error && <div className="alert-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting}
          >
            {submitting ? "Verifying Admin..." : "Sign In to Admin Panel"}
          </button>
        </form>

        <div className="demo-box demo-box-dark">
          <span>Demo administrator credentials:</span>
          <div className="demo-actions">
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={fillDemoAdmin}
            >
              Fill Demo Admin
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
