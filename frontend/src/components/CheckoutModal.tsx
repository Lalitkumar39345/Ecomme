import {
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Tag,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import type {
  PaymentIntentResponse,
  PaymentMethod,
  StoreSettings,
} from "../types";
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

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [pendingGateway, setPendingGateway] =
    useState<PaymentIntentResponse | null>(null);
  const [upiOrCardRef, setUpiOrCardRef] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setShippingName((prev) => prev || user.name);
    setShippingPhone((prev) => prev || user.phone || "");
    setShippingAddress((prev) => prev || user.address || "");
    setPendingGateway(null);
    setError(null);
  }, [open, user]);

  if (!open) return null;

  const discountAmount = appliedCoupon?.discountAmount ?? 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const shippingFee =
    settings && discountedSubtotal < Number(settings.free_shipping_above)
      ? Number(settings.shipping_fee)
      : 0;
  const grandTotal = discountedSubtotal + shippingFee;

  async function handleApplyCoupon(): Promise<void> {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponError(null);
    setValidatingCoupon(true);
    try {
      const res = await api.coupons.validate(code, subtotal);
      setAppliedCoupon({
        code: res.coupon.code,
        discountAmount: res.discountAmount,
      });
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(
        err instanceof Error ? err.message : "Invalid coupon code"
      );
    } finally {
      setValidatingCoupon(false);
    }
  }

  async function finalizeOrder(paymentReference?: string): Promise<void> {
    const res = await api.orders.create({
      items: items.map((i) => ({
        productId: i.product.id,
        quantity: i.quantity,
        selectedVariant: i.selectedVariant ?? null,
      })),
      shipping_name: shippingName,
      shipping_phone: shippingPhone,
      shipping_address: shippingAddress,
      payment_method: paymentMethod,
      couponCode: appliedCoupon?.code,
      paymentReference,
    });

    clearCart();
    setAppliedCoupon(null);
    setCouponInput("");
    setPendingGateway(null);
    onOrderPlaced(res.order.id);
    onClose();
  }

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (paymentMethod === "cod") {
        await finalizeOrder();
        return;
      }

      const intent = await api.payments.createIntent({
        items: items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
          selectedVariant: i.selectedVariant ?? null,
        })),
        couponCode: appliedCoupon?.code,
      });

      if (intent.mode === "razorpay" && intent.keyId) {
        const win = window as unknown as {
          Razorpay?: new (opts: Record<string, unknown>) => {
            open: () => void;
          };
        };
        if (win.Razorpay) {
          const rzp = new win.Razorpay({
            key: intent.keyId,
            amount: intent.amountPaise,
            currency: intent.currency,
            order_id: intent.gatewayOrderId,
            name: settings?.store_name ?? "Ecomme",
            description: "Order Payment",
            handler: async (response: {
              razorpay_payment_id: string;
              razorpay_order_id: string;
              razorpay_signature: string;
            }) => {
              const verified = await api.payments.verify({
                mode: "razorpay",
                gatewayOrderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              });
              await finalizeOrder(verified.paymentReference);
            },
          });
          rzp.open();
          setSubmitting(false);
          return;
        }
      }

      setPendingGateway(intent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmSandboxPayment(): Promise<void> {
    if (!pendingGateway || !pendingGateway.sandboxToken) return;
    setError(null);
    setSubmitting(true);
    try {
      const paymentId = `pay_tx_${Date.now()}`;
      const verified = await api.payments.verify({
        mode: "sandbox",
        gatewayOrderId: pendingGateway.gatewayOrderId,
        paymentId,
        signature: pendingGateway.sandboxToken,
        amountPaise: pendingGateway.amountPaise,
      });
      await finalizeOrder(verified.paymentReference);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Payment verification failed"
      );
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

        {pendingGateway ? (
          <div className="gateway-box">
            <div className="gateway-head">
              <ShieldCheck size={22} className="text-success" />
              <div>
                <h2>Complete Online Payment</h2>
                <span className="muted small">
                  Gateway Ref: {pendingGateway.gatewayOrderId}
                </span>
              </div>
            </div>

            <div className="checkout-summary">
              <div>
                <span>Payment Mode</span>
                <strong>{paymentMethod.toUpperCase()}</strong>
              </div>
              <div>
                <strong>Amount Payable</strong>
                <strong>{formatPrice(pendingGateway.amount)}</strong>
              </div>
            </div>

            <label className="field">
              <span>
                {paymentMethod === "upi"
                  ? "UPI ID (e.g. name@upi)"
                  : "Card Last 4 Digits / Reference"}
              </span>
              <input
                type="text"
                value={upiOrCardRef}
                onChange={(e) => setUpiOrCardRef(e.target.value)}
                placeholder={
                  paymentMethod === "upi" ? "customer@okaxis" : "4242"
                }
              />
            </label>

            {error && <div className="alert-error">{error}</div>}

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={submitting}
                onClick={() => void handleConfirmSandboxPayment()}
              >
                <CreditCard size={17} />
                <span>
                  {submitting
                    ? "Verifying Payment..."
                    : `Pay ${formatPrice(pendingGateway.amount)} Now`}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={submitting}
                onClick={() => setPendingGateway(null)}
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <>
            <h2>Checkout</h2>
            <p className="muted">
              Apply a coupon code and choose Cash on Delivery or Online Payment.
            </p>

            <div className="coupon-box">
              <div className="coupon-input-row">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Coupon code (try TECH25 or WELCOME100)"
                  disabled={Boolean(appliedCoupon)}
                />
                {appliedCoupon ? (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput("");
                    }}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={validatingCoupon || !couponInput.trim()}
                    onClick={() => void handleApplyCoupon()}
                  >
                    <Tag size={14} />
                    <span>{validatingCoupon ? "..." : "Apply"}</span>
                  </button>
                )}
              </div>
              {couponError && (
                <div className="text-danger small">{couponError}</div>
              )}
              {appliedCoupon && (
                <div className="text-success small">
                  Coupon <strong>{appliedCoupon.code}</strong> applied — saving{" "}
                  {formatPrice(appliedCoupon.discountAmount)}!
                </div>
              )}
            </div>

            <div className="checkout-summary">
              <div>
                <span>Items ({items.reduce((s, i) => s + i.quantity, 0)})</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="text-success">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span>−{formatPrice(discountAmount)}</span>
                </div>
              )}
              <div>
                <span>Shipping</span>
                <span>
                  {shippingFee === 0 ? "Free" : formatPrice(shippingFee)}
                </span>
              </div>
              <div>
                <strong>Total Payable</strong>
                <strong>{formatPrice(grandTotal)}</strong>
              </div>
            </div>

            <form
              className="form-stack"
              onSubmit={(e) => void handleSubmit(e)}
            >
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
                  <option value="upi">UPI (Instant Online Payment)</option>
                  <option value="card">
                    Credit / Debit Card (Online Payment)
                  </option>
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
                    ? "Processing..."
                    : paymentMethod === "cod"
                      ? `Confirm Order (${formatPrice(grandTotal)})`
                      : `Continue to Pay (${formatPrice(grandTotal)})`}
                </span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
