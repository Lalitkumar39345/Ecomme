import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface OAuthCallbackPageProps {
  onSuccess: (message: string) => void;
}

export function OAuthCallbackPage({ onSuccess }: OAuthCallbackPageProps) {
  const [searchParams] = useSearchParams();
  const { completeOAuthLogin } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = searchParams.get("token");
    const from = searchParams.get("from") || "/";

    if (!token) {
      setError("Missing authentication token from social login.");
      return;
    }

    completeOAuthLogin(token)
      .then((user) => {
        onSuccess(`Signed in as ${user.name}!`);
        navigate(from.startsWith("/") ? from : "/", { replace: true });
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error ? err.message : "Could not complete social login"
        );
      });
  }, [searchParams, completeOAuthLogin, navigate, onSuccess]);

  if (error) {
    return (
      <div className="auth-page-wrap">
        <div className="auth-page-card">
          <div className="alert-error">{error}</div>
          <Link to="/login" className="btn btn-primary btn-block nav-cta">
            Back to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return <div className="panel-message">Completing social sign in...</div>;
}
