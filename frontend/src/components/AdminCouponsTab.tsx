import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import type { Coupon, DiscountType } from "../types";
import { formatPrice } from "../utils/format";

interface AdminCouponsTabProps {
  onNotify: (message: string) => void;
}

export function AdminCouponsTab({ onNotify }: AdminCouponsTabProps) {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);

  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType>("percent");
  const [discountValue, setDiscountValue] = useState("15");
  const [minOrderAmount, setMinOrderAmount] = useState("499");
  const [maxDiscount, setMaxDiscount] = useState("1000");
  const [usageLimit, setUsageLimit] = useState("");

  async function loadCoupons(): Promise<void> {
    setLoading(true);
    try {
      const res = await api.coupons.list();
      setCoupons(res.coupons);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not load coupons");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCoupons();
  }, []);

  async function handleCreateCoupon(e: FormEvent): Promise<void> {
    e.preventDefault();
    try {
      await api.coupons.create({
        code: code.trim().toUpperCase(),
        discount_type: discountType,
        discount_value: Number(discountValue),
        min_order_amount: Number(minOrderAmount || 0),
        max_discount:
          discountType === "percent" && maxDiscount.trim()
            ? Number(maxDiscount)
            : null,
        usage_limit: usageLimit.trim() ? Number(usageLimit) : null,
      });
      setCode("");
      onNotify("Coupon created.");
      await loadCoupons();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to create coupon");
    }
  }

  async function handleToggle(coupon: Coupon): Promise<void> {
    try {
      await api.coupons.toggle(coupon.id, coupon.is_active !== 1);
      await loadCoupons();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to toggle coupon");
    }
  }

  async function handleDelete(id: number): Promise<void> {
    try {
      await api.coupons.remove(id);
      onNotify("Coupon deleted.");
      await loadCoupons();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete coupon");
    }
  }

  return (
    <div className="admin-grid">
      <form
        className="card form-stack"
        onSubmit={(e) => void handleCreateCoupon(e)}
      >
        <h3>Create Discount Coupon</h3>

        <label className="field">
          <span>Coupon Code</span>
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="SAVE20"
          />
        </label>

        <div className="two-col">
          <label className="field">
            <span>Type</span>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as DiscountType)}
            >
              <option value="percent">Percentage (%)</option>
              <option value="flat">Flat Amount (INR)</option>
            </select>
          </label>

          <label className="field">
            <span>Value</span>
            <input
              type="number"
              min={1}
              max={discountType === "percent" ? 100 : undefined}
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
            />
          </label>
        </div>

        <div className="two-col">
          <label className="field">
            <span>Min Order (INR)</span>
            <input
              type="number"
              min={0}
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Max Discount (INR)</span>
            <input
              type="number"
              min={0}
              disabled={discountType === "flat"}
              value={discountType === "flat" ? "" : maxDiscount}
              onChange={(e) => setMaxDiscount(e.target.value)}
              placeholder="Optional"
            />
          </label>
        </div>

        <label className="field">
          <span>Usage Limit (optional)</span>
          <input
            type="number"
            min={1}
            value={usageLimit}
            onChange={(e) => setUsageLimit(e.target.value)}
            placeholder="Unlimited if empty"
          />
        </label>

        <button type="submit" className="btn btn-primary">
          <Plus size={16} />
          <span>Create Coupon</span>
        </button>
      </form>

      <div className="card table-card">
        <h3>Active & Past Coupons ({coupons.length})</h3>
        {loading ? (
          <p className="muted small">Loading coupons...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discount</th>
                  <th>Min Order</th>
                  <th>Used</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.code}</strong>
                    </td>
                    <td>
                      {c.discount_type === "percent"
                        ? `${c.discount_value}%${
                            c.max_discount
                              ? ` (max ${formatPrice(c.max_discount)})`
                              : ""
                          }`
                        : formatPrice(c.discount_value)}
                    </td>
                    <td>{formatPrice(c.min_order_amount)}</td>
                    <td>
                      {c.used_count}
                      {c.usage_limit ? ` / ${c.usage_limit}` : ""}
                    </td>
                    <td>
                      <span
                        className={`status-pill ${
                          c.is_active === 1
                            ? "status-delivered"
                            : "status-cancelled"
                        }`}
                      >
                        {c.is_active === 1 ? "active" : "disabled"}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => void handleToggle(c)}
                        >
                          {c.is_active === 1 ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          className="icon-btn text-danger"
                          onClick={() => void handleDelete(c.id)}
                          title="Delete coupon"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
