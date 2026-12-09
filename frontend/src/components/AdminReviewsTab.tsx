import { Star, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { AdminReview } from "../types";
import { formatDate } from "../utils/format";

interface AdminReviewsTabProps {
  onNotify: (message: string) => void;
  onReviewsChanged?: () => void;
}

export function AdminReviewsTab({
  onNotify,
  onReviewsChanged,
}: AdminReviewsTabProps) {
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadReviews(): Promise<void> {
    setLoading(true);
    try {
      const res = await api.admin.reviews();
      setReviews(res.reviews);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to load reviews");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReviews();
  }, []);

  async function handleDelete(reviewId: number): Promise<void> {
    try {
      await api.products.deleteReview(reviewId);
      onNotify("Review deleted.");
      await loadReviews();
      onReviewsChanged?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete review");
    }
  }

  return (
    <div className="card table-card">
      <h3>Customer Product Reviews ({reviews.length})</h3>
      {loading ? (
        <p className="muted small">Loading reviews...</p>
      ) : reviews.length === 0 ? (
        <div className="empty-state">
          <Star size={32} />
          <p>No customer reviews submitted yet.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Customer</th>
                <th>Rating</th>
                <th>Comment</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {reviews.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.product_name}</strong>
                  </td>
                  <td>{r.user_name}</td>
                  <td>
                    <span className="review-stars">
                      {"★".repeat(r.rating)}
                      {"☆".repeat(5 - r.rating)}
                    </span>
                  </td>
                  <td>{r.comment}</td>
                  <td className="muted small">{formatDate(r.created_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="icon-btn text-danger"
                      onClick={() => void handleDelete(r.id)}
                      title="Delete review"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
