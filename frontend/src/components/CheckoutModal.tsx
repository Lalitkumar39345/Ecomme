import { CheckCircle2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import type { PaymentMethod, StoreSettings } from "../types";
import { formatPrice } from "../utils/format";

interface CheckoutModalProps {
  open: boolean;
  settings: StoreSettings | null;
  onClose: () => void;
  onOrderPlaced: (orderId: number) => void;
}

export function CheckoutModal({
  open,
  settings,
  onClose,
  onOrderPlaced,
}: CheckoutModalProps) {
  const { user } = useAuth();
  const { items, subtotal, clearCart } = useCart();

  const [shippingName, setShippingName] = useState(user?.name ?? "");
  const [shippingPhone, setShippingPhone] = useState(user?.phone ?? "");
  const [shippingAddress, setShippingAddress] = useState(user?.address ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setShippingName((prev) => prev || user.name);
    setShippingPhone((prev) => prev || user.phone || "");
    setShippingAddress((prev) => prev || user.address || "");
  }, [open, user]);

  if (!open) return null;

  const shippingFee =
    settings && subtotal < Number(settings.free_shipping_above)
      ? Number(settings.shipping_fee)
      : 0;
  const grandTotal = subtotal + shippingFee;

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await api.orders.create({
        items: items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
        })),
        shipping_name: shippingName,
        shipping_phone: shippingPhone,
        shipping_address: shippingAddress,
        payment_method: paymentMethod,
      });

      clearCart();
      onOrderPlaced(res.order.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-md" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close checkout"
        >
          <X size={20} />
        </button>

        <h2>Checkout</h2>
        <p className="muted">
          Complete your shipping details to place the order in MySQL.
        </p>

        <div className="checkout-summary">
          <div>
            <span>Items ({items.reduce((s, i) => s + i.quantity, 0)})</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div>
            <span>Shipping</span>
            <span>{shippingFee === 0 ? "Free" : formatPrice(shippingFee)}</span>
          </div>
          <div>
            <strong>Total Payable</strong>
            <strong>{formatPrice(grandTotal)}</strong>
          </div>
        </div>

        <form className="form-stack" onSubmit={(e) => void handleSubmit(e)}>
          <label className="field">
            <span>Recipient Name</span>
            <input
              type="text"
              required
              value={shippingName}
              onChange={(e) => setShippingName(e.target.value)}
              placeholder="Full name"
            />
          </label>

          <label className="field">
            <span>Phone Number</span>
            <input
              type="tel"
              required
              value={shippingPhone}
              onChange={(e) => setShippingPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </label>

          <label className="field">
            <span>Delivery Address</span>
            <textarea
              rows={3}
              required
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder="House/Flat no, Street, City, State, PIN"
            />
          </label>

          <label className="field">
            <span>Payment Method</span>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethod)
              }
            >
              <option value="cod">Cash on Delivery (COD)</option>
              <option value="upi">UPI</option>
              <option value="card">Credit / Debit Card</option>
            </select>
          </label>

          {error && <div className="alert-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting || items.length === 0}
          >
            <CheckCircle2 size={18} />
            <span>
              {submitting
                ? "Placing Order..."
                : `Confirm Order (${formatPrice(grandTotal)})`}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
