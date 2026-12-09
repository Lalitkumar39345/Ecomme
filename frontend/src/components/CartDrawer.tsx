import { ArrowRight, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart } from "../context/CartContext";
import type { StoreSettings } from "../types";
import { formatPrice } from "../utils/format";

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
  const { items, subtotal, updateQuantity, removeFromCart } = useCart();

  if (!open) return null;

  const shippingFee =
    settings && subtotal < Number(settings.free_shipping_above)
      ? Number(settings.shipping_fee)
      : 0;
  const total = subtotal + shippingFee;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h3>
            <ShoppingBag size={19} /> Your Cart
          </h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close cart"
          >
            <X size={20} />
          </button>
        </div>

        <div className="drawer-body">
          {items.length === 0 ? (
            <div className="empty-state">
              <ShoppingBag size={36} />
              <p>Your cart is empty.</p>
              <span>Add products from the store to get started.</span>
            </div>
          ) : (
            <ul className="cart-list">
              {items.map(({ product, quantity, selectedVariant }) => (
                <li
                  key={`${product.id}-${selectedVariant ?? "default"}`}
                  className="cart-item"
                >
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="cart-item-img"
                  />
                  <div className="cart-item-info">
                    <strong>{product.name}</strong>
                    {selectedVariant && (
                      <span className="variant-badge">{selectedVariant}</span>
                    )}
                    <span className="cart-item-price">
                      {formatPrice(product.price)}
                    </span>
                    <div className="cart-item-controls">
                      <div className="qty-control qty-sm">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(
                              product.id,
                              quantity - 1,
                              selectedVariant
                            )
                          }
                        >
                          −
                        </button>
                        <span>{quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(
                              product.id,
                              quantity + 1,
                              selectedVariant
                            )
                          }
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        className="icon-btn text-danger"
                        onClick={() =>
                          removeFromCart(product.id, selectedVariant)
                        }
                        aria-label={`Remove ${product.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="drawer-footer">
            <div className="subtotal-row">
              <span>Subtotal</span>
              <strong>{formatPrice(subtotal)}</strong>
            </div>
            <div className="subtotal-row muted small">
              <span>Shipping</span>
              <span>{shippingFee === 0 ? "Free" : formatPrice(shippingFee)}</span>
            </div>
            <div className="subtotal-row">
              <strong>Total</strong>
              <strong>{formatPrice(total)}</strong>
            </div>
            {settings && Number(settings.shipping_fee) > 0 && (
              <p className="shipping-note">
                Free shipping on orders above{" "}
                {formatPrice(settings.free_shipping_above)}
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={onCheckout}
            >
              <span>Proceed to Checkout</span>
              <ArrowRight size={17} />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
