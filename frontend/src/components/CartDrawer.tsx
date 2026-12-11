import {
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "../context/CartContext";
import type { StoreSettings } from "../types";
import { formatPrice } from "../utils/format";
import { computeVariantUnitPrice } from "../utils/variants";

interface CartDrawerProps {
  open: boolean;
  settings: StoreSettings | null;
  onClose: () => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  settings,
  onClose,
  onCheckout,
}: CartDrawerProps) {
  const {
    items,
    totalItems,
    subtotal,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();

  if (!open) return null;

  const baseShippingFee = settings ? Number(settings.shipping_fee) : 0;
  const freeThreshold = settings ? Number(settings.free_shipping_above) : 0;
  const qualifiesFree =
    baseShippingFee <= 0 || freeThreshold <= 0 || subtotal >= freeThreshold;
  const shippingFee = qualifiesFree ? 0 : baseShippingFee;
  const total = subtotal + shippingFee;
  const amountToFree = Math.max(0, freeThreshold - subtotal);
  const freeProgress =
    freeThreshold > 0
      ? Math.min(100, Math.round((subtotal / freeThreshold) * 100))
      : 100;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer cart-drawer"
        onClick={(e) => e.stopPropagation()}
        aria-label="Shopping cart"
      >
        <div className="drawer-header cart-drawer-header">
          <div className="cart-header-title">
            <span className="cart-header-icon">
              <ShoppingBag size={18} />
            </span>
            <div>
              <h3>Your Cart</h3>
              <span className="cart-header-sub">
                {totalItems} {totalItems === 1 ? "item" : "items"}
              </span>
            </div>
          </div>
          <div className="cart-header-actions">
            {items.length > 0 && (
              <button
                type="button"
                className="cart-clear-btn"
                onClick={clearCart}
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              className="cart-close-btn"
              onClick={onClose}
              aria-label="Close cart"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {items.length > 0 && settings && baseShippingFee > 0 && (
          <div
            className={`cart-shipping-banner ${
              qualifiesFree ? "is-unlocked" : ""
            }`}
          >
            <div className="cart-shipping-text">
              {qualifiesFree ? (
                <>
                  <CheckCircle2 size={16} />
                  <span>
                    <strong>FREE delivery</strong> unlocked on this order!
                  </span>
                </>
              ) : (
                <>
                  <Truck size={16} />
                  <span>
                    Add <strong>{formatPrice(amountToFree)}</strong> more for{" "}
                    <strong>FREE delivery</strong>
                  </span>
                </>
              )}
            </div>
            <div className="cart-shipping-track">
              <div
                className="cart-shipping-fill"
                style={{ width: `${freeProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="drawer-body cart-drawer-body">
          {items.length === 0 ? (
            <div className="cart-empty-state">
              <div className="cart-empty-icon">
                <ShoppingBag size={32} />
              </div>
              <h4>Your cart is empty</h4>
              <p>
                Looks like you haven&apos;t added anything yet. Browse the store
                to find products you&apos;ll love.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onClose}
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            <ul className="cart-list">
              {items.map(({ product, quantity, selectedVariant }) => {
                const unitPrice = computeVariantUnitPrice(
                  Number(product.price),
                  product.sizes,
                  selectedVariant
                );
                const lineTotal = unitPrice * quantity;
                const atMaxStock = quantity >= product.stock;

                return (
                  <li
                    key={`${product.id}-${selectedVariant ?? "default"}`}
                    className="cart-item-card"
                  >
                    <div className="cart-item-thumb">
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="cart-item-img"
                      />
                    </div>
                    <div className="cart-item-info">
                      <div className="cart-item-top">
                        <strong className="cart-item-name">{product.name}</strong>
                        <button
                          type="button"
                          className="cart-remove-btn"
                          onClick={() =>
                            removeFromCart(product.id, selectedVariant)
                          }
                          aria-label={`Remove ${product.name}`}
                          title="Remove item"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="cart-item-meta">
                        {selectedVariant && (
                          <span className="variant-badge">{selectedVariant}</span>
                        )}
                        <span className="cart-unit-price">
                          {formatPrice(unitPrice)} each
                        </span>
                        {product.stock > 0 && product.stock <= 5 && (
                          <span className="cart-low-stock">
                            Only {product.stock} left
                          </span>
                        )}
                      </div>

                      <div className="cart-item-bottom">
                        <div className="qty-control qty-pill">
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(
                                product.id,
                                quantity - 1,
                                selectedVariant
                              )
                            }
                            aria-label="Decrease quantity"
                          >
                            <Minus size={13} />
                          </button>
                          <span>{quantity}</span>
                          <button
                            type="button"
                            disabled={atMaxStock}
                            onClick={() =>
                              updateQuantity(
                                product.id,
                                quantity + 1,
                                selectedVariant
                              )
                            }
                            aria-label="Increase quantity"
                            title={
                              atMaxStock ? "Maximum stock reached" : "Add one"
                            }
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <strong className="cart-line-total">
                          {formatPrice(lineTotal)}
                        </strong>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="drawer-footer cart-drawer-footer">
            <div className="cart-summary-card">
              <div className="cart-summary-row">
                <span>Subtotal ({totalItems} items)</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="cart-summary-row">
                <span>Delivery</span>
                {shippingFee === 0 ? (
                  <span className="cart-free-tag">FREE</span>
                ) : (
                  <span>{formatPrice(shippingFee)}</span>
                )}
              </div>
              <div className="cart-summary-divider" />
              <div className="cart-summary-total">
                <span>Total Amount</span>
                <strong>{formatPrice(total)}</strong>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-block cart-checkout-btn"
              onClick={onCheckout}
            >
              <span>Proceed to Checkout</span>
              <span className="cart-checkout-amount">
                {formatPrice(total)} <ArrowRight size={16} />
              </span>
            </button>

            <div className="cart-trust-note">
              <ShieldCheck size={14} />
              <span>100% Secure Checkout · Instant Order Tracking</span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
