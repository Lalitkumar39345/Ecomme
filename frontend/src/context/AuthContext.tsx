import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api, getStoredToken, setStoredToken } from "../api/client";
import type { ProfileUpdateInput, User } from "../types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  adminLogin: (email: string, password: string) => Promise<User>;
  register: (
    name: string,
    email: string,
    password: string,
    otp: string
  ) => Promise<User>;
  completeOAuthLogin: (token: string) => Promise<User>;
  updateProfile: (payload: ProfileUpdateInput) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    api.auth
      .me()
      .then((res) => setUser(res.user))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string): Promise<User> {
    const res = await api.auth.login({ email, password });
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function adminLogin(email: string, password: string): Promise<User> {
    const res = await api.auth.adminLogin({ email, password });
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function register(
    name: string,
    email: string,
    password: string,
    otp: string
  ): Promise<User> {
    const res = await api.auth.register({ name, email, password, otp });
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function completeOAuthLogin(token: string): Promise<User> {
    setStoredToken(token);
    const res = await api.auth.me();
    setUser(res.user);
    return res.user;
  }

  async function updateProfile(payload: ProfileUpdateInput): Promise<User> {
    const res = await api.auth.updateProfile(payload);
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  }

  function logout(): void {
    setStoredToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        adminLogin,
        register,
        completeOAuthLogin,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
