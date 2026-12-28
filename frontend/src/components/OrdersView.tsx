import { FileDown, Package, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Order, OrderStatus } from "../types";
import { formatDate, formatPrice } from "../utils/format";
import { resolveOrderItemImageUrl } from "../utils/variants";

const TRACK_STEPS: OrderStatus[] = [
  "pending",
  "processing",
  "shipped",
  "delivered",
];

export function OrdersView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    api.orders
      .myOrders()
      .then((res) => setOrders(res.orders))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Could not load orders")
      )
      .finally(() => setLoading(false));
  }, []);

  async function handleCancelOrder(orderId: number): Promise<void> {
    setBusyId(orderId);
    try {
      const res = await api.orders.cancel(orderId);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? res.order : o))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel order");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownloadInvoice(orderId: number): Promise<void> {
    setBusyId(orderId);
    try {
      await api.orders.downloadInvoice(orderId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download invoice"
      );
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return <div className="panel-message">Loading your orders...</div>;
  }

  if (error) {
    return <div className="alert-error">{error}</div>;
  }

  if (orders.length === 0) {
    return (
      <div className="empty-card">
        <Package size={40} />
        <h3>No orders yet</h3>
        <p>Once you place an order from the store, it will show up here.</p>
      </div>
    );
  }

  return (
    <section className="orders-section">
      <div className="section-head">
        <h2>My Orders</h2>
        <span className="muted">{orders.length} total</span>
      </div>

      <div className="orders-grid">
        {orders.map((order) => {
          const stepIndex = TRACK_STEPS.indexOf(order.status);
          return (
            <article key={order.id} className="order-card">
              <div className="order-header">
                <div>
                  <strong>Order #{order.id}</strong>
                  <span className="muted">{formatDate(order.created_at)}</span>
                </div>

                <div className="row-actions">
                  {order.payment_status && (
                    <span
                      className={`status-pill ${
                        order.payment_status === "paid"
                          ? "status-delivered"
                          : order.payment_status === "refunded"
                            ? "status-shipped"
                            : "status-pending"
                      }`}
                    >
                      {order.payment_status}
                    </span>
                  )}
                  <span className={`status-pill status-${order.status}`}>
                    {order.status}
                  </span>
                </div>
              </div>

              {order.status !== "cancelled" && (
                <div className="order-timeline" aria-label="Order progress">
                  {TRACK_STEPS.map((step, i) => (
                    <div
                      key={step}
                      className={`timeline-step ${
                        i <= stepIndex ? "reached" : ""
                      }`}
                    >
                      <span className="timeline-dot" />
                      <span className="timeline-label">{step}</span>
                    </div>
                  ))}
                </div>
              )}

              <ul className="order-items">
                {order.items.map((item) => {
                  const thumbUrl = resolveOrderItemImageUrl(
                    item.product_image_url,
                    item.selected_variant
                  );
                  return (
                    <li key={item.id}>
                      <div className="order-item-info">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={item.product_name}
                            className="order-item-thumb"
                            loading="lazy"
                          />
                        ) : (
                          <div
                            className="order-item-thumb order-item-thumb-placeholder"
                            aria-hidden="true"
                          >
                            <Package size={16} />
                          </div>
                        )}
                        <div className="order-item-text">
                          <span className="order-item-name">
                            {item.product_name}
                          </span>
                          <span className="muted small">
                            {item.selected_variant
                              ? `${item.selected_variant} · `
                              : ""}
                            Qty {item.quantity}
                          </span>
                        </div>
                      </div>
                      <span className="order-item-price">
                        {formatPrice(item.unit_price * item.quantity)}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <div className="order-footer">
                <div className="muted small">
                  Ship to: {order.shipping_name} ({order.shipping_phone}) —{" "}
                  {order.shipping_address}
                  {order.coupon_code && (
                    <span>
                      {" "}
                      · Coupon {order.coupon_code} (−
                      {formatPrice(order.discount_amount ?? 0)})
                    </span>
                  )}
                </div>

                <div className="row-actions">
                  {order.status === "pending" && (
                    <button
                      type="button"
                      className="btn btn-outline btn-xs text-danger"
                      disabled={busyId === order.id}
                      onClick={() => void handleCancelOrder(order.id)}
                    >
                      <XCircle size={14} />
                      <span>Cancel</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    disabled={busyId === order.id}
                    onClick={() => void handleDownloadInvoice(order.id)}
                  >
                    <FileDown size={14} />
                    <span>Invoice PDF</span>
                  </button>

                  <div className="order-total">
                    <span>{order.payment_method.toUpperCase()}</span>
                    <strong>{formatPrice(order.total_amount)}</strong>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
