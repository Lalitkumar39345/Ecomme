import { Package } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Order } from "../types";
import { formatDate, formatPrice } from "../utils/format";

export function OrdersView() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.orders
      .myOrders()
      .then((res) => setOrders(res.orders))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Could not load orders")
      )
      .finally(() => setLoading(false));
  }, []);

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
        {orders.map((order) => (
          <article key={order.id} className="order-card">
            <div className="order-header">
              <div>
                <strong>Order #{order.id}</strong>
                <span className="muted">{formatDate(order.created_at)}</span>
              </div>
              <span className={`status-pill status-${order.status}`}>
                {order.status}
              </span>
            </div>

            <ul className="order-items">
              {order.items.map((item) => (
                <li key={item.id}>
                  <span>
                    {item.product_name} × {item.quantity}
                  </span>
                  <span>{formatPrice(item.unit_price * item.quantity)}</span>
                </li>
              ))}
            </ul>

            <div className="order-footer">
              <div className="muted small">
                Ship to: {order.shipping_name} ({order.shipping_phone}) —{" "}
                {order.shipping_address}
              </div>
              <div className="order-total">
                <span>{order.payment_method.toUpperCase()}</span>
                <strong>{formatPrice(order.total_amount)}</strong>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
