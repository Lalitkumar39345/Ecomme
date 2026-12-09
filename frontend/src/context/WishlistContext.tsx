import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api/client";
import { useAuth } from "./AuthContext";
import type { Product } from "../types";

interface WishlistContextValue {
  products: Product[];
  savedIds: Set<number>;
  count: number;
  toggleWishlist: (productId: number) => Promise<boolean>;
  refreshWishlist: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());

  const refreshWishlist = useCallback(async () => {
    if (!user) {
      setProducts([]);
      setSavedIds(new Set());
      return;
    }

    try {
      const res = await api.wishlist.list();
      setProducts(res.products);
      setSavedIds(new Set(res.productIds));
    } catch {
      // ignore if offline
    }
  }, [user]);

  useEffect(() => {
    void refreshWishlist();
  }, [refreshWishlist]);

  async function toggleWishlist(productId: number): Promise<boolean> {
    const res = await api.wishlist.toggle(productId);
    await refreshWishlist();
    return res.saved;
  }

  return (
    <WishlistContext.Provider
      value={{
        products,
        savedIds,
        count: products.length,
        toggleWishlist,
        refreshWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error("useWishlist must be used inside WishlistProvider");
  }
  return ctx;
}
