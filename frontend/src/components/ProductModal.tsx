import { Heart, ShoppingBag, Star, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { Product, ProductReview } from "../types";
import { formatDate, formatPrice } from "../utils/format";
import {
  computeVariantUnitPrice,
  formatVariantLabel,
  getColorHex,
  parseJsonStringArray,
  useColorizedProductImage,
} from "../utils/variants";

interface ProductModalProps {
  product: Product;
  isWishlisted?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onClose: () => void;
  onAddToCart: (
    product: Product,
    quantity: number,
    selectedVariant?: string | null
  ) => void;
  onReviewChanged?: () => void;
}

export function ProductModal({
  product,
  isWishlisted = false,
  onToggleWishlist,
  onClose,
  onAddToCart,
  onReviewChanged,
}: ProductModalProps) {
  const { user } = useAuth();
  const [quantity, setQuantity] = useState(1);

  const galleryImages = useMemo(() => {
    const extra = parseJsonStringArray(product.gallery_urls);
    const all = [product.image_url, ...extra.filter((u) => u !== product.image_url)];
    return all;
  }, [product.image_url, product.gallery_urls]);

  const colors = useMemo(
    () => parseJsonStringArray(product.colors),
    [product.colors]
  );
  const sizes = useMemo(
    () => parseJsonStringArray(product.sizes),
    [product.sizes]
  );
  const variants = useMemo(
    () => parseJsonStringArray(product.variants),
    [product.variants]
  );

  const [activeImage, setActiveImage] = useState(product.image_url);
  const [selectedColor, setSelectedColor] = useState<string | null>(
    colors[0] ?? null
  );
  const [selectedSize, setSelectedSize] = useState<string | null>(
    sizes[0] ?? null
  );
  const [selectedVariant, setSelectedVariant] = useState<string | null>(
    colors.length === 0 && sizes.length === 0 ? variants[0] ?? null : null
  );

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const outOfStock = product.stock <= 0;

  useEffect(() => {
    setActiveImage(product.image_url);
    setSelectedColor(colors[0] ?? null);
    setSelectedSize(sizes[0] ?? null);
    setSelectedVariant(
      colors.length === 0 && sizes.length === 0 ? variants[0] ?? null : null
    );
    setQuantity(1);
  }, [product, colors, sizes, variants]);

  const combinedSelection = formatVariantLabel({
    color: selectedColor,
    size: selectedSize,
    variant: selectedVariant,
  });

  const activePrice = computeVariantUnitPrice(
    Number(product.price),
    sizes,
    selectedSize
  );
  const displayImage = useColorizedProductImage(activeImage, selectedColor);

  useEffect(() => {
    setLoadingReviews(true);
    api.products
      .reviews(product.id)
      .then((res) => setReviews(res.reviews))
      .catch(() => setReviews([]))
      .finally(() => setLoadingReviews(false));
  }, [product.id]);

  async function handleSubmitReview(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!comment.trim()) return;
    setReviewError(null);
    setSubmittingReview(true);
    try {
      const res = await api.products.addReview(product.id, {
        rating,
        comment: comment.trim(),
      });
      setReviews(res.reviews);
      setComment("");
      onReviewChanged?.();
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : "Could not submit review"
      );
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleDeleteReview(reviewId: number): Promise<void> {
    try {
      await api.products.deleteReview(reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      onReviewChanged?.();
    } catch {
      // ignore
    }
  }

  const avgRating =
    reviews.length > 0
      ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
      : Number(product.avgRating ?? 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close product details"
        >
          <X size={20} />
        </button>

        <div className="product-detail-grid">
          <div className="product-gallery-col">
            <div
              className="product-detail-image"
              style={
                selectedColor
                  ? { boxShadow: `0 0 0 2px ${getColorHex(selectedColor)}33` }
                  : undefined
              }
            >
              <img src={displayImage} alt={product.name} />
              {selectedColor && !displayImage.startsWith("data:image/svg+xml") && (
                <span
                  className="photo-color-wash"
                  style={{ backgroundColor: getColorHex(selectedColor) }}
                  aria-hidden="true"
                />
              )}
              {selectedColor && (
                <span className="detail-color-tag">
                  <span
                    className="swatch-dot"
                    style={{ backgroundColor: getColorHex(selectedColor) }}
                  />
                  <span>{selectedColor}</span>
                </span>
              )}
            </div>

            {galleryImages.length > 1 && (
              <div className="gallery-thumbs">
                {galleryImages.map((img, i) => (
                  <button
                    key={`${img}-${i}`}
                    type="button"
                    className={`gallery-thumb-btn ${
                      activeImage === img ? "active" : ""
                    }`}
                    onClick={() => setActiveImage(img)}
                  >
                    <img src={img} alt={`${product.name} ${i + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="product-detail-info">
            <div className="detail-top-meta">
              <span className="category-label">
                {product.category_name ?? "General"}
              </span>
              {reviews.length > 0 && (
                <span className="rating-inline">
                  <Star size={14} fill="#f59e0b" color="#f59e0b" />
                  <strong>{avgRating.toFixed(1)}</strong>
                  <span className="muted small">({reviews.length} reviews)</span>
                </span>
              )}
            </div>

            <h2>{product.name}</h2>
            <div className="detail-price-row">
              <p className="detail-price">{formatPrice(activePrice)}</p>
              {selectedSize && (
                <span className="detail-size-tag">{selectedSize}</span>
              )}
            </div>
            <p className="detail-desc">{product.description}</p>

            {colors.length > 0 && (
              <div className="variant-picker">
                <span className="muted small">
                  Color: <strong className="text-dark">{selectedColor}</strong>
                </span>
                <div className="color-swatch-list">
                  {colors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={`color-swatch-chip ${
                        selectedColor === color ? "active" : ""
                      }`}
                      onClick={() => setSelectedColor(color)}
                    >
                      <span
                        className="swatch-dot"
                        style={{ backgroundColor: getColorHex(color) }}
                      />
                      <span>{color}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sizes.length > 0 && (
              <div className="variant-picker">
                <span className="muted small">
                  Size: <strong className="text-dark">{selectedSize}</strong>
                </span>
                <div className="variant-chips">
                  {sizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      className={`variant-chip ${
                        selectedSize === size ? "active" : ""
                      }`}
                      onClick={() => setSelectedSize(size)}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {colors.length === 0 && sizes.length === 0 && variants.length > 0 && (
              <div className="variant-picker">
                <span className="muted small">Select Variant:</span>
                <div className="variant-chips">
                  {variants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`variant-chip ${
                        selectedVariant === v ? "active" : ""
                      }`}
                      onClick={() => setSelectedVariant(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="detail-stock">
              {outOfStock ? (
                <span className="text-danger">Currently out of stock</span>
              ) : (
                <span className="text-success">
                  In stock ({product.stock} available)
                </span>
              )}
            </div>

            <div className="detail-actions">
              {!outOfStock && (
                <>
                  <div className="qty-control">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    >
                      −
                    </button>
                    <span>{quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity((q) => Math.min(product.stock, q + 1))
                      }
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      onAddToCart(product, quantity, combinedSelection);
                      onClose();
                    }}
                  >
                    <ShoppingBag size={18} />
                    <span>Add to Cart</span>
                  </button>
                </>
              )}

              {onToggleWishlist && (
                <button
                  type="button"
                  className={`btn btn-outline ${isWishlisted ? "text-danger" : ""}`}
                  onClick={() => onToggleWishlist(product)}
                >
                  <Heart
                    size={16}
                    fill={isWishlisted ? "currentColor" : "none"}
                  />
                  <span>{isWishlisted ? "Saved" : "Wishlist"}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="reviews-section">
          <h3>Customer Reviews ({reviews.length})</h3>

          {user && (
            <form
              className="review-form"
              onSubmit={(e) => void handleSubmitReview(e)}
            >
              <div className="star-picker">
                <span className="muted small">Your rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className="star-btn"
                    onClick={() => setRating(star)}
                    aria-label={`${star} stars`}
                  >
                    <Star
                      size={18}
                      fill={star <= rating ? "#f59e0b" : "none"}
                      color={star <= rating ? "#f59e0b" : "#94a3b8"}
                    />
                  </button>
                ))}
              </div>

              <div className="review-input-row">
                <input
                  type="text"
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share your experience with this product..."
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={submittingReview}
                >
                  {submittingReview ? "Posting..." : "Post Review"}
                </button>
              </div>
              {reviewError && <div className="alert-error">{reviewError}</div>}
            </form>
          )}

          {loadingReviews ? (
            <p className="muted small">Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <p className="muted small">
              No reviews yet. Be the first to review this product!
            </p>
          ) : (
            <ul className="review-list">
              {reviews.map((rev) => (
                <li key={rev.id} className="review-item">
                  <div className="review-item-head">
                    <div>
                      <strong>{rev.user_name}</strong>
                      <span className="review-stars">
                        {"★".repeat(rev.rating)}
                        {"☆".repeat(5 - rev.rating)}
                      </span>
                    </div>
                    <div className="row-actions">
                      <span className="muted small">
                        {formatDate(rev.created_at)}
                      </span>
                      {(user?.id === rev.user_id || user?.role === "admin") && (
                        <button
                          type="button"
                          className="icon-btn text-danger"
                          onClick={() => void handleDeleteReview(rev.id)}
                          title="Delete review"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  <p>{rev.comment}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
