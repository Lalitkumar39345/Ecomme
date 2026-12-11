import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { CartItem, Product } from "../types";
import { computeVariantUnitPrice } from "../utils/variants";

const CART_KEY = "ecomme_cart_v1";

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  addToCart: (
    product: Product,
    quantity?: number,
    selectedVariant?: string | null
  ) => void;
  updateQuantity: (
    productId: number,
    quantity: number,
    selectedVariant?: string | null
  ) => void;
  removeFromCart: (
    productId: number,
    selectedVariant?: string | null
  ) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function sameLineItem(
  item: CartItem,
  productId: number,
  selectedVariant?: string | null
): boolean {
  return (
    item.product.id === productId &&
    (item.selectedVariant ?? null) === (selectedVariant ?? null)
  );
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadInitialCart);

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items]);

  function addToCart(
    product: Product,
    quantity = 1,
    selectedVariant?: string | null
  ): void {
    if (product.stock <= 0) return;

    const variant = selectedVariant?.trim() || null;

    setItems((prev) => {
      const existing = prev.find((item) =>
        sameLineItem(item, product.id, variant)
      );
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + quantity);
        return prev.map((item) =>
          sameLineItem(item, product.id, variant)
            ? { ...item, quantity: nextQty }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: Math.min(product.stock, quantity),
          selectedVariant: variant,
        },
      ];
    });
  }

  function updateQuantity(
    productId: number,
    quantity: number,
    selectedVariant?: string | null
  ): void {
    if (quantity <= 0) {
      removeFromCart(productId, selectedVariant);
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        sameLineItem(item, productId, selectedVariant)
          ? { ...item, quantity: Math.min(item.product.stock, quantity) }
          : item
      )
    );
  }

  function removeFromCart(
    productId: number,
    selectedVariant?: string | null
  ): void {
    setItems((prev) =>
      prev.filter((item) => !sameLineItem(item, productId, selectedVariant))
    );
  }

  function clearCart(): void {
    setItems([]);
  }

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum +
          computeVariantUnitPrice(
            Number(item.product.price),
            item.product.sizes,
            item.selectedVariant
          ) *
            item.quantity,
        0
      ),
    [items]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        totalItems,
        subtotal,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return ctx;
}
