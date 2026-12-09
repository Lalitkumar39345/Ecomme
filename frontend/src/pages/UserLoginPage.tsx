import { ArrowLeft, MailCheck, RotateCcw, Shield, UserCheck } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api/client";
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
  const [otpStep, setOtpStep] = useState<"details" | "verify">("details");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaSvg, setCaptchaSvg] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");

  const [otp, setOtp] = useState("");
  const [deliveryHint, setDeliveryHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadCaptcha = useCallback(async () => {
    try {
      const res = await api.auth.captcha();
      setCaptchaToken(res.captchaToken);
      setCaptchaSvg(res.svg);
      setCaptchaAnswer("");
    } catch {
      // ignore if backend is offline
    }
  }, []);

  useEffect(() => {
    setMode(initialMode);
    setOtpStep("details");
    setError(null);
  }, [initialMode]);

  useEffect(() => {
    if (mode === "register" && otpStep === "details") {
      void loadCaptcha();
    }
  }, [mode, otpStep, loadCaptcha]);

  if (user) {
    return <Navigate to={user.role === "admin" ? "/admin" : fromPath} replace />;
  }

  async function handleLoginSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const loggedIn = await login(email, password);
      onSuccess(`Welcome back, ${loggedIn.name}!`);
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendOtp(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await api.auth.sendRegisterOtp({
        name,
        email,
        password,
        captchaToken,
        captchaAnswer,
      });

      setDeliveryHint(
        res.deliveryMode === "smtp"
          ? `6-digit OTP sent to ${res.email}. Please check your email inbox.`
          : `6-digit OTP generated for ${res.email}. Check your email inbox (or backend console / Admin Email Logs in local mode).`
      );
      setOtp("");
      setOtpStep("verify");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send OTP");
      void loadCaptcha();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyAndRegister(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const registered = await register(name, email, password, otp);
      onSuccess(`Email verified! Welcome, ${registered.name}.`);
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setSubmitting(false);
    }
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
            {mode === "login"
              ? "Sign in to track orders, save your wishlist, and checkout faster."
              : "Verify your CAPTCHA and email OTP to activate your new account."}
          </p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setOtpStep("details");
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
              setOtpStep("details");
              setError(null);
            }}
          >
            Create Account
          </button>
        </div>

        {mode === "login" ? (
          <form
            className="form-stack"
            onSubmit={(e) => void handleLoginSubmit(e)}
          >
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
              {submitting ? "Please wait..." : "Sign In"}
            </button>
          </form>
        ) : !allowRegistration ? (
          <div className="alert-error">
            New customer registrations are currently disabled by the Admin.
          </div>
        ) : otpStep === "details" ? (
          <form className="form-stack" onSubmit={(e) => void handleSendOtp(e)}>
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

            <div className="captcha-box">
              <div className="captcha-head">
                <span className="captcha-label">
                  <Shield size={14} />
                  <span>Security CAPTCHA</span>
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void loadCaptcha()}
                  title="Refresh CAPTCHA"
                  aria-label="Refresh CAPTCHA"
                >
                  <RotateCcw size={15} />
                </button>
              </div>

              <div className="captcha-row">
                {captchaSvg ? (
                  <img
                    className="captcha-svg"
                    src={`data:image/svg+xml;utf8,${encodeURIComponent(captchaSvg)}`}
                    alt="CAPTCHA verification"
                  />
                ) : (
                  <div className="captcha-placeholder">Loading...</div>
                )}

                <input
                  type="text"
                  required
                  value={captchaAnswer}
                  onChange={(e) => setCaptchaAnswer(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  maxLength={8}
                  autoComplete="off"
                />
              </div>
            </div>

            {error && <div className="alert-error">{error}</div>}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting || !captchaToken}
            >
              {submitting ? "Sending OTP..." : "Send Verification OTP"}
            </button>
          </form>
        ) : (
          <form
            className="form-stack"
            onSubmit={(e) => void handleVerifyAndRegister(e)}
          >
            <div className="otp-notice">
              <MailCheck size={18} />
              <span>{deliveryHint}</span>
            </div>

            <label className="field">
              <span>6-Digit Email OTP</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="Enter 6-digit OTP"
                className="otp-input"
              />
            </label>

            {error && <div className="alert-error">{error}</div>}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting || otp.length !== 6}
            >
              {submitting ? "Verifying..." : "Verify & Create Account"}
            </button>

            <button
              type="button"
              className="btn btn-outline btn-block btn-sm"
              disabled={submitting}
              onClick={() => {
                setOtpStep("details");
                setError(null);
              }}
            >
              Edit Details / Resend OTP
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
