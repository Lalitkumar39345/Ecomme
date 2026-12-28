import { ArrowLeft, KeyRound, MailCheck, RotateCcw, Shield, UserCheck } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { api, apiUrl } from "../api/client";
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
  const [searchParams] = useSearchParams();
  const fromPath =
    (location.state as { from?: string } | null)?.from ?? "/";

  const [mode, setMode] = useState<"login" | "register" | "forgot">(initialMode);
  const [otpStep, setOtpStep] = useState<"details" | "verify">("details");
  const [forgotStep, setForgotStep] = useState<"request" | "reset">("request");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaSvg, setCaptchaSvg] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");

  const [otp, setOtp] = useState("");
  const [deliveryHint, setDeliveryHint] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    searchParams.get("oauthError")
  );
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
    const oauthErr = searchParams.get("oauthError");
    if (oauthErr) {
      setError(oauthErr);
    }
  }, [searchParams]);

  useEffect(() => {
    setMode(initialMode);
    setOtpStep("details");
    setError(searchParams.get("oauthError"));
  }, [initialMode]);

  useEffect(() => {
    if (
      (mode === "register" && otpStep === "details") ||
      (mode === "forgot" && forgotStep === "request")
    ) {
      void loadCaptcha();
    }
  }, [mode, otpStep, forgotStep, loadCaptcha]);

  if (user) {
    return <Navigate to={user.role === "admin" ? "/admin" : fromPath} replace />;
  }

  function handleSocialLogin(provider: "google" | "facebook" | "github"): void {
    window.location.href = apiUrl(
      `/auth/oauth/${provider}?from=${encodeURIComponent(fromPath)}`
    );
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
        `6-digit verification OTP sent to ${res.email}. Please check your inbox (and Spam folder).`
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

  async function handleSendResetOtp(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSuccessNote(null);
    setSubmitting(true);

    try {
      const res = await api.auth.sendResetOtp({
        email,
        captchaToken,
        captchaAnswer,
      });
      setDeliveryHint(
        `6-digit password reset OTP sent to ${res.email}. Check your inbox (and Spam folder).`
      );
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setForgotStep("reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reset OTP");
      void loadCaptcha();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError("New password and confirm password do not match");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.auth.resetPassword({
        email,
        otp,
        newPassword,
      });
      setPassword("");
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setForgotStep("request");
      setMode("login");
      setSuccessNote(res.message);
      onSuccess("Password updated! Please sign in with your new password.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reset password"
      );
    } finally {
      setSubmitting(false);
    }
  }

  const captchaSection = (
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
  );

  const socialButtonsSection = (
    <>
      <div className="oauth-divider">
        <span>or continue with</span>
      </div>

      <div className="oauth-icons-row">
        <button
          type="button"
          className="oauth-icon-btn"
          onClick={() => handleSocialLogin("google")}
          title={
            mode === "register" ? "Sign up with Google" : "Continue with Google"
          }
          aria-label="Continue with Google"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
        </button>

        <button
          type="button"
          className="oauth-icon-btn"
          onClick={() => handleSocialLogin("facebook")}
          title={
            mode === "register"
              ? "Sign up with Facebook"
              : "Continue with Facebook"
          }
          aria-label="Continue with Facebook"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#1877F2"
              d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.95.93-1.95 1.88v2.27h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"
            />
          </svg>
        </button>

        <button
          type="button"
          className="oauth-icon-btn"
          onClick={() => handleSocialLogin("github")}
          title={
            mode === "register" ? "Sign up with GitHub" : "Continue with GitHub"
          }
          aria-label="Continue with GitHub"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-1.96c-3.2.69-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.58.23 2.75.11 3.04.73.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"
            />
          </svg>
        </button>
      </div>
    </>
  );

  return (
    <section className="auth-page-wrap">
      <div className="auth-page-card">
        <Link to="/" className="back-link">
          <ArrowLeft size={15} />
          <span>Back to {storeName}</span>
        </Link>

        <div className="auth-page-head">
          <span className="portal-badge portal-user">
            {mode === "forgot" ? <KeyRound size={16} /> : <UserCheck size={16} />}
            <span>{mode === "forgot" ? "Password Recovery" : "Customer Account"}</span>
          </span>
          <h1>
            {mode === "login"
              ? "Customer Sign In"
              : mode === "forgot"
                ? "Reset Password"
                : "Create Account"}
          </h1>
          <p className="muted small">
            {mode === "login"
              ? "Sign in to track orders, save your wishlist, and checkout faster."
              : mode === "forgot"
                ? "Verify your email with a 6-digit OTP to set a new password."
                : "Verify your CAPTCHA & email OTP, or sign up directly with Google / Facebook."}
          </p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setOtpStep("details");
              setForgotStep("request");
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
              setForgotStep("request");
              setError(null);
              setSuccessNote(null);
            }}
          >
            Create Account
          </button>
        </div>

        {mode === "login" ? (
          <>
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
                <div className="field-label-row">
                  <span>Password</span>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => {
                      setMode("forgot");
                      setForgotStep("request");
                      setError(null);
                      setSuccessNote(null);
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                />
              </label>

              {successNote && <div className="alert-success">{successNote}</div>}
              {error && <div className="alert-error">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={submitting}
              >
                {submitting ? "Please wait..." : "Sign In"}
              </button>
            </form>
            {socialButtonsSection}
          </>
        ) : mode === "forgot" ? (
          forgotStep === "request" ? (
            <form
              className="form-stack"
              onSubmit={(e) => void handleSendResetOtp(e)}
            >
              <label className="field">
                <span>Registered Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>

              {captchaSection}

              {error && <div className="alert-error">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={submitting || !captchaToken}
              >
                {submitting ? "Sending Reset OTP..." : "Send Password Reset OTP"}
              </button>

              <button
                type="button"
                className="btn btn-outline btn-block btn-sm"
                disabled={submitting}
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form
              className="form-stack"
              onSubmit={(e) => void handleResetPassword(e)}
            >
              <div className="otp-notice">
                <MailCheck size={18} />
                <span>{deliveryHint}</span>
              </div>

              <label className="field">
                <span>6-Digit Reset OTP</span>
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

              <label className="field">
                <span>New Password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                />
              </label>

              <label className="field">
                <span>Confirm New Password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                />
              </label>

              {error && <div className="alert-error">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={submitting || otp.length !== 6}
              >
                {submitting ? "Updating..." : "Reset Password"}
              </button>

              <button
                type="button"
                className="btn btn-outline btn-block btn-sm"
                disabled={submitting}
                onClick={() => {
                  setForgotStep("request");
                  setError(null);
                }}
              >
                Change Email / Resend OTP
              </button>
            </form>
          )
        ) : !allowRegistration ? (
          <div className="alert-error">
            New customer registrations are currently disabled by the Admin.
          </div>
        ) : otpStep === "details" ? (
          <>
            <form
              className="form-stack"
              onSubmit={(e) => void handleSendOtp(e)}
            >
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

              {captchaSection}

              {error && <div className="alert-error">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={submitting || !captchaToken}
              >
                {submitting ? "Sending OTP..." : "Send Verification OTP"}
              </button>
            </form>
            {socialButtonsSection}
          </>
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
